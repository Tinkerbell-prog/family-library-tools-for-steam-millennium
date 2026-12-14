// Layout styles for the Family Library page. Controls are Steam's own components and keep
// Steam's look; this only places them and styles the game table, which Steam has no
// component for. Everything is scoped under .flt (or prefixed flt-) so nothing leaks into
// the rest of the Steam client.
export const STYLES = `
.flt-page { height:100%; min-height:0; display:flex; flex-direction:column; }
.flt { --bg:#1b2838; --bg-deep:#0e1621; --line:#2a475e; --row:#22384c; --text:#c7d5e0; --muted:#8f98a0;
  --accent:#1a9fff; --link:#66c0f4;
  background:var(--bg); color:var(--text);
  display:flex; flex-direction:column; height:100%; min-height:0; width:100%; min-width:0; overflow:hidden;
  box-sizing:border-box; }
.flt * { box-sizing:border-box; }
.flt .top { display:flex; align-items:center; gap:14px; padding:14px 24px; border-bottom:1px solid var(--line); }
.flt .logo { flex:none; }
.flt .titles { flex:1; min-width:0; }
.flt h1 { margin:0; font-size:20px; color:#fff; }
.flt h2 { margin:0 0 10px; color:#fff; font-size:18px; }
.flt .sub { color:var(--muted); margin-top:2px; }
.flt .body { flex:1; min-width:0; overflow:auto; padding:0 24px 20px; }
/* Steam's DialogButton takes its padding from Steam's dialog containers, which this page is not in. */
.flt button.btn { width:auto; flex:none; min-width:0; padding:6px 16px; line-height:20px; text-align:center; }
.flt .text-link { display:inline; color:var(--link); cursor:pointer; }
.flt .text-link:hover { text-decoration:underline; }
.flt .note { margin-left:8px; color:var(--muted); font-size:12px; }
.flt .spinner { width:18px; height:18px; flex:none; vertical-align:middle; margin-right:8px; }
.flt .spinner.big { display:block; width:40px; height:40px; margin:0 auto 16px; }
.flt .chips { display:flex; flex-wrap:wrap; gap:10px; margin:18px 0 4px; }
.flt button.chip { min-width:110px; padding:10px 18px; }
.flt .chip b { display:block; font-size:22px; }
.flt .controls { display:flex; flex-wrap:wrap; gap:10px; align-items:center; padding:14px 0; border-bottom:1px solid var(--line); }
.flt .field { display:inline-block; }
.flt .field.num { width:72px; }
/* Steam's TextField wrapper has its own minimum width; let the small number fields shrink to fit. */
.flt .field.num * { min-width:0; max-width:100%; }
.flt .field.num input { width:100%; }
.flt .field.mode { min-width:130px; }
.flt .field.search { width:240px; }
.flt .field.grow { flex:1; }
.flt .count { margin-left:auto; }
/* Fixed layout keeps the table inside the window; long names and owner lists wrap. */
.flt table { width:100%; table-layout:fixed; border-collapse:collapse; margin-top:6px; }
.flt th { position:sticky; top:0; z-index:2; background:var(--bg); text-align:left; padding:10px 8px;
  border-bottom:1px solid var(--line); user-select:none; }
.flt .th-link { color:#fff; font-weight:700; }
.flt .th-link:hover, .flt .th-link.filtered { color:var(--link); text-decoration:none; }
.flt .menu-link::after { content:" \\25BE"; color:var(--muted); }
.flt td { padding:6px 8px; border-bottom:1px solid var(--row); vertical-align:middle; }
.flt tr:hover td { background:var(--row); }
.flt .num { width:90px; }
.flt .game { display:flex; align-items:center; gap:12px; }
.flt .game img { width:120px; height:45px; object-fit:cover; border-radius:3px; background:var(--bg-deep); flex:none; }
.flt .img-missing { visibility:hidden; }
.flt .game-name { min-width:0; overflow-wrap:anywhere; }
.flt .pill { display:inline-block; min-width:28px; text-align:center; border-radius:12px; padding:2px 9px; font-weight:700; }
.flt .c1 { background:var(--line); }
.flt .c2 { background:#4c6b22; color:#fff; }
.flt .c3 { background:var(--accent); color:#fff; }
.flt .owners { color:var(--muted); overflow-wrap:anywhere; }
.flt .status { padding:60px 20px; text-align:center; color:var(--muted); font-size:15px; }
.flt .status-actions { display:flex; justify-content:center; gap:12px; margin-top:16px; }
.flt .status .tip { margin:24px auto 0; max-width:520px; font-size:13px; }
.flt .err { color:#ff8b8b; }
.flt .panel { max-width:700px; margin:40px auto; background:var(--bg-deep); border:1px solid var(--line); border-radius:8px;
  padding:24px; line-height:1.55; }
.flt .panel .row { display:flex; gap:10px; align-items:center; margin-bottom:8px; }
.flt .muted { color:var(--muted); }
.flt .footer { display:flex; flex-wrap:wrap; gap:6px 24px; padding:10px 24px; border-top:1px solid var(--line);
  background:var(--bg-deep); color:var(--muted); font-size:12px; }
.flt .picker { display:flex; flex-wrap:wrap; gap:10px 14px; align-items:center; padding:14px 0 4px; }
.flt .check { display:inline-flex; align-items:center; gap:8px; }
.flt .spacer { flex:1; }
.flt .progress { display:inline-flex; align-items:center; }
.flt .hint { margin:4px 0 10px; font-size:12px; }
.flt .pick-result { display:flex; gap:18px; align-items:center; background:var(--bg-deep); border:1px solid var(--accent);
  border-radius:10px; padding:16px; margin:6px 0 14px; }
.flt .pick-result img { width:230px; height:107px; object-fit:cover; border-radius:6px; flex:none; background:var(--line); }
.flt .pick-result h3 { margin:0 0 6px; font-size:20px; }
.flt .pick-title { color:#fff; font-weight:700; }
.flt .pick-result .meta { color:var(--muted); margin-bottom:10px; }
.flt .pick-result .btns { display:flex; gap:8px; flex-wrap:wrap; }
.flt .pick-result.msg { border-color:var(--line); color:var(--muted); }
.flt .size { width:90px; }
.flt td.size { color:var(--muted); white-space:nowrap; }
.flt .owners-th { width:30%; }
.flt .menu-link.open::after { content:" \\25B4"; }
.flt .owners-anchor { position:relative; }
/* The owner checklist drops down from its column header and stays open while switches change. */
.flt .owners-pop { position:absolute; right:0; top:calc(100% + 8px); z-index:10; width:max-content; min-width:240px;
  background:var(--bg-deep); border:1px solid var(--line); border-radius:8px; padding:12px 14px;
  box-shadow:0 10px 30px rgba(0,0,0,.5); font-weight:400; }
.flt .owners-title { color:var(--muted); font-size:12px; margin-bottom:8px; }
.flt .owners-actions { display:flex; gap:8px; margin-bottom:12px; }
.flt .owners-grid { display:grid; grid-template-columns:auto max-content max-content; gap:10px 12px;
  align-items:center; justify-content:start; }
.flt .owners-grid .owner { display:contents; }
.flt .owners-grid .owner > span { white-space:nowrap; }
.flt .owners-grid .owner .muted { font-size:12px; text-align:right; padding-left:12px; }
`;

// Styles for the panel in Millennium's plugin menu, which renders outside the page above.
// Setting rows keep the switch at the right end of the name. Steam's DialogButton takes its
// padding from Steam's dialog containers, which this panel is not in; the class is repeated
// so it outranks Steam's own button rule.
export const PANEL_STYLES = `
.flt-setting-row { display:flex; align-items:center; gap:16px; }
.flt-setting-row > :last-child { margin-left:auto; flex:none; }
button.flt-open-btn.flt-open-btn { width:auto; min-width:0; max-width:100%; padding:6px 16px; line-height:20px; }
`;
