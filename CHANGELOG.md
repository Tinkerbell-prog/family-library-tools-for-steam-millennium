# Changelog

## Unreleased

First version of the Millennium plugin, built on the shared core from
[family-library-tools-for-steam](https://github.com/tinkerbell-prog/family-library-tools-for-steam) v1.0.0.

- Family Library page inside the Steam window, opened from the plugin's panel in Millennium.
- **Show in Family Library** in the game right-click menu, which opens the page searched to that game.
- Copy counts, copy filters, name search and owner checklist.
- Random picker with an optional max install size.
- Install sizes from each game's listed storage requirement, cached on your computer for 30 days,
  looked up most copies first. **Clear saved sizes** deletes the cache.
- CSV export, saved to your Downloads folder.
- Two optional background features in the plugin's settings, both off by default: load the family
  library when Steam starts (kept in memory only), and look up install sizes ahead of time, most
  copies first, at a gentle pace.
- Reads your session from the Steam client automatically, with a paste fallback.
