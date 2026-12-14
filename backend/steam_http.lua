-- HTTP GET for the shared core's adapter (frontend/steam-http.ts).
--
-- Only Steam hosts are allowed, so the access token in family API URLs can never be sent
-- anywhere else. URLs are never logged, because they can contain the token.

local http = require("http")

local ALLOWED_HOSTS = {
    ["api.steampowered.com"] = true,
    ["store.steampowered.com"] = true,
    ["steamcommunity.com"] = true,
}

-- Requests that carry the access token must not follow redirects.
local NO_REDIRECT_HOSTS = {
    ["api.steampowered.com"] = true,
}

local function host_of(url)
    if type(url) ~= "string" then return nil end
    local host = url:match("^https://([^/:?#@]+)[/?#]") or url:match("^https://([^/:?#@]+)$")
    return host and host:lower() or nil
end

---@ffi
--- GET a Steam URL. Returns { status, body } or { status = 0, error = "..." }.
--- body is always the raw response text; the frontend parses it.
---@param url string
---@return table
function steam_get(url)
    local host = host_of(url)
    if not host or not ALLOWED_HOSTS[host] then
        return { status = 0, error = "Blocked: only Steam addresses are allowed." }
    end

    local res, err = http.get(url, {
        timeout = 30,
        follow_redirects = not NO_REDIRECT_HOSTS[host],
        headers = { ["Accept"] = "application/json, text/xml, */*" },
    })
    if not res then
        return { status = 0, error = err or "Request failed." }
    end
    return { status = res.status, body = res.body or "" }
end
