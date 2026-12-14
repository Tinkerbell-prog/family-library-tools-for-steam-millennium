// Styles for the Family Library window. Everything is scoped under .flt so nothing leaks
// into the rest of the Steam client. Colors follow the browser extension, which follows Steam.
export const STYLES = `
.flt { --bg:#1b2838; --bg-deep:#0e1621; --line:#2a475e; --row:#22384c; --text:#c7d5e0; --muted:#8f98a0;
  --accent:#1a9fff; --link:#66c0f4;
  background:var(--bg); color:var(--text); font:14px "Motiva Sans","Segoe UI",Arial,sans-serif;
  display:flex; flex-direction:column; height:100%; min-height:0; width:100%; min-width:0; overflow:hidden;
  box-sizing:border-box; }
.flt * { box-sizing:border-box; }
.flt [hidden] { display:none !important; }
.flt .top { display:flex; align-items:center; gap:14px; padding:14px 24px; border-bottom:1px solid var(--line);
  background:linear-gradient(180deg,#213246 0%,var(--bg) 100%); }
.flt .titles { flex:1; min-width:0; }
.flt h1 { margin:0; font-size:20px; color:#fff; }
.flt h2 { margin:0 0 10px; color:#fff; font-size:18px; }
.flt .sub { color:var(--muted); margin-top:2px; }
.flt .body { flex:1; min-width:0; overflow:auto; padding:0 24px 20px; }
.flt .btn { background:var(--line); color:#fff; border:0; border-radius:4px; padding:8px 14px; cursor:pointer; font:inherit; }
.flt .btn:hover { background:#3d6c8d; }
.flt .btn:disabled { opacity:.5; cursor:default; }
.flt .btn.primary { background:var(--accent); }
.flt .btn.primary:hover { background:#47b2ff; }
.flt .link-btn { background:none; border:0; color:var(--link); cursor:pointer; padding:4px 0; font:inherit; }
.flt .link-btn:hover { text-decoration:underline; }
.flt .note { margin-left:8px; color:var(--muted); font-size:12px; }
.flt .chips { display:flex; flex-wrap:wrap; gap:10px; margin:18px 0 4px; }
.flt .chip { background:var(--bg-deep); border:1px solid var(--line); border-radius:8px; padding:10px 16px; cursor:pointer;
  color:var(--text); font:inherit; text-align:left; min-width:120px; }
.flt .chip b { display:block; font-size:22px; color:#fff; }
.flt .chip.active { border-color:var(--accent); box-shadow:0 0 0 1px var(--accent) inset; }
.flt .chip:hover { border-color:#3d6c8d; }
.flt .controls { display:flex; flex-wrap:wrap; gap:10px; align-items:center; padding:14px 0; border-bottom:1px solid var(--line); }
.flt input, .flt select { background:var(--bg-deep); color:#fff; border:1px solid var(--line); border-radius:4px; padding:7px 9px; font:inherit; }
.flt input[type=number] { width:64px; }
.flt input[type=search] { width:220px; }
.flt .count { margin-left:auto; }
/* Fixed layout keeps the table inside the window; long names and owner lists wrap. */
.flt table { width:100%; table-layout:fixed; border-collapse:collapse; margin-top:6px; }
.flt th { position:sticky; top:0; z-index:2; background:var(--bg); text-align:left; padding:10px 8px; color:#fff;
  border-bottom:1px solid var(--line); user-select:none; }
.flt th.sortable { cursor:pointer; }
.flt th.sortable:hover { color:var(--link); }
.flt td { padding:6px 8px; border-bottom:1px solid var(--row); vertical-align:middle; }
.flt tr:hover td { background:var(--row); }
.flt .num { width:90px; }
.flt .game { display:flex; align-items:center; gap:12px; }
.flt .game img { width:120px; height:45px; object-fit:cover; border-radius:3px; background:var(--bg-deep); flex:none; }
.flt .game .link-btn { text-align:left; min-width:0; overflow-wrap:anywhere; }
.flt .pill { display:inline-block; min-width:28px; text-align:center; border-radius:12px; padding:2px 9px; font-weight:700; }
.flt .c1 { background:var(--line); }
.flt .c2 { background:#4c6b22; color:#fff; }
.flt .c3 { background:var(--accent); color:#fff; }
.flt .owners { color:var(--muted); overflow-wrap:anywhere; }
.flt .status { padding:60px 20px; text-align:center; color:var(--muted); font-size:15px; }
.flt .status .btn { margin:16px 6px 0; }
.flt .status .tip { margin:24px auto 0; max-width:520px; font-size:13px; }
.flt .err { color:#ff8b8b; }
.flt .panel { max-width:700px; margin:40px auto; background:var(--bg-deep); border:1px solid var(--line); border-radius:8px;
  padding:24px; line-height:1.55; }
.flt .panel .row { display:flex; gap:10px; }
.flt .panel input { flex:1; }
.flt .muted { color:var(--muted); }
.flt .footer { display:flex; flex-wrap:wrap; gap:6px 24px; padding:10px 24px; border-top:1px solid var(--line);
  background:var(--bg-deep); color:var(--muted); font-size:12px; }
.flt .picker { display:flex; flex-wrap:wrap; gap:10px 14px; align-items:center; padding:14px 0 4px; }
.flt .check { display:inline-flex; align-items:center; gap:6px; cursor:pointer; }
.flt input[type=checkbox] { width:16px; height:16px; accent-color:var(--accent); }
.flt .picker input:disabled { opacity:.5; cursor:not-allowed; }
.flt .size-input input { width:70px; }
.flt .spacer { flex:1; }
.flt .hint { margin:4px 0 10px; font-size:12px; }
.flt .pick-result { display:flex; gap:18px; align-items:center; background:var(--bg-deep); border:1px solid var(--accent);
  border-radius:10px; padding:16px; margin:6px 0 14px; }
.flt .pick-result img { width:230px; height:107px; object-fit:cover; border-radius:6px; flex:none; background:var(--line); }
.flt .pick-result h3 { margin:0 0 6px; font-size:20px; }
.flt .pick-result h3 .link-btn { color:#fff; font-size:20px; font-weight:700; }
.flt .pick-result .meta { color:var(--muted); margin-bottom:10px; }
.flt .pick-result .btns { display:flex; gap:8px; flex-wrap:wrap; }
.flt .pick-result.msg { border-color:var(--line); color:var(--muted); }
.flt .size { width:90px; }
.flt td.size { color:var(--muted); white-space:nowrap; }
.flt .owners-th { position:relative; width:30%; }
.flt .th-btn { background:none; border:0; color:#fff; font:inherit; font-weight:700; padding:0; cursor:pointer; }
.flt .th-btn::after { content:" \\25BE"; color:var(--muted); }
.flt .th-btn:hover, .flt .th-btn.filtered { color:var(--link); }
.flt .menu { position:absolute; right:0; top:100%; z-index:10; min-width:240px; background:var(--bg-deep);
  border:1px solid var(--line); border-radius:8px; padding:10px 12px; box-shadow:0 10px 30px rgba(0,0,0,.5); font-weight:400; }
.flt .menu-actions { display:flex; gap:14px; margin-bottom:6px; }
.flt .owner-list label { display:flex; align-items:center; gap:8px; padding:6px 2px; cursor:pointer; color:var(--text); }
.flt .owner-list label:hover { color:#fff; }
.flt .owner-list .n { margin-left:auto; color:var(--muted); font-size:12px; }
.flt .menu-note { font-size:12px; margin:6px 0 0; }
`;
