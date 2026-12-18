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

local function execute(command)
    if command.action == "create_part" then
        local a = command.args or {}
        local function vec(s)
            local x,y,z = string.match(s or "", "([^,]+),([^,]+),([^,]+)")
            return Vector3.new(tonumber(x) or 4, tonumber(y) or 1, tonumber(z) or 4)
        end
        local part = Instance.new("Part")
        part.Name = a.name or "RoStudioPart"
        part.Size = vec(a.size or "4,1,4")
        part.Position = vec(a.position or "0,5,0")
        part.Anchored = true
        pcall(function() part.BrickColor = BrickColor.new(a.color or "Bright blue") end)
        ChangeHistoryService:SetWaypoint("Before RoStudio create part")
        part.Parent = workspace
        ChangeHistoryService:SetWaypoint("RoStudio create part")
        return "Part dibuat: " .. part:GetFullName()
    end
    error("Action tidak didukung: " .. tostring(command.action))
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
