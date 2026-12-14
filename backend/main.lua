-- Family Library Tools: plugin backend.
-- The frontend does all the Steam logic (in frontend/core). This backend only does the two
-- things the Steam client's web context cannot: HTTP requests without CORS limits, and
-- saving the CSV export to disk. See steam_http.lua and export.lua.

local logger     = require("logger")
local millennium = require("millennium")

require("steam_http")
require("export")

local function on_load()
    logger:info("Family Library Tools backend loaded (Millennium " .. millennium.version() .. ")")
    millennium.ready()
end

local function on_unload()
    logger:info("Family Library Tools backend unloaded")
end

return {
    on_load = on_load,
    on_unload = on_unload,
}
