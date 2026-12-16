// Lightweight simulated DOM: tests mounting and client state without a browser.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '../javascript/forge-theme-manager.js'), 'utf8');
class Element {
    constructor(tag) {
        this.tagName = tag;
        this.children = []; this.parentElement = null; this.attrs = {}; this.dataset = {}; this.listeners = {};
        this.id = ''; this.value = ''; this.classes = new Set(); this.hidden = false; this.style = {};
        this.classList = {contains: n => this.classes.has(n), toggle: (n,b) => b ? this.classes.add(n) : this.classes.delete(n)};
    }
    get isConnected() { return this.tagName === 'document' || !!this.parentElement?.isConnected; }
    get options() { return this.children.flatMap(e=>e.tagName==='optgroup'?e.children:[e]); }
    getClientRects() { return this.hidden || this.style.display === 'none' ? [] : [{}]; }
    append(...elements) { for (const e of elements) {e.remove(); e.parentElement=this; this.children.push(e);} }
    insertBefore(e, next) {e.remove(); e.parentElement=this; this.children.splice(this.children.indexOf(next),0,e);}
    remove() { if(this.parentElement) {const p=this.parentElement; p.children.splice(p.children.indexOf(this),1); this.parentElement=null;} }
    replaceChildren(...elements) {for(const e of [...this.children]) e.remove(); this.append(...elements);}
    querySelectorAll(selector) {
        const match = e => selector.startsWith('#') ? e.id === selector.slice(1) :
            selector === 'link[rel~="stylesheet"]' ? e.tagName==='link' && e.rel==='stylesheet' : e.tagName===selector;
        return this.children.flatMap(e => [...(match(e)?[e]:[]), ...e.querySelectorAll(selector)]);
    }
    querySelector(s) {return this.querySelectorAll(s)[0] || null;}
    setAttribute(k,v) {this.attrs[k]=String(v);}
    addEventListener(name, fn) {this.listeners[name]=fn;}
    async choose(name) {this.value=name; await this.listeners.change();}
}
const remembered=new Map(), images=new Map();
const indexedDB={open(){
    const req={};
    setImmediate(()=>{req.result={transaction(){
        const tx={};
        tx.objectStore=()=>({
            get:k=>operation(()=>images.get(k)),
            put:(v,k)=>operation(()=>images.set(k,v)),
            delete:k=>operation(()=>images.delete(k))
        });
        function operation(fn){const request={};setImmediate(()=>{request.result=fn();tx.oncomplete();});return request;}
        return tx;
    }};req.onsuccess();});
    return req;
}};
class MockImage {set src(value){setImmediate(()=>this.onload());}}
const {normalizeBackground,backgroundCSS}=require('../javascript/forge-theme-manager.js');
assert.deepEqual(normalizeBackground({mode:'bad',color:'malicious',dim:200,fit:'bad'}),{mode:'theme',color:'#15171c',dim:90,fit:'cover'});
assert.equal(backgroundCSS({mode:'theme'},'blob:test'),'');
assert.equal(backgroundCSS({mode:'image'},''),'');
const avengers=['Iron Man HUD','Thor — Thunder','Hulk — Gamma'];
const themes=['Default','gradio/glass','gradio/seafoam',...avengers];
const payload=(theme,request='')=>({theme,css:':root { --test: '+theme+'; }',fonts:[],request,error:''});
const pause=()=>new Promise(resolve=>setImmediate(resolve));
function fixture() {
    const doc = new Element('document'), head = new Element('head'), body = new Element('body'), app = new Element('main');
    const quick = new Element('div'), tabs = new Element('div'); quick.id='quicksettings'; tabs.id='tabs';
    const settings=new Element('div'), section=new Element('div'), anchor=new Element('div');
    settings.id='settings';section.id='column_settings_ui';anchor.id='ftm-settings-anchor';
    doc.append(head,body); body.append(app); app.append(quick,tabs);tabs.append(settings);settings.append(section);section.append(anchor);
    doc.head=head;doc.body=body;doc.createElement=t=>new Element(t);doc.getElementById=id=>doc.querySelector('#'+id);
    const calls=[], delayed=[];
    let tick;
    const context = {
        document:doc, gradioApp:()=>doc, ShadowRoot:class {}, URL, AbortController, indexedDB, Blob, Image:MockImage,
        location:new URL('http://localhost:7860/prefix/'),
        localStorage:{getItem:k=>remembered.get(k)||null,setItem:(k,v)=>remembered.set(k,v)},
        getComputedStyle:e=>({display:e.style.display||'flex'}),
        Option:class extends Element {constructor(label,value){super('option');this.textContent=label;this.value=value;}},
        fetch:async (url,{signal}={})=>{
            assert(url.pathname.startsWith('/prefix/forge-theme-manager/'));
            if(url.pathname.endsWith('/catalog')) return {ok:true,json:async()=>({themes,default:'Default',avengers})};
            const name=url.searchParams.get('theme'), req=url.searchParams.get('request'); calls.push(name);
            if(name==='gradio/seafoam') return new Promise(resolve=>delayed.push(()=>resolve({ok:true,json:async()=>payload(name,req)})));
            return {ok:true,json:async()=>payload(name,req)};
        },
        setTimeout,clearTimeout,setInterval:fn=>{tick=fn;},
        requestAnimationFrame:fn=>fn(), console,
    };
    vm.runInNewContext(source,context);
    return {doc,quick,tabs,app,body,section,anchor,calls,delayed,refresh:()=>tick(),
        control:id=>doc.getElementById(id),
        background:()=>body.children.find(e=>e.dataset.ftmBackground)?.textContent || '',
        select:()=>doc.getElementById('ftm-select'),
        active:()=>doc.getElementById('ftm-status')?.textContent};
}
(async()=>{
    const a=fixture();await pause();await pause();
    assert.equal(a.active(),'Active: Default');
    assert.equal(a.select().parentElement.parentElement.parentElement,a.anchor);
    assert.equal(a.quick.children.length,0);
    assert.deepEqual(a.select().options.map(x=>x.value),themes);
    assert.deepEqual(a.select().children.map(x=>x.label),['Forge themes','Avengers']);
    await a.select().choose('Thor — Thunder');assert.equal(a.active(),'Active: Thor — Thunder');
    await a.select().choose('Hulk — Gamma');assert.equal(a.active(),'Active: Hulk — Gamma');
    await a.select().choose('Iron Man HUD');await pause();
    assert.equal(a.active(),'Active: Iron Man HUD');
    void a.select().choose('gradio/seafoam');
    await pause();
    await a.select().choose('Default');
    a.delayed[0]();await pause();
    assert.equal(a.active(),'Active: Default');
    await a.select().choose('Iron Man HUD');await pause();
    assert.equal(a.calls.filter(n=>n==='Iron Man HUD').length,1);
    a.section.hidden=true;a.refresh();
    assert.equal(a.select().parentElement.parentElement.parentElement,a.anchor);
    a.section.hidden=false;a.refresh();
    assert.equal(a.select().value,'Iron Man HUD');
    a.control('ftm-panel').remove();a.refresh();
    assert.equal(a.select().value,'Iron Man HUD');
    assert.equal(a.doc.querySelectorAll('#ftm-select').length,1);
    await a.control('ftm-bg-mode').choose('color');
    const color=a.control('ftm-bg-color');color.value='#123456';color.listeners.input();
    assert(a.background().includes('#123456'));
    await a.select().choose('Default');await pause();
    assert(a.background().includes('#123456'));
    await a.select().choose('Iron Man HUD');
    const file=new Blob(['fixture-image'],{type:'image/png'});file.name='wallpaper.png';
    const input=a.control('ftm-bg-file');input.files=[file];await input.listeners.change();
    assert(a.background().includes('url("blob:'));
    assert.equal(a.control('ftm-bg-image-name').textContent,'wallpaper.png');
    await a.control('ftm-bg-fit').choose('contain');
    const dim=a.control('ftm-bg-dim');dim.value='65';dim.listeners.input();
    assert(a.background().includes('background-size:contain'));
    assert(a.background().includes('0.65'));
    const b=fixture();for(let i=0;i<6;i++)await pause();
    assert.equal(b.active(),'Active: Iron Man HUD');
    assert.equal(b.calls.length,0);
    assert.equal(b.control('ftm-bg-mode').value,'image');
    assert.equal(b.control('ftm-bg-image-name').textContent,'wallpaper.png');
    assert(b.background().includes('background-size:contain'));
    await b.control('ftm-bg-mode').choose('theme');assert.equal(b.background(),'');
    await b.control('ftm-bg-mode').choose('image');assert(b.background().includes('blob:'));
    await b.control('ftm-bg-remove').listeners.click();
    assert.equal(b.background(),'');
    assert.equal(images.size,0);
    remembered.set('forge-theme-manager:v1:/prefix/',JSON.stringify(payload('Forge original')));
    const c=fixture();await pause();await pause();
    assert.equal(c.active(),'Active: Default');
    assert.equal(c.select().options.some(o=>o.value==='Forge original'),false);
    console.log('PASS: settings mount, remount, themes, stale response, color and image background, fit/dimming, image persistence/removal, old selection migration');
})().catch(err=>{console.error(err);process.exitCode=1;});
