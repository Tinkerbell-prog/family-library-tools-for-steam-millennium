-- Runs the plugin backend under plain LuaJIT with Millennium's modules stubbed.
-- Usage: luajit test/backend_test.lua <repo root>
local root = arg[1] or "."
package.path = root .. "/backend/?.lua;" .. package.path

local calls = {}
-- Canned answers by URL, for redirect and size tests; anything else answers 200 "ok".
local answers = {}
package.preload["http"] = function()
    return {
        get = function(url, opts)
            calls[#calls + 1] = { url = url, opts = opts }
            if url:find("fail") then return nil, "timed out" end
            return answers[url] or { status = 200, body = "ok", headers = {} }
        end,
    }
end
package.preload["fs"] = function()
    return {
        join = function(...) return table.concat({ ... }, "/") end,
        is_directory = function(p) return p:match("Downloads$") ~= nil end,
    }
end

require("steam_http")
require("export")

local failures = 0
local function check(name, cond)
    if cond then print("ok   " .. name) else print("FAIL " .. name); failures = failures + 1 end
end

-- allowed hosts
for _, url in ipairs({
    "https://api.steampowered.com/IFamilyGroupsService/GetFamilyGroupForUser/v1/?access_token=x",
    "https://store.steampowered.com/api/appdetails?appids=10",
    "https://steamcommunity.com/profiles/76561197960287930/?xml=1",
}) do
    check("allows " .. url:match("^https://([^/]+)"), steam_get(url).status == 200)
end

-- blocked hosts and tricks
local n_before = #calls
for _, url in ipairs({
    "http://api.steampowered.com/x",                     -- not https
    "https://evil.example/x",
    "https://api.steampowered.com.evil.example/x",       -- suffix trick
    "https://evil.example/?u=https://api.steampowered.com/x",
    "https://user@evil.example/x",                       -- userinfo
    "https://api.steampowered.com@evil.example/x",       -- userinfo trick
    "https://api.steampowered.com:8443/x",               -- other port
    "https://store.steampowered.com\\@evil.example/x",
    "",
}) do
    local r = steam_get(url)
    check("blocks " .. (url == "" and "<empty>" or url), r.status == 0 and r.error ~= nil)
end
local r = steam_get(nil)
check("blocks nil", r.status == 0)
check("blocked URLs never reach http.get", #calls == n_before)

-- redirects: followed here, one checked hop at a time, never for the token-bearing API host
calls = {}
local moved = function(to) return { status = 302, body = "", headers = { Location = to } } end
answers["https://api.steampowered.com/x?access_token=t"] = moved("https://api.steampowered.com/y")
local a = steam_get("https://api.steampowered.com/x?access_token=t")
check("api host does not follow redirects", a.status == 302 and #calls == 1 and calls[1].opts.follow_redirects == false)

calls = {}
answers["https://steamcommunity.com/profiles/1/?xml=1"] = moved("https://steamcommunity.com/id/name/?xml=1")
local c = steam_get("https://steamcommunity.com/profiles/1/?xml=1")
check("community redirect is followed", c.status == 200 and #calls == 2 and calls[2].url == "https://steamcommunity.com/id/name/?xml=1")
check("http module never follows on its own", calls[1].opts.follow_redirects == false and calls[2].opts.follow_redirects == false)

calls = {}
answers["https://store.steampowered.com/a"] = { status = 301, body = "", headers = { ["location"] = "/b" } }
check("a path redirect stays on the same host", steam_get("https://store.steampowered.com/a").status == 200 and calls[2].url == "https://store.steampowered.com/b")

for _, to in ipairs({ "https://evil.example/x", "http://store.steampowered.com/x", "//evil.example/x", "https://api.steampowered.com/x" }) do
    calls = {}
    answers["https://store.steampowered.com/r"] = moved(to)
    local b = steam_get("https://store.steampowered.com/r")
    check("redirect to " .. to .. " is blocked", b.status == 0 and #calls == 1)
end

calls = {}
answers["https://store.steampowered.com/loop"] = moved("https://store.steampowered.com/loop")
check("redirect loops stop", steam_get("https://store.steampowered.com/loop").error == "Too many redirects." and #calls == 6)

-- size cap
answers["https://store.steampowered.com/big"] = { status = 200, body = string.rep("x", 32 * 1024 * 1024 + 1), headers = {} }
check("oversized answers are refused", steam_get("https://store.steampowered.com/big").status == 0)
answers["https://store.steampowered.com/big"] = nil

-- network failure
local f = steam_get("https://store.steampowered.com/fail")
check("network failure returns status 0 with error", f.status == 0 and f.error == "timed out")

-- export
local tmp = os.tmpname()
os.remove(tmp)
local real_getenv = os.getenv
os.getenv = function(k) if k == "HOME" then return tmp end return nil end
local e = save_csv("")
check("empty CSV is refused", e.ok == false)
os.execute("mkdir -p '" .. tmp .. "/Downloads'")
local s = save_csv("a,b\n1,2\n")
check("CSV saved in Downloads", s.ok == true and s.path:find("/Downloads/steam%-family%-library%-%d+%-%d+%-%d+%.csv$") ~= nil)
local fh = io.open(s.path, "rb"); local content = fh and fh:read("*a"); if fh then fh:close() end
check("CSV content written", content == "a,b\n1,2\n")
os.execute("rm -rf '" .. tmp .. "'")
os.getenv = real_getenv

if failures > 0 then
    print(failures .. " failed")
    os.exit(1)
end
print("all passed")
