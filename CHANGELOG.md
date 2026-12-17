# Changelog

## 1.2.0 (2026-12-17)

Built on the shared core from family-library-tools-for-steam v1.2.0.

- **New** tag on games whose latest copy joined in the last 14 days, the latest copy's date on
  each game, and a **Recently added** sort.
- A line at the top says how many games joined the family library since your last visit, with
  **Show them** and **Dismiss**. Only one date per family is saved, never a list of games.
- **Copy counts in the Steam store:** Steam's "A member of your Steam Family already owns this
  game" banner gets how many copies your family has and who owns them, and the "In Steam Family
  Library" tag on collections and bundles gets the range of copies, with each game in a tooltip.
  In Big Picture's Store, a bar under each purchase option that includes family games shows the
  same counts.
- Optional **Count new family games** setting: the number of games that joined since you last
  opened the page shows on the **Family Library** button and the Big Picture tab. It checks as
  soon as Steam starts and every 6 hours after that.
- **Narrow by number of players:** Multiplayer, Co-op, and One copy is enough (split screen or
  Remote Play Together), from each game's store categories, checked as needed.
- **Narrow by availability:** free to play games and games that can't be shared are now hidden
  from the list, the counts, the picker and the size lookups, and can be shown dimmed with the reason.
- **Never played by you** and **Played by you** filters, and your playtime on each game.
- CSV export adds the date added, your playtime, and whether each game can be borrowed.
- In Big Picture mode, the filter dialog has the new Players, Availability and Play state blocks,
  and game tiles show the New tag, latest copy date, playtime and reason.
- The **Family Library** button and the Big Picture tab now look for Steam's library only while a
  library page is open, so a Steam update that moves the library can't slow Steam down.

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
