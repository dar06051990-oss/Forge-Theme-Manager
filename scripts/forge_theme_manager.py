"""Forge Theme Manager v1.1.0 — live appearance only."""
from pathlib import Path
from threading import RLock

import gradio as gr
from modules import script_callbacks, shared, shared_gradio_themes
from modules.paths_internal import script_path

ROOT = Path(__file__).resolve().parents[1]
IRON = 'Iron Man HUD'
AVENGERS = {
    'Captain America — Shield': 'captain-america.css',
    'Thor — Thunder': 'thor.css',
    'Hulk — Gamma': 'hulk.css',
    'Black Widow — Covert': 'black-widow.css',
    'Hawkeye — Archer': 'hawkeye.css',
    'Scarlet Witch — Chaos': 'scarlet-witch.css',
    'Vision — Synthezoid': 'vision.css',
    'Black Panther — Vibranium': 'black-panther.css',
    'Spider-Man — Web': 'spider-man.css',
    'Doctor Strange — Mystic': 'doctor-strange.css',
    'Captain Marvel — Cosmic': 'captain-marvel.css',
    'Ant-Man — Quantum': 'ant-man.css',
    'Wasp — Wings': 'wasp.css',
    'Falcon — Flight': 'falcon.css',
    'War Machine — Armor': 'war-machine.css',
    'Quicksilver — Speed': 'quicksilver.css',
}
SCI_FI = {
    'Cyberpunk — Neon District': 'cyberpunk.css',
    'TRON — Grid': 'tron.css',
    'Matrix — Digital Rain': 'matrix.css',
    'Alien — Bio-Tech': 'alien.css',
    'DOOM — Hellforge': 'doom.css',
    'Fallout — Retro Terminal': 'fallout.css',
    'Samurai — Red Moon': 'samurai.css',
    'Portal — Dual Gates': 'portal.css',
}
LOCAL_CLASSES = {'Default': 'Default', 'gradio/base': 'Base', 'gradio/glass': 'Glass',
                 'gradio/monochrome': 'Monochrome', 'gradio/soft': 'Soft'}
FONT_ARGS = dict(font=['Source Sans Pro', 'ui-sans-serif', 'system-ui', 'sans-serif'],
                 font_mono=['IBM Plex Mono', 'ui-monospace', 'Consolas', 'monospace'])
MAX_CSS = 400_000
_cache = {}
_lock = RLock()


def choices():
    # Use the actual Forge list rather than inventing approximations.
    return list(dict.fromkeys(['Default', *shared_gradio_themes.gradio_hf_hub_themes, IRON, *AVENGERS, *SCI_FI]))


def packet(theme, css='', fonts=(), request='', error=''):
    return dict(theme=theme, css=css, fonts=list(fonts), request=request, error=error)


def theme_packet(name, request=''):
    if name not in choices():
        raise ValueError('Unknown theme')
    with _lock:
        if name in _cache:
            return dict(_cache[name], request=request)
        if name == IRON:
            result = packet(name, (ROOT / 'themes' / 'iron-man-hud.css').read_text(encoding='utf-8'))
        elif name in AVENGERS or name in SCI_FI:
            common = (ROOT / 'themes' / 'avengers-base.css').read_text(encoding='utf-8')
            palette = (ROOT / 'themes' / (AVENGERS if name in AVENGERS else SCI_FI)[name]).read_text(encoding='utf-8')
            result = packet(name, common + '\n' + palette)
        else:
            if name in LOCAL_CLASSES:
                cls = getattr(gr.themes, LOCAL_CLASSES[name])
                theme = cls(**FONT_ARGS) if name == 'Default' else cls()
            else:
                # Reuse Forge's existing on-disk cache without altering Forge settings.
                path = Path(script_path) / 'tmp' / 'gradio_themes' / (name.replace('/', '_') + '.json')
                theme = None
                if path.is_file():
                    try:
                        theme = gr.themes.ThemeClass.load(str(path))
                    except Exception:
                        pass
                if theme is None:
                    theme = gr.themes.ThemeClass.from_hub(name)
                    try:
                        path.parent.mkdir(parents=True, exist_ok=True)
                        # Unique temp file, avoid incomplete cache on interruption.
                        from tempfile import NamedTemporaryFile
                        with NamedTemporaryFile(dir=path.parent, suffix='.json', delete=False) as tmp:
                            temp = Path(tmp.name)
                        try:
                            theme.dump(str(temp))
                            temp.replace(path)
                        finally:
                            temp.unlink(missing_ok=True)
                    except OSError:
                        pass  # session cache still works
            # Match the native theme initialization for viewer opacity settings.
            for k, fallback in [('sd_webui_modal_lightbox_toolbar_opacity', 0.9),
                                ('sd_webui_modal_lightbox_icon_opacity', 1.0)]:
                setattr(theme, k, getattr(shared.opts, k, fallback))
            css = theme._get_theme_css()
            if not isinstance(css, str) or not css or len(css) > MAX_CSS:
                raise ValueError('Invalid Gradio theme CSS')
            # Gradio emits :root and .dark variable rules. Restore the three
            # Forge layout overrides from its original style.css after these.
            css += '\n:root, .dark { --checkbox-label-gap: 0.25em 0.1em; --section-header-text-size: 12pt; --block-background-fill: transparent; }\n'
            fonts = [s for s in getattr(theme, '_stylesheets', [])
                     if isinstance(s, str) and s.startswith('https://')]
            result = packet(name, css, fonts)
        _cache[name] = result
        return dict(result, request=request)


def catalog():
    names = choices()
    configured = getattr(shared.opts, 'gradio_theme', 'Default')
    return {'themes': names, 'default': configured if configured in names else 'Default',
            'avengers': [IRON, *AVENGERS], 'scifi': list(SCI_FI)}


def request_theme(theme: str, request: str = ''):
    try:
        if len(request) > 100:
            raise ValueError('Invalid request')
        return theme_packet(theme, request)
    except Exception as exc:
        print(f'[Forge Theme Manager] Theme load failed: {exc}')
        return packet(theme, request=request[:100],
                      error='Unable to load theme. Check Forge console / network and try again.')


def on_app_started(_demo, app):
    # Ordinary read-only JSON endpoints.
    app.add_api_route('/forge-theme-manager/catalog', catalog, methods=['GET'],
                      include_in_schema=False)
    app.add_api_route('/forge-theme-manager/theme', request_theme, methods=['GET'],
                      include_in_schema=False)


def on_ui_settings():
    # Mount next to Forge's original theme option, in Settings > User Interface.
    # OptionHTML is the native, non-saving extension slot used by Forge Neo.
    from modules.options import OptionHTML
    key = 'forge_theme_manager_ui'
    if key in shared.opts.data_labels:
        return
    info = OptionHTML('<div id="ftm-settings-anchor"></div>')
    native = shared.opts.data_labels.get('gradio_theme')
    info.section = native.section if native and native.section and native.section[0] else ('ui', 'User Interface')
    info.category_id = getattr(native, 'category_id', 'ui')
    shared.opts.add_option(key, info)
    # Options.reorder uses stable sorting, so keep our block by the original
    # theme selection instead of at the bottom of the User Interface page.
    if native is not None:
        labels = shared.opts.data_labels
        reordered = {}
        for name, item in labels.items():
            if name == key:
                continue
            reordered[name] = item
            if name == 'gradio_theme':
                reordered[key] = info
        shared.opts.data_labels = reordered


if hasattr(script_callbacks, 'on_ui_settings'):
    script_callbacks.on_ui_settings(on_ui_settings)
script_callbacks.on_app_started(on_app_started)
