-- Saves the CSV export. The Steam client has no browser-style download prompt, so the
-- frontend sends the CSV text here and it is written to the user's Downloads folder
-- (or their home folder if there is no Downloads folder). The file name is fixed here,
-- so the frontend cannot choose where anything is written.

local fs = require("fs")

local function home_dir()
    return os.getenv("USERPROFILE") or os.getenv("HOME")
end

---@ffi
--- Write the CSV export. Returns { ok = true, path, folder } or { ok = false, error }.
---@param csv string
---@return table
function save_csv(csv)
    if type(csv) ~= "string" or csv == "" then
        return { ok = false, error = "Nothing to export." }
    end

    local home = home_dir()
    if not home then
        return { ok = false, error = "Could not find your home folder." }
    end

    local folder = fs.join(home, "Downloads")
    if not fs.is_directory(folder) then folder = home end

    local path = fs.join(folder, "steam-family-library-" .. os.date("%Y-%m-%d") .. ".csv")
    local file, err = io.open(path, "wb")
    if not file then
        return { ok = false, error = err or "Could not write the file." }
    end
    file:write(csv)
    file:close()
    return { ok = true, path = path, folder = folder }
end
