/* Forge Theme Manager v1.1.0. No native CSS files or Forge config changes. */
(() => {
'use strict';
const DEFAULT = 'Default', KEY = 'forge-theme-manager:v1:';
function valid(p) { return p && typeof p.theme === 'string' && typeof p.css === 'string' && p.css.length <= 400000 && Array.isArray(p.fonts) && !p.error; }
function decide(name, memory, saved) {
    return memory.get(name) || (valid(saved) && saved.theme === name ? saved : null);
}
const BG_DEFAULT = {mode:'theme', color:'#15171c', dim:35, fit:'cover'};
function normalizeBackground(raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    return {
        mode: ['theme','color','image'].includes(raw.mode) ? raw.mode : BG_DEFAULT.mode,
        color: /^#[0-9a-f]{6}$/i.test(raw.color || '') ? raw.color : BG_DEFAULT.color,
        dim: typeof raw.dim === 'number' && Number.isFinite(raw.dim) ? Math.min(90,Math.max(0,Math.round(raw.dim))) : BG_DEFAULT.dim,
        fit: ['cover','contain','stretch'].includes(raw.fit) ? raw.fit : BG_DEFAULT.fit
    };
}
function backgroundCSS(state, imageURL, shadow=false) {
    const {mode,color,dim,fit} = normalizeBackground(state);
    if (mode === 'theme' || (mode === 'image' && !imageURL)) return '';
    const surface = '.gradio-container.gradio-container:not(.modalControls), gradio-app' + (shadow ? ', :host' : '');
    if (mode === 'color') {
        return 'html, html body, ' + surface + ' { background: ' + color + ' !important; }';
    }
    const alpha = dim / 100;
    const size = fit === 'stretch' ? '100% 100%' : fit;
    // The full-window wallpaper sits on body, not generated-image/gallery controls.
    return 'html { background-color:' + color + ' !important; }\n' +
        'html body { background-color:' + color + ' !important; background-image:linear-gradient(rgba(0,0,0,'+alpha+'),rgba(0,0,0,'+alpha+')),url('+JSON.stringify(imageURL)+') !important; '+
        'background-size:'+size+' !important; background-position:center center !important; background-repeat:no-repeat !important; background-attachment:fixed !important; }\n' +
        surface + ' { background:transparent !important; }';
}
// Previously selected bundled themes can still contain the v1.0.0 CSS in
// localStorage. Correct only those two known rules when applying such a packet.
// Forge's own theme variables, toolbar hover opacity and geometry are untouched.
function managedThemeCSS(css, shadow=false) {
    if (css.includes('var(--av-wallpaper)') || css.includes('var(--hud-bg)')) {
        css = css.replace(/(^|\n)[ \t]*#quicksettings[ \t]*\{[^{}]*\}/g, '$1');
        css = css.replace(/(^|\n)([ \t]*)\.gradio-container[ \t]*\{/g, '$1$2.gradio-container:not(.modalControls) {');
    }
    return shadow ? css.replace(/:root\b/g, ':host') : css;
}
// Simple pure state helpers for regression tests.
if (typeof module !== 'undefined' && module.exports) { module.exports = {valid, decide, normalizeBackground, backgroundCSS, managedThemeCSS}; return; }
const store = new Map(), styles = new Map(), fontLinks = new Map(), suspendedUserCSS = new Map();
const key = KEY + location.pathname;
const bgKey = 'forge-theme-manager:background:v1:' + location.pathname;
const bgStyles = new Map();
let background = normalizeBackground(readBackground()), imageURL = '', imageName = '', imageRevision = 0;
let imageStatus = '', imageError = false, dbPromise = null, storageChain = Promise.resolve();
function readBackground() { try { return JSON.parse(localStorage.getItem(bgKey) || 'null'); } catch { return null; } }
function saveBackground() { try { localStorage.setItem(bgKey, JSON.stringify(background)); return true; } catch { return false; } }
function getDB() {
    if (!dbPromise) dbPromise = new Promise((resolve,reject) => {
        if (typeof indexedDB === 'undefined') { reject(new Error('Browser image storage unavailable')); return; }
        const req = indexedDB.open('forge-theme-manager-background', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('images');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('Image storage unavailable'));
        req.onblocked = () => reject(new Error('Image storage blocked'));
    }).catch(e => { dbPromise = null; throw e; });
    return dbPromise;
}
async function imageStorage(action, value) {
    const db = await getDB();
    return new Promise((resolve,reject) => {
        const tx = db.transaction('images', action === 'get' ? 'readonly' : 'readwrite');
        const store = tx.objectStore('images');
        const request = action === 'get' ? store.get(bgKey) : action === 'put' ? store.put(value,bgKey) : store.delete(bgKey);
        tx.oncomplete = () => resolve(request.result);
        tx.onerror = tx.onabort = () => reject(tx.error || new Error('Image storage failed'));
    });
}
function queueStorage(action, value) {
    const next = storageChain.catch(()=>{}).then(()=>imageStorage(action,value));
    storageChain = next;
    return next;
}
function replaceImage(blob, name) {
    if (imageURL) URL.revokeObjectURL(imageURL);
    imageURL = blob ? URL.createObjectURL(blob) : '';
    imageName = blob ? name : '';
}
function setImageStatus(msg, error=false) { imageStatus=msg; imageError=error; syncBackgroundControls(); }
async function restoreImage() {
    const revision = imageRevision;
    try {
        const record = await imageStorage('get');
        if (revision !== imageRevision) return;
        if (record?.blob instanceof Blob) replaceImage(record.blob, record.name || 'Saved image');
        installBackground(); syncBackgroundControls();
    } catch (e) {
        if (revision === imageRevision && background.mode === 'image') setImageStatus('Saved image unavailable. Choose a new image.', true);
    }
}
async function decodeImage(file) {
    const url = URL.createObjectURL(file);
    try {
        await new Promise((resolve,reject) => {
            const img = new Image();
            img.onload=()=>resolve();
            img.onerror=()=>reject(new Error('Unsupported or damaged image'));
            img.src=url;
        });
    } finally { URL.revokeObjectURL(url); }
}
async function selectImage(file) {
    if (!file) return;
    if (file.size > 30 * 1024 * 1024) { setImageStatus('Choose an image smaller than 30 MB.', true); return; }
    if (!/\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(file.name) || (file.type && !/^image\/(png|jpeg|webp|gif|bmp|avif|x-ms-bmp)$/i.test(file.type))) {
        setImageStatus('Choose a PNG, JPG, WEBP, GIF, BMP or AVIF image.', true); return;
    }
    const revision=++imageRevision;
    setImageStatus('Loading image…');
    try {
        await decodeImage(file);
        if (revision !== imageRevision) return;
        replaceImage(file,file.name);
        background.mode='image';
        saveBackground(); installBackground(); syncBackgroundControls();
        await queueStorage('put',{blob:file,name:file.name});
        if (revision === imageRevision) setImageStatus('');
    } catch (e) {
        if (revision === imageRevision) setImageStatus(imageName === file.name ? 'Image applied, but could not be saved in this browser.' : 'Could not open this image.', true);
    }
}
async function removeImage() {
    const revision=++imageRevision;
    replaceImage(null,'');
    if (background.mode==='image') background.mode='theme';
    saveBackground(); installBackground(); syncBackgroundControls();
    try { await queueStorage('delete'); if(revision===imageRevision) setImageStatus(''); }
    catch { if(revision===imageRevision) setImageStatus('Could not delete the saved image from browser storage.',true); }
}
function updateBackground(patch) {
    background=normalizeBackground({...background,...patch});
    const ok=saveBackground();
    installBackground(); syncBackgroundControls();
    if (!ok) setImageStatus('Background applied, but browser settings could not be saved.',true);
}
function installBackground() {
    const r=root(), targets=[document.body || document.head];
    if (r instanceof ShadowRoot) targets.push(r);
    for(const [target,style] of bgStyles) if(!targets.includes(target)){style.remove();bgStyles.delete(target);}
    for(const target of targets) {
        const css=backgroundCSS(background,imageURL,target instanceof ShadowRoot);
        let style=bgStyles.get(target);
        if (!css) {if(style)style.remove();bgStyles.delete(target);continue;}
        if (!style || !style.isConnected) {
            style=document.createElement('style');style.dataset.ftmBackground='true';target.append(style);bgStyles.set(target,style);
        }
        if(style.textContent!==css)style.textContent=css;
    }
}
let selected = DEFAULT, applied = null, currentPacket = null, pending = null, catalog = null, catalogPending = false, catalogRetry = 0, seq = 0, queued = false, message = '', messageError = false;
function root() { return (typeof gradioApp === 'function' ? gradioApp() : document) || document; }
function find(id) { return root().querySelector('#' + id) || document.getElementById(id); }
function saved() { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } }
function save(p) { try { localStorage.setItem(key, JSON.stringify(p)); } catch (e) { console.warn('[Theme Manager] Could not save theme', e); } }
function status(s, isError = false) {
    message = s; messageError = isError;
    const picker = find('ftm-panel'), select = find('ftm-select'), e = find('ftm-status');
    if (picker) { picker.title = s; picker.classList.toggle('ftm-error', isError); }
    if (select) select.setAttribute('aria-busy', pending || !catalog ? 'true' : 'false');
    if (e && e.textContent !== s) e.textContent = s;
}
function getStyle(target) {
    let style = styles.get(target);
    if (!style || !style.isConnected) { style = document.createElement('style'); style.dataset.ftmManaged = 'true'; target.append(style); styles.set(target, style); }
    return style;
}
function isUserCSS(link) {
    try {
        const u = new URL(link.href, location.href);
        if (u.origin !== location.origin) return false;
        const path = decodeURIComponent(u.pathname).replace(/\\/g, '/');
        return /(?:^|[=/])user\.css$/i.test(path);
    } catch { return false; }
}
function suspendUserCSS() {
    const r = root();
    const all = [...document.querySelectorAll('link[rel~="stylesheet"]')];
    if (r instanceof ShadowRoot) all.push(...r.querySelectorAll('link[rel~="stylesheet"]'));
    for (const link of all) if (isUserCSS(link)) {
        if (!suspendedUserCSS.has(link)) suspendedUserCSS.set(link, link.disabled);
        if (!link.disabled) link.disabled = true;
    }
    for (const link of suspendedUserCSS.keys()) if (!link.isConnected) suspendedUserCSS.delete(link);
}
function installFonts(p) {
    const needed = new Set(p.fonts.filter(x => typeof x === 'string' && /^https:\/\//i.test(x)));
    for (const [url, link] of fontLinks) if (!needed.has(url)) { link.remove(); fontLinks.delete(url); }
    for (const url of needed) if (!fontLinks.has(url)) { const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = url; link.dataset.ftmManaged = 'true'; document.head.append(link); fontLinks.set(url, link); }
}
function installStyles(p) {
    suspendUserCSS();
    // The Forge UI may use a shadow root in some Gradio builds. Install the
    // same styles in the document (including HUD corner) and in that root.
    const r = root(); const targets = [document.body || document.head];
    if (r instanceof ShadowRoot) targets.push(r);
    for (const [target, style] of styles) if (!targets.includes(target)) { style.remove(); styles.delete(target); }
    for (const target of targets) {
        const style = getStyle(target);
        // In the shadow tree :root cannot match; :host exposes light variables.
        const css = managedThemeCSS(p.css, target instanceof ShadowRoot);
        if (style.textContent !== css) style.textContent = css;
    }
}
function apply(p, persist = true) {
    if (!valid(p)) return false;
    installFonts(p); installStyles(p);
    applied = p.theme; currentPacket = p; store.set(p.theme, p);
    if (persist) save(p);
    status('Active: ' + p.theme); return true;
}

function route(name) {
    // Relative to the Forge web root, including deployments under a subpath.
    const base = new URL(location.href);
    base.search = ''; base.hash = '';
    if (!base.pathname.endsWith('/')) base.pathname += '/';
    return new URL('forge-theme-manager/' + name, base);
}
async function json(url, signal) {
    const response = await fetch(url, {credentials: 'same-origin', cache: 'no-store', signal});
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return response.json();
}
function make(tag, id, text) {
    const el=document.createElement(tag); if(id)el.id=id;if(text)el.textContent=text;return el;
}
function row(labelText, control, id) {
    const el=make('div',id);el.className='ftm-row';
    const label=make('label',null,labelText);label.htmlFor=control.id;
    el.append(label,control);return el;
}
function selectControl(id, options, onChange) {
    const s=make('select',id);s.append(...options.map(([value,label])=>new Option(label,value)));
    s.addEventListener('change',()=>onChange(s.value));return s;
}
function createPicker() {
    const panel=make('section','ftm-panel');
    const heading=make('h3',null,'Theme & background');
    const select=selectControl('ftm-select',[],choose);
    const statusNode=make('span','ftm-status');statusNode.className='ftm-status';
    statusNode.setAttribute('role','status');statusNode.setAttribute('aria-live','polite');
    const mode=selectControl('ftm-bg-mode',[['theme','Theme background'],['color','Solid color'],['image','Custom image']],mode=>updateBackground({mode}));
    const color=make('input','ftm-bg-color');color.type='color';color.addEventListener('input',()=>updateBackground({color:color.value}));
    const file=make('input','ftm-bg-file');file.type='file';file.accept='image/png,image/jpeg,image/webp,image/gif,image/bmp,image/avif,.png,.jpg,.jpeg,.webp,.gif,.bmp,.avif';
    file.addEventListener('change',()=>{const f=file.files?.[0];file.value='';return selectImage(f);});
    const fileWrap=make('div','ftm-bg-file-controls');fileWrap.className='ftm-file-controls';
    const imageLabel=make('span','ftm-bg-image-name');
    const remove=make('button','ftm-bg-remove','Remove image');remove.type='button';remove.addEventListener('click',removeImage);
    fileWrap.append(file,imageLabel,remove);
    const imageRow=row('Image',fileWrap,'ftm-bg-image-row');imageRow.querySelector('label').htmlFor=file.id;
    const fit=selectControl('ftm-bg-fit',[['cover','Fill screen'],['contain','Fit entire image'],['stretch','Stretch']],fit=>updateBackground({fit}));
    const dim=make('input','ftm-bg-dim');dim.type='range';dim.min='0';dim.max='90';dim.step='1';
    const dimWrap=make('div','ftm-bg-dim-controls');dimWrap.className='ftm-dim-controls';
    const dimValue=make('span','ftm-bg-dim-value');dim.addEventListener('input',()=>updateBackground({dim:Number(dim.value)}));dimWrap.append(dim,dimValue);
    const dimRow=row('Image darkening',dimWrap,'ftm-bg-dim-row');dimRow.querySelector('label').htmlFor=dim.id;
    const bgStatus=make('span','ftm-bg-status');bgStatus.className='ftm-status';bgStatus.setAttribute('role','status');
    panel.append(heading,row('Theme',select),statusNode,row('Background',mode),row('Color',color,'ftm-bg-color-row'),imageRow,
        row('Image size',fit,'ftm-bg-fit-row'),dimRow,bgStatus);
    return panel;
}
function syncBackgroundControls() {
    const panel=find('ftm-panel'); if (!panel) return;
    for(const [id,value] of [['ftm-bg-mode',background.mode],['ftm-bg-color',background.color],['ftm-bg-fit',background.fit],['ftm-bg-dim',String(background.dim)]]) {
        const el=find(id);if(el && el.value!==value)el.value=value;
    }
    const setText=(id,text)=>{const el=find(id);if(el && el.textContent!==text)el.textContent=text;};
    const setHidden=(id,hidden)=>{const el=find(id);if(el && el.hidden!==hidden)el.hidden=hidden;};
    setText('ftm-bg-dim-value',background.dim+'%');
    setHidden('ftm-bg-color-row',background.mode==='theme');
    for(const id of ['ftm-bg-image-row','ftm-bg-fit-row','ftm-bg-dim-row']) setHidden(id,background.mode!=='image');
    setText('ftm-bg-image-name',imageName || 'No image selected');
    const remove=find('ftm-bg-remove');if(remove.disabled!==!imageURL)remove.disabled=!imageURL;
    setText('ftm-bg-status',imageStatus);
    const e=find('ftm-bg-status');if(e.classList.contains('ftm-error')!==imageError)e.classList.toggle('ftm-error',imageError);
}
function mountPicker() {
    // Stay inside the actual Forge Settings page; never add a top-level tab/row.
    const host=find('ftm-settings-anchor') || find('column_settings_ui');
    if(!host) return;
    let panel=find('ftm-panel');
    if(!panel) panel=createPicker();
    if(panel.parentElement!==host) host.append(panel);
    const select=panel.querySelector('#ftm-select');
    const names=catalog ? catalog.themes : [selected];
    const currentNames=Array.from(select.options,o=>o.value);
    if(JSON.stringify(names)!==JSON.stringify(currentNames)) {
        const groups=[['Avengers',catalog?.avengers || []],
            ['Sci-Fi & Games',catalog?.scifi || []]].filter(([,items])=>items.length);
        if(groups.length) {
            const grouped=new Set(groups.flatMap(([,items])=>items));
            const native=make('optgroup');native.label='Forge themes';
            native.append(...names.filter(name=>!grouped.has(name)).map(name=>new Option(name,name)));
            const collections=groups.map(([label,items])=>{
                const group=make('optgroup');group.label=label;
                group.append(...names.filter(name=>items.includes(name)).map(name=>new Option(name,name)));
                return group;
            });
            select.replaceChildren(native,...collections);
        } else select.replaceChildren(...names.map(name=>new Option(name,name)));
    }
    panel.classList.toggle('ftm-ready',!!catalog);
    select.disabled=!catalog;
    if(select.value!==selected) select.value=selected;
    if(message) status(message,messageError);
    syncBackgroundControls();
}
async function loadCatalog() {
    if (catalog || catalogPending || Date.now() < catalogRetry) return;
    catalogPending = true;
    try {
        const data = await json(route('catalog'));
        if (!Array.isArray(data.themes) || !data.themes.includes(DEFAULT)
            || !data.themes.every(x => typeof x === 'string')) throw new Error('Invalid theme list');
        const names=[...new Set(data.themes)];
        const avengers=Array.isArray(data.avengers) ? names.filter(x=>data.avengers.includes(x)) : [];
        const scifi=Array.isArray(data.scifi) ? names.filter(x=>data.scifi.includes(x)&&!avengers.includes(x)) : [];
        catalog={themes:[...names.filter(x=>!avengers.includes(x)&&!scifi.includes(x)),...avengers,...scifi],
            default:data.default,avengers,scifi};
        const previous = saved();
        const preferred = previous?.theme === 'Forge original' ? DEFAULT :
            catalog.themes.includes(previous?.theme) ? previous.theme :
            catalog.themes.includes(catalog.default) ? catalog.default : DEFAULT;
        selected = preferred;
        mountPicker();
        await choose(preferred);
    } catch (e) {
        catalogRetry = Date.now() + 5000;
        status('Theme list unavailable. Retrying…', true);
        console.warn('[Theme Manager]', e);
    } finally { catalogPending = false; }
}
async function choose(name) {
    if (!catalog?.themes.includes(name)) return;
    selected = name;
    const select = find('ftm-select');
    if (select) select.value = name;
    if (pending) { pending.controller.abort(); pending = null; }
    const cached = decide(name, store, saved());
    if (cached) { apply(cached); return; }
    const request = String(Date.now()) + '-' + (++seq);
    const controller = new AbortController();
    const job = {request, controller};
    pending = job;
    status('Loading ' + name + '…');
    const timer = setTimeout(() => controller.abort(), 90000);
    try {
        const url = route('theme');
        url.searchParams.set('theme', name);
        url.searchParams.set('request', request);
        const response = await json(url, controller.signal);
        if (pending !== job) return;
        if (!valid(response) || response.request !== request || response.theme !== name)
            throw new Error(response?.error || 'Invalid theme response');
        pending = null;
        apply(response);
    } catch (e) {
        if (pending !== job || selected !== name) return;
        pending = null;
        if (applied) selected = applied;
        const el = find('ftm-select');
        if (el) el.value = selected;
        status('Could not load ' + name + '. ' + (applied ? 'Previous theme retained.' : 'Try selecting again.'), true);
        console.warn('[Theme Manager]', e);
    } finally { clearTimeout(timer); }
}
function refresh() {
    // Restore a previously cached selection immediately, then fetch the list.
    if (!currentPacket && !catalog) {
        const previous = saved();
        if (valid(previous) && previous.theme !== 'Forge original') {
            selected = previous.theme; apply(previous, false);
        }
    }
    mountPicker();
    if (currentPacket) installStyles(currentPacket);
    installBackground();
    if (!catalog) loadCatalog();
}
function schedule() { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; try { refresh(); } catch (e) { console.warn('[Theme Manager]', e); } }); }
if (typeof onUiLoaded === 'function') onUiLoaded(schedule);
if (typeof onAfterUiUpdate === 'function') onAfterUiUpdate(schedule);
else if (typeof onUiUpdate === 'function') onUiUpdate(schedule);
restoreImage();
setInterval(schedule, 750); schedule();
})();
