"""FastAPI route and theme-loader smoke test; use real Gradio when installed."""
import importlib.util
import sys
import tempfile
import types
from pathlib import Path
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

try:
    import gradio as gr
except ImportError:
    class FakeTheme:
        def __init__(self, **kwargs):
            self._stylesheets = []
        def _get_theme_css(self):
            return ':root { --body-background-fill: white; }'
        def dump(self, path):
            Path(path).write_text('{}')
        @classmethod
        def load(cls, path):
            return cls()
        @classmethod
        def from_hub(cls, name):
            return cls()
    gr = types.ModuleType('gradio')
    gr.themes = types.SimpleNamespace(**{name: FakeTheme for name in
        ('ThemeClass', 'Default', 'Base', 'Glass', 'Monochrome', 'Soft')})
    gr.__version__ = 'mock'
    sys.modules['gradio'] = gr

ROOT = Path(__file__).resolve().parents[1]

def main():
    with tempfile.TemporaryDirectory() as tmp:
        callbacks = []
        settings_callbacks = []
        modules = types.ModuleType('modules')
        modules.__path__ = []
        modules.script_callbacks = types.SimpleNamespace(on_app_started=callbacks.append, on_ui_settings=settings_callbacks.append)
        native = types.SimpleNamespace(section=('ui', 'User Interface'), category_id='ui')
        opts = types.SimpleNamespace(gradio_theme='gradio/glass', data_labels={'gradio_theme': native, 'other': object()})
        opts.add_option = lambda key, info: opts.data_labels.__setitem__(key, info)
        modules.shared = types.SimpleNamespace(opts=opts)
        options = types.ModuleType('modules.options')
        class OptionHTML:
            def __init__(self, value):
                self.default = value
                self.do_not_save = True
        options.OptionHTML = OptionHTML
        sys.modules['modules.options'] = options
        modules.shared_gradio_themes = types.SimpleNamespace(gradio_hf_hub_themes=[
            'Default', 'gradio/base', 'gradio/glass', 'gradio/monochrome', 'gradio/soft', 'gradio/seafoam'])
        paths = types.ModuleType('modules.paths_internal')
        paths.data_path = paths.script_path = tmp
        sys.modules['modules'] = modules
        sys.modules['modules.paths_internal'] = paths
        spec = importlib.util.spec_from_file_location('ftm', ROOT/'scripts/forge_theme_manager.py')
        ftm = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(ftm)
        assert len(callbacks) == len(settings_callbacks) == 1
        settings_callbacks[0]()
        settings_callbacks[0]()
        assert list(opts.data_labels) == ['gradio_theme', 'forge_theme_manager_ui', 'other']
        info=opts.data_labels['forge_theme_manager_ui']
        assert info.section == native.section and info.category_id == 'ui' and info.do_not_save
        assert 'ftm-settings-anchor' in info.default
        app = FastAPI()
        callbacks[0](None, app)
        client = TestClient(app)
        url = '/forge-theme-manager/'
        data = client.get(url+'catalog').json()
        assert data['themes'].count('Default') == 1
        assert 'Forge original' not in data['themes']
        assert data['default'] == 'gradio/glass'
        assert data['avengers'] == [ftm.IRON, *ftm.AVENGERS]
        assert len(data['avengers']) == 17
        assert data['themes'][-17:] == data['avengers']
        assert len(data['themes']) == len(set(data['themes']))
        base = (ROOT / 'themes/avengers-base.css').read_text(encoding='utf-8')
        palettes, motifs = set(), set()
        import re
        for name,filename in ftm.AVENGERS.items():
            p = client.get(url+'theme',params={'theme':name,'request':'avengers'}).json()
            assert p['theme']==name and p['request']=='avengers' and not p['error']
            assert p['fonts']==[] and p['css'].startswith(base)
            css=(ROOT/'themes'/filename).read_text(encoding='utf-8')
            assert p['css'].endswith(css)
            assert 'body::before' in p['css'] and '--av-wallpaper:' in css and '--av-generate:' in css
            assert css.count('{')==css.count('}') and css.count('(')==css.count(')')
            palette=re.search(r'--av-bg: (#[0-9a-f]{6});',css).group(1)
            motif=re.search(r'--av-motif: (.+);',css).group(1)
            palettes.add(palette);motifs.add(motif)
        assert len(palettes)==len(motifs)==len(ftm.AVENGERS)
        assert '62e5ff' in client.get(url+'theme', params={'theme':ftm.IRON}).json()['css']
        for name in ftm.LOCAL_CLASSES:
            p = client.get(url+'theme', params={'theme':name}).json()
            assert '--body-background-fill' in p['css']
        with patch.object(gr.themes.ThemeClass, 'from_hub', return_value=gr.themes.Soft()) as remote:
            p = client.get(url+'theme', params={'theme':'gradio/seafoam','request':'req-1'}).json()
            assert p['request'] == 'req-1'
            assert (Path(tmp)/'tmp/gradio_themes/gradio_seafoam.json').is_file()
            assert remote.call_count == 1
            assert client.get(url+'theme', params={'theme':'gradio/seafoam','request':'req-2'}).json()['request'] == 'req-2'
            assert remote.call_count == 1
        assert client.get(url+'theme', params={'theme':'../bad'}).json()['error']
        print('PASS: FastAPI endpoints, native list without duplicate, theme generation, HUD, caching, validation. Gradio:', gr.__version__)

if __name__ == '__main__':
    main()
