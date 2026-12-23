-- RoStudio Bridge Plugin
-- Tempatkan sebagai Plugin Script di Roblox Studio.
-- Pair token/device ID didapat dari APK: Settings > Studio Bridge.

local HttpService = game:GetService("HttpService")
local ChangeHistoryService = game:GetService("ChangeHistoryService")
local toolbar = plugin:CreateToolbar("RoStudio")
local openButton = toolbar:CreateButton("RoStudio", "Open RoStudio Bridge", "")
local widgetInfo = DockWidgetPluginGuiInfo.new(Enum.InitialDockState.Right, true, false, 330, 240, 280, 180)
local widget = plugin:CreateDockWidgetPluginGui("RoStudioBridge", widgetInfo)
widget.Title = "RoStudio Bridge"

local endpoint = "https://rostudio-mcp.netlify.app/.netlify/functions/api"
local deviceId, pairToken = "", ""
local running = false
local statusLabel

local function request(route, method, data, query)
    local url = endpoint .. "?r=" .. HttpService:UrlEncode(route)
    if query and query ~= "" then url = url .. "&" .. query end
    local options = { Url = url, Method = method or "GET", Headers = { ["Content-Type"] = "application/json" } }
    if data then options.Body = HttpService:JSONEncode(data) end
    local response = HttpService:RequestAsync(options)
    if not response.Success then error("HTTP " .. tostring(response.StatusCode) .. ": " .. response.Body) end
    return response.Body ~= "" and HttpService:JSONDecode(response.Body) or {}
end

local function report(command, ok, result)
    request("/bridge/result", "POST", { deviceId = deviceId, pairToken = pairToken, commandId = command.id, ok = ok, result = tostring(result) })
end

local AssetService = game:GetService("AssetService")

local function folder()
    local f = workspace:FindFirstChild("RoStudio")
    if not f then f = Instance.new("Folder"); f.Name = "RoStudio"; f.Parent = workspace end
    return f
end

local function vec(v, d)
    if type(v) == "string" then v = string.split(v, ",") end
    v = v or d
    return Vector3.new(tonumber(v[1]) or d[1], tonumber(v[2]) or d[2], tonumber(v[3]) or d[3])
end

local function buildMesh(p, size)
    local em = AssetService:CreateEditableMesh()
    local v, ids = p.mesh.v, {}
    local mn, mx = Vector3.one * math.huge, -Vector3.one * math.huge
    local function vertex(i)
        local pos = Vector3.new(v[i], v[i + 1], v[i + 2]) * size
        mn, mx = mn:Min(pos), mx:Max(pos)
        if p.mesh.smooth == false then return em:AddVertex(pos) end
        local key = tostring(pos)
        ids[key] = ids[key] or em:AddVertex(pos)
        return ids[key]
    end
    for i = 1, #v, 9 do
        local a, b, c = vertex(i), vertex(i + 3), vertex(i + 6)
        if a ~= b and b ~= c and a ~= c then em:AddTriangle(a, b, c) end
    end
    return AssetService:CreateMeshPartAsync(Content.fromObject(em)), (mn + mx) / 2
end

local function makePart(p, parent)
    local size = vec(p.size, {4, 1, 2})
    local rot = vec(p.rot or p.rotation, {0, 0, 0})
    local cf = CFrame.new(vec(p.pos or p.position, {0, 5, 0}))
        * CFrame.Angles(math.rad(rot.X), math.rad(rot.Y), math.rad(rot.Z))
    local part, mid = nil, Vector3.zero
    if p.mesh then
        part, mid = buildMesh(p, size)
        local data = Instance.new("StringValue")
        data.Name = "RoStudioMesh"
        data.Value = game:GetService("HttpService"):JSONEncode(p.mesh)
        data.Parent = part
        part:SetAttribute("Mid", mid)
    elseif p.shape == "Wedge" then
        part = Instance.new("WedgePart")
        part.Size = size
    else
        part = Instance.new("Part")
        if p.shape == "Ball" then part.Shape = Enum.PartType.Ball end
        if p.shape == "Cylinder" then part.Shape = Enum.PartType.Cylinder end
        part.Size = size
    end
    part.Name = p.name or "Part"
    part.CFrame = cf * CFrame.new(mid)
    part.Anchored = p.anchored ~= false
    part.CanCollide = p.canCollide ~= false
    part.Transparency = tonumber(p.tr or p.transparency) or 0
    pcall(function() part.BrickColor = BrickColor.new(p.color) end)
    pcall(function() part.Material = Enum.Material[p.material] end)
    part.Parent = parent or folder()
    return part
end

local function readPart(part)
    local mid = part:GetAttribute("Mid") or Vector3.zero
    local cf = part.CFrame * CFrame.new(-mid)
    local x, y, z = cf:ToEulerAnglesXYZ()
    local data = part:FindFirstChild("RoStudioMesh")
    local shape = "Block"
    if part:IsA("WedgePart") then shape = "Wedge"
    elseif part:IsA("Part") and part.Shape == Enum.PartType.Ball then shape = "Ball"
    elseif part:IsA("Part") and part.Shape == Enum.PartType.Cylinder then shape = "Cylinder" end
    local p = {
        name = part.Name, shape = shape,
        anchored = part.Anchored, canCollide = part.CanCollide,
        color = part.BrickColor.Name, material = part.Material.Name,
    }
    local pos = {cf.X, cf.Y, cf.Z}
    local rot = {math.deg(x), math.deg(y), math.deg(z)}
    local size = {part.Size.X, part.Size.Y, part.Size.Z}
    if data then
        p.cls, p.tr, p.pos, p.rot, p.size = "Part", part.Transparency, pos, rot, size
        p.mesh = game:GetService("HttpService"):JSONDecode(data.Value)
    else
        p.transparency = part.Transparency
        p.position, p.rotation, p.size = table.concat(pos, ","), table.concat(rot, ","), table.concat(size, ",")
    end
    return p
