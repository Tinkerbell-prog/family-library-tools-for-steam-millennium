# Family Library Tools for Steam (Millennium plugin)

An unofficial [Millennium](https://steambrew.app) plugin that helps your Steam Family find a game
everyone can play together, right inside the Steam desktop client.

In a Steam Family, each copy of a game can only be played by one person at a time. So when the
family, or a group of friends, wants to jump into something together, the real question is which
games you own enough copies of.

- **See how many copies you have.** Every game in your family library shows how many members own
  it, so the ones with enough copies for your group stand out.
- **Narrow it down.** Show only games with enough copies for everyone playing, search by name,
  stick to games owned by certain family members, or find the ones you've never played. In Big
  Picture, Steam Deck compatibility, play state and players follow Steam's own library filters,
  so they stay the same on every library tab.
- **Find something to play together.** Filter to multiplayer or co-op games, or to games where one
  copy is enough (split screen or Remote Play Together).
- **See what's new.** Recently added games are tagged, and the page tells you which games joined
  since your last visit. Optionally, a count of new games shows on the Family Library button
  without opening the page.
- **Copy counts in the Steam store.** When Steam says a family member already owns a game, the
  plugin adds how many copies your family has and who owns them, so you know before buying
  another one. Games that can't be borrowed say why. In Big Picture's Store, where Steam shows no
  family marker, a bar under each purchase option that includes family games says the same.
- **Let it pick for you.** Can't decide? The random picker chooses a game from your list. Turn on
  the install size limit to keep it to quick downloads, so nobody is stuck waiting before the
  fun starts.
- **Sort by size or export.** Sort the list by install size, or save it as a CSV file to your
  Downloads folder.

![The Family Library page in the Steam client, showing games with their copy counts, owners and install sizes, next to the copy and owner filters](assets/family-library.png)

![The Family Library tab in Big Picture mode, showing family games as tiles with their copy counts, and controller hints for filtering, sorting and options](assets/big-picture-library.png)

![A Steam store page in the client, where the family banner shows how many copies the family has and who owns them](assets/store.png)

![A Steam store page in Big Picture, where a bar under each purchase option shows how many copies the family has and who owns them](assets/big-picture-store.png)

The same tools are available as a [browser extension](https://github.com/tinkerbell-prog/family-library-tools-for-steam)
for Chrome, Brave, Edge and Firefox. Both are built on the same shared code.

Family Library Tools is not affiliated with or endorsed by Valve or Steam.

## Install

1. Install [Millennium](https://steambrew.app) for the Steam client.
2. Install **Family Library Tools** from the Millennium plugin list, then enable it in Millennium's settings.
3. In your Steam library, click **Family Library** under the search box. In Big Picture mode it's
   a tab in the library, with filters on X, sorting on Y and the random picker and other options
   on the menu button. Or right-click any game and choose **Show in Family Library** to open the
   page searched to that game. You can also open
   the page from the Millennium plugin menu: choose **Family Library Tools**, then
   **Open Family Library**.

   ![The Family Library button under the search box in the Steam library sidebar](assets/library-button.png)

## Support

The plugin is free with every feature included. If it saved your family a duplicate purchase,
you can support it on the [support page](https://tinkerbell-prog.github.io/family-library-tools-for-steam/).

## Privacy

No servers, no analytics, no ads and no remote code. The plugin talks only to Steam, and your
login never leaves Steam's own domains.

- **Your session:** the plugin reads your SteamID from the Steam client, and your access token from
  the `steamLoginSecure` cookie the client's built-in Store is signed in with. It is kept in memory
  only, never saved and never logged.
- **Where requests go:** `api.steampowered.com` (your family group, shared games and owners, and Steam Deck ratings),
  `store.steampowered.com` (install sizes and store categories, such as multiplayer) and `steamcommunity.com` (members' display names).
  The plugin's backend refuses any other address.
- **What is stored:** listed install sizes and store categories per app ID, in the Steam client's local storage, for up
  to 30 days. Sizes are public store data and nothing about your account is saved, but the list of
  games does reflect your family's library. **Clear saved sizes** on the Family Library page
  deletes them. Once you use the Steam Deck filter in Big Picture, each game's Deck rating is saved the same way
  for up to 7 days.
- **Settings:** the three background options, the time you last cleared saved sizes, and for "since
  your last visit" and the new games count two dates per family group (the newest date Steam gave
  a family game when you last looked, never a list of games) are saved in Millennium's own config file.
- **Store pages:** the plugin's store page script adds copy counts and owners to Steam's own family
  markers in the client's Store: the "A member of your Steam Family already owns this game" banner,
  and the "In Steam Family Library" tag on collections and bundles. In Big Picture's Store it adds
  a bar under each purchase option that includes family games instead. It reads only the page
  address, whether those markers are there, and which games a purchase box includes. To answer it, the
  plugin uses the family library it already loaded within the hour (at startup, for the Family
  Library page or for an earlier store page), or loads it again. The plugin keeps one copy of the
  library, in memory only, never written to disk.
- **What is written to disk:** only the CSV export, and only when you click **Export CSV**.
- **Background loading and the new games count:** off unless you turn them on (see below). When
  on, the plugin uses your Steam session shortly after Steam starts, without you opening the page. It still talks only to
  Steam, and the library it loads stays in memory until Steam closes.

## How it works and known limits

- The frontend runs inside the Steam client and does all the Steam logic. A small Lua backend makes
  the web requests (the client's web context blocks them otherwise) and saves the CSV file.
- The **Family Library** button in the library sidebar, the Big Picture library tab and the
  **Show in Family Library** menu item are added to Steam's own library, which relies on Steam's
  internal code. To find it, the plugin checks which page Steam's window shows and only looks
  while a library page is open. If a Steam update changes the library, that entry is skipped (the
  rest of Steam is untouched) and the page is still available from the Millennium plugin menu.
- The store copy counts rely on the markup of Steam's store pages. If Steam changes it, nothing is
  added and the page is left as it is. Steam doesn't list DLC in the family library, so DLC isn't counted.
  In Big Picture, a bundle that lists only some of its items counts the ones it lists.
- Steam's family library endpoints (`IFamilyGroupsService`) are undocumented, so Valve can change
  them without notice.
- Install sizes come from each game's listed storage requirement, because the family API has no
  size data. They are estimates, and some games list none. Steam allows roughly 200 lookups per
  5 minutes, so lookups are spaced 1.6 s apart and cached for 30 days. The multiplayer filter uses
  the same lookup, so it checks games as needed, most copies first, and shows a count while it does.
- Steam gives one date per game: when its newest copy joined the family library, so the page shows
  "Latest copy" rather than when the first copy did. Games that become borrowable without a
  purchase (a new member joins, for example) keep their old date and don't count as new.
- Games that can't be borrowed (free to play games, and games whose publisher doesn't allow
  sharing) are hidden by default and never counted as copies. **Narrow by availability** shows them.
- Three optional background features live in the plugin's panel in the Millennium plugin menu
  (choose **Family Library Tools**), and in Big Picture mode under **Settings** in the Family Library
  tab's options (menu button). All are off by default:
  - **Load my family library when Steam starts**, so the Family Library page opens instantly. The
    library is kept in memory only and cleared when Steam closes. **Refresh** on the page reloads it.
  - **Look up install sizes in the background.** Needs the library option. About a minute after
    Steam starts, missing sizes are looked up at about 10 a minute, most copies first, until every
    game is cached. It pauses while the page is loading sizes or picking a game.
  - **Count new family games.** As soon as Steam starts and every 6 hours after that, the plugin
    reads your family's game list and shows how many games joined since you last opened the
    page, on the **Family Library** button and the Big Picture tab. Opening the page clears it.
- If your login has expired, open the **Store** tab in Steam once so it refreshes, then try again.
- If the session can't be read automatically, the page lets you paste your `steamLoginSecure`
  cookie instead. The pasted value is kept in memory only and never stored.

## Build from source

Needs Node 20 or newer. LuaJIT is optional, for the backend tests.

```sh
npm install
npm test            # unit tests (frontend glue and Lua backend)
npm run typecheck
npm run build       # builds and installs into your local Millennium plugins folder
```

`npm run dev` rebuilds and reloads the plugin as you edit.

## Project layout

```
millennium.toml    Plugin manifest
frontend/          Plugin entry, game menu item, library button, Big Picture tab and Store glue (TypeScript, React)
frontend/steam-ui/ The Family Library page, its dialogs and settings. Reaches Millennium only through frontend/host.ts.
frontend/core/     Shared Steam logic, copied from the browser extension's repo. Do not edit here.
backend/           Lua: Steam-only HTTP requests and the CSV export
test/              Unit tests
assets/            README screenshots
```

`frontend/core/CORE_SOURCE.json` records which version and commit of the shared core this copy came from.

## Security

Please report vulnerabilities privately. See [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
