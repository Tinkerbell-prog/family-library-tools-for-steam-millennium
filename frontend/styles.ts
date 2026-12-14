// Styles for the Family Library page, modeled on the Steam store's search page. Controls are
// Steam's own components, lightly restyled to match the store; the result rows and sidebar
// blocks are layout only. Everything is scoped under .flt (or prefixed flt-) so nothing leaks into
// the rest of the Steam client.
export const STYLES = `
.flt-page { height:100%; min-height:0; display:flex; flex-direction:column; }
.flt { --bg:#1b2838; --block:rgba(0,0,0,.2); --line:#2a475e; --text:#c6d4df; --muted:#8f98a0;
  --dim:#56707f; --link:#67c1f5; --field:#16293b; --field-line:#2c4d6a; --hi:#3d8bc9;
  background:var(--bg); color:var(--text);
  font-family:"Motiva Sans", Arial, Helvetica, sans-serif; font-size:13px; font-weight:400; line-height:1.4;
  display:flex; flex-direction:column; height:100%; min-height:0; width:100%; min-width:0; overflow:hidden;
  box-sizing:border-box; }
.flt * { box-sizing:border-box; }
.flt b, .flt strong { font-weight:500; }
/* Header band like the store's "All Products": lined up with the results, on a blue band that
   fades out at both ends. */
.flt .top { padding:12px 24px 0; }
/* Big Picture's header bar floats over the top of the page. */
.flt.gamepad .top { padding-top:calc(var(--basicui-header-height, 64px) + 12px); }
.flt .top-inner { display:flex; align-items:center; gap:14px; max-width:1240px; margin:0 auto; padding:16px 0;
  background:linear-gradient(90deg, rgba(35,63,92,0) 0%, #233f5c 25%, #233f5c 75%, rgba(35,63,92,0) 100%); }
.flt .logo { flex:none; }
.flt .titles { flex:1; min-width:0; }
.flt h1 { margin:0; font-size:20px; font-weight:300; color:var(--text); letter-spacing:.2px; }
.flt h2 { margin:0 0 10px; color:#fff; font-size:16px; font-weight:400; }
.flt .sub { color:var(--muted); font-size:12px; }
.flt .body { flex:1; min-width:0; overflow:auto; padding:14px 24px 20px; }
.flt .muted { color:var(--muted); }
.flt .spacer { flex:1; }

/* Steam's DialogButton, restyled like the store's buttons. Classes are repeated to outrank
   Steam's own button rules; it also takes no padding outside Steam's dialog containers. */
.flt.flt button.btn.btn { width:auto; flex:none; min-width:0; margin:0; padding:5px 14px; line-height:18px;
  font-size:13px; font-weight:400; text-align:center; border:none; border-radius:2px; box-shadow:none; box-sizing:border-box;
  background:rgba(103,193,245,.2); color:var(--link); }
.flt.flt button.btn.btn:hover:not(:disabled), .flt.flt button.btn.btn.gpfocus {
  background:linear-gradient(-60deg, #417a9b 5%, #67c1f5 95%); color:#fff; }
.flt.flt button.btn.primary.primary { background:linear-gradient(90deg, #06bfff 0%, #2d73ff 100%); color:#fff; }
.flt.flt button.btn.primary.primary:hover:not(:disabled), .flt.flt button.btn.primary.primary.gpfocus {
  background:linear-gradient(90deg, #06bfff 30%, #2d73ff 100%); filter:brightness(1.1); }
.flt.flt button.btn.btn:disabled { opacity:.5; cursor:default; }
.flt.flt button.btn.wide { display:block; width:auto; align-self:stretch; }

/* Steam's TextField and Dropdown, given the store's blue input look. */
.flt .field { display:inline-block; }
.flt.flt .field input { height:30px; padding:0 8px; font-size:13px; color:#fff; background:var(--field);
  border:1px solid var(--field-line); border-radius:3px; box-shadow:inset 1px 1px 2px rgba(0,0,0,.4); }
.flt.flt .field input:focus { border-color:var(--link); outline:none; }
.flt.flt .field input:disabled { opacity:.5; }
.flt .field input::placeholder { color:#55728d; font-style:italic; }
.flt.flt .field.dd > * { height:26px; min-height:0; padding:0 8px; display:flex; align-items:center; overflow:hidden;
  font-size:13px; color:var(--link); background:rgba(103,193,245,.2); border:none; border-radius:2px; box-shadow:none; }
.flt.flt .field.dd > * * { min-height:0; padding-top:0; padding-bottom:0; line-height:26px; }
/* Small number fields use the store's darker bevelled input, like its "search for more tags" box. */
.flt.flt .field.num input { height:26px; color:#c6d4df; background:#16202d; border:1px solid #0e141b; border-radius:3px;
  box-shadow:1px 1px 0 #45556c; }
.flt .field.num { width:64px; }
/* Steam's TextField wrapper has its own minimum width; let the small number fields shrink to fit. */
.flt .field.num * { min-width:0; max-width:100%; }
.flt .field.num input { width:100%; }
.flt .field.mode { width:100px; }
.flt .field.sort { width:150px; }
.flt .field.search { flex:1; max-width:340px; }
.flt .field.grow { flex:1; }

.flt .text-link { display:inline; color:var(--link); cursor:pointer; }
.flt .text-link:hover { text-decoration:underline; }
.flt .note { margin-left:8px; color:var(--muted); font-size:12px; }
.flt .spinner { width:16px; height:16px; flex:none; vertical-align:middle; margin-right:8px; }
.flt .spinner.big { display:block; width:40px; height:40px; margin:0 auto 16px; }

/* Store search page layout: results on the left, filter blocks on the right. */
.flt .layout { display:grid; grid-template-columns:minmax(0,1fr) 300px; gap:12px; max-width:1240px; margin:0 auto; align-items:start; }
@media (max-width: 860px) { .flt .layout { grid-template-columns:minmax(0,1fr); } }
.flt .main { min-width:0; }
.flt .searchbar { display:flex; align-items:center; gap:10px; padding:6px; background:var(--block); }
.flt .resultsbar { display:flex; align-items:center; gap:10px; padding:6px 10px; margin:2px 0 6px; background:var(--block);
  color:#fff; font-size:12px; }
.flt .results { display:flex; flex-direction:column; gap:5px; }
.flt .result { display:flex; align-items:center; gap:12px; min-height:69px; padding-right:12px; background:var(--block);
  cursor:pointer; }
.flt .result:hover, .flt .result.gpfocus { background:linear-gradient(90deg, rgba(103,193,245,.18), rgba(103,193,245,.06)); }
.flt .result img { width:184px; height:69px; object-fit:cover; flex:none; background:rgba(0,0,0,.3); }
.flt .img-missing { visibility:hidden; }
.flt .r-main { flex:1; min-width:0; }
.flt .r-name { font-size:15px; color:var(--text); overflow-wrap:anywhere; }
.flt .result:hover .r-name { color:#fff; }
.flt .r-owners { margin-top:3px; font-size:12px; color:var(--dim); overflow-wrap:anywhere; }
.flt .r-size { flex:none; width:70px; text-align:right; font-size:12px; color:var(--dim); white-space:nowrap; }
/* Copies sit where the store puts the price: plain text, right aligned. */
.flt .r-copies { flex:none; width:90px; text-align:right; font-size:14px; color:var(--muted); white-space:nowrap; }
.flt .r-copies b { color:var(--text); font-weight:400; }

.flt .side { display:flex; flex-direction:column; gap:12px; min-width:0; }
/* Sidebar blocks match the store's: a solid header bar over an outlined body, folding up when
   the header is clicked. Checkbox rows sit flush against each other. */
.flt .side-head { padding:5px 8px; background:#323e4c; color:var(--text); font-size:13px; cursor:pointer; }
.flt .side-head:hover, .flt .side-head.gpfocus { color:#fff; }
.flt .side-body { display:flex; flex-direction:column; gap:8px; padding:6px; border:1px solid #2f3b4a; border-top:none; }
.flt .side-body > .cb + .cb { margin-top:-8px; }
/* Steam's checkbox, restyled like the store's: a grey outlined square that turns white with a
   blue tick, on a row that lights up blue. Steam's own spacing is removed so rows stay compact. */
.flt .cb { padding:7px 8px; color:var(--text); cursor:pointer; }
.flt .cb:hover { color:#fff; }
.flt .cb.on { background:linear-gradient(90deg, #65bdf0, #437ea0); color:#fff; }
.flt.flt .cb * { margin:0; padding:0; min-height:0; border-bottom:none; }
.flt.flt .cb > * { display:flex; align-items:center; gap:10px; }
.flt.flt .cb [class*="DialogCheckbox"]:not([class*="Container"]), .flt.flt .cb *:has(> svg) {
  flex:none; width:14px; height:14px; padding:1px; border:1px solid #858c94; border-radius:2px; background:transparent;
  box-shadow:none; display:flex; align-items:center; justify-content:center; }
.flt.flt .cb.on [class*="DialogCheckbox"]:not([class*="Container"]), .flt.flt .cb.on *:has(> svg) {
  background:#fff; border-color:#fff; }
.flt.flt .cb svg { width:100%; height:100%; color:#3d8bc9; }
.flt.flt .cb:not(.on) svg { visibility:hidden; }
.flt .cb-label { display:inline-flex; align-items:baseline; gap:8px; }
.flt .cb .count { color:var(--dim); font-size:12px; }
.flt .cb.on .count { color:#d8ecfb; }
.flt .size-row, .flt .custom-row { display:flex; align-items:center; gap:8px; }
.flt .size-row { padding-left:4px; }
.flt .custom { display:flex; flex-direction:column; gap:6px; margin-top:4px; padding-top:8px; border-top:1px solid var(--line); }
.flt .side-link { font-size:12px; margin-top:2px; }
.flt .hint { margin:2px 0 0; font-size:12px; color:var(--muted); }
.flt .progress { display:flex; align-items:center; font-size:12px; }
.flt .pick-result { display:flex; flex-direction:column; gap:6px; margin-top:4px; padding-top:10px; border-top:1px solid var(--line); }
.flt .pick-result img { width:100%; aspect-ratio:460/215; object-fit:cover; background:rgba(0,0,0,.3); }
.flt .pick-title { color:#fff; font-size:15px; }
.flt .pick-result .meta { color:var(--muted); font-size:12px; }
.flt .pick-result.msg { flex-direction:row; align-items:center; color:var(--muted); font-size:12px; }

.flt .status { padding:60px 20px; text-align:center; color:var(--muted); font-size:14px; }
.flt .status-actions { display:flex; justify-content:center; gap:12px; margin-top:16px; }
.flt .status .tip { margin:24px auto 0; max-width:520px; font-size:12px; }
.flt .err { color:#ff8b8b; }
.flt .panel { max-width:700px; margin:40px auto; background:var(--block); padding:24px; line-height:1.55; }
.flt .panel .row { display:flex; gap:10px; align-items:center; margin-bottom:8px; }
.flt .footer { display:flex; flex-wrap:wrap; gap:6px 24px; padding:10px 24px; border-top:1px solid var(--line);
  background:rgba(0,0,0,.3); color:var(--muted); font-size:12px; }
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

// Styles for this page's dropdown menus, which Steam draws outside the page (see markMenu in
// FamilyLibrary.tsx). Modeled on the store's dropdowns: on the desktop a compact blue list with a
// lighter hover; in Big Picture Steam's controller-sized rows in the store's darker blue, without the Cancel row. Only
// menus marked data-flt-* match, and !important is needed to outrank Steam's menu styles.
export const MENU_STYLES = `
[data-flt-menu] { background:transparent !important; box-shadow:none !important; }
[data-flt-root="desktop"], [data-flt-root="desktop"] [data-flt-menu] { border:none !important; border-radius:0 !important;
  padding:0 !important; margin:0 !important; }
