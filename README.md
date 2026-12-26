# Forge Theme Manager

Live theme and wallpaper customization for Stable Diffusion WebUI Forge, developed for **Forge Neo**. Switch themes directly in the existing settings page without Reload UI, restarting Forge, or editing its CSS files.

## Features

- Native Forge themes and 25 bundled custom themes: 17 Avengers-inspired designs and 8 Sci-Fi & Games designs.
- Live theme switching in **Settings → User Interface → Theme & background**.
- Independent background selection: original theme background, solid color, or your own image.
- Wallpaper scaling (fill, fit, stretch) and adjustable darkening.
- Theme and background preferences restored automatically in the same browser.
- No separate top-level tab, no extra Python dependencies, no changes to native `style.css`, `user.css` or model settings.
- All bundled custom themes work offline. Native community themes may require Hugging Face when first selected.

## Installation

### Install from URL

1. Open **Extensions → Install from URL** in Forge.
2. Enter this repository URL:
   ```
   https://github.com/dar06051990-oss/Forge-Theme-Manager
   ```
3. Click **Install** and restart Forge once.

### Manual installation

Download the ZIP from [Releases](https://github.com/dar06051990-oss/Forge-Theme-Manager/releases), extract the `Forge-Theme-Manager` folder into your Forge `extensions` directory, and restart Forge once. For updates, replace the previous extension files.

## Usage

Open **Settings → User Interface** and find **Theme & background**. The manager visually replaces the native theme selector while active; it does not overwrite your original Forge theme preference.

Select a theme or customize the background. Changes apply immediately; there is no need to click Apply settings or Reload UI.

For custom wallpapers, select a PNG, JPG, WEBP, GIF, BMP, or AVIF file up to 30 MB. Choose its scaling and darkening. Select **Theme background** to return to the selected theme's own background.

Settings are stored locally in the browser's localStorage, and custom wallpapers in IndexedDB. They survive Forge restarts at the same address. Different browsers have independent preferences. Your wallpaper is not uploaded to Forge or any third party.

## Included custom themes

| Theme | Style |
|---|---|
| Iron Man HUD | Red and gold armor, blue reactor |
| Captain America — Shield | Blue and red, shield rings |
| Thor — Thunder | Storm blue and lightning |
| Hulk — Gamma | Gamma green with purple accents |
| Black Widow — Covert | Black and crimson |
| Hawkeye — Archer | Violet and target rings |
| Scarlet Witch — Chaos | Crimson magical energy |
| Vision — Synthezoid | Emerald and a crystal motif |
| Black Panther — Vibranium | Dark graphite and violet |
| Spider-Man — Web | Red, blue and web patterns |
| Doctor Strange — Mystic | Amber portal rings |
| Captain Marvel — Cosmic | Crimson, navy and gold |
| Ant-Man — Quantum | Red and silver |
| Wasp — Wings | Gold and charcoal |
| Falcon — Flight | Steel blue and red |
| War Machine — Armor | Graphite metallic armor |
| Quicksilver — Speed | Silver-blue speed lines |

### Sci-Fi & Games
| Theme | Style |
|---|---|
| Cyberpunk — Neon District | Gold and cyan, diagonal neon stripes |
| TRON — Grid | Cyan on dark blue, geometric grid and luminous ring |
| Matrix — Digital Rain | Green phosphor, digital rain-inspired pattern |
| Alien — Bio-Tech | Olive-gray, organic ribbed texture |
| DOOM — Hellforge | Ember-orange, armored industrial geometry |
| Fallout — Retro Terminal | Olive green, retro CRT scanlines |
| Samurai — Red Moon | Ink and burgundy, red moon and diagonal strokes |
| Portal — Dual Gates | Steel blue, cyan and amber, twin energy rings |

The quicksettings area has no extra background, border or shadow. The lightbox toolbar is excluded from theme and custom wallpaper backgrounds, so it retains the native Forge appearance and opacity.

Each theme has a different palette, background pattern, Generate button styling and geometric corner decoration. The ornaments do not intercept clicks and are hidden on narrow screens. The collection is an unofficial fan-inspired CSS design; it does not include official character artwork, and is not affiliated with Marvel, game publishers, or any other rights holders. All patterns use original CSS geometry, with no official game or movie assets.

## Customize

The bundled themes are ordinary CSS files in `themes/`. Edit the individual palette files to change colors or effects. The Avengers and Sci-Fi & Games palettes share `themes/avengers-base.css`; the original Iron Man HUD has its own CSS.

The extension temporarily suspends a separately loaded `user.css` stylesheet in the browser to prevent conflicts with managed themes. Disable the extension and reload Forge to restore native styling. The original files remain untouched.

## Compatibility and testing

Designed for Forge Neo. The release includes the theme loading and settings registration smoke tests (with mock Forge/Gradio), JavaScript client-state regression tests, and an optional browser fixture. Compatibility with every Forge release or third-party extension is not guaranteed.

Run the included local checks (development only):
```bash
python tests/smoke_test.py
node tests/client_test.js
```

## License

MIT. See [LICENSE](LICENSE).