end

local extra = {}

local function execute(command)
    local a, action = command.args or {}, command.action
    local HttpService = game:GetService("HttpService")
    ChangeHistoryService:SetWaypoint("Sebelum RoStudio " .. action)
    local result
    if action == "create_part" then
        result = "Part dibuat: " .. makePart(a).Name
    elseif action == "batch" or action == "create_model" then
        local parent = folder()
        if action == "create_model" then
            parent = Instance.new("Model"); parent.Name = a.name; parent.Parent = folder()
        end
        for _, p in a.parts do makePart(p, parent) end
        result = #a.parts .. " part dibuat"
    elseif action == "get_scene" then
        local parts = {}
        for _, d in folder():GetDescendants() do
            if d:IsA("BasePart") then table.insert(parts, readPart(d)) end
        end
        local scene = table.clone(extra)
        scene.parts = #parts > 0 and parts or nil
        result = HttpService:JSONEncode(scene)
    elseif action == "load_saved_scene" then
        -- bangun dulu di folder sementara supaya scene lama aman kalau gagal
        local temp = Instance.new("Folder"); temp.Name = "RoStudio"
        for _, p in a.scene.parts or {} do makePart(p, temp) end
        folder():Destroy()
        temp.Parent = workspace
        extra = table.clone(a.scene); extra.parts = nil
        result = "Scene dimuat"
    elseif action == "delete_part" then
        local part = folder():FindFirstChild(a.name, true)
        assert(part, "Part tidak ditemukan: " .. tostring(a.name))
        part:Destroy()
        result = "Dihapus: " .. a.name
    elseif action == "clear_scene" then
        folder():Destroy()
        result = "Scene dikosongkan"
    else
        error("Action tidak didukung: " .. tostring(action))
    end
    ChangeHistoryService:SetWaypoint("RoStudio " .. action)
    return result
end

local function startPolling()
    if running then return end
    if deviceId == "" or pairToken == "" then statusLabel.Text = "Isi Device ID dan Pair Token dari APK." return end
    running = true
    statusLabel.Text = "Bridge aktif. Menunggu perintah..."
    task.spawn(function()
        while running and widget.Enabled do
            local ok, result = pcall(function()
                return request("/bridge/poll", "GET", nil, "device=" .. HttpService:UrlEncode(deviceId) .. "&pair=" .. HttpService:UrlEncode(pairToken))
            end)
            if ok then
                for _, command in ipairs(result.commands or {}) do
                    local success, output = pcall(execute, command)
                    pcall(report, command, success, output)
                    statusLabel.Text = success and ("Sukses: " .. tostring(output)) or ("Error: " .. tostring(output))
                end
            else
                statusLabel.Text = "Bridge error: " .. tostring(result)
            end
            task.wait(3)
        end
        running = false
    end)
end

local root = Instance.new("Frame")
root.Size = UDim2.fromScale(1,1); root.BackgroundColor3 = Color3.fromRGB(30,32,38); root.Parent = widget
local layout = Instance.new("UIListLayout"); layout.Padding = UDim.new(0,8); layout.SortOrder = Enum.SortOrder.LayoutOrder; layout.Parent = root
local function makeBox(placeholder, order)
    local box = Instance.new("TextBox"); box.Size = UDim2.new(1,-16,0,32); box.Position = UDim2.new(0,8,0,0); box.BackgroundColor3 = Color3.fromRGB(48,51,60); box.TextColor3 = Color3.new(1,1,1); box.PlaceholderText = placeholder; box.Text = ""; box.ClearTextOnFocus = false; box.LayoutOrder = order; box.Parent = root; return box
end
local title = Instance.new("TextLabel"); title.Size = UDim2.new(1,-16,0,28); title.BackgroundTransparency = 1; title.Text = "RoStudio Bridge"; title.TextColor3 = Color3.new(1,1,1); title.LayoutOrder = 1; title.Parent = root
local deviceBox = makeBox("Device ID dari APK", 2)
local pairBox = makeBox("Pair Token dari APK", 3)
local start = Instance.new("TextButton"); start.Size = UDim2.new(1,-16,0,34); start.BackgroundColor3 = Color3.fromRGB(0,145,230); start.TextColor3 = Color3.new(1,1,1); start.Text = "Connect Bridge"; start.LayoutOrder = 4; start.Parent = root
statusLabel = Instance.new("TextLabel"); statusLabel.Size = UDim2.new(1,-16,0,70); statusLabel.BackgroundTransparency = 1; statusLabel.TextWrapped = true; statusLabel.TextColor3 = Color3.fromRGB(210,215,225); statusLabel.Text = "Belum terhubung"; statusLabel.LayoutOrder = 5; statusLabel.Parent = root
start.MouseButton1Click:Connect(function() deviceId = deviceBox.Text; pairToken = pairBox.Text; startPolling() end)
openButton.Click:Connect(function() widget.Enabled = not widget.Enabled end)
widget:BindToClose(function() running = false end)