[data-flt-root="desktop"] { background:#417a9b !important; box-shadow:0 0 12px #000 !important; padding:2px 0 !important; }
[data-flt-root="desktop"] [data-flt-mi] { background:transparent !important; color:#dcdedf !important; padding:3px 10px !important;
  margin:0 !important; min-height:0 !important; border:none !important; border-radius:0 !important;
  font-family:"Motiva Sans", Arial, Helvetica, sans-serif !important; font-size:13px !important; font-weight:400 !important;
  line-height:16px !important; }
[data-flt-root="desktop"] [data-flt-mi] * { color:inherit !important; font:inherit !important; }
[data-flt-root="desktop"] [data-flt-mi]:is(:hover, :focus, .gpfocus) { background:#67c1f5 !important; color:#fff !important; }
[data-flt-hide] { display:none !important; }
[data-flt-list="gamepad"] { background:#2a475e !important; border:1px solid #000 !important; border-radius:0 !important;
  padding:0 !important; margin:0 !important; }
[data-flt-list="gamepad"]::before, [data-flt-list="gamepad"]::after { display:none !important; }
[data-flt-list="gamepad"] > [data-flt-mi] { margin:0 !important; }
[data-flt-list="gamepad"] [data-flt-mi], [data-flt-list="gamepad"] [data-flt-mi] * { background:transparent !important;
  color:#fff !important; border-radius:0 !important; }
[data-flt-list="gamepad"] [data-flt-mi]::before, [data-flt-list="gamepad"] [data-flt-mi]::after { background:transparent !important; }
[data-flt-list="gamepad"] [data-flt-mi]:is(:hover, :focus, :focus-within, .gpfocus) { background:#44627a !important; }
`;
