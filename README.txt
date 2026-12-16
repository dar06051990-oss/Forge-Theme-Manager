Forge Theme Manager — v1.0.0

INSTALL
Extract Forge-Theme-Manager into Forge/extensions, replacing the contents
of the previous version. Restart Forge once after installing/updating.

USAGE
Settings > User Interface > Theme & background.
The manager replaces the regular Gradio Theme field visually; it does not
change Forge's original theme setting. No separate main tab, no top bar
selector, and no "Forge original" duplicate.

Theme: native Forge themes plus the local Avengers collection. Change
without Reload UI or Apply settings. The dropdown groups native and
Avengers themes separately.

AVENGERS COLLECTION (17 dark themes)
Iron Man HUD (unchanged)
Captain America — Shield
Thor — Thunder
Hulk — Gamma
Black Widow — Covert
Hawkeye — Archer
Scarlet Witch — Chaos
Vision — Synthezoid
Black Panther — Vibranium
Spider-Man — Web
Doctor Strange — Mystic
Captain Marvel — Cosmic
Ant-Man — Quantum
Wasp — Wings
Falcon — Flight
War Machine — Armor
Quicksilver — Speed

Each new theme has an original palette, wallpaper pattern, Generate button,
and geometric corner ornament. These are CSS designs inspired by the
characters and allies, not portraits or official artwork. The ornaments
are static, non-interactive, and hidden on narrow screens. All 17 themes
are bundled; no internet or image downloads needed. Each new palette is
editable in its separate file under themes/ (shared rules: avengers-base.css).

Background: Theme background (no override), Solid color, or Custom image.
Select a local PNG/JPG/WEBP/GIF/BMP/AVIF file (max 30 MB), choose its fit and
darkening. Remove image to delete the saved wallpaper. The background stays
independent of the selected theme.

The theme and background choices are saved in browser localStorage, and an
image is saved locally in IndexedDB. They survive restarting Forge and
reloading that browser at the same Forge address. Different browsers have
independent settings. Images are never sent to Forge or an external server.
Some browsers may limit local storage, particularly in private mode.

The original Forge style.css, user.css and config are not modified by the
manager. Separate user.css stylesheet is suspended in the browser during
managed themes to prevent conflicts; disabling the extension and reloading
Forge restores native styling. Native community themes load on demand
from cache or Hugging Face when required. No extra dependencies.

Validation: FastAPI endpoints and native settings registration (mock
Forge/Gradio), all 17 bundled theme packets, JavaScript syntax, simulated
client tests including group selection, wallpaper persistence/removal and
selector remount passed. The optional Chromium
fixture requires a working Playwright browser. Real Forge Neo compatibility testing still
required.
