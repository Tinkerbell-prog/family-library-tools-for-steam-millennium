# Changelog

## 1.0.1 (2026-12-14)

First version of the Millennium plugin, built on the shared core from
[family-library-tools-for-steam](https://github.com/tinkerbell-prog/family-library-tools-for-steam) v1.0.1.

- Family Library page inside the Steam window, opened from a **Family Library** button under the
  search box in your library, or from the plugin's panel in Millennium. In Big Picture mode it is
  a tab in the library that looks like Steam's own: game tiles, with filters on X, sorting on Y and
  options on the menu button.
- **Show in Family Library** in the game right-click menu, which opens the page searched to that game.
- Copy counts, copy filters, name search and owner checklist.
- Random picker with an optional max install size.
- Install sizes from each game's listed storage requirement, cached on your computer for 30 days,
  looked up most copies first. **Clear saved sizes** deletes the cache.
- CSV export, saved to your Downloads folder.
- Two optional background features in the plugin's settings (in Big Picture mode, also in
  the Family Library tab's options), both off by default: load the family
  library when Steam starts (kept in memory only), and look up install sizes ahead of time, most
  copies first, at a gentle pace.
- Reads your session from the Steam client automatically, with a paste fallback.
