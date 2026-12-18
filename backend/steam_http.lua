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

-- Other Steam hosts redirect at times (steamcommunity.com sends /profiles/<id> to a custom
-- /id/<name> address). The http module doesn't say where a followed redirect ended, so redirects
-- are followed here, each one checked against the allowed hosts.
local MAX_REDIRECTS = 5
-- Far above any Steam answer the plugin asks for; anything bigger is refused.
local MAX_BODY = 32 * 1024 * 1024

local function host_of(url)
    if type(url) ~= "string" then return nil end
    local host = url:match("^https://([^/:?#@]+)[/?#]") or url:match("^https://([^/:?#@]+)$")
    return host and host:lower() or nil
end

local function header(headers, name)
    for k, v in pairs(type(headers) == "table" and headers or {}) do
        if type(k) == "string" and k:lower() == name then return v end
    end
    return nil
end

-- Where a redirect points, as a full URL: Location may be a path on the same host.
local function redirect_target(location, host)
    if type(location) ~= "string" or location == "" then return nil end
    if location:sub(1, 1) == "/" and location:sub(2, 2) ~= "/" then
        return "https://" .. host .. location
    end
    return location
end

local BLOCKED = { status = 0, error = "Blocked: only Steam addresses are allowed." }

---@ffi
--- GET a Steam URL. Returns { status, body } or { status = 0, error = "..." }.
--- body is always the raw response text; the frontend parses it.
---@param url string
---@return table
function steam_get(url)
    local host = host_of(url)
    if not host or not ALLOWED_HOSTS[host] then return BLOCKED end
    local follow = not NO_REDIRECT_HOSTS[host]

    for _ = 0, MAX_REDIRECTS do
        local res, err = http.get(url, {
            timeout = 30,
            follow_redirects = false,
            headers = { ["Accept"] = "application/json, text/xml, */*" },
        })
        if not res then
            return { status = 0, error = err or "Request failed." }
        end
        local status = res.status
        local location = header(res.headers, "location")
        if not (follow and status >= 300 and status < 400 and location) then
            local body = res.body or ""
            if #body > MAX_BODY then
                return { status = 0, error = "Steam's answer was too large." }
            end
            return { status = status, body = body }
        end
        url = redirect_target(location, host)
        host = host_of(url)
        if not host or not ALLOWED_HOSTS[host] or NO_REDIRECT_HOSTS[host] then return BLOCKED end
    end
    return { status = 0, error = "Too many redirects." }
end
