// ============================================================
// RoStudio API v5.4.0
//  - mesh custom dibangun pakai EditableMesh saat Publish / Export / Saved, halaman status
//  - API Key Roblox per-user (encrypted di Netlify Blob)
//  - SAVED versions: nama + tanggal, bisa di-publish jadi Published
//  - hasil tool bridge dikembalikan ke AI
//  - review scene, skill registry
//  - /publish/raw = upload file .rbxl asli apa adanya (jalur JSON kecil)
//  - Android mengunggah file .rbxl hingga 20 MiB langsung secara streaming ke Roblox Open Cloud
//  - export script/remote sesuai parent, GUI ikut ter-export
//  - MeshEngine v3: revolve/tube/extrude, merge Block, fix closedLoop/rotate/translate, weld, cull, smooth normals, closedLoop, closeCap, mesh_edit, mesh_info
// ============================================================
import { getStore } from "@netlify/blobs";
import { createHash, randomBytes, timingSafeEqual, createCipheriv, createDecipheriv } from "node:crypto";

const VERSION = "5.4.0";
const MAX_SCENE_XML_BYTES = 2.5 * 1024 * 1024;
const PROTOCOL = "2025-03-26";
const store = () => getStore({ name: "rostudio-data", consistency: "strong" });
const enc = (s) => encodeURIComponent(String(s));
const rand = (n = 32) => randomBytes(n).toString("base64url");
const newCode = () => "rs_" + rand(73).slice(0, 97);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const httpErr = (status, message) => Object.assign(new Error(message), { status });

function cors() {
  return {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "access-control-allow-headers": "content-type,authorization,mcp-session-id,mcp-protocol-version,accept"
  };
}
const json = (d, s = 200, e = {}) => new Response(JSON.stringify(d), {
  status: s,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...cors(), ...e }
});
async function body(req, max = 262144) {
  let t = "";
  try { t = await req.text(); } catch { return {}; }
  if (t.length > max) throw httpErr(413, "Body terlalu besar.");
  try { return t ? JSON.parse(t) : {}; } catch { return {}; }
}
function bearer(req) { return (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim(); }
function eq(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}
function clientIp(req) {
  return String(req.headers.get("x-nf-client-connection-ip") || req.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim();
}
async function rateLimit(req, bucket, max, windowMs) {
  const key = `rl:${bucket}:${Math.floor(Date.now() / windowMs)}:${clientIp(req)}`;
  const cur = await store().get(key, { type: "json" });
  const n = (cur?.n || 0) + 1;
  if (n > max) throw httpErr(429, "Terlalu banyak permintaan. Coba lagi nanti.");
  await store().setJSON(key, { n });
}

function encrypt(value) {
  const raw = process.env.TOKEN_ENCRYPTION_KEY || "";
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error("TOKEN_ENCRYPTION_KEY harus base64 dari 32 byte.");
  const iv = randomBytes(12), cipher = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return { iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), data: data.toString("base64") };
}
function decrypt(encObj) {
  const raw = process.env.TOKEN_ENCRYPTION_KEY || "";
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error("TOKEN_ENCRYPTION_KEY harus base64 dari 32 byte.");
  const iv = Buffer.from(encObj.iv, "base64");
  const tag = Buffer.from(encObj.tag, "base64");
  const data = Buffer.from(encObj.data, "base64");
  const d = createDecipheriv("aes-256-gcm", key, iv);
  d.setAuthTag(tag);
  const out = Buffer.concat([d.update(data), d.final()]);
  return JSON.parse(out.toString("utf8"));
}

async function session(req, pathToken = "") {
  const token = pathToken || bearer(req);
  if (!token) throw httpErr(401, "Bearer token diperlukan.");
  const oat = token.startsWith("oat_") ? await store().get(`oat:${token}`, { type: "json" }) : null;
  const key = oat && oat.exp > Date.now() ? oat.connectCode : token;
  const s = await store().get(`mcp:${key}`, { type: "json" });
  if (!s || s.revoked) throw httpErr(401, "Token tidak valid atau sudah dicabut.");
  if ((pathToken || oat) && s.tunnel !== true) throw new Error("Tunnel mati. Tekan Start Tunnel di aplikasi RoStudio.");
  return { token, data: s };
}

async function getApiKey(sess) {
  const encKey = await store().get(`apikey:${sess.data.deviceId}`, { type: "json" });
  if (!encKey) throw new Error("API Key Roblox belum di-set. Buka Settings → Publish → paste API Key kamu (scope universe-places write).");
  return decrypt(encKey).key;
}

async function robloxWithKey(key, path, init = {}) {
  const r = await fetch(`https://apis.roblox.com${path}`, {
    method: init.method || "GET",
    headers: { "x-api-key": key, "content-type": "application/json", ...(init.headers || {}) },
    body: init.body
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`Roblox API ${r.status}: ${t.slice(0, 900)}`);
  return t ? JSON.parse(t) : {};
}

// ============================================================
// SKILL REGISTRY
// ============================================================
const CONVENTIONS = [
  "KONVENSI (selalu berlaku)",
  "- Satuan stud. Sumbu Y = atas. Permukaan tanah (atas baseplate) ada di y=0.",
  "- position = titik tengah part. size = panjang X, tinggi Y, lebar Z.",
  "- Part yang berdiri di tanah: position.y = size.y / 2.",
  "- Depan = -Z, kanan = +X. rotation dalam derajat (x,y,z).",
  "- Cylinder berporos X: size = panjang(X), diameter(Y), diameter(Z). Agar berdiri tegak pakai rotation 0,0,90 dengan size = tinggi,diameter,diameter. Roda mobil: tanpa rotasi, size 1,2,2.",
  "- Wedge: sisi tegak di +Z, permukaan miring turun ke -Z.",
  "- Ball: pakai angka sama di ketiga sumbu.",
  "- Beri nama unik dan deskriptif (Wall_Front, Roof_Main). Nama dipakai untuk update/delete.",
  "- Maksimal 500 part per panggilan batch.",
  "- Warna BrickColor valid: Bright blue, Bright red, Bright green, Bright yellow, White, Black, Medium stone grey, Dark stone grey, Reddish brown, Cyan, Light blue, Gold, Silver, dll.",
  "- Material: Plastic, Neon, Glass, Metal, Wood, Concrete, Grass, Ice."
].join("\n");

const SKILLS = {
  conventions: { title: "Konvensi koordinat, ukuran, warna", body: CONVENTIONS },
  workflow: {
    title: "Alur kerja membangun scene",
    body: [
      "ALUR KERJA",
      "1. studio_get_skill(conventions) lalu skill teknis bila perlu (gui, scripting, lighting).",
      "2. studio_status untuk memastikan app terhubung.",
      "3. Rancang bentuk, ukuran, dan warna sendiri sesuai permintaan, lalu bangun dengan studio_batch_parts, studio_create_model, atau tool mesh.",
      "4. studio_review_scene, perbaiki temuan.",
      "5. Tambahkan studio_create_light, studio_set_lighting, script/remote/GUI bila diminta.",
      "6. studio_get_stats untuk ringkasan akhir.",
      "7. Untuk simpan versi: studio_save_version (nama + tanggal), lalu studio_publish_saved untuk publish ke Published."
    ].join("\n")
  },
  gui: {
    title: "GUI",
    body: [
      "GUI",
      "- ScreenGui -> Frame -> TextLabel/TextButton.",
      "- UDim2 {scale,offset},{scale,offset}, mis. {0,200},{0,80}.",
      "- Gaya: #141821 background, #ffffff teks, #3b7cff aksen.",
      "- Aksi penting lewat RemoteEvent, validasi di server."
    ].join("\n")
  },
  scripting: {
    title: "Scripting Luau yang aman",
    body: [
      "SCRIPTING",
      "- Script di ServerScriptService, LocalScript di StarterPlayerScripts/StarterGui, ModuleScript di ReplicatedStorage.",
      "- Validasi semua RemoteEvent di server.",
      "- Pakai task.wait()/task.spawn(), bukan wait()/spawn().",
      "- DataStore: pcall, simpan saat PlayerRemoving + game:BindToClose, maks 1 write/6 detik per key."
    ].join("\n")
  },
  lighting: {
    title: "Lighting dan suasana",
    body: [
      "LIGHTING",
      "- studio_set_lighting: siang clockTime 14, senja 18, malam 0.",
      "- PointLight brightness 2-3 range 16-24, warna hangat #ffd9a0.",
      "- Part Neon + PointLight warna sama = efek menyala."
    ].join("\n")
  }
};

// ===== SKILL PRO =====
Object.assign(SKILLS, {
  quality: { title: "Standar kualitas (baca sebelum selesai)", body: String.raw`STANDAR KUALITAS
- Rencanakan dulu: tema, palet 3-4 warna, ukuran area, daftar Model.
- Satu benda = satu Model (studio_create_model, nama jelas: House_A, Tree_01). Jangan sebar part lepas di Workspace.
- Skala karakter: tinggi 5 stud. Pintu min 6x8, anak tangga naik 1, tembok tebal 1.
- Beri detail: alas, bingkai, list atap, lampu. Hindari kotak polos.
- Tidak boleh ada part melayang atau tumpang tindih di bidang yang sama (z-fighting).
- Scene wajib punya SpawnLocation.
- Akhiri dengan studio_review_scene, perbaiki, lalu studio_export_file (nama + deskripsi).` },
  leaderboard: { title: "Script: leaderstats + DataStore", body: String.raw`Script di ServerScriptService:
local Players = game:GetService("Players")
local store = game:GetService("DataStoreService"):GetDataStore("Coins_v1")
local loaded = {}
local function save(plr)
  if not loaded[plr] then return end
  local ok, err = pcall(store.SetAsync, store, "u" .. plr.UserId, plr.leaderstats.Coins.Value)
  if not ok then warn(err) end
end
local function setup(plr)
  local ls = Instance.new("Folder"); ls.Name = "leaderstats"
  local coins = Instance.new("IntValue"); coins.Name = "Coins"; coins.Parent = ls
  ls.Parent = plr
  local ok, value = pcall(store.GetAsync, store, "u" .. plr.UserId)
  if ok then coins.Value = value or 0; loaded[plr] = true end
end
Players.PlayerAdded:Connect(setup)
for _, p in Players:GetPlayers() do task.spawn(setup, p) end
Players.PlayerRemoving:Connect(function(p) save(p); loaded[p] = nil end)
game:BindToClose(function() for _, p in Players:GetPlayers() do save(p) end end)` },
  obby_script: { title: "Script: kill brick dan koin", body: String.raw`Script di ServerScriptService. Nama part diawali Kill_ atau Coin_.
local Players = game:GetService("Players")
for _, part in workspace:GetDescendants() do
  if part:IsA("BasePart") then
    if part.Name:match("^Kill_") then
      part.Touched:Connect(function(hit)
        local hum = hit.Parent:FindFirstChildOfClass("Humanoid")
        if hum then hum.Health = 0 end
      end)
    elseif part.Name:match("^Coin_") then
      local taken = false
      part.Touched:Connect(function(hit)
        local plr = Players:GetPlayerFromCharacter(hit.Parent)
        local ls = plr and plr:FindFirstChild("leaderstats")
        if not ls or taken then return end
        taken = true; part.Transparency = 1
        ls.Coins.Value += 1
        task.wait(10)
        taken = false; part.Transparency = 0
      end)
    end
  end
end` },
  sprint_ui: { title: "Script: tombol lari (HP + PC)", body: String.raw`LocalScript di StarterPlayerScripts. GUI dibuat lewat script supaya ikut ter-export.
local plr = game:GetService("Players").LocalPlayer
local CAS = game:GetService("ContextActionService")
CAS:BindAction("Sprint", function(_, state)
  local char = plr.Character
  local hum = char and char:FindFirstChildOfClass("Humanoid")
  if hum then hum.WalkSpeed = state == Enum.UserInputState.Begin and 28 or 16 end
  return Enum.ContextActionResult.Pass
end, true, Enum.KeyCode.LeftShift)
CAS:SetTitle("Sprint", "Lari")` },
  monster: { title: "Script: monster pengejar", body: String.raw`Monster = Model berisi HumanoidRootPart, Humanoid, part ter-weld dan TIDAK Anchored.
Scene dari app semuanya Anchored dan tanpa Humanoid, jadi rakit monster lewat script:
local Players = game:GetService("Players")
local model = Instance.new("Model"); model.Name = "Stalker"
local root = Instance.new("Part"); root.Name = "HumanoidRootPart"; root.Size = Vector3.new(2, 5, 2)
root.Position = Vector3.new(0, 10, 40); root.Color = Color3.new(0.1, 0.1, 0.1); root.Parent = model
local hum = Instance.new("Humanoid"); hum.RequiresNeck = false; hum.HipHeight = 0.5; hum.WalkSpeed = 13; hum.Parent = model
model.PrimaryPart = root; model.Parent = workspace
root:SetNetworkOwner(nil)
local lastHit = 0
while hum.Health > 0 do
  local best, dist = nil, 80
  for _, p in Players:GetPlayers() do
    local c = p.Character
    local h = c and c:FindFirstChildOfClass("Humanoid")
    local r = c and c:FindFirstChild("HumanoidRootPart")
    if h and r and h.Health > 0 then
      local d = (r.Position - root.Position).Magnitude
      if d < dist then best, dist = c, d end
    end
  end
  if best then
    hum:MoveTo(best.HumanoidRootPart.Position)
    if dist < 5 and os.clock() - lastHit > 1.2 then
      lastHit = os.clock(); best.Humanoid:TakeDamage(20)
    end
  end
  task.wait(0.2)
end` }
});
SKILLS.gui.body += "\n- GUI buatan app (ScreenGui/Frame/TextLabel/TextButton dasar) ikut ter-export dan ter-publish. Untuk UI kompleks atau animasi tetap buat lewat LocalScript (Instance.new).";
SKILLS.workflow.body += "\n8. Sebelum selesai cek skill quality. Simpan hasil dengan studio_export_file.";

// ============================================================
function guardRemote(src) {
  if (/Instance\.new\(\s*["']Remote(Event|Function)["']/.test(String(src || ""))) {
    throw new Error('Script TIDAK boleh membuat Remote dengan Instance.new. Panggil studio_create_remote (name, type, parent) dulu, lalu di script pakai ReplicatedStorage:WaitForChild("NamaRemote").');
  }
}

// SKILL PLAY
Object.assign(SKILLS, {
  play_test: { title: "Agar script jalan di tombol Play app", body: `Play app memakai tiruan Roblox (Lua 5.3), bukan Luau asli.
Didukung: part (Position, CFrame.Position, Color, Transparency, CanCollide, Touched, Destroy), leaderstats, Humanoid (Health, WalkSpeed, JumpPower, TakeDamage), task.wait/spawn/delay, RunService.Heartbeat, ContextActionService, DataStore (sementara), +=, for in tanpa ipairs.
GUI didukung: ScreenGui, Frame, TextButton, TextLabel, UICorner, UIStroke (Size/Position/Color/Text/Visible, Activated). Remote dan Tween properti (instan di akhir durasi) didukung.
Belum: Raycast, ImageLabel gambar, ScrollingFrame, continue, type annotation, fisika, model buatan script tidak terlihat.
Tetap tes di Roblox asli sebelum rilis.` },
  door: { title: "Script: pintu otomatis", body: `Script di ServerScriptService. Part pintu bernama Door.
local door = workspace:FindFirstChild("Door", true)
local busy = false
door.Touched:Connect(function(hit)
  if busy or not hit.Parent:FindFirstChildOfClass("Humanoid") then return end
  busy = true
  door.Transparency = 0.7; door.CanCollide = false
  task.wait(3)
  door.Transparency = 0; door.CanCollide = true
  busy = false
end)` }
});

Object.assign(SKILLS, {
  remotes: { title: "Remote: buat sebagai objek, bukan lewat script", body: `ATURAN: RemoteEvent/RemoteFunction dibuat dengan tool studio_create_remote (muncul di ReplicatedStorage), BUKAN Instance.new di script. Server menolak script yang membuatnya.
Urutan: 1) studio_create_remote name="BuyItem" type="RemoteEvent" 2) studio_create_script (Script) 3) studio_create_script (LocalScript).
Server (ServerScriptService):
local remote = game:GetService("ReplicatedStorage"):WaitForChild("BuyItem")
remote.OnServerEvent:Connect(function(player, itemName)
  if typeof(itemName) ~= "string" then return end -- selalu validasi input client
  print(player.Name, "beli", itemName)
end)
Client (StarterPlayerScripts, LocalScript):
local remote = game:GetService("ReplicatedStorage"):WaitForChild("BuyItem")
remote:FireServer("Pedang")
Server ke client: remote:FireClient(player, data) atau remote:FireAllClients(data); client menerima lewat remote.OnClientEvent.
RemoteFunction: remote.OnServerInvoke = function(player, x) return x * 2 end; client: remote:InvokeServer(5).
Jangan percaya data dari client: validasi tipe, batas, dan cooldown di server.` }
});
SKILLS.scripting.body += "\n- Remote dibuat dengan studio_create_remote, bukan Instance.new. Lihat skill remotes.";
SKILLS.workflow.body += "\n9. Butuh komunikasi client-server? Buat remote dengan studio_create_remote dulu, baru script.";

Object.assign(SKILLS, {
  animation: { title: "Animasi part (pintu, lift, baling-baling)", body: `Pakai studio_create_animation, JANGAN menulis TweenService manual.
Contoh pintu geser: part "Door", keys=[{"t":0,"pos":[0,5,0]},{"t":2,"pos":[8,5,0]},{"t":4,"pos":[0,5,0]}], loop=true.
Rotasi: isi rot dalam derajat, mis. baling-baling [0,0,0] -> [0,180,0] -> [0,360,0].
Hasilnya Script Anim_<part>; user bisa Anim Preview di app. Part harus anchored (default) agar tween mulus.
Durasi 1-4 detik per segmen, easing Sine sudah otomatis.` },
  pro: { title: "Cara kerja pro (baca pertama untuk build besar)", body: `1) studio_get_skill quality  2) rancang Model dan palet  3) bangun per Model dengan studio_create_model  4) pakai studio_set_anchored untuk part fisika  5) remote lewat studio_create_remote  6) animasi lewat studio_create_animation  7) studio_review_scene lalu perbaiki  8) studio_export_file dengan nama dan deskripsi jelas.
Satu perintah user besar = pecah jadi 3-6 langkah, jelaskan singkat apa yang dibuat tiap langkah.` }
});

Object.assign(SKILLS, {
  modern_ui: { title: "UI modern lewat LocalScript (untuk UI kompleks)", body: String.raw`UI kompleks dibuat dengan LocalScript di StarterPlayer. GUI dasar dari app (studio_create_gui) juga ikut ter-export.
Gaya modern: sudut bulat (UICorner 12-16), garis tipis (UIStroke 1px transparan), gradasi halus, padding 12, font GothamBold judul / Gotham isi, kontras tinggi, animasi Tween 0.2 detik.
Skala: pakai Scale + UIAspectRatioConstraint, bukan pixel tetap; sisakan safe area atas 40px untuk HP.
Contoh tombol:
local Players = game:GetService("Players")
local TweenService = game:GetService("TweenService")
local gui = Instance.new("ScreenGui")
gui.ResetOnSpawn = false
gui.IgnoreGuiInset = false
gui.Parent = Players.LocalPlayer:WaitForChild("PlayerGui")
local btn = Instance.new("TextButton")
btn.Size = UDim2.fromScale(0.22, 0.08)
btn.Position = UDim2.fromScale(0.74, 0.88)
btn.BackgroundColor3 = Color3.fromRGB(59, 124, 255)
btn.Text = "Mulai"
btn.Font = Enum.Font.GothamBold
btn.TextScaled = true
btn.TextColor3 = Color3.new(1, 1, 1)
btn.AutoButtonColor = false
btn.Parent = gui
local corner = Instance.new("UICorner")
corner.CornerRadius = UDim.new(0, 14)
corner.Parent = btn
local stroke = Instance.new("UIStroke")
stroke.Color = Color3.fromRGB(255, 255, 255)
stroke.Transparency = 0.8
stroke.Parent = btn
btn.MouseEnter:Connect(function()
  TweenService:Create(btn, TweenInfo.new(0.15), {BackgroundColor3 = Color3.fromRGB(90, 150, 255)}):Play()
end)
btn.MouseLeave:Connect(function()
  TweenService:Create(btn, TweenInfo.new(0.15), {BackgroundColor3 = Color3.fromRGB(59, 124, 255)}):Play()
end)
btn.Activated:Connect(function() print("klik") end)
Gunakan Activated (bukan MouseButton1Click) supaya jalan di HP dan PC.` },
  pro_script: { title: "Pro script: arsitektur Luau yang rapi dan aman", body: String.raw`ATURAN PRO
1. Satu tanggung jawab per script. Logika bersama = ModuleScript di ReplicatedStorage (client+server) atau ServerStorage (server saja).
2. Server otoritatif: client hanya meminta, server memvalidasi tipe, jarak, cooldown, kepemilikan. Jangan percaya argumen Remote.
3. Remote dibuat dengan studio_create_remote, bukan Instance.new. Pakai WaitForChild.
4. DataStore selalu dibungkus pcall + retry 3x dengan task.wait(1); simpan saat PlayerRemoving dan BindToClose.
5. Pakai task.wait/task.spawn/task.delay, bukan wait/spawn. Hindari loop tanpa yield.
6. Bersihkan koneksi: simpan hasil :Connect lalu :Disconnect saat objek dihapus; pakai Debris untuk objek sementara.
7. Nama jelas, konstanta di atas file, komentar singkat hanya untuk bagian tidak jelas.
Pola ModuleScript:
local Config = {}
Config.WalkSpeed = 16
Config.Cooldown = 0.5
function Config.clamp(n, a, b)
  return math.max(a, math.min(b, n))
end
return Config
Pola validasi + cooldown (server):
local last = {}
remote.OnServerEvent:Connect(function(player, amount)
  if typeof(amount) ~= "number" or amount ~= amount then return end
  local now = os.clock()
  if last[player] and now - last[player] < 0.5 then return end
  last[player] = now
  amount = math.clamp(math.floor(amount), 1, 10)
  print(player.Name, amount)
end)
game:GetService("Players").PlayerRemoving:Connect(function(p) last[p] = nil end)` },
  combat: { title: "Combat: serangan jarak dekat aman", body: String.raw`Client mengirim niat menyerang, server memutuskan kena atau tidak.
Server (Script):
local remote = game:GetService("ReplicatedStorage"):WaitForChild("Attack")
local lastHit = {}
remote.OnServerEvent:Connect(function(player)
  local char = player.Character
  local root = char and char:FindFirstChild("HumanoidRootPart")
  if not root then return end
  if lastHit[player] and os.clock() - lastHit[player] < 0.6 then return end
  lastHit[player] = os.clock()
  for _, other in ipairs(game:GetService("Players"):GetPlayers()) do
    local c = other.Character
    local hum = c and c:FindFirstChildOfClass("Humanoid")
    local r = c and c:FindFirstChild("HumanoidRootPart")
    if other ~= player and hum and r and hum.Health > 0 and (r.Position - root.Position).Magnitude <= 8 then
      hum:TakeDamage(15)
    end
  end
end)
Client (LocalScript): panggil remote:FireServer() saat tombol serang ditekan. Jangan kirim damage dari client.` },
  shop: { title: "Toko dan mata uang yang aman", body: String.raw`Harga HANYA di server.
Server (Script), remote BuyItem sudah dibuat:
local ITEMS = {Pedang = 100, Perisai = 150}
local remote = game:GetService("ReplicatedStorage"):WaitForChild("BuyItem")
remote.OnServerEvent:Connect(function(player, name)
  local price = type(name) == "string" and ITEMS[name]
  local ls = player:FindFirstChild("leaderstats")
  local coins = ls and ls:FindFirstChild("Coins")
  if not price or not coins or coins.Value < price then return end
  coins.Value = coins.Value - price
  local tool = Instance.new("Tool")
  tool.Name = name
  tool.Parent = player.Backpack
end)
UI toko dibuat lewat LocalScript (skill modern_ui) yang memanggil remote:FireServer("Pedang").` },
  tycoon: { title: "Tycoon: dropper, conveyor, uang", body: String.raw`Bangun: Base (Floor), Dropper (Block + Neon), Conveyor (Block panjang), Collector (Block kecil bernama Collector).
Script server:
local collector = workspace:FindFirstChild("Collector", true)
local dropper = workspace:FindFirstChild("Dropper", true)
task.spawn(function()
  while true do
    local ore = Instance.new("Part")
    ore.Size = Vector3.new(1.5, 1.5, 1.5)
    ore.Position = dropper.Position - Vector3.new(0, 3, 0)
    ore.Name = "Ore"
    ore.Parent = workspace
    game:GetService("Debris"):AddItem(ore, 15)
    task.wait(2)
  end
end)
collector.Touched:Connect(function(hit)
  if hit.Name ~= "Ore" then return end
  hit:Destroy()
  for _, p in ipairs(game:GetService("Players"):GetPlayers()) do
    local ls = p:FindFirstChild("leaderstats")
    if ls then ls.Coins.Value = ls.Coins.Value + 5 end
  end
end)
Dropper dan Collector harus punya nama persis itu. Gunakan skill leaderboard untuk Coins.` },
  npc_ai: { title: "NPC: patrol dan kejar pemain", body: String.raw`NPC = Model dengan Humanoid + HumanoidRootPart yang TIDAK anchored (rakit lewat script, lihat skill monster).
Pola: cari pemain terdekat dalam radius, kejar dengan Humanoid:MoveTo; jika tidak ada, patrol antar titik. Jalankan tiap 0.2 detik, bukan tiap frame.
Gunakan PathfindingService hanya jika ada rintangan:
local PFS = game:GetService("PathfindingService")
local path = PFS:CreatePath({AgentRadius = 2, AgentHeight = 5})
path:ComputeAsync(npcRoot.Position, targetPos)
if path.Status == Enum.PathStatus.Success then
  for _, wp in ipairs(path:GetWaypoints()) do
    hum:MoveTo(wp.Position)
    hum.MoveToFinished:Wait()
  end
end
Beri cooldown serangan dan jarak serang; damage lewat TakeDamage di server.` },
  optimization: { title: "Optimasi performa (HP)", body: String.raw`- Total part Workspace di bawah ~3000; gabungkan dekorasi kecil, hindari ribuan part kecil.
- Part statis: Anchored = true, CanCollide false untuk dekorasi, CanTouch false jika tidak dipakai.
- Hindari while true tanpa task.wait; gunakan event (Touched, Changed) daripada polling.
- Satu loop pusat (RunService.Heartbeat) lebih baik daripada puluhan loop terpisah.
- Transparansi dan ParticleEmitter banyak = berat. Batasi Rate dan Lifetime.
- Hapus objek sementara dengan Debris:AddItem.
Jalankan studio_review_scene untuk melihat jumlah part sebelum export.` },
  sfx_vfx: { title: "Suara dan efek", body: String.raw`Cahaya: PointLight (Brightness 2, Range 16) di dalam part Neon. Api/asap: ParticleEmitter kecil, Rate 10-20.
Efek ambil koin:
local function pop(part)
  local sound = Instance.new("Sound")
  sound.SoundId = "rbxassetid://9125713501"
  sound.Volume = 0.6
  sound.Parent = part
  sound:Play()
  game:GetService("Debris"):AddItem(sound, 2)
end
Ganti SoundId dengan ID audio milik/diizinkan untuk game. Jangan memakai aset yang tidak dipastikan ID-nya.` }
});
SKILLS.workflow.body += "\n10. Untuk hasil pro baca skill: pro, pro_script, modern_ui sesuai kebutuhan.";

// ============================================================
// HELPER ANGKA
// ============================================================
const f2 = (n) => (Number.isFinite(n) ? Math.round(n * 100) / 100 : 0);
const num = (v, d = 0) => (v === undefined || v === null || v === "" || !Number.isFinite(Number(v)) ? d : Number(v));
const clampN = (v, lo, hi, d) => Math.min(hi, Math.max(lo, num(v, d)));
// ============================================================
// REVIEW SCENE
// ============================================================
function rotMat(rx, ry, rz) {
  const a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz);
  const ae = a * e, af = a * f, be = b * e, bf = b * f;
  return [[c * e, -c * f, d], [af + be * d, ae - bf * d, -b * c], [bf - ae * d, be + af * d, a * c]];
}
function vec(v, def) {
  const arr = Array.isArray(v) ? v : String(v ?? "").split(",");
  return [0, 1, 2].map((i) => (Number.isFinite(Number(arr[i])) && arr[i] !== "" && arr[i] !== undefined ? Number(arr[i]) : def[i]));
}
function aabb(p) {
  const s = vec(p.size, [4, 1, 2]), pos = vec(p.pos ?? p.position, [0, 5, 0]);
  const r = vec(p.rot ?? p.rotation, [0, 0, 0]).map((x) => (x * Math.PI) / 180);
  const m = rotMat(r[0], r[1], r[2]);
  const h = [0, 1, 2].map((i) => (Math.abs(m[i][0]) * s[0] + Math.abs(m[i][1]) * s[1] + Math.abs(m[i][2]) * s[2]) / 2);
  return { min: pos.map((v, i) => v - h[i]), max: pos.map((v, i) => v + h[i]), size: s, pos };
}
function reviewScene(scene) {
  const parts = Array.isArray(scene.parts) ? scene.parts : [];
  const issues = [];
  const boxes = parts.map((p) => ({ p, b: aabb(p) }));
  const names = {};
  boxes.forEach(({ p }) => { const n = String(p.name || "Part"); names[n] = (names[n] || 0) + 1; });
  const dup = Object.entries(names).filter(([, c]) => c > 1);
  if (dup.length) issues.push({ type: "nama_ganda", detail: `${dup.length} nama dipakai lebih dari sekali.`, contoh: dup.slice(0, 8).map(([n, c]) => `${n} x${c}`) });
  if (!parts.some((p) => p.cls === "SpawnLocation" || /^spawnlocation$/i.test(String(p.name)))) issues.push({ type: "tanpa_spawn", detail: "Tidak ada SpawnLocation." });
  const tiny = boxes.filter(({ b }) => b.size.some((v) => v < 0.05) || b.size.some((v) => v > 2048));
  if (tiny.length) issues.push({ type: "ukuran_tidak_wajar", detail: "Dimensi di luar 0.05..2048 stud.", parts: tiny.slice(0, 10).map(({ p }) => p.name) });
  const eps = 0.15;
  const touch = (A, B) => [0, 1, 2].every((i) => A.min[i] <= B.max[i] + eps && A.max[i] >= B.min[i] - eps);
  const floating = [];
  boxes.forEach((x, i) => {
    if (x.b.min[1] <= 0.3) return;
    if (x.b.size[0] > 200 || x.b.size[2] > 200) return;
    if (!boxes.some((y, j) => j !== i && touch(x.b, y.b))) floating.push(x.p.name);
  });
  if (floating.length) issues.push({ type: "melayang", detail: "Part tidak menyentuh tanah maupun part lain.", parts: floating.slice(0, 15), total: floating.length });
  if (boxes.length <= 600) {
    const over = [];
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const A = boxes[i].b, B = boxes[j].b;
      const ix = [0, 1, 2].map((k) => Math.min(A.max[k], B.max[k]) - Math.max(A.min[k], B.min[k]));
      if (ix.some((v) => v <= 0.05)) continue;
      const vi = ix[0] * ix[1] * ix[2];
      const va = (A.max[0] - A.min[0]) * (A.max[1] - A.min[1]) * (A.max[2] - A.min[2]);
      const vb = (B.max[0] - B.min[0]) * (B.max[1] - B.min[1]) * (B.max[2] - B.min[2]);
      if (va > 0.01 && vb > 0.01 && vi > 0.5 * Math.min(va, vb)) over.push(`${boxes[i].p.name} <-> ${boxes[j].p.name}`);
    }
    if (over.length) issues.push({ type: "tumpang_tindih", detail: "Dua part saling menembus >50% volume.", pairs: over.slice(0, 10), total: over.length });
  }
  if (parts.length > 2000) issues.push({ type: "terlalu_banyak_part", detail: `${parts.length} part. Pertimbangkan Model/MeshPart.` });
  return {
    ok: !issues.some((x) => x.type !== "info"),
    stats: { parts: parts.length, scripts: (scene.scripts || []).length, remotes: (scene.remotes || []).length, guis: (scene.guis || []).length },
    issues,
    saran: issues.length ? "Perbaiki temuan di atas lalu jalankan studio_review_scene lagi." : "Scene bersih."
  };
}

// ============================================================
// MESH ENGINE v3
// ============================================================
const MAX_TRI = 1500;
const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vmul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vlen = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const L = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / L, a[1] / L, a[2] / L]; };
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const weldKey = (p, q = 1e4) => `${Math.round(p[0] * q)}|${Math.round(p[1] * q)}|${Math.round(p[2] * q)}`;

function weldMesh(tris, quant = 1e4) {
  const vmap = new Map(), verts = [], remap = [];
  for (const tri of tris) {
    const out = [];
    for (const p of tri) {
      const k = weldKey(p, quant);
      let idx = vmap.get(k);
      if (idx === undefined) { idx = verts.length; verts.push(p.slice()); vmap.set(k, idx); }
      out.push(idx);
    }
    remap.push(out);
  }
  return { verts, faces: remap };
}

function cullDegenerate(tris, areaEps = 1e-7) {
  const out = [];
  for (const [a, b, c] of tris) {
    const n = cross(vsub(b, a), vsub(c, a));
    if (dot(n, n) * 0.5 > areaEps) out.push([a, b, c]);
  }
  return out;
}

function computeNormals(welded) {
  const { verts, faces } = welded;
  const normals = verts.map(() => [0, 0, 0]);
  for (const [i, j, k] of faces) {
    const n = cross(vsub(verts[j], verts[i]), vsub(verts[k], verts[i]));
    normals[i] = vadd(normals[i], n);
    normals[j] = vadd(normals[j], n);
    normals[k] = vadd(normals[k], n);
  }
  return normals.map(unit);
}

function loftTris(rings, detail = 2, closeCap = true, closedLoop = false) {
  const n = rings[0].length;
  const segs = closedLoop ? rings.length : rings.length - 1;
  const S = [];
  for (let s = 0; s < segs; s++) {
    const p0 = rings[closedLoop ? (s - 1 + rings.length) % rings.length : Math.max(0, s - 1)];
    const p1 = rings[s];
    const p2 = rings[(s + 1) % rings.length];
    const p3 = rings[closedLoop ? (s + 2) % rings.length : Math.min(rings.length - 1, s + 2)];
    for (let k = 0; k < detail; k++) {
      const t = k / detail;
      S.push(p1.map((pt, i) => pt.map((v, j) => {
        const a = p0[i][j], b = p1[i][j], c = p2[i][j], d = p3[i][j];
        return 0.5 * (2 * b + (c - a) * t +
          (2 * a - 5 * b + 4 * c - d) * t * t +
          (3 * b - a - 3 * c + d) * t * t * t);
      })));
    }
  }
  S.push(closedLoop ? S[0] : rings[rings.length - 1]); // closedLoop: sambung balik ke ring awal

  const tris = [];
  for (let s = 0; s < S.length - 1; s++) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const A = S[s], B = S[s + 1];
      const d1 = vlen(vsub(A[i], B[j]));
      const d2 = vlen(vsub(A[j], B[i]));
      if (d1 <= d2) tris.push([A[i], A[j], B[j]], [A[i], B[j], B[i]]);
      else tris.push([A[i], A[j], B[i]], [A[j], B[j], B[i]]);
    }
  }
  if (closeCap && !closedLoop) {
    for (const [ring, flip] of [[S[0], true], [S[S.length - 1], false]])
      for (const [i, j, k] of earClip(ring)) tris.push(flip ? [ring[i], ring[k], ring[j]] : [ring[i], ring[j], ring[k]]);
  }
  return tris;
}

function orientOutward(tris) {
  let vol = 0;
  for (const [a, b, c] of tris) {
    vol += a[0] * (b[1] * c[2] - b[2] * c[1])
         - a[1] * (b[0] * c[2] - b[2] * c[0])
         + a[2] * (b[0] * c[1] - b[1] * c[0]);
  }
  return vol < 0 ? tris.map(([a, b, c]) => [a, c, b]) : tris;
}

function computeBBox(tris) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const tri of tris) for (const p of tri) for (let k = 0; k < 3; k++) {
    if (p[k] < lo[k]) lo[k] = p[k];
    if (p[k] > hi[k]) hi[k] = p[k];
  }
  const center = [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2);
  const size = [0, 1, 2].map((k) => Math.max(0.05, hi[k] - lo[k]));
  return { lo, hi, center, size };
}

function loftMesh(a) {
  const R = a.rings;
  const n = R?.[0]?.length;
  if (!Array.isArray(R) || R.length < 2 || n < 3 ||
      R.some((r) => r.length !== n || r.some((p) => p.length !== 3 || !p.every(Number.isFinite))))
    throw new Error("rings: minimal 2 ring, tiap ring punya jumlah titik [x,y,z] yang sama (min 3).");

  const detail = Math.round(Math.min(6, Math.max(1, Number(a.detail) || 2)));
  const closeCap = a.closeCap !== false;
  const closedLoop = a.closedLoop === true;

  let tris = loftTris(R, detail, closeCap, closedLoop);
  tris = cullDegenerate(tris, 1e-20);
  if (a.deform) tris = deform(tris, a.deform);
  if (a.place) tris = tris.map((tri) => tri.map(a.place));
  tris = orientOutward(tris);

  const { center, size } = computeBBox(tris);
  const normPts = tris.map((tri) => tri.map((p) => [
    (p[0] - center[0]) / size[0],
    (p[1] - center[1]) / size[1],
    (p[2] - center[2]) / size[2]
  ]));

  const welded = weldMesh(normPts, 1e4);
  const smooth = a.smooth !== false;
  const flat = normPts.flatMap((tri) => tri.flatMap((p) => p.map((x) => Math.round(x * 10000) / 10000)));

  const meta = {
    verts: welded.verts.length,
    tris: normPts.length,
    detail,
    closedLoop,
    closeCap,
    smooth,
    bbox: { center, size },
    area: tris.reduce((sum, [p, q, r]) =>
      sum + 0.5 * vlen(cross(vsub(q, p), vsub(r, p))), 0)
  };

  return {
    name: String(a.name || "Mesh"),
    cls: "Part", shape: "Block",
    size, pos: center, rot: [0, 0, 0],
    color: String(a.color || "Bright red"),
    material: String(a.material || "Metal"),
    tr: Math.min(1, Math.max(0, Number(a.transparency) || 0)),
    anchored: true, canCollide: true,
    mesh: { v: flat, smooth, meta }
  };
}

// ===== MeshPart asli: GLB + upload Open Cloud =====
const MESHPART_MAX_TRI = 20000;

// GLB multi-mesh: normal halus + UV; sudut lebih tajam dari creaseDeg tetap tajam
function buildGlb(list, creaseDeg = 45) {
  const limit = Math.cos(creaseDeg * Math.PI / 180);
  const gltf = { asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], bufferViews: [], accessors: [] };
  const chunks = [];
  let offset = 0;
  const add = (rows, type, extra = {}) => {
    const buf = Buffer.from(new Float32Array(rows.flat()).buffer);
    gltf.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: buf.length });
    gltf.accessors.push({ bufferView: gltf.bufferViews.length - 1, componentType: 5126, count: rows.length, type, ...extra });
    chunks.push(buf);
    offset += buf.length;
    return gltf.accessors.length - 1;
  };
  list.forEach((part, index) => {
    const v = part.mesh.v, size = part.size;
    const P = [];
    for (let i = 0; i < v.length; i += 3) P.push([0, 1, 2].map((k) => v[i + k] * size[k]));
    const face = [], near = new Map();
    for (let i = 0; i + 2 < P.length; i += 3) {
      const n = cross(vsub(P[i + 1], P[i]), vsub(P[i + 2], P[i]));
      face.push(n);
      for (let k = 0; k < 3; k++) {
        const key = weldKey(P[i + k], 1e2);
        if (!near.has(key)) near.set(key, []);
        near.get(key).push(n);
      }
    }
    const normals = P.map((p, i) => {
      const own = unit(face[Math.floor(i / 3)]);
      return unit(near.get(weldKey(p, 1e2)).filter((n) => dot(unit(n), own) >= (part.crease === undefined ? limit : Math.cos(part.crease * Math.PI / 180))).reduce(vadd, [0, 0, 0]));
    });
    // UV proyeksi kotak, 4 stud per ubin
    const uvs = P.map((p, i) => {
      const n = face[Math.floor(i / 3)].map(Math.abs);
      const [a, b] = n[0] >= n[1] && n[0] >= n[2] ? [2, 1] : n[1] >= n[2] ? [0, 2] : [0, 1];
      return [p[a] / 4, -p[b] / 4];
    });
    const { lo, hi } = computeBBox([P]);
    const attributes = {
      POSITION: add(P, "VEC3", { min: lo.map(Math.fround), max: hi.map(Math.fround) }),
      NORMAL: add(normals, "VEC3"),
      TEXCOORD_0: add(uvs, "VEC2")
    };
    gltf.meshes.push({ name: part.name, primitives: [{ attributes }] });
    gltf.nodes.push({ mesh: index, name: part.name, translation: part.pos });
    gltf.scenes[0].nodes.push(index);
  });
  gltf.buffers = [{ byteLength: offset }];
  let js = Buffer.from(JSON.stringify(gltf), "utf8");
  js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
  const u32 = (...n) => Buffer.from(new Uint32Array(n).buffer);
  const bin = Buffer.concat(chunks);
  return Buffer.concat([
    u32(0x46546c67, 2, 12 + 8 + js.length + 8 + bin.length),
    u32(js.length, 0x4e4f534a), js,
    u32(bin.length, 0x004e4942), bin
  ]);
}

function earClip(ring) {
  const n = [0, 0, 0];
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length];
    n[0] += (p[1] - q[1]) * (p[2] + q[2]);
    n[1] += (p[2] - q[2]) * (p[0] + q[0]);
    n[2] += (p[0] - q[0]) * (p[1] + q[1]);
  });
  const m = n.map(Math.abs), k = m.indexOf(Math.max(...m));
  const u = (k + 1) % 3, v = (k + 2) % 3, s = n[k] < 0 ? -1 : 1;
  const area = (a, b, c) => s * ((b[u] - a[u]) * (c[v] - a[v]) - (b[v] - a[v]) * (c[u] - a[u]));
  const left = ring.map((_, i) => i), out = [];
  while (left.length > 3) {
    let cut = left.findIndex((i, x) => {
      const h = left[(x + left.length - 1) % left.length], j = left[(x + 1) % left.length];
      const A = ring[h], B = ring[i], C = ring[j];
      if (area(A, B, C) <= 1e-9) return false;
      return !left.some((t) => t !== h && t !== i && t !== j &&
        area(A, B, ring[t]) >= 0 && area(B, C, ring[t]) >= 0 && area(C, A, ring[t]) >= 0);
    });
    if (cut < 0) cut = 0;
    out.push([left[(cut + left.length - 1) % left.length], left[cut], left[(cut + 1) % left.length]]);
    left.splice(cut, 1);
  }
  out.push(left);
  return out;
}
function inset(poly, d) {
  const area = poly.reduce((s, p, i) => { const q = poly[(i + 1) % poly.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
  const s = area < 0 ? -1 : 1;
  const normal = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], L = Math.hypot(x, y) || 1; return [-y / L * s, x / L * s]; };
  return poly.map((p, i) => {
    const a = normal(poly[(i + poly.length - 1) % poly.length], p), b = normal(p, poly[(i + 1) % poly.length]);
    const k = d / Math.max(0.35, 1 + a[0] * b[0] + a[1] * b[1]);
    return [p[0] + (a[0] + b[0]) * k, p[1] + (a[1] + b[1]) * k];
  });
}

function proRings(a) {
  const o = Array.isArray(a.position) && a.position.length === 3 ? a.position.map(Number) : [0, 0, 0];
  const poly = a.polygon;
  const bevel = Math.max(0, Number(a.bevel) || 0);
  const needPoly = a.kind === "blade" || (a.kind === "extrude" && bevel);
  if (needPoly && !(Array.isArray(poly) && poly.length >= 3 && poly.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))))
    throw new Error("polygon: minimal 3 titik [a,b].");
  if (a.kind === "blade") { // polygon [[x,y]], depth = tebal, bevel = lebar mata tajam
    const half = (Number(a.depth) || 0.3) / 2, inner = inset(poly, bevel || 0.15);
    return [[inner, -half], [poly, 0], [inner, half]].map(([pts, z]) => pts.map(([x, y]) => vadd(o, [x, y, z])));
  }
  if (a.kind === "extrude" && bevel) { // polygon [[x,z]], tepi dipingul
    const h = Math.max(0.05, Number(a.height) || 4), b = Math.min(bevel, h / 3), inner = inset(poly, b);
    return [[inner, 0], [poly, b], [poly, h - b], [inner, h]].map(([pts, y]) => pts.map(([x, z]) => vadd(o, [x, y, z])));
  }
  if (a.kind === "helix") { // radius, height, turns, tubeRadius
    const turns = Math.min(8, Math.max(0.25, Number(a.turns) || 3));
    const r = Math.max(0.05, Number(a.radius) || 1), h = Number(a.height) || 3;
    const steps = Math.min(96, Math.ceil(turns * 12));
    const path = Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps, q = t * turns * Math.PI * 2;
      return [Math.cos(q) * r, h * t, Math.sin(q) * r];
    });
    const tube = Math.max(0.05, Number(a.tubeRadius) || 0.1);
    return shapeRings({ kind: "tube", path, radius: tube, sides: a.sides || 8, position: o });
  }
  return shapeRings(a);
}

// rotation [x,y,z] derajat di sekitar position
function spin(spec) {
  if (!Array.isArray(spec.rotation)) return (p) => p;
  const o = Array.isArray(spec.position) ? spec.position.map(Number) : [0, 0, 0], m = meshMat(spec.rotation.map(Number));
  return (p) => { const d = vsub(p, o); return vadd(o, m.map((row) => dot(row, d))); };
}

// deform: { scale:[x,y,z], taper, twist, bend } sepanjang sumbu Y bagian itu
function deform(tris, d) {
  for (let n = 0; n < 3 && tris.length * 4 <= 1200; n++) { // pecah segitiga supaya lengkungan halus
    tris = tris.flatMap(([a, b, c]) => {
      const ab = lerp3(a, b, 0.5), bc = lerp3(b, c, 0.5), ca = lerp3(c, a, 0.5);
      return [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]];
    });
  }
  const { lo, hi, center } = computeBBox(tris);
  const H = Math.max(1e-6, hi[1] - lo[1]), rad = Math.PI / 180;
  const sc = vec(d.scale, [1, 1, 1]), taper = Math.max(0.01, num(d.taper, 1));
  const twist = num(d.twist, 0) * rad, bend = num(d.bend, 0) * rad;
  const move = (p) => {
    const t = (p[1] - lo[1]) / H, k = 1 + (taper - 1) * t, c = Math.cos(twist * t), sn = Math.sin(twist * t);
    const x0 = (p[0] - center[0]) * sc[0] * k, z0 = (p[2] - center[2]) * sc[2] * k;
    let x = x0 * c - z0 * sn, y = (p[1] - lo[1]) * sc[1];
    const z = x0 * sn + z0 * c;
    if (Math.abs(bend) > 1e-4) {
      const R = (H * sc[1]) / bend, q = bend * t;
      [x, y] = [R - (R - x) * Math.cos(q), (R - x) * Math.sin(q)];
    }
    return [center[0] + x, lo[1] + y, center[2] + z];
  };
  return tris.map((tri) => tri.map(move));
}

// parts[] + array + repeat (keliling sumbu Y) + mirrorX jadi daftar mesh siap ekspor
function buildModel(a) {
  const specs = Array.isArray(a.parts) && a.parts.length ? a.parts : [a];
  const out = [];
  specs.forEach((spec) => {
    const rings = spec.kind ? proRings(spec) : spec.rings;
    const turn = spin(spec);
    const repeat = Math.round(Math.min(16, Math.max(1, Number(spec.repeat) || 1)));
    const count = Math.round(Math.min(20, Math.max(1, Number(spec.array?.count) || 1)));
    const step = vec(spec.array?.offset, [0, 0, 0]);
    for (let n = 0; n < count; n++) {
      for (let r = 0; r < repeat; r++) {
        for (const mirror of spec.mirrorX ? [1, -1] : [1]) {
          if (out.length >= 40) throw new Error("Maksimal 40 MeshPart per model.");
          const t = (r / repeat) * Math.PI * 2, c = Math.cos(t), sn = Math.sin(t);
          const place = (p) => {
            const q = vadd(turn(p), vmul(step, n)), x = q[0] * mirror;
            return [x * c + q[2] * sn, q[1], -x * sn + q[2] * c];
          };
          out.push({
            crease: spec.creaseAngle ?? (["blade", "extrude", "roundedbox"].includes(spec.kind) ? 25 : undefined),
            ...loftMesh({
              ...spec, rings, place,
              name: `${spec.name || a.name || "Mesh"}_${out.length + 1}`,
              closedLoop: spec.kind === "torus" || spec.closedLoop,
              detail: spec.detail ?? (spec.kind ? 1 : 3)
            })
          });
        }
      }
    }
  });
  return out;
}

async function uploadMeshPart(a, sess) {
  const key = await getApiKey(sess);
  const call = async (path, init = {}) => {
    const r = await fetch(`https://apis.roblox.com/assets/v1/${path}`, { ...init, headers: { "x-api-key": key } });
    const t = await r.text();
    if (!r.ok) throw new Error(`Roblox Assets API ${r.status}: ${t.slice(0, 600)}`);
    return JSON.parse(t);
  };
  const jobKey = (id) => `meshjob:${sess.data.deviceId}:${id}`;

  let op, info;
  if (a.operationId) {
    info = (await store().get(jobKey(a.operationId), { type: "json" })) || {};
    op = await call(`operations/${enc(a.operationId)}`);
  } else {
    // creatorId cukup diisi sekali, lalu diingat
    const saved = await store().get(`creator:${sess.data.deviceId}`, { type: "json" });
    const creator = a.creatorId ? { id: String(a.creatorId), isGroup: a.isGroup === true } : saved;
    if (!creator || !/^\d+$/.test(creator.id)) throw new Error("creatorId wajib sekali saja (UserId, atau GroupId bila isGroup=true).");
    const list = buildModel(a);
    const tris = list.map((p) => p.mesh.v.length / 9);
    if (Math.max(...tris) > MESHPART_MAX_TRI) throw new Error(`Satu mesh maks ${MESHPART_MAX_TRI} segitiga. Turunkan detail/sides.`);
    const name = String(a.name || "Model").slice(0, 50);
    const form = new FormData();
    form.append("request", JSON.stringify({
      assetType: "Model", displayName: name, description: "Dibuat dengan RoStudio",
      creationContext: { creator: creator.isGroup ? { groupId: creator.id } : { userId: creator.id } }
    }));
    form.append("fileContent", new Blob([buildGlb(list, num(a.creaseAngle, 45))], { type: "model/gltf-binary" }), "mesh.glb");
    op = await call("assets", { method: "POST", body: form });
    await store().setJSON(`creator:${sess.data.deviceId}`, creator);
    info = {
      name, meshpart: list.length, segitiga: tris.reduce((x, y) => x + y, 0),
      data: list.map((p) => ({ n: p.name, s: p.size, p: p.pos, c: p.color, m: p.material, t: p.tr }))
    };
  }

  const { data, ...summary } = info;
  const opId = op.operationId || String(op.path || "").split("/").pop();
  if (data) await store().setJSON(jobKey(opId), info);
  for (let i = 0; !op.done && i < 4; i++) { await sleep(1200); op = await call(`operations/${enc(opId)}`); }
  if (!op.done) return { ...summary, status: "diproses", operationId: opId, note: "Panggil lagi dengan operationId ini." };
  if (op.error) throw new Error(`Upload ditolak: ${op.error.message || JSON.stringify(op.error)}`);
  const assetId = op.response?.assetId;
  const f = (x) => x.map((n) => Math.round(n * 1000) / 1000).join(",");
  const rows = (data || []).map((d) =>
    `  {${JSON.stringify(d.n)},Vector3.new(${f(d.s)}),Vector3.new(${f(d.p)}),${JSON.stringify(d.c)},${JSON.stringify(d.m)},${d.t}},`);
  const commandBar = [
    `local model = game:GetService("InsertService"):LoadAsset(${assetId})`,
    `model.Name = ${JSON.stringify(summary.name || "Model")}`,
    `local data = {`, ...rows, `}`,
    `for _, d in data do`,
    `  local m = model:FindFirstChild(d[1], true)`,
    `  if m and m:IsA("MeshPart") then`,
    `    m.Size, m.CFrame, m.Material = d[2], CFrame.new(d[3]), Enum.Material[d[5]]`,
    `    m.Color = string.sub(d[4], 1, 1) == "#" and Color3.fromHex(d[4]) or BrickColor.new(d[4]).Color`,
    `    m.Transparency, m.Anchored = d[6], true`,
    `  else warn("Tidak ketemu: " .. d[1]) end`,
    `end`,
    `model.Parent = workspace`
  ].join("\n");
  return { ...summary, status: "selesai", assetId, commandBar };
}

function meshMat([x, y, z]) {
  const k = Math.PI / 180;
  const a = Math.cos(x * k), b = Math.sin(x * k), c = Math.cos(y * k), d = Math.sin(y * k), e = Math.cos(z * k), f = Math.sin(z * k);
  return [[c * e, -c * f, d], [a * f + b * e * d, a * e - b * f * d, -b * c], [b * f - a * e * d, b * e + a * f * d, a * c]];
}
function angles(r, u, b) {
  const k = 180 / Math.PI, m02 = Math.max(-1, Math.min(1, b[0]));
  if (Math.abs(m02) > 0.99999) return [Math.atan2(u[2], u[1]) * k, Math.asin(m02) * k, 0];
  return [Math.atan2(-b[1], b[2]) * k, Math.asin(m02) * k, Math.atan2(-u[0], r[0]) * k];
}
function triangle(a, b, c, base) {
  let ab = vsub(b, a), ac = vsub(c, a), bc = vsub(c, b);
  const x = dot(ab, ab), y = dot(ac, ac), z = dot(bc, bc);
  if (x > y && x > z) [a, c] = [c, a];
  else if (y > z && y > x) [a, b] = [b, a];
  ab = vsub(b, a); ac = vsub(c, a); bc = vsub(c, b);
  const n = cross(ac, ab);
  if (vlen(n) < 1e-4) return [];
  const right = unit(n), up = unit(cross(bc, right)), back = unit(bc);
  const h = Math.abs(dot(ab, up));
  const wedge = (p, q, len, r, bk) => ({ ...base, pos: vmul(vadd(p, q), 0.5), size: [0.05, h, len], rot: angles(r, up, bk) });
  return [
    wedge(a, b, Math.abs(dot(ab, back)), right, back),
    wedge(a, c, Math.abs(dot(ac, back)), vmul(right, -1), vmul(back, -1))
  ].filter((w) => w.size[1] > 0.001 && w.size[2] > 0.001);
}

// Generator bentuk: semuanya menghasilkan rings untuk loftMesh
function shapeRings(a) {
  const kind = String(a.kind || "");
  const sides = Math.round(Math.min(32, Math.max(3, Number(a.sides) || 12)));
  const o = Array.isArray(a.position) && a.position.length === 3 ? a.position.map(Number) : [0, 0, 0];
  const pts = (list, len, min, label) => {
    if (!Array.isArray(list) || list.length < min || list.some((p) => !Array.isArray(p) || p.length !== len || !p.every(Number.isFinite)))
      throw new Error(label);
    return list;
  };
  const circle = (c, u, v, r) => Array.from({ length: sides }, (_, i) => {
    const t = (i / sides) * Math.PI * 2;
    return vadd(c, vadd(vmul(u, Math.cos(t) * r), vmul(v, Math.sin(t) * r)));
  });

  if (kind === "revolve") { // vas, roda, rudal: profile = [[radius, y], ...]
    const prof = pts(a.profile, 2, 2, "profile: minimal 2 titik [radius, y].");
    return prof.map(([r, y]) => circle(vadd(o, [0, y, 0]), [1, 0, 0], [0, 0, 1], Math.max(0.001, r)));
  }
  if (kind === "tube") { // pipa, tanduk, ekor: path = [[x,y,z], ...]
    const path = pts(a.path, 3, 2, "path: minimal 2 titik [x,y,z].");
    const r0 = Math.max(0.05, Number(a.radius) || 1);
    const r1 = Math.max(0.001, Number(a.endRadius ?? r0));
    let u = null;
    return path.map((p, i) => {
      const t = unit(vsub(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)]));
      // parallel transport supaya pipa tidak terpuntir
      let w = u ? vsub(u, vmul(t, dot(u, t))) : cross(t, Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]);
      if (vlen(w) < 1e-6) w = cross(t, [0, 0, 1]);
      u = unit(w);
      return circle(vadd(o, p), u, cross(t, u), r0 + (r1 - r0) * (i / (path.length - 1)));
    });
  }
  if (kind === "extrude") { // logo, sayap, pelat: polygon = [[x,z], ...]
    const poly = pts(a.polygon, 2, 3, "polygon: minimal 3 titik [x,z].");
    const height = Math.max(0.05, Number(a.height) || 4);
    const taper = Math.max(0.001, Number(a.taper ?? 1));
    const twist = (Number(a.twist) || 0) * Math.PI / 180;
    const steps = twist ? Math.min(16, Math.max(2, Math.ceil(Math.abs(twist) / 0.26))) : 1;
    const cx = poly.reduce((x, p) => x + p[0], 0) / poly.length;
    const cz = poly.reduce((x, p) => x + p[1], 0) / poly.length;
    return Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps, k = 1 + (taper - 1) * t, c = Math.cos(twist * t), sn = Math.sin(twist * t);
      return poly.map(([x, z]) => {
        const dx = (x - cx) * k, dz = (z - cz) * k;
        return vadd(o, [cx + dx * c - dz * sn, height * t, cz + dx * sn + dz * c]);
      });
    });
  }
  const R = Math.max(0.05, Number(a.radius) || 2);
  if (kind === "sphere" || kind === "rock") {
    const stacks = Math.max(4, Math.round(sides / 2));
    const noise = kind === "rock" ? Math.min(0.6, Math.max(0, Number(a.noise ?? 0.25))) : 0;
    const seed = Number(a.seed) || 1;
    return Array.from({ length: stacks + 1 }, (_, i) => {
      const t = Math.PI * (i / stacks);
      return circle([0, -Math.cos(t), 0], [1, 0, 0], [0, 0, 1], Math.max(0.001, Math.sin(t))).map((d) => {
        const k = 1 + noise * Math.sin(d[0] * 3.1 + seed) * Math.sin(d[1] * 4.3 + seed * 2) * Math.sin(d[2] * 3.7 + seed * 3) * 2;
        return vadd(o, vmul(d, R * k));
      });
    });
  }
  if (kind === "torus") {
    const r = Math.max(0.05, Number(a.tubeRadius) || R / 4);
    return Array.from({ length: sides }, (_, i) => {
      const t = (i / sides) * Math.PI * 2, d = [Math.cos(t), 0, Math.sin(t)];
      return circle(vadd(o, vmul(d, R)), d, [0, 1, 0], r);
    });
  }
  if (kind === "roundedbox") {
    const w = Math.max(0.1, Number(a.width) || 4), h = Math.max(0.1, Number(a.height) || 2), d = Math.max(0.1, Number(a.depth) || 4);
    const b = Math.min(w / 2, h / 2, d / 2, Math.max(0.01, Number(a.bevel ?? 0.4))) * 0.999;
    const ring = (y, inset) => [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]].flatMap(([sx, sz, q]) =>
      Array.from({ length: 5 }, (_, i) => {
        const t = (q + i / 4) * Math.PI / 2;
        return vadd(o, [sx * (w / 2 - b) + Math.cos(t) * (b - inset), y, sz * (d / 2 - b) + Math.sin(t) * (b - inset)]);
      }));
    const curve = [0, 1, 2, 3].map((i) => (i / 3) * Math.PI / 2);
    return [
      ...curve.map((t) => ring(-h / 2 + b * (1 - Math.cos(t)), b * (1 - Math.sin(t)))),
      ...curve.reverse().map((t) => ring(h / 2 - b * (1 - Math.cos(t)), b * (1 - Math.sin(t))))
    ];
  }
  throw new Error("kind harus revolve, tube, extrude, sphere, rock, torus, atau roundedbox.");
}

// Dua segitiga siku-siku yang membentuk persegi panjang = 1 Block (hemat part)
function asRect(t1, t2, base) {
  const same = (p, q) => vlen(vsub(p, q)) < 1e-3;
  const only1 = t1.filter((p) => !t2.some((q) => same(p, q)));
  const only2 = t2.filter((p) => !t1.some((q) => same(p, q)));
  if (only1.length !== 1 || only2.length !== 1) return null;
  const corner = only1[0];
  const [b, c] = t1.filter((p) => p !== corner);
  const e1 = vsub(b, corner), e2 = vsub(c, corner);
  const l1 = vlen(e1), l2 = vlen(e2);
  if (l1 < 1e-3 || l2 < 1e-3 || Math.abs(dot(e1, e2)) / (l1 * l2) > 1e-3) return null;
  if (!same(only2[0], vadd(b, e2))) return null;
  const up = unit(e1), back = unit(e2);
  return { ...base, shape: "Block", pos: vmul(vadd(b, c), 0.5), size: [0.05, l1, l2], rot: angles(cross(up, back), up, back) };
}

function convert(scene) {
  let total = 0;
  const parts = [];
  for (const p of scene.parts || []) {
    if (!p.mesh?.v) { parts.push(p); continue; }
    const v = p.mesh.v, m = meshMat(p.rot || [0, 0, 0]);
    total += v.length / 9;
    if (total > MAX_TRI) throw new Error(`Mesh terlalu padat (maks ${MAX_TRI} segitiga). Kurangi detail atau hapus sebagian mesh.`);
    const point = (i) => {
      const s = [v[i] * p.size[0], v[i + 1] * p.size[1], v[i + 2] * p.size[2]];
      return vadd(p.pos, m.map((row) => dot(row, s)));
    };
    const base = { name: p.name, cls: "Part", shape: "Wedge", color: p.color, material: p.material, tr: p.tr, anchored: p.anchored, canCollide: p.canCollide, group: p.group || p.name };
    for (let i = 0; i + 8 < v.length; i += 9) {
      const t1 = [point(i), point(i + 3), point(i + 6)];
      if (i + 17 < v.length) {
        const rect = asRect(t1, [point(i + 9), point(i + 12), point(i + 15)], base);
        if (rect) { parts.push(rect); i += 9; continue; }
      }
      parts.push(...triangle(...t1, base));
    }
  }
  return { ...scene, parts };
}

async function bridgeGuard(sess) {
  const b = await store().get(`bridge:${sess.data.deviceId}`, { type: "json" });
  if (!b?.pairToken || Date.now() - (b.lastSeen || 0) > 45000)
    throw new Error("Studio Bridge offline. Buka aplikasi RoStudio dan tekan Turn On.");
  return b;
}
async function enqueue(sess, action, args) {
  const id = `${String(Date.now()).padStart(13, "0")}-${rand(4)}`;
  await store().setJSON(`bridgeq:${sess.data.deviceId}:${id}`, { id, action, args, createdAt: Date.now(), status: "sent" });
  return { queued: true, commandId: id };
}
async function waitResult(id, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const r = await store().get(`bridge-result:${id}`, { type: "json" });
    if (r) { try { await store().delete(`bridge-result:${id}`); } catch { /* abaikan */ } return r; }
    await sleep(350);
  }
  return null;
}
async function enqueueWait(sess, action, args, ms = 4500) {
  const q = await enqueue(sess, action, args);
  const r = await waitResult(q.commandId, ms);
  if (!r) return { status: "pending", commandId: q.commandId, note: `Belum ada balasan dalam ${ms} ms.` };
  if (r.status === "error") throw new Error(`App menolak: ${r.result}`);
  return { status: "success", commandId: q.commandId, result: r.result };
}

async function createMesh(a, sess) {
  await bridgeGuard(sess);
  const part = loftMesh(a);
  const scene = await fetchScene(sess);
  const parts = (scene.parts || []).filter((p) => p.name !== part.name);
  const total = [...parts, part].reduce((x, p) => x + (p.mesh?.v?.length || 0) / 9, 0);
  if (total > MAX_TRI) throw new Error(`Total ${total} segitiga, maks ${MAX_TRI}. Turunkan detail atau jumlah ring.`);
  part.id = `mesh-${Date.now().toString(36)}-${rand(3)}`;
  const r = await enqueueWait(sess, "load_saved_scene", { scene: { ...scene, parts: [...parts, part] } }, W);
  return { ...r, name: part.name, segitiga: part.mesh.v.length / 9, verts: part.mesh.meta.verts, area: Math.round(part.mesh.meta.area * 100) / 100 };
}

async function editMesh(a, sess) {
  await bridgeGuard(sess);
  const scene = await fetchScene(sess);
  const target = (scene.parts || []).find((p) => p.name === a.name);
  if (!target || !target.mesh) throw new Error(`Mesh tidak ditemukan: ${a.name}`);
  const op = String(a.op || "");
  let v = target.mesh.v.slice();
  switch (op) {
    case "scale": {
      const s = [num(a.sx, 1), num(a.sy, 1), num(a.sz, 1)];
      for (let i = 0; i < v.length; i++) v[i] *= s[i % 3];
      break;
    }
    case "rotateY": {
      const r = num(a.deg, 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
      const [sx, , sz] = target.size;
      for (let i = 0; i < v.length; i += 3) {
        const x = v[i] * sx, z = v[i + 2] * sz;
        v[i] = (x * c + z * s) / sx; v[i + 2] = (-x * s + z * c) / sz;
      }
      break;
    }
    case "flattenY": {
      const k = num(a.k, 0.5);
      for (let i = 1; i < v.length; i += 3) v[i] *= k;
      break;
    }
    case "subdivide": {
      const factor = Math.round(Math.min(3, Math.max(1, num(a.factor, 2))));
      if (factor > 1) {
        let out = v;
        for (let f = 0; f < factor - 1; f++) {
          const nv = [];
          for (let i = 0; i + 8 < out.length; i += 9) {
            const A = [out[i], out[i + 1], out[i + 2]], B = [out[i + 3], out[i + 4], out[i + 5]], C = [out[i + 6], out[i + 7], out[i + 8]];
            const ab = lerp3(A, B, 0.5), bc = lerp3(B, C, 0.5), ca = lerp3(C, A, 0.5);
            nv.push(...A, ...ab, ...ca, ...ab, ...B, ...bc, ...ca, ...bc, ...C, ...ab, ...bc, ...ca);
          }
          out = nv;
        }
        v = out;
      }
      break;
    }
    case "translate": {
      const t = vec(a.offset, [0, 0, 0]);
      target.pos = vadd(target.pos, t); // offset dalam stud
      break;
    }
    default: throw new Error(`op tidak dikenal: ${op}. Pilihan: scale, rotateY, flattenY, subdivide, translate.`);
  }
  const triCount = v.length / 9;
  const rest = (scene.parts || []).filter((p) => p.name !== a.name);
  const newPart = { ...target, mesh: { ...target.mesh, v } };
  const total = [...rest, newPart].reduce((x, p) => x + (p.mesh?.v?.length || 0) / 9, 0);
  if (total > MAX_TRI) throw new Error(`Total ${total} segitiga melebihi ${MAX_TRI}.`);
  await enqueueWait(sess, "load_saved_scene", { scene: { ...scene, parts: [...rest, newPart] } }, W);
  return { ok: true, name: a.name, op, tris: triCount, totalTris: total };
}

async function meshInfo(a, sess) {
  await bridgeGuard(sess);
  const scene = await fetchScene(sess);
  const target = (scene.parts || []).find((p) => p.name === a.name);
  if (!target) throw new Error(`Part tidak ditemukan: ${a.name}`);
  if (!target.mesh) return { name: a.name, hasMesh: false, shape: target.shape || "Block" };
  const v = target.mesh.v, triCount = v.length / 9;
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < v.length; i += 3) for (let k = 0; k < 3; k++) {
    if (v[i + k] < lo[k]) lo[k] = v[i + k];
    if (v[i + k] > hi[k]) hi[k] = v[i + k];
  }
  return {
    name: a.name, hasMesh: true, tris: triCount,
    bbox: { min: lo, max: hi, size: [0, 1, 2].map((k) => hi[k] - lo[k]) },
    worldSize: target.size, worldPos: target.pos,
    smooth: target.mesh.smooth !== false,
    material: target.material, color: target.color
  };
}

// ===== MESH -> MeshPart lewat Luau (EditableMesh) =====
function meshLuauCode(scene, { name, upload = false } = {}) {
  const list = (scene.parts || []).filter((p) => p.mesh?.v && (!name || p.name === name));
  if (!list.length) throw new Error("Tidak ada mesh di scene.");
  const r3 = (x) => Math.round(Number(x) * 1000) / 1000;
  const lua = (s) => '"' + String(s).replace(/[\\"]/g, "\\$&").replace(/[\r\n]+/g, " ") + '"';
  const rows = list.map((p) => {
    const v = p.mesh.v.map((x, i) => r3(x * p.size[i % 3]));
    return `{n=${lua(p.name)},p={${p.pos.map(r3)}},r={${(p.rot || [0, 0, 0]).map(r3)}},` +
      `cc=${p.canCollide !== false},c=${lua(p.color)},m=${lua(p.material)},t=${Number(p.tr) || 0},s=${p.mesh.smooth !== false},v={${v}}}`;
  });
  return `local AS = game:GetService("AssetService")
local UPLOAD = ${upload === true}
local data = {
${rows.join(",\n")}
}
for _, d in data do
  local em = AS:CreateEditableMesh()
  local ids, mn, mx = {}, Vector3.one * math.huge, -Vector3.one * math.huge
  local function vertex(i)
    local p = Vector3.new(d.v[i], d.v[i + 1], d.v[i + 2])
    mn, mx = mn:Min(p), mx:Max(p)
    if not d.s then return em:AddVertex(p) end
    local key = tostring(p)
    ids[key] = ids[key] or em:AddVertex(p)
    return ids[key]
  end
  for i = 1, #d.v, 9 do
    local a, b, c = vertex(i), vertex(i + 3), vertex(i + 6)
    if a ~= b and b ~= c and a ~= c then em:AddTriangle(a, b, c) end
  end
  local content = Content.fromObject(em)
  if UPLOAD then
    local ok, result, id = pcall(AS.CreateAssetAsync, AS, em, Enum.AssetType.Mesh, { Name = d.n })
    if ok and result == Enum.CreateAssetResult.Success then
      content = Content.fromAssetId(id)
    else
      warn("Upload gagal, mesh sementara:", d.n, result)
    end
  end
  local part = AS:CreateMeshPartAsync(content)
  part.Name, part.Transparency, part.Anchored = d.n, d.t, true
  part.CanCollide = d.cc
  part.Color = BrickColor.new(d.c).Color
  pcall(function() part.Material = Enum.Material[d.m] end)
  part.CFrame = CFrame.new(d.p[1], d.p[2], d.p[3])
    * CFrame.Angles(math.rad(d.r[1]), math.rad(d.r[2]), math.rad(d.r[3]))
    * CFrame.new((mn + mx) / 2)
  part.Parent = workspace
end`;
}

// ============================================================
// TOOL LIST
// ============================================================
function toolList() {
  const partProps = {
    name: { type: "string", description: "Nama unik part." },
    shape: { type: "string", enum: ["Block", "Ball", "Cylinder", "Wedge"] },
    size: { type: "string", description: "Panjang X,tinggi Y,lebar Z. Contoh: 4,1,2" },
    position: { type: "string", description: "Titik TENGAH part: x,y,z." },
    rotation: { type: "string", description: "x,y,z derajat." },
    color: { type: "string", description: "BrickColor, mis. Bright blue / White / Medium stone grey" },
    transparency: { type: "number", description: "0 (padat) sampai 1 (hilang)" },
    material: { type: "string", description: "Plastic, Neon, Glass, Metal, Wood, Concrete, Grass, Ice" },
    anchored: { type: "boolean" },
    canCollide: { type: "boolean" },
    parent: { type: "string" }
  };
  const scriptProps = {
    name: { type: "string" },
    type: { type: "string", enum: ["Script", "LocalScript", "ModuleScript"] },
    source: { type: "string" },
    parent: { type: "string" }
  };
  const remoteProps = {
    name: { type: "string" },
    type: { type: "string", enum: ["RemoteEvent", "RemoteFunction", "BindableEvent", "BindableFunction"] },
    parent: { type: "string" }
  };
  const guiProps = {
    name: { type: "string" },
    type: { type: "string", enum: ["ScreenGui", "Frame", "TextLabel", "TextButton", "TextBox", "ImageLabel", "ImageButton", "ScrollingFrame"] },
    size: { type: "string" },
    position: { type: "string" },
    text: { type: "string" },
    backgroundColor: { type: "string" },
    textColor: { type: "string" },
    parent: { type: "string" }
  };
  const ns = (props, req) => ({ type: "object", properties: props, ...(req ? { required: req } : {}) });
  return [
    { name: "studio_create_mesh", description: "Buat mesh halus (bodi mobil, pesawat, kapal, batu, atap lengkung) dari penampang. rings = 2+ penampang berurutan sepanjang benda; tiap ring = titik [x,y,z] koordinat dunia, jumlah dan urutan titiknya sama, mengelilingi bentuk. detail 1-6 menghaluskan antar-ring (Catmull-Rom). closedLoop=true untuk bentuk cincin. Total semua mesh di scene maks 1500 segitiga.", inputSchema: ns({ name: { type: "string" }, rings: { type: "array", items: { type: "array", items: { type: "array", items: { type: "number" } } } }, detail: { type: "number" }, color: { type: "string" }, material: { type: "string" }, transparency: { type: "number" }, smooth: { type: "boolean" }, closeCap: { type: "boolean" }, closedLoop: { type: "boolean" } }, ["name", "rings"]) },
    { name: "studio_create_shape", description: "Buat mesh tanpa hitung ring. kind=revolve (profile [[radius,y]]), tube (path [[x,y,z]], radius, endRadius), extrude (polygon [[x,z]], height, bevel, taper, twist), blade (polygon [[x,y]], depth, bevel), helix (radius, height, turns, tubeRadius). deform {scale, taper, twist, bend}, rotation [x,y,z]. sides 3-32. position = titik asal. Maks 1500 segitiga total.", inputSchema: ns({ name: { type: "string" }, kind: { type: "string", enum: ["revolve", "tube", "extrude", "sphere", "rock", "torus", "roundedbox", "blade", "helix"] }, turns: { type: "number" }, rotation: { type: "array", items: { type: "number" } }, deform: { type: "object" }, width: { type: "number" }, depth: { type: "number" }, bevel: { type: "number" }, noise: { type: "number" }, seed: { type: "number" }, tubeRadius: { type: "number" }, profile: { type: "array", items: { type: "array", items: { type: "number" } } }, path: { type: "array", items: { type: "array", items: { type: "number" } } }, polygon: { type: "array", items: { type: "array", items: { type: "number" } } }, position: { type: "array", items: { type: "number" } }, sides: { type: "number" }, radius: { type: "number" }, endRadius: { type: "number" }, height: { type: "number" }, taper: { type: "number" }, twist: { type: "number" }, detail: { type: "number" }, color: { type: "string" }, material: { type: "string" }, transparency: { type: "number" } }, ["name", "kind"]) },
    { name: "studio_upload_meshpart", description: "Buat MeshPart ASLI (permukaan halus) dan upload ke akun Roblox user. Model multi-bagian: parts=[{name, kind|rings, color, material, position, repeat (putar keliling sumbu Y), mirrorX}]. kind: revolve (profile [[r,y]]), tube (path, radius, endRadius), extrude (polygon [[x,z]], height, bevel), blade (polygon [[x,y]], depth=tebal, bevel=lebar mata), helix (radius, height, turns, tubeRadius), sphere, rock, torus, roundedbox. Tiap part boleh rotation [x,y,z] derajat, creaseAngle, deform {scale:[x,y,z], taper, twist, bend} (derajat, sepanjang Y), dan array {count, offset:[x,y,z]}. creatorId cukup sekali. API key perlu izin asset read+write. Hasil: assetId dan kode command bar. Maks 20000 segitiga.", inputSchema: ns({ name: { type: "string" }, creatorId: { type: "string" }, isGroup: { type: "boolean" }, operationId: { type: "string" }, parts: { type: "array", items: { type: "object" } }, rings: { type: "array", items: { type: "array", items: { type: "array", items: { type: "number" } } } }, kind: { type: "string", enum: ["revolve", "tube", "extrude", "sphere", "rock", "torus", "roundedbox", "blade", "helix"] }, turns: { type: "number" }, rotation: { type: "array", items: { type: "number" } }, deform: { type: "object" }, width: { type: "number" }, depth: { type: "number" }, bevel: { type: "number" }, noise: { type: "number" }, seed: { type: "number" }, tubeRadius: { type: "number" }, profile: { type: "array", items: { type: "array", items: { type: "number" } } }, path: { type: "array", items: { type: "array", items: { type: "number" } } }, polygon: { type: "array", items: { type: "array", items: { type: "number" } } }, position: { type: "array", items: { type: "number" } }, sides: { type: "number" }, radius: { type: "number" }, endRadius: { type: "number" }, height: { type: "number" }, taper: { type: "number" }, twist: { type: "number" }, detail: { type: "number" }, creaseAngle: { type: "number" }, color: { type: "string" }, material: { type: "string" }, closeCap: { type: "boolean" }, closedLoop: { type: "boolean" } }) },
    { name: "studio_mesh_edit", description: "Edit mesh tanpa regenerasi: scale (sx,sy,sz), rotateY (deg), flattenY (k), subdivide (factor 1-3), translate (offset x,y,z).", inputSchema: ns({ name: { type: "string" }, op: { type: "string", enum: ["scale", "rotateY", "flattenY", "subdivide", "translate"] }, sx: { type: "number" }, sy: { type: "number" }, sz: { type: "number" }, deg: { type: "number" }, k: { type: "number" }, factor: { type: "number" }, offset: { type: "string" } }, ["name", "op"]) },
    { name: "studio_mesh_info", description: "Statistik mesh: jumlah segitiga, bbox, material.", inputSchema: ns({ name: { type: "string" } }, ["name"]) },
    { name: "studio_mesh_luau", description: "Kode Luau untuk Command Bar yang membuat mesh di scene jadi MeshPart. upload=true supaya permanen.", inputSchema: ns({ name: { type: "string" }, upload: { type: "boolean" } }) },
    { name: "studio_get_skill", description: "BACA DULU sebelum membangun. Tanpa name = daftar skill. Baca juga skill quality; untuk script: leaderboard, obby_script, sprint_ui, monster.", inputSchema: ns({ name: { type: "string" } }) },
    { name: "get_universe", description: "Info universe Roblox.", inputSchema: ns({ universe_id: { type: "string" } }, ["universe_id"]) },
    { name: "get_place", description: "Info place Roblox.", inputSchema: ns({ universe_id: { type: "string" }, place_id: { type: "string" } }, ["universe_id", "place_id"]) },
    { name: "datastore_get", description: "Baca Standard DataStore.", inputSchema: ns({ universe_id: { type: "string" }, datastore: { type: "string" }, key: { type: "string" }, scope: { type: "string" } }, ["universe_id", "datastore", "key"]) },
    { name: "datastore_set", description: "Tulis Standard DataStore.", inputSchema: ns({ universe_id: { type: "string" }, datastore: { type: "string" }, key: { type: "string" }, scope: { type: "string" }, value: { type: "string" } }, ["universe_id", "datastore", "key", "value"]) },
    { name: "run_luau", description: "Luau headless lewat Open Cloud.", inputSchema: ns({ universe_id: { type: "string" }, place_id: { type: "string" }, script: { type: "string" } }, ["universe_id", "place_id", "script"]) },
    { name: "get_luau_task", description: "Cek run_luau yang belum selesai.", inputSchema: ns({ task_path: { type: "string" } }, ["task_path"]) },
    { name: "studio_status", description: "Cek apakah app terhubung.", inputSchema: ns({}) },
    { name: "studio_review_scene", description: "Review scene.", inputSchema: ns({}) },
    { name: "studio_create_part", description: "Buat satu Part.", inputSchema: ns(partProps) },
    { name: "studio_batch_parts", description: "Buat banyak Part (maks 500).", inputSchema: ns({ parts: { type: "array", items: { type: "object", properties: partProps } } }, ["parts"]) },
    { name: "studio_update_part", description: "Update Part.", inputSchema: ns({ ...partProps }, ["name"]) },
    { name: "studio_delete_part", description: "Hapus Part.", inputSchema: ns({ name: { type: "string" } }, ["name"]) },
    { name: "studio_clone_part", description: "Clone Part.", inputSchema: ns({ name: { type: "string" }, newName: { type: "string" }, offset: { type: "string" } }, ["name"]) },
    { name: "studio_move_part", description: "Pindah Part.", inputSchema: ns({ name: { type: "string" }, position: { type: "string" } }, ["name", "position"]) },
    { name: "studio_scale_part", description: "Ubah ukuran Part.", inputSchema: ns({ name: { type: "string" }, size: { type: "string" } }, ["name", "size"]) },
    { name: "studio_rotate_part", description: "Rotasi Part.", inputSchema: ns({ name: { type: "string" }, rotation: { type: "string" } }, ["name", "rotation"]) },
    { name: "studio_clear_scene", description: "Hapus semua Part.", inputSchema: ns({}) },
    { name: "studio_create_model", description: "WAJIB dipakai untuk benda yang terdiri dari beberapa part (rumah, pohon, mobil) supaya jadi satu Model dan Workspace rapi.", inputSchema: ns({ name: { type: "string" }, parts: { type: "array", items: { type: "object", properties: partProps } } }, ["name", "parts"]) },
    { name: "studio_group_parts", description: "Group Part jadi Model.", inputSchema: ns({ name: { type: "string" }, partNames: { type: "array", items: { type: "string" } } }, ["name", "partNames"]) },
    { name: "studio_create_script", description: "Buat Script/LocalScript/ModuleScript. Remote harus dibuat dulu dengan studio_create_remote; script dilarang membuat Remote via Instance.new, cukup WaitForChild.", inputSchema: ns(scriptProps, ["name", "type", "source"]) },
    { name: "studio_update_script", description: "Update Script.", inputSchema: ns({ name: { type: "string" }, source: { type: "string" } }, ["name", "source"]) },
    { name: "studio_delete_script", description: "Hapus Script.", inputSchema: ns({ name: { type: "string" } }, ["name"]) },
    { name: "studio_list_scripts", description: "List Script.", inputSchema: ns({}) },
    { name: "studio_create_remote", description: "WAJIB dipakai untuk membuat RemoteEvent/RemoteFunction/BindableEvent sebagai objek nyata (default di ReplicatedStorage). JANGAN membuatnya dengan Instance.new di dalam script. Buat remote dulu, baru script yang memakainya lewat ReplicatedStorage:WaitForChild(\"Nama\").", inputSchema: ns(remoteProps, ["name", "type"]) },
    { name: "studio_delete_remote", description: "Hapus Remote.", inputSchema: ns({ name: { type: "string" } }, ["name"]) },
    { name: "studio_list_remotes", description: "List Remote.", inputSchema: ns({}) },
    { name: "studio_create_gui", description: "Buat GUI.", inputSchema: ns(guiProps, ["name", "type"]) },
    { name: "studio_delete_gui", description: "Hapus GUI.", inputSchema: ns({ name: { type: "string" } }, ["name"]) },
    { name: "studio_create_folder", description: "Buat Folder/Model.", inputSchema: ns({ name: { type: "string" }, type: { type: "string", enum: ["Folder", "Model"] } }, ["name"]) },
    { name: "studio_create_light", description: "PointLight di Part.", inputSchema: ns({ name: { type: "string" }, parentPart: { type: "string" }, color: { type: "string" }, brightness: { type: "number" }, range: { type: "number" } }, ["name", "parentPart"]) },
    { name: "studio_set_lighting", description: "Atur Lighting.", inputSchema: ns({ ambient: { type: "string" }, brightness: { type: "number" }, clockTime: { type: "number" }, fogColor: { type: "string" } }) },
    { name: "studio_set_attribute", description: "Set atribut Part.", inputSchema: ns({ name: { type: "string" }, attr: { type: "string" }, value: { type: "string" } }, ["name", "attr", "value"]) },
    { name: "studio_get_scene", description: "Ambil scene JSON.", inputSchema: ns({}) },
    { name: "studio_save_scene", description: "Simpan scene ke slot lokal app.", inputSchema: ns({ slot: { type: "string" } }) },
    { name: "studio_load_scene", description: "Muat scene dari slot lokal app.", inputSchema: ns({ slot: { type: "string" } }) },
    { name: "studio_get_stats", description: "Statistik scene.", inputSchema: ns({}) },
    { name: "studio_find_part", description: "Cari part.", inputSchema: ns({ query: { type: "string" } }, ["query"]) },
    { name: "studio_undo", description: "Undo.", inputSchema: ns({}) },
    { name: "studio_measure", description: "Jarak 2 part.", inputSchema: ns({ part1: { type: "string" }, part2: { type: "string" } }, ["part1", "part2"]) },
    { name: "studio_set_camera", description: "Atur kamera editor.", inputSchema: ns({ x: { type: "number" }, y: { type: "number" }, z: { type: "number" }, distance: { type: "number" }, theta: { type: "number" }, phi: { type: "number" } }) },
    { name: "studio_preview_scene", description: "Mode preview.", inputSchema: ns({}) },
    { name: "studio_save_version", description: "Simpan scene aktif ke SAVED version dengan nama + tanggal. Bisa dipublish jadi Published lewat studio_publish_saved.", inputSchema: ns({ name: { type: "string", description: "Nama saved, mis. 'Rumah v1'" } }, ["name"]) },
    { name: "studio_list_saved", description: "Daftar Saved version (nama, tanggal, jumlah part/script).", inputSchema: ns({}) },
    { name: "studio_load_saved", description: "Muat Saved version ke editor (by id).", inputSchema: ns({ saved_id: { type: "string" } }, ["saved_id"]) },
    { name: "studio_delete_saved", description: "Hapus Saved version.", inputSchema: ns({ saved_id: { type: "string" } }, ["saved_id"]) },
    { name: "studio_publish_saved", description: "Publish Saved version ke Roblox place. Pakai API Key user. Default version_type=Published (langsung live).", inputSchema: ns({ session: { type: "string" }, universe_id: { type: "string" }, place_id: { type: "string" }, saved_id: { type: "string", description: "ID Saved yang mau dipublish" }, version_type: { type: "string", enum: ["Saved", "Published"] } }, ["session", "universe_id", "place_id", "saved_id"]) },
    { name: "studio_list_places", description: "Daftar experience publik milik akun yang login.", inputSchema: ns({ session: { type: "string" } }, ["session"]) },
    { name: "studio_export_file", description: "Simpan scene aktif di app RoStudio sebagai file project (muncul di Saved, bisa di-export ke baseplate baru/saved atau di-publish). Panggil setelah selesai membangun.", inputSchema: ns({ name: { type: "string" }, description: { type: "string" } }, ["name"]) },
    { name: "studio_set_anchored", description: "Anchor / unanchor satu part. Part bergerak (kendaraan, monster, pintu fisika) harus unanchored.", inputSchema: ns({ name: { type: "string" }, anchored: { type: "boolean" } }, ["name"]) },
    { name: "studio_create_animation", description: "Animasi keyframe untuk satu part (menjadi Script TweenService bernama Anim_<part>, bisa di-preview di app). keys: JSON array [{\"t\":0,\"pos\":[x,y,z],\"rot\":[rx,ry,rz]}, ...] dengan t naik, min. 2 key.", inputSchema: ns({ part: { type: "string" }, keys: { type: "string" }, loop: { type: "boolean" } }, ["part", "keys"]) },
    { name: "studio_export_rbxlx", description: "Export scene jadi .rbxlx XML.", inputSchema: ns({ scene: { type: "string" } }) },
    { name: "studio_publish", description: "Publish scene aktif (bukan Saved) ke Roblox place. Untuk publish dari Saved pakai studio_publish_saved.", inputSchema: ns({ session: { type: "string" }, universe_id: { type: "string" }, place_id: { type: "string" }, scene: { type: "string" }, version_type: { type: "string", enum: ["Saved", "Published"] } }, ["session", "universe_id", "place_id"]) }
  ];
}

// ============================================================
// BRIDGE SPEC
// ============================================================
const TRUTHY = (v) => v === true || String(v).toLowerCase() === "true";
const SHAPES = { block: "Block", ball: "Ball", sphere: "Ball", cylinder: "Cylinder", wedge: "Wedge" };
const v3s = (v, def, lo, hi) => vec(v, def).map((n) => Math.min(hi, Math.max(lo, n))).map(f2).join(",");
const normPart = (p = {}) => ({
  name: String(p.name || "Part").slice(0, 80),
  shape: SHAPES[String(p.shape || "Block").toLowerCase()] || "Block",
  size: v3s(p.size, [4, 1, 2], 0.05, 2048),
  position: v3s(p.position, [0, 5, 0], -100000, 100000),
  rotation: v3s(p.rotation, [0, 0, 0], -360, 360),
  color: String(p.color || "Bright blue"),
  transparency: Math.min(1, Math.max(0, Number(p.transparency) || 0)),
  material: String(p.material || "Plastic"),
  anchored: p.anchored === undefined ? true : TRUTHY(p.anchored),
  canCollide: p.canCollide === undefined ? true : TRUTHY(p.canCollide),
  parent: String(p.parent || "Workspace")
});
const normParts = (arr) => {
  if (!Array.isArray(arr) || !arr.length) throw new Error("parts wajib array berisi minimal 1 part.");
  if (arr.length > 500) throw new Error("Maksimal 500 part per panggilan.");
  return arr.map(normPart);
};

const R = 4500, W = 8000, B = 7500;
const BRIDGE = {
  studio_create_part: { action: "create_part", args: (a) => normPart(a), wait: R },
  studio_batch_parts: { action: "batch", args: (a) => ({ parts: normParts(a.parts) }), wait: B },
  studio_update_part: {
    action: "update_part", wait: R,
    args: (a) => {
      const props = {};
      for (const k of ["name", "shape", "size", "position", "rotation", "color", "material", "parent"]) if (a[k] !== undefined) props[k] = String(a[k]);
      if (a.transparency !== undefined) props.transparency = Math.min(1, Math.max(0, Number(a.transparency) || 0));
      for (const k of ["anchored", "canCollide"]) if (a[k] !== undefined) props[k] = TRUTHY(a[k]);
      return { name: String(a.name || ""), props };
    }
  },
  studio_delete_part: { action: "delete_part", args: (a) => ({ name: String(a.name || "") }), wait: R },
  studio_clone_part: { action: "clone_part", args: (a) => ({ name: String(a.name || ""), newName: String(a.newName || a.name + "_copy"), offset: String(a.offset || "4,0,0") }), wait: R },
  studio_move_part: { action: "move_part", args: (a) => ({ name: String(a.name || ""), position: String(a.position || "0,5,0") }), wait: R },
  studio_scale_part: { action: "scale_part", args: (a) => ({ name: String(a.name || ""), size: String(a.size || "4,1,2") }), wait: R },
  studio_rotate_part: { action: "rotate_part", args: (a) => ({ name: String(a.name || ""), rotation: String(a.rotation || "0,0,0") }), wait: R },
  studio_clear_scene: { action: "clear_scene", args: () => ({}), wait: R },
  studio_create_model: { action: "create_model", args: (a) => ({ name: String(a.name || "Model"), parts: normParts(a.parts) }), wait: B },
  studio_group_parts: {
    action: "group_parts", wait: R,
    args: (a) => {
      const names = Array.isArray(a.partNames) ? a.partNames.map(String) : [];
      if (!names.length) throw new Error("partNames wajib array minimal 1.");
      return { name: String(a.name || "Model"), partNames: names };
    }
  },
  studio_set_anchored: { action: "set_anchored", args: (a) => ({ name: String(a.name || ""), anchored: a.anchored !== false }), wait: R },
  studio_create_animation: { action: "create_anim", args: (a) => {
    let keys; try { keys = typeof a.keys === "string" ? JSON.parse(a.keys) : a.keys; } catch { throw new Error("keys harus JSON array valid"); }
    if (!Array.isArray(keys) || keys.length < 2) throw new Error("Butuh minimal 2 keyframe");
    keys = keys.map((k) => ({ t: Number(k.t) || 0, pos: (k.pos || [0, 0, 0]).map(Number), rot: (k.rot || [0, 0, 0]).map(Number) })).sort((x, y) => x.t - y.t);
    return { part: String(a.part || ""), keys, loop: a.loop !== false };
  }, wait: R },
  studio_export_file: { action: "export_file", args: (a) => ({ name: String(a.name || "Export"), description: String(a.description || "") }), wait: R },
  studio_create_script: { action: "create_script", args: (a) => { guardRemote(a.source); return ({ name: String(a.name || "Script"), type: String(a.type || "Script"), source: String(a.source || ""), parent: String(a.parent || "ServerScriptService") }); }, wait: R },
  studio_update_script: { action: "update_script", args: (a) => ({ name: String(a.name || ""), source: String(a.source || "") }), wait: R },
  studio_delete_script: { action: "delete_script", args: (a) => ({ name: String(a.name || "") }), wait: R },
  studio_list_scripts: { action: "list_scripts", args: () => ({}), wait: W },
  studio_create_remote: { action: "create_remote", args: (a) => ({ name: String(a.name || "RemoteEvent"), type: String(a.type || "RemoteEvent"), parent: String(a.parent || "ReplicatedStorage") }), wait: R },
  studio_delete_remote: { action: "delete_remote", args: (a) => ({ name: String(a.name || "") }), wait: R },
  studio_list_remotes: { action: "list_remotes", args: () => ({}), wait: W },
  studio_create_gui: {
    action: "create_gui", wait: R,
    args: (a) => ({
      name: String(a.name || "Gui"), type: String(a.type || "Frame"),
      size: String(a.size || "{0,200},{0,80}"), position: String(a.position || "{0,20},{0,20}"),
      text: String(a.text || ""), backgroundColor: String(a.backgroundColor || "#1e2026"),
      textColor: String(a.textColor || "#ffffff"), parent: String(a.parent || "StarterGui")
    })
  },
  studio_delete_gui: { action: "delete_gui", args: (a) => ({ name: String(a.name || "") }), wait: R },
  studio_create_folder: { action: "create_folder", args: (a) => ({ name: String(a.name || "Folder"), type: String(a.type || "Folder") }), wait: R },
  studio_create_light: { action: "create_light", args: (a) => ({ name: String(a.name || "Light"), parentPart: String(a.parentPart || ""), color: String(a.color || "#ffffff"), brightness: num(a.brightness, 2), range: num(a.range, 16) }), wait: R },
  studio_set_lighting: { action: "set_lighting", args: (a) => ({ ambient: String(a.ambient || "#ffffff"), brightness: num(a.brightness, 1), clockTime: num(a.clockTime, 14), fogColor: String(a.fogColor || "#9fb8c9") }), wait: R },
  studio_set_attribute: { action: "set_attribute", args: (a) => ({ name: String(a.name || ""), attr: String(a.attr || ""), value: String(a.value ?? "") }), wait: R },
  studio_get_scene: { action: "get_scene", args: () => ({}), wait: W, raw: true },
  studio_save_scene: { action: "save_scene", args: (a) => ({ slot: String(a.slot || "default") }), wait: R },
  studio_load_scene: { action: "load_scene", args: (a) => ({ slot: String(a.slot || "default") }), wait: R },
  studio_get_stats: { action: "get_stats", args: () => ({}), wait: W },
  studio_find_part: { action: "find_part", args: (a) => ({ query: String(a.query || "") }), wait: W, raw: true },
  studio_undo: { action: "undo", args: () => ({}), wait: R },
  studio_measure: { action: "measure", args: (a) => ({ part1: String(a.part1 || ""), part2: String(a.part2 || "") }), wait: W },
  studio_set_camera: {
    action: "set_camera", wait: R,
    args: (a) => {
      const n = (v) => (v !== undefined && v !== null && Number.isFinite(Number(v)) ? Number(v) : null);
      return { x: n(a.x), y: n(a.y), z: n(a.z), distance: n(a.distance), theta: n(a.theta), phi: n(a.phi) };
    }
  },
  studio_preview_scene: { action: "preview_scene", args: () => ({}), wait: R }
};

async function fetchScene(sess) {
  const r = await enqueueWait(sess, "get_scene", {}, W);
  if (r.status !== "success") throw new Error("App tidak membalas permintaan scene.");
  let scene;
  try { scene = JSON.parse(r.result); } catch { throw new Error("Scene dari app bukan JSON valid."); }
  return scene;
}

// ============================================================
// SAVED HELPERS
// ============================================================
const savedKey = (deviceId, id) => `saved:${deviceId}:${id}`;
const savedIndexKey = (deviceId, id) => `saved-idx:${deviceId}:${id}`;
function makeSavedId(name) {
  const slug = String(name || "scene").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "scene";
  return `${slug}-${Date.now().toString(36)}-${rand(3)}`;
}
async function saveVersion(sess, name, scene) {
  if (!name || !String(name).trim()) throw new Error("Nama saved wajib diisi.");
  const id = makeSavedId(name);
  const savedAt = Date.now();
  const meta = {
    id, name: String(name).trim().slice(0, 60),
    savedAt, savedAtStr: new Date(savedAt).toISOString(),
    parts: Array.isArray(scene.parts) ? scene.parts.length : 0,
    scripts: Array.isArray(scene.scripts) ? scene.scripts.length : 0,
    remotes: Array.isArray(scene.remotes) ? scene.remotes.length : 0,
    guis: Array.isArray(scene.guis) ? scene.guis.length : 0
  };
  await store().setJSON(savedKey(sess.data.deviceId, id), { meta, scene });
  await store().setJSON(savedIndexKey(sess.data.deviceId, id), meta);
  return meta;
}
async function listSaved(sess) {
  const listed = await store().list({ prefix: `saved-idx:${sess.data.deviceId}:` });
  const items = [];
  for (const b of listed.blobs) {
    const m = await store().get(b.key, { type: "json" });
    if (m) items.push(m);
  }
  items.sort((a, b) => b.savedAt - a.savedAt);
  return items;
}
async function getSaved(sess, id) {
  const r = await store().get(savedKey(sess.data.deviceId, id), { type: "json" });
  if (!r) throw new Error(`Saved tidak ditemukan: ${id}`);
  return r;
}
async function deleteSaved(sess, id) {
  await store().delete(savedKey(sess.data.deviceId, id));
  await store().delete(savedIndexKey(sess.data.deviceId, id));
}

// ============================================================
// RBXLX EXPORT
// ============================================================
const BRICK = {
  "Bright blue": "#0d69ac", "Bright red": "#c4281c", "Bright green": "#4b974b", "Bright yellow": "#f5cd30",
  "White": "#f2f3f3", "Black": "#1b2a35", "Medium stone grey": "#a3a2a5", "Dark stone grey": "#5d6168",
  "Reddish brown": "#8c4b2f", "Cyan": "#38c6d9", "Light blue": "#9fc3e9", "New Yeller": "#ffff00",
  "Really red": "#ff0000", "Lime green": "#00ff00", "Bright orange": "#da8541", "Bright violet": "#7d4ec4",
  "Gold": "#d4a017", "Deep blue": "#002060", "Navy blue": "#1b2a4a", "Silver": "#c0c0c0", "Maroon": "#800000",
  "Earth green": "#3a7d44", "Sand yellow": "#d8c48a", "Pastel yellow": "#fff59d", "Pastel blue": "#a3d5ff"
};
const MAT_ID = { Plastic: 256, SmoothPlastic: 272, Neon: 288, Wood: 512, Concrete: 816, Metal: 1088, Grass: 1280, Ice: 1536, Glass: 1568, ForceField: 1584, Fabric: 1312, WoodPlanks: 528, Slate: 800, Granite: 832, Brick: 848, Cobblestone: 880, Marble: 784, CorrodedMetal: 1040, DiamondPlate: 1056, Foil: 1072, Sand: 1296 };
const BAD_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;
const escapeXml = (s) => String(s).replace(BAD_XML, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const fx = (v) => { let x = Number(v); if (!Number.isFinite(x)) x = 0; x = Math.round(x * 1e5) / 1e5; if (Object.is(x, -0)) x = 0; return x.toFixed(5).replace(/\.?0+$/, ""); };
const cdata = (s) => String(s ?? "").replace(BAD_XML, "").replace(/]]>/g, "]]]]><![CDATA[>");

const SCRIPT_TYPES = ["Script", "LocalScript", "ModuleScript"];
const SVC_ANY = ["Workspace", "ServerScriptService", "ReplicatedStorage", "ReplicatedFirst", "ServerStorage", "StarterGui", "StarterPack"];
function scriptTarget(s) {
  const t = SCRIPT_TYPES.includes(s.type) ? s.type : "Script";
  let p = String(s.parent || "");
  if (p === "StarterPlayerScripts") p = "StarterPlayer";
  if (t === "Script") return p === "Workspace" ? ["Workspace", null] : ["ServerScriptService", null];
  if (t === "LocalScript") {
    if (p === "StarterCharacterScripts") return ["StarterPlayer", "StarterCharacterScripts"];
    if (["StarterGui", "StarterPack", "ReplicatedFirst"].includes(p)) return [p, null];
    return ["StarterPlayer", "StarterPlayerScripts"];
  }
  return SVC_ANY.includes(p) ? [p, null] : ["ReplicatedStorage", null];
}

// ===== MeshPart permanen: upload sekali, simpan MeshId (cache per bentuk) =====
const meshKey = (sess, p) => `meshid:${sess.data.deviceId}:${createHash("sha256").update(JSON.stringify([p.mesh.v, p.size, p.mesh.smooth !== false])).digest("hex").slice(0, 32)}`;

async function applyMeshCache(sess, scene) {
  const parts = await Promise.all((scene.parts || []).map(async (p) => {
    if (!p.mesh?.v) return p;
    const hit = await store().get(meshKey(sess, p), { type: "json" });
    return hit?.meshId ? { ...p, meshId: hit.meshId, meshSize: hit.meshSize } : p;
  }));
  return { ...scene, parts };
}

// Bisa dilanjutkan: kalau Roblox belum selesai, progres disimpan dan publish cukup diulang.
async function resolveMeshes(sess, scene, uid, pid, userId) {
  let out = await applyMeshCache(sess, scene);
  const pending = new Map();
  for (const p of out.parts) if (p.mesh?.v && !p.meshId) pending.set(meshKey(sess, p), p);
  if (!pending.size) return out;

  const key = await getApiKey(sess);
  const batch = [...pending].slice(0, 40).map(([k, p]) => ({ k, p, name: "m_" + k.slice(-32) }));
  const jobKey = `meshbatch:${sess.data.deviceId}:${createHash("sha256").update(batch.map((b) => b.k).join()).digest("hex").slice(0, 32)}`;
  const job = (await store().get(jobKey, { type: "json" })) || {};
  const wait = () => { throw new Error("MeshPart masih diproses Roblox. Tunggu sebentar lalu publish lagi."); };
  const assets = async (path, init = {}) => {
    const r = await fetch(`https://apis.roblox.com/assets/v1/${path}`, { ...init, headers: { "x-api-key": key } });
    const t = await r.text();
    if (!r.ok) throw new Error(`Roblox Assets API ${r.status}: ${t.slice(0, 600)}`);
    return JSON.parse(t);
  };

  if (!job.assetId) {
    let op;
    if (job.opId) op = await assets(`operations/${enc(job.opId)}`);
    else {
      const saved = await store().get(`creator:${sess.data.deviceId}`, { type: "json" });
      const creator = saved || (userId ? { id: String(userId), isGroup: false } : null);
      if (!creator) throw new Error("Creator belum diketahui. Jalankan studio_upload_meshpart sekali dengan creatorId.");
      for (const b of batch) if (b.p.mesh.v.length / 9 > MESHPART_MAX_TRI) throw new Error(`Mesh ${b.p.name} melebihi ${MESHPART_MAX_TRI} segitiga.`);
      const form = new FormData();
      form.append("request", JSON.stringify({
        assetType: "Model", displayName: "RoStudio Mesh", description: "Dibuat dengan RoStudio",
        creationContext: { creator: creator.isGroup ? { groupId: creator.id } : { userId: creator.id } }
      }));
      const list = batch.map((b) => ({ ...b.p, name: b.name, pos: [0, 0, 0], crease: b.p.mesh.smooth === false ? 0 : undefined }));
      form.append("fileContent", new Blob([buildGlb(list)], { type: "model/gltf-binary" }), "mesh.glb");
      op = await assets("assets", { method: "POST", body: form });
      job.opId = op.operationId || String(op.path || "").split("/").pop();
      await store().setJSON(jobKey, job);
    }
    for (let i = 0; !op.done && i < 3; i++) { await sleep(1200); op = await assets(`operations/${enc(job.opId)}`); }
    if (!op.done) wait();
    if (op.error) { await store().setJSON(jobKey, {}); throw new Error(`Upload mesh ditolak: ${op.error.message || JSON.stringify(op.error)}`); }
    job.assetId = op.response?.assetId;
    await store().setJSON(jobKey, job);
  }

  const taskPath = (p) => (p.startsWith("/") ? p : `/cloud/v2/${p}`);
  let task;
  if (job.task) task = await robloxWithKey(key, taskPath(job.task));
  else {
    const script = `local m = game:GetService("InsertService"):LoadAsset(${Number(job.assetId)})
local out = {}
for _, d in m:GetDescendants() do
  if d:IsA("MeshPart") then
    local s = d.MeshSize
    out[d.Name] = { d.MeshId, s.X, s.Y, s.Z }
  end
end
return out`;
    task = await robloxWithKey(key, `/cloud/v2/universes/${enc(uid)}/places/${enc(pid)}/luau-execution-session-tasks`, { method: "POST", body: JSON.stringify({ script }) });
    job.task = task.path;
    await store().setJSON(jobKey, job);
  }
  for (let i = 0; !["COMPLETE", "FAILED", "CANCELLED"].includes(task.state) && i < 4; i++) { await sleep(1200); task = await robloxWithKey(key, taskPath(job.task)); }
  if (["FAILED", "CANCELLED"].includes(task.state)) {
    delete job.task;
    await store().setJSON(jobKey, job);
    throw new Error(`Gagal mengambil MeshId: ${task.error?.message || task.state}`);
  }
  if (task.state !== "COMPLETE") wait();
  const found = task.output?.results?.[0] || {};
  for (const b of batch) {
    const r = found[b.name];
    if (!r?.[0]) { await store().setJSON(jobKey, {}); throw new Error(`MeshId untuk ${b.p.name} tidak ditemukan. Publish lagi.`); }
    await store().setJSON(b.k, { meshId: r[0], meshSize: r.slice(1, 4) });
  }
  out = await applyMeshCache(sess, scene);
  if (out.parts.some((p) => p.mesh?.v && !p.meshId)) wait(); // lebih dari 40 bentuk: batch berikutnya
  return out;
}

function sceneToRbxlx(scene) {
  let n = 0;
  const ref = () => `RBX${n++}`;
  // mesh yang sudah punya meshId ditulis sebagai MeshPart; sisanya (export tanpa publish) dibangun saat game jalan
  const parts = (scene.parts || []).filter((p) => !p.mesh?.v || p.meshId);
  const scripts = Array.isArray(scene.scripts) ? [...scene.scripts] : [];
  const runtime = (scene.parts || []).filter((p) => p.mesh?.v && !p.meshId);
  if (runtime.length)
    scripts.push({ name: "RoStudioMeshes", type: "LocalScript", parent: "StarterPlayerScripts", source: meshLuauCode({ parts: runtime }) });
  const remotes = Array.isArray(scene.remotes) ? scene.remotes : [];
  const guis = Array.isArray(scene.guis) ? scene.guis : [];

  const partOne = (p) => {
    const sz = vec(p.size, [4, 1, 2]), pos = vec(p.pos ?? p.position, [0, 5, 0]);
    const rot = vec(p.rot ?? p.rotation, [0, 0, 0]).map((x) => (x * Math.PI) / 180);
    const m = rotMat(rot[0], rot[1], rot[2]);
    const hex = /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : BRICK[p.color] || "#a3a2a5";
    const rgb = ((0xff000000 | (parseInt(hex.slice(1, 3), 16) << 16) | (parseInt(hex.slice(3, 5), 16) << 8) | parseInt(hex.slice(5, 7), 16)) >>> 0);
    const cls = p.meshId ? "MeshPart" : p.cls === "SpawnLocation" ? "SpawnLocation" : p.shape === "Wedge" ? "WedgePart" : "Part";
    const shapeTok = cls === "Part" && (p.shape === "Ball" || p.shape === "Cylinder") ? `<token name="shape">${p.shape === "Ball" ? 0 : 2}</token>` : "";
    const tr = Math.min(1, Math.max(0, Number(p.tr ?? p.transparency) || 0));
    const mat = MAT_ID[p.material] || 256;
    const cc = p.canCollide === false ? "false" : "true";
    return `<Item class="${cls}" referent="${ref()}"><Properties>
<string name="Name">${escapeXml(p.name || "Part")}</string>
<bool name="Anchored">${p.anchored === false ? "false" : "true"}</bool><bool name="CanCollide">${cc}</bool>
<float name="Transparency">${fx(tr)}</float>
<token name="Material">${mat}</token>${shapeTok}${p.meshId ? `<Content name="MeshId"><url>${escapeXml(p.meshId)}</url></Content><Vector3 name="InitialSize"><X>${fx(p.meshSize[0])}</X><Y>${fx(p.meshSize[1])}</Y><Z>${fx(p.meshSize[2])}</Z></Vector3>` : ""}
<Vector3 name="size"><X>${fx(sz[0])}</X><Y>${fx(sz[1])}</Y><Z>${fx(sz[2])}</Z></Vector3>
<CoordinateFrame name="CFrame"><X>${fx(pos[0])}</X><Y>${fx(pos[1])}</Y><Z>${fx(pos[2])}</Z><R00>${fx(m[0][0])}</R00><R01>${fx(m[0][1])}</R01><R02>${fx(m[0][2])}</R02><R10>${fx(m[1][0])}</R10><R11>${fx(m[1][1])}</R11><R12>${fx(m[1][2])}</R12><R20>${fx(m[2][0])}</R20><R21>${fx(m[2][1])}</R21><R22>${fx(m[2][2])}</R22></CoordinateFrame>
<Color3uint8 name="Color3uint8">${rgb}</Color3uint8>
</Properties></Item>`;
  };
  const groups = new Map();
  for (const p of parts) { const g = p.group || ""; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(p); }
  const partXml = [...groups].map(([g, list]) => { const x = list.map(partOne).join("\n"); return g ? `<Item class="Model" referent="${ref()}"><Properties><string name="Name">${escapeXml(g)}</string></Properties>${x}</Item>` : x; }).join("\n");

  const scriptItem = (s) => {
    const cls = SCRIPT_TYPES.includes(s.type) ? s.type : "Script";
    return `<Item class="${cls}" referent="${ref()}"><Properties><string name="Name">${escapeXml(s.name || "Script")}</string><ProtectedString name="Source"><![CDATA[${cdata(s.source)}]]></ProtectedString></Properties></Item>`;
  };
  const inner = { Workspace: partXml };
  const add = (svc, xml) => { inner[svc] = (inner[svc] || "") + xml + "\n"; };
  let spScripts = "", spChar = "";
  for (const s of scripts) {
    const [svc, sub] = scriptTarget(s);
    if (svc === "StarterPlayer") { if (sub === "StarterCharacterScripts") spChar += scriptItem(s) + "\n"; else spScripts += scriptItem(s) + "\n"; }
    else add(svc, scriptItem(s));
  }
  for (const r of remotes) {
    const cls = ["RemoteEvent", "RemoteFunction", "BindableEvent", "BindableFunction"].includes(r.type) ? r.type : "RemoteEvent";
    const svc = ["ReplicatedStorage", "ServerStorage", "Workspace"].includes(r.parent) ? r.parent : "ReplicatedStorage";
    add(svc, `<Item class="${cls}" referent="${ref()}"><Properties><string name="Name">${escapeXml(r.name || cls)}</string></Properties></Item>`);
  }

  const udim2 = (s) => { const v = (String(s || "").match(/-?\d*\.?\d+/g) || []).map(Number); return { xs: v[0] || 0, xo: v[1] || 0, ys: v[2] || 0, yo: v[3] || 0 }; };
  const u2 = (name, s) => { const d = udim2(s); return `<UDim2 name="${name}"><XS>${fx(d.xs)}</XS><XO>${Math.round(d.xo)}</XO><YS>${fx(d.ys)}</YS><YO>${Math.round(d.yo)}</YO></UDim2>`; };
  const c3 = (name, h) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(h || ""));
    const v = m ? parseInt(m[1], 16) : 0;
    return `<Color3 name="${name}"><R>${fx(((v >> 16) & 255) / 255)}</R><G>${fx(((v >> 8) & 255) / 255)}</G><B>${fx((v & 255) / 255)}</B></Color3>`;
  };
  const GUI_CLS = ["Frame", "TextLabel", "TextButton", "TextBox", "ImageLabel", "ImageButton", "ScrollingFrame"];
  const guiItem = (g) => {
    const t = GUI_CLS.includes(g.type) ? g.type : "Frame";
    const txt = ["TextLabel", "TextButton", "TextBox"].includes(t);
    return `<Item class="${t}" referent="${ref()}"><Properties><string name="Name">${escapeXml(g.name || t)}</string>${u2("Size", g.size || "{0,200},{0,80}")}${u2("Position", g.position || "{0,20},{0,20}")}${c3("BackgroundColor3", g.backgroundColor || "#1e2026")}<int name="BorderSizePixel">0</int>${txt ? `<string name="Text">${escapeXml(g.text || "")}</string>${c3("TextColor3", g.textColor || "#ffffff")}<bool name="TextScaled">true</bool>` : ""}</Properties></Item>`;
  };
  const screens = guis.filter((g) => g.type === "ScreenGui");
  const loose = guis.filter((g) => g.type !== "ScreenGui");
  let guiXml = screens.map((g) => `<Item class="ScreenGui" referent="${ref()}"><Properties><string name="Name">${escapeXml(g.name || "ScreenGui")}</string><bool name="ResetOnSpawn">false</bool></Properties></Item>`).join("\n");
  if (loose.length) guiXml += `\n<Item class="ScreenGui" referent="${ref()}"><Properties><string name="Name">RoStudioUI</string><bool name="ResetOnSpawn">false</bool></Properties>${loose.map(guiItem).join("")}</Item>`;
  if (guiXml.trim()) add("StarterGui", guiXml);

  const svc = (cls, body2) => `<Item class="${cls}" referent="${ref()}"><Properties><string name="Name">${cls}</string></Properties>${body2}</Item>`;
  const wsExtra = `<Item class="Camera" referent="${ref()}"><Properties><string name="Name">Camera</string></Properties></Item><Item class="Terrain" referent="${ref()}"><Properties><string name="Name">Terrain</string></Properties></Item>`;
  const spBody = (spScripts ? `<Item class="StarterPlayerScripts" referent="${ref()}"><Properties><string name="Name">StarterPlayerScripts</string></Properties>${spScripts}</Item>` : "") +
    (spChar ? `<Item class="StarterCharacterScripts" referent="${ref()}"><Properties><string name="Name">StarterCharacterScripts</string></Properties>${spChar}</Item>` : "");
  return `<roblox xmlns:xmime="http://www.w3.org/2005/05/xmlmime" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="http://www.roblox.com/roblox.xsd" version="4">
${svc("Workspace", wsExtra + (inner.Workspace || ""))}
${svc("ServerScriptService", inner.ServerScriptService || "")}
${svc("ReplicatedStorage", inner.ReplicatedStorage || "")}
${svc("ReplicatedFirst", inner.ReplicatedFirst || "")}
${svc("StarterPlayer", spBody)}
${svc("Lighting", "")}
${svc("Players", "")}
${svc("StarterGui", inner.StarterGui || "")}
${svc("StarterPack", inner.StarterPack || "")}
${svc("ServerStorage", inner.ServerStorage || "")}
${svc("SoundService", "")}
${svc("Teams", "")}
</roblox>`;
}

// ============================================================
// PUBLISH HELPERS
// ============================================================
async function uploadPlace(sess, uid, pid, bytes, ctype, versionType) {
  const key = await getApiKey(sess);
  const vt = versionType === "Published" ? "Published" : "Saved";
  let status = 0, detail = "";
  for (let n = 0; n < 3; n++) {
    if (n) await sleep(n * 1500);
    try {
      const r = await fetch(`https://apis.roblox.com/universes/v1/${enc(uid)}/places/${enc(pid)}/versions?versionType=${vt}`, {
        method: "POST",
        headers: { "x-api-key": key, "content-type": ctype },
        body: bytes,
        signal: AbortSignal.timeout(9000)
      });
      const text = await r.text();
      status = r.status; detail = text.replace(/\s+/g, " ").slice(0, 200);
      if (r.ok) {
        let versionNumber = null;
        try { versionNumber = JSON.parse(text).versionNumber ?? null; } catch { /* abaikan */ }
        return {
          ok: true, versionType: vt, versionNumber, place_id: pid, universe_id: uid, size: bytes.length,
          url: `https://www.roblox.com/games/${pid}`,
          message: vt === "Saved" ? "Tersimpan sebagai versi Saved (belum live)." : "Dipublikasikan dan sudah live."
        };
      }
    } catch (e) {
      status = 0; detail = String(e.message || e).slice(0, 120);
      break;
    }
    if (status < 500) break;
  }
  const hint = {
    0: "Koneksi/timeout ke Roblox. Cek version history place sebelum publish ulang.",
    401: "API key salah atau kedaluwarsa. Buat key baru.",
    403: "API key belum punya izin universe-places (write) untuk experience ini.",
    404: "Place ID / Universe ID tidak ditemukan.",
    409: "Place ID ini bukan bagian dari Universe ID tersebut."
  }[status] || (status >= 500 ? "Server Roblox error. Coba lagi nanti atau tes ke place lain." : "Request ditolak Roblox.");
  throw new Error(`Publish gagal (${status || "tanpa respons"}). ${hint} | uid=${uid} pid=${pid} | ${detail}`);
}
async function publishSceneToRoblox(sess, uid, pid, scene, versionType, userId) {
  const bytes = new TextEncoder().encode(sceneToRbxlx(await resolveMeshes(sess, scene, uid, pid, userId)));
  return await uploadPlace(sess, uid, pid, bytes, "application/xml", versionType);
}

// ============================================================
// EXECUTE TOOL
// ============================================================
async function userGames(userId) {
  const out = [];
  let cursor = "";
  for (let page = 0; page < 5; page++) {
    const url = `https://games.roblox.com/v2/users/${enc(userId)}/games?accessFilter=2&limit=50&sortOrder=Desc${cursor ? `&cursor=${enc(cursor)}` : ""}`;
    const r = await fetch(url, { headers: { accept: "application/json" } });
    if (!r.ok) throw new Error(`games.roblox.com ${r.status}: ${(await r.text()).slice(0, 300)}`);
    const j = await r.json();
    for (const g of j.data || []) if (g.rootPlace?.id) out.push({ name: g.name || "Experience", universeId: String(g.id), placeId: String(g.rootPlace.id) });
    cursor = j.nextPageCursor || "";
    if (!cursor) break;
  }
  return out;
}
async function appSessionUser(appSess) {
  if (!appSess) throw new Error("session wajib diisi (diisi otomatis oleh app Android).");
  const s = await store().get(`app-session:${appSess}`, { type: "json" });
  if (!s) throw new Error("Session tidak valid. Login ulang Roblox di app.");
  return s;
}

async function executeTool(name, a, sess) {
  const allowed = process.env.ALLOWED_UNIVERSE_ID || "";
  const uid = String(a.universe_id || "").trim();
  if (["get_universe", "get_place", "datastore_get", "datastore_set", "run_luau", "studio_publish", "studio_publish_saved"].includes(name)) {
    if (!uid) throw new Error("universe_id wajib diisi.");
    if (allowed && uid !== allowed) throw new Error("Universe ID ini tidak diizinkan.");
  }
  const scope = String(a.scope || "global");

  if (BRIDGE[name]) {
    const spec = BRIDGE[name];
    await bridgeGuard(sess);
    const r = await enqueueWait(sess, spec.action, spec.args(a), spec.wait);
    return spec.raw && r.status === "success" ? r.result : r;
  }
  switch (name) {
    case "studio_create_mesh": return await createMesh(a, sess);
    case "studio_create_shape": return await createMesh({ ...a, detail: a.detail ?? 1, rings: proRings(a), place: spin(a), closedLoop: a.kind === "torus" }, sess);
    case "studio_upload_meshpart": return await uploadMeshPart(a, sess);
    case "studio_mesh_edit": return await editMesh(a, sess);
    case "studio_mesh_info": return await meshInfo(a, sess);
    case "studio_mesh_luau": {
      await bridgeGuard(sess);
      return meshLuauCode(await fetchScene(sess), { name: a.name, upload: a.upload === true });
    }
    case "studio_get_skill": {
      const k = String(a.name || "").toLowerCase().trim();
      if (!k) return { skills: Object.entries(SKILLS).map(([n, v]) => ({ name: n, title: v.title })), petunjuk: "Panggil studio_get_skill dengan name." };
      const sk = SKILLS[k];
      if (!sk) throw new Error(`Skill tidak ada: ${k}. Pilihan: ${Object.keys(SKILLS).join(", ")}`);
      return sk.body;
    }
    case "get_universe": return await robloxWithKey(await getApiKey(sess), `/cloud/v2/universes/${enc(uid)}`);
    case "get_place": {
      const pid = String(a.place_id || ""); if (!pid) throw new Error("place_id wajib diisi.");
      return await robloxWithKey(await getApiKey(sess), `/cloud/v2/universes/${enc(uid)}/places/${enc(pid)}`);
    }
    case "datastore_get": {
      if (!a.datastore || !a.key) throw new Error("datastore dan key wajib diisi.");
      const q = `?datastoreName=${enc(a.datastore)}&entryKey=${enc(a.key)}&scope=${enc(scope)}`;
      return await robloxWithKey(await getApiKey(sess), `/cloud/v1/universes/${enc(uid)}/standard-datastores/datastore/entries/entry${q}`);
    }
    case "datastore_set": {
      if (!a.datastore || !a.key) throw new Error("datastore dan key wajib diisi.");
      JSON.parse(String(a.value));
      const q = `?datastoreName=${enc(a.datastore)}&entryKey=${enc(a.key)}&scope=${enc(scope)}`;
      return await robloxWithKey(await getApiKey(sess), `/cloud/v1/universes/${enc(uid)}/standard-datastores/datastore/entries/entry${q}`, { method: "POST", body: String(a.value) });
    }
    case "run_luau": {
      const pid = String(a.place_id || ""); const script = String(a.script || "");
      if (!pid || !script.trim()) throw new Error("place_id dan script wajib diisi.");
      const key = await getApiKey(sess);
      const base = `/cloud/v2/universes/${enc(uid)}/places/${enc(pid)}`;
      let task = await robloxWithKey(key, `${base}/luau-execution-session-tasks`, { method: "POST", body: JSON.stringify({ script }) });
      if (!task.path) return task;
      const t0 = Date.now();
      while (!["COMPLETE", "FAILED"].includes(task.state) && Date.now() - t0 < 6500) {
        await sleep(1200);
        task = await robloxWithKey(key, task.path.startsWith("/") ? task.path : `/cloud/v2/${task.path}`);
      }
      if (!["COMPLETE", "FAILED"].includes(task.state)) return { ...task, note: "Belum selesai. Cek lagi dengan get_luau_task." };
      return task;
    }
    case "get_luau_task": {
      const p = String(a.task_path || "");
      if (!/^\/?(cloud\/v2\/)?universes\/\d+\/places\/\d+\/luau-execution-session-tasks\//.test(p)) throw new Error("task_path tidak valid.");
      const full = p.startsWith("/") ? p : (p.startsWith("cloud/") ? `/${p}` : `/cloud/v2/${p}`);
      const m = full.match(/universes\/(\d+)\//);
      if (allowed && m && m[1] !== allowed) throw new Error("Universe ID ini tidak diizinkan.");
      return await robloxWithKey(await getApiKey(sess), full);
    }
    case "studio_status": {
      const b = await store().get(`bridge:${sess.data.deviceId}`, { type: "json" });
      if (!b) return { connected: false, message: "Bridge belum terhubung." };
      return { connected: Date.now() - (b.lastSeen || 0) < 45000, lastSeen: b.lastSeen || 0, detik_lalu: Math.round((Date.now() - (b.lastSeen || 0)) / 1000) };
    }
    case "studio_review_scene": {
      await bridgeGuard(sess);
      return reviewScene(await fetchScene(sess));
    }
    case "studio_save_version": {
      await bridgeGuard(sess);
      const scene = await fetchScene(sess);
      const meta = await saveVersion(sess, String(a.name || ""), scene);
      return { ok: true, ...meta, message: `Saved "${meta.name}" (${meta.parts} part) pada ${meta.savedAtStr}` };
    }
    case "studio_list_saved": {
      const items = await listSaved(sess);
      return { ok: true, count: items.length, items };
    }
    case "studio_load_saved": {
      const id = String(a.saved_id || "").trim();
      if (!id) throw new Error("saved_id wajib diisi.");
      const s = await getSaved(sess, id);
      await bridgeGuard(sess);
      const r = await enqueueWait(sess, "load_saved_scene", { scene: s.scene }, W);
      return { ok: true, id, name: s.meta.name, parts: (s.scene.parts || []).length, ...r };
    }
    case "studio_delete_saved": {
      const id = String(a.saved_id || "").trim();
      if (!id) throw new Error("saved_id wajib diisi.");
      await deleteSaved(sess, id);
      return { ok: true, message: `Saved ${id} dihapus.` };
    }
    case "studio_publish_saved": {
      await appSessionUser(String(a.session || ""));
      const pid = String(a.place_id || "").trim();
      if (!/^\d+$/.test(pid) || !/^\d+$/.test(uid)) throw new Error("universe_id dan place_id harus angka.");
      const id = String(a.saved_id || "").trim();
      if (!id) throw new Error("saved_id wajib diisi.");
      const s = await getSaved(sess, id);
      const res = await publishSceneToRoblox(sess, uid, pid, s.scene, a.version_type || "Published", (await appSessionUser(String(a.session || ""))).userId);
      return { ...res, saved_id: id, saved_name: s.meta.name, saved_at: s.meta.savedAtStr };
    }
    case "studio_list_places": {
      const s = await appSessionUser(String(a.session || ""));
      return { places: await userGames(s.userId), catatan: "Hanya experience publik dengan root place." };
    }
    case "studio_export_rbxlx": {
      let scene;
      if (String(a.scene || "").trim()) { try { scene = JSON.parse(String(a.scene)); } catch { throw new Error("scene harus JSON valid."); } }
      else { await bridgeGuard(sess); scene = await fetchScene(sess); }
      const xml = sceneToRbxlx(await applyMeshCache(sess, scene));
      const size = Buffer.byteLength(xml, "utf8");
      if (size > MAX_SCENE_XML_BYTES) throw new Error("Export .rbxlx dari scene editor melebihi batas respons server. Untuk file project asli sampai 20 MB, gunakan Export Project > File Asli (.rbxl).");
      return { xml, size, format: "rbxlx", maxBytes: MAX_SCENE_XML_BYTES };
    }
    case "studio_publish": {
      await appSessionUser(String(a.session || ""));
      const pid = String(a.place_id || "").trim();
      if (!/^\d+$/.test(pid) || !/^\d+$/.test(uid)) throw new Error("universe_id dan place_id harus angka.");
      let scene;
      if (String(a.scene || "").trim()) { try { scene = JSON.parse(String(a.scene)); } catch { throw new Error("scene harus JSON valid."); } }
      else { await bridgeGuard(sess); scene = await fetchScene(sess); }
      return await publishSceneToRoblox(sess, uid, pid, scene, a.version_type || "Saved", (await appSessionUser(String(a.session || ""))).userId);
    }
    default: throw new Error(`Tool tidak dikenal: ${name}`);
  }
}

// ============================================================
// MCP PROTOCOL
// ============================================================
async function mcp(req, pathToken = "") {
  const s = await session(req, pathToken);
  const rpc = await body(req, 5.5 * 1024 * 1024);
  if (!rpc || typeof rpc !== "object" || Array.isArray(rpc) || typeof rpc.method !== "string")
    return json({ jsonrpc: "2.0", id: rpc?.id ?? null, error: { code: -32600, message: "Request tidak valid." } });
  const id = rpc.id ?? null;
  const result = (r) => json({ jsonrpc: "2.0", id, result: r });
  const error = (code, message) => json({ jsonrpc: "2.0", id, error: { code, message } });

  if (rpc.method === "initialize") return result({
    protocolVersion: PROTOCOL,
    capabilities: { tools: {}, prompts: {} },
    serverInfo: { name: "rostudio-netlify", version: VERSION },
    instructions: "Sebelum membangun, panggil studio_get_skill (mulai dari conventions dan workflow). Rancang sendiri setiap bangunan dan benda sesuai permintaan, jangan pakai bentuk baku; lalu studio_review_scene. Untuk simpan versi: studio_save_version → studio_list_saved → studio_publish_saved."
  });
  if (String(rpc.method || "").startsWith("notifications/")) return new Response(null, { status: 202, headers: cors() });
  if (rpc.method === "ping") return result({});
  if (rpc.method === "tools/list") return result({ tools: toolList() });
  if (rpc.method === "prompts/list") return result({ prompts: Object.entries(SKILLS).map(([name, v]) => ({ name, description: v.title })) });
  if (rpc.method === "prompts/get") {
    const sk = SKILLS[String(rpc.params?.name || "")];
    if (!sk) return error(-32602, "Skill tidak ditemukan.");
    return result({ description: sk.title, messages: [{ role: "user", content: { type: "text", text: sk.body } }] });
  }
  if (rpc.method === "tools/call") {
    try {
      const out = await executeTool(String(rpc.params?.name || ""), rpc.params?.arguments || {}, s);
      if (out?.image) return result({ content: [{ type: "image", data: out.image, mimeType: "image/jpeg" }], isError: false });
      return result({ content: [{ type: "text", text: typeof out === "string" ? out : JSON.stringify(out, null, 2) }], isError: false });
    } catch (e) {
      return result({ content: [{ type: "text", text: `ERROR: ${e.message}` }], isError: true });
    }
  }
  return error(-32601, `Method tidak ditemukan: ${rpc.method}`);
}

const page = (h) => `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>RoStudio Server</title>
<style>:root{color-scheme:dark}body{margin:0;min-height:100vh;display:grid;place-items:center;background:radial-gradient(circle at 20% 0,#1d2b55,#0b0d12 60%);color:#eef2f8;font:15px system-ui,sans-serif}
main{width:min(560px,90%);padding:28px 0}h1{margin:0;font-size:30px}.on{color:#3ddc84}.g{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:18px 0}
.c{background:#141821cc;border:1px solid #283045;border-radius:16px;padding:14px}.c b{display:block;font-size:24px}.t{display:flex;flex-wrap:wrap;gap:6px}.t span{background:#1b2130;border-radius:20px;padding:4px 10px;font-size:11px}</style></head>
<body><main><h1>RoStudio <span class="on">&#9679; online</span></h1><div class="g"><div class="c"><b>${h.tools.length}</b>tool MCP</div><div class="c"><b>${MAX_TRI}</b>segitiga mesh maks</div></div><div class="t">${h.tools.map((t) => `<span>${t}</span>`).join("")}</div></main></body></html>`;

// ============================================================
// OAUTH 2.1 (PKCE + Dynamic Client Registration) untuk connector Claude
// ============================================================
const OA_REDIRECTS = ["https://claude.ai/api/mcp/auth_callback", "https://claude.com/api/mcp/auth_callback"];
const s256 = (v) => createHash("sha256").update(v).digest("base64url");
const oaErr = (error, status = 400) => json({ error }, status, { "cache-control": "no-store" });
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

async function oaForm(req) { return new URLSearchParams((await req.text()).slice(0, 8192)); }

function oaPage(p, msg = "") {
  const hidden = ["client_id", "redirect_uri", "state", "code_challenge", "code_challenge_method", "response_type"]
    .map((k) => `<input type="hidden" name="${k}" value="${esc(p.get(k) || "")}">`).join("");
  return new Response(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>RoStudio</title>
<body style="font:16px sans-serif;background:#0b0e1a;color:#fff;padding:24px;max-width:420px;margin:auto">
<h2>Hubungkan Claude ke RoStudio</h2><p>Claude (claude.ai) akan bisa mengubah place kamu. Tempel Connect Code dari app.</p><p style="color:#ff8a8a">${esc(msg)}</p>
<form method="post">${hidden}<input name="connect_code" type="password" required style="width:100%;padding:12px;box-sizing:border-box">
<button style="width:100%;padding:12px;margin-top:12px">Izinkan</button></form>`,
    { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-frame-options": "DENY" } });
}

async function oaIssue(connectCode, clientId) {
  const access = "oat_" + rand(32), refresh = "ort_" + rand(32);
  await store().setJSON(`oat:${access}`, { connectCode, exp: Date.now() + 3600e3 });
  await store().setJSON(`ort:${refresh}`, { connectCode, clientId });
  return json({ access_token: access, token_type: "Bearer", expires_in: 3600, refresh_token: refresh }, 200, { "cache-control": "no-store" });
}

async function oauth(req, url) {
  const p = url.pathname, o = url.origin;
  if (p.startsWith("/.well-known/oauth-protected-resource"))
    return json({ resource: `${o}/api/mcp`, authorization_servers: [o] });
  if (p.startsWith("/.well-known/oauth-authorization-server"))
    return json({ issuer: o, authorization_endpoint: `${o}/oauth/authorize`, token_endpoint: `${o}/oauth/token`,
      registration_endpoint: `${o}/oauth/register`, response_types_supported: ["code"],
      grant_types_supported: ["authorization_code", "refresh_token"], code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: ["none"] });

  if (p === "/oauth/register" && req.method === "POST") {
    await rateLimit(req, "oareg", 30, 3600 * 1000);
    const b = await body(req, 8192), uris = b.redirect_uris;
    if (!Array.isArray(uris) || !uris.length || !uris.every((u) => OA_REDIRECTS.includes(u))) return oaErr("invalid_redirect_uri");
    const id = rand(16);
    await store().setJSON(`ocl:${id}`, { uris });
    return json({ client_id: id, redirect_uris: uris, token_endpoint_auth_method: "none" }, 201);
  }

  if (p === "/oauth/authorize") {
    const q = req.method === "POST" ? await oaForm(req) : url.searchParams;
    const client = await store().get(`ocl:${q.get("client_id")}`, { type: "json" });
    const redirect = q.get("redirect_uri");
    if (!client || !client.uris.includes(redirect) || q.get("response_type") !== "code" ||
        q.get("code_challenge_method") !== "S256" || !q.get("code_challenge")) return oaErr("invalid_request");
    if (req.method !== "POST") return oaPage(q);
    await rateLimit(req, "oaauth", 10, 600 * 1000);
    const connectCode = String(q.get("connect_code") || "").trim();
    const s = await store().get(`mcp:${connectCode}`, { type: "json" });
    if (!s || s.revoked) return oaPage(q, "Connect Code salah atau sudah dicabut.");
    const code = rand(32);
    await store().setJSON(`oac:${code}`, { connectCode, clientId: q.get("client_id"), redirect, challenge: q.get("code_challenge"), exp: Date.now() + 300e3 });
    const to = new URL(redirect);
    to.searchParams.set("code", code);
    if (q.get("state")) to.searchParams.set("state", q.get("state"));
    return new Response(null, { status: 302, headers: { location: to.href } });
  }

  if (p === "/oauth/token" && req.method === "POST") {
    const f = await oaForm(req), grant = f.get("grant_type");
    const key = grant === "authorization_code" ? `oac:${f.get("code")}` : grant === "refresh_token" ? `ort:${f.get("refresh_token")}` : "";
    if (!key) return oaErr("unsupported_grant_type");
    const d = await store().get(key, { type: "json" });
    if (!d || d.clientId !== f.get("client_id")) return oaErr("invalid_grant");
    await store().delete(key);
    if (grant === "authorization_code" && (d.exp < Date.now() || d.redirect !== f.get("redirect_uri") ||
        s256(f.get("code_verifier") || "") !== d.challenge)) return oaErr("invalid_grant");
    const s = await store().get(`mcp:${d.connectCode}`, { type: "json" });
    if (!s || s.revoked) return oaErr("invalid_grant");
    return oaIssue(d.connectCode, d.clientId);
  }
  return json({ error: "Route tidak ditemukan." }, 404);
}

// ============================================================
// ROUTER
// ============================================================
export default async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors() });
  const url = new URL(req.url);
  let route = url.searchParams.get("r") || "";
  let pathToken = "";
  const pm = url.pathname.match(/\/mcp\/([^/]+)\/?$/);
  if (pm) { route = "/mcp"; try { pathToken = decodeURIComponent(pm[1]); } catch { pathToken = pm[1]; } }
  if (/\/api\/mcp\/?$/.test(url.pathname)) route = "/mcp";
  if (!route) route = "/health";

  try {
    if (/^\/(\.well-known\/oauth-|oauth\/)/.test(url.pathname)) return await oauth(req, url);
    if (route === "/health" && req.method === "GET" && (req.headers.get("accept") || "").includes("text/html"))
      return new Response(page({ tools: toolList().map((x) => x.name) }), { headers: { "content-type": "text/html; charset=utf-8" } });
    if (route === "/health" && req.method === "GET") return json({ status: "online", server: "RoStudio Netlify MCP", version: VERSION, tools: toolList().map((x) => x.name) });

    if (route === "/auth/register" && req.method === "POST") {
      await rateLimit(req, "register", 10, 3600 * 1000);
      const b = await body(req, 4096); const token = newCode(); const deviceId = rand(16);
      await store().setJSON(`mcp:${token}`, { deviceId, deviceName: String(b.deviceName || "RoStudio Android").slice(0, 80), createdAt: Date.now(), revoked: false, tunnel: false });
      await store().setJSON(`bridge:${deviceId}`, { connected: false, deviceId, pairToken: rand(24), lastSeen: 0 });
      return json({ token, deviceId, message: "MCP device token dibuat." });
    }
    if (route === "/auth/enable" && req.method === "POST") {
      const s = await session(req); const b = await body(req, 4096);
      s.data.tunnel = b.enabled === true;
      await store().setJSON(`mcp:${s.token}`, s.data);
      return json({ ok: true, tunnel: s.data.tunnel });
    }
    if (route === "/auth/regenerate" && req.method === "POST") {
      const s = await session(req); const token = newCode();
      await store().setJSON(`mcp:${token}`, { ...s.data, createdAt: Date.now(), revoked: false });
      await store().setJSON(`mcp:${s.token}`, { ...s.data, revoked: true });
      return json({ token, deviceId: s.data.deviceId, message: "Connect Code baru dibuat." });
    }
    if (route === "/auth/revoke" && req.method === "POST") {
      const s = await session(req);
      await store().setJSON(`mcp:${s.token}`, { ...s.data, revoked: true });
      return json({ ok: true, message: "Token dicabut." });
    }

    if (route === "/apikey/set" && req.method === "POST") {
      const s = await session(req);
      const b = await body(req, 4096);
      const key = String(b.api_key || "").trim();
      if (!key || key.length < 20) throw httpErr(400, "API Key tidak valid.");
      await store().setJSON(`apikey:${s.data.deviceId}`, encrypt({ key, createdAt: Date.now() }));
      return json({ ok: true, message: "API Key tersimpan.", masked: "****" + key.slice(-4) });
    }
    if (route === "/apikey/status" && req.method === "GET") {
      const s = await session(req);
      const encKey = await store().get(`apikey:${s.data.deviceId}`, { type: "json" });
      if (!encKey) return json({ has: false });
      const d = decrypt(encKey);
      return json({ has: true, masked: "****" + d.key.slice(-4), createdAt: d.createdAt });
    }
    if (route === "/apikey/reveal" && req.method === "GET") {
      const s = await session(req);
      await rateLimit(req, "reveal", 30, 3600 * 1000);
      const encKey = await store().get(`apikey:${s.data.deviceId}`, { type: "json" });
      if (!encKey) throw httpErr(404, "API Key Roblox belum di-set.");
      return json({ key: decrypt(encKey).key });
    }
    if (route === "/apikey/clear" && req.method === "POST") {
      const s = await session(req);
      await store().delete(`apikey:${s.data.deviceId}`);
      return json({ ok: true, message: "API Key dihapus." });
    }

    if (route === "/saved/list" && req.method === "GET") {
      const s = await session(req);
      const items = await listSaved(s);
      return json({ ok: true, items });
    }
    if (route === "/saved/get" && req.method === "GET") {
      const s = await session(req);
      const id = String(url.searchParams.get("id") || "").trim();
      if (!id) throw httpErr(400, "id wajib diisi.");
      const r = await getSaved(s, id);
      return json({ ok: true, id, meta: r.meta, scene: r.scene });
    }
    if (route === "/saved/save" && req.method === "POST") {
      const s = await session(req);
      const b = await body(req, 5.5 * 1024 * 1024);
      const name = String(b.name || "").trim();
      if (!name) throw httpErr(400, "name wajib diisi.");
      let scene;
      if (typeof b.scene === "string" && b.scene.trim()) { try { scene = JSON.parse(b.scene); } catch { throw httpErr(400, "scene bukan JSON valid."); } }
      else if (b.scene && typeof b.scene === "object") scene = b.scene;
      else throw httpErr(400, "scene wajib diisi.");
      const meta = await saveVersion(s, name, scene);
      return json({ ok: true, ...meta });
    }
    if (route === "/saved/delete" && req.method === "POST") {
      const s = await session(req);
      const b = await body(req, 4096);
      const id = String(b.id || "").trim();
      if (!id) throw httpErr(400, "id wajib diisi.");
      await deleteSaved(s, id);
      return json({ ok: true });
    }
    if (route === "/saved/publish" && req.method === "POST") {
      const s = await session(req);
      const b = await body(req, 4096);
      const id = String(b.id || "").trim();
      const uid2 = String(b.universe_id || "").trim();
      const pid = String(b.place_id || "").trim();
      const vt = b.version_type === "Saved" ? "Saved" : "Published";
      if (!id) throw httpErr(400, "id wajib diisi.");
      if (!/^\d+$/.test(pid) || !/^\d+$/.test(uid2)) throw httpErr(400, "universe_id dan place_id harus angka.");
      const allowed = process.env.ALLOWED_UNIVERSE_ID || "";
      if (allowed && uid2 !== allowed) throw httpErr(403, "Universe ID ini tidak diizinkan.");
      const user = await appSessionUser(String(b.session || ""));
      const saved = await getSaved(s, id);
      const res = await publishSceneToRoblox(s, uid2, pid, saved.scene, vt, user.userId);
      return json({ ...res, saved_id: id, saved_name: saved.meta.name, saved_at: saved.meta.savedAtStr });
    }

    if (route === "/publish/raw" && req.method === "POST") {
      const s = await session(req);
      const b = await body(req, 6 * 1024 * 1024);
      const uid2 = String(b.universe_id || "").trim();
      const pid = String(b.place_id || "").trim();
      const vt = b.version_type === "Saved" ? "Saved" : "Published";
      if (!/^\d+$/.test(pid) || !/^\d+$/.test(uid2)) throw httpErr(400, "universe_id dan place_id harus angka.");
      const allowed = process.env.ALLOWED_UNIVERSE_ID || "";
      if (allowed && uid2 !== allowed) throw httpErr(403, "Universe ID ini tidak diizinkan.");
      await appSessionUser(String(b.session || ""));
      const bytes = Buffer.from(String(b.data_b64 || ""), "base64");
      if (bytes.length < 64 || bytes.subarray(0, 8).toString("latin1") !== "<roblox!") throw httpErr(400, "File bukan .rbxl yang valid.");
      const res = await uploadPlace(s, uid2, pid, bytes, "application/octet-stream", vt);
      return json({ ...res, source: "raw_rbxl" });
    }

    if (route === "/mcp" && req.method === "POST") return await mcp(req, pathToken);
    if (route === "/mcp") return json({ error: "Method not allowed" }, 405, { allow: "POST" });

    if (route === "/bridge/info" && req.method === "GET") {
      const s = await session(req); const b = await store().get(`bridge:${s.data.deviceId}`, { type: "json" });
      return json({ deviceId: s.data.deviceId, pairToken: b?.pairToken || null, connected: !!b?.connected, lastSeen: b?.lastSeen || 0, tunnel: s.data.tunnel === true });
    }
    if (route === "/bridge/poll" && req.method === "GET") {
      const pair = url.searchParams.get("pair") || ""; const deviceId = url.searchParams.get("device") || "";
      const b = await store().get(`bridge:${deviceId}`, { type: "json" });
      if (!b || !eq(pair, b.pairToken)) return json({ error: "Pair token salah." }, 401);
      b.connected = true; b.lastSeen = Date.now(); await store().setJSON(`bridge:${deviceId}`, b);
      const listed = await store().list({ prefix: `bridgeq:${deviceId}:` });
      const keys = listed.blobs.map((x) => x.key).sort().slice(0, 15);
      const commands = [];
      for (const key of keys) {
        const cmd = await store().get(key, { type: "json" });
        await store().delete(key);
        if (!cmd || cmd.status !== "sent") continue;
        if (Date.now() - (cmd.createdAt || 0) > 120000) continue;
        commands.push(cmd);
      }
      return json({ ok: true, commands });
    }
    if (route === "/bridge/result" && req.method === "POST") {
      const b = await body(req, 1024 * 1024);
      const state = await store().get(`bridge:${b.deviceId}`, { type: "json" });
      if (!state || !eq(b.pairToken, state.pairToken)) return json({ error: "Pair token salah." }, 401);
      if (b.commandId) {
        await store().setJSON(`bridge-result:${b.commandId}`, { status: b.ok ? "success" : "error", result: String(b.result ?? "").slice(0, 900000), at: Date.now() });
      }
      state.connected = true; state.lastSeen = Date.now(); await store().setJSON(`bridge:${b.deviceId}`, state);
      return json({ ok: true });
    }
    if (route === "/log/crash" && req.method === "POST") {
      await rateLimit(req, "crash", 20, 3600 * 1000);
      const b = await body(req, 8192);
      await store().setJSON(`crash:${Date.now()}:${rand(4)}`, { trace: String(b.trace || "").slice(0, 4000), device: String(b.device || "").slice(0, 80), ts: Number(b.ts) || 0, at: Date.now() });
      return json({ ok: true });
    }
    return json({ error: "Route tidak ditemukan." }, 404);
  } catch (e) {
    const h = route === "/mcp" && e.status === 401 ? { "www-authenticate": `Bearer resource_metadata="${url.origin}/.well-known/oauth-protected-resource"` } : {};
    return json({ error: e.message || String(e) }, e.status || 400, h);
  }
};
// ===== TOOL ALA RUSTUDIO =====
// Tempel seluruh isi file ini di PALING BAWAH api.mjs. Tidak perlu ubah baris lain.
const RS_PART = { Name: "name", Size: "size", Position: "pos", Rotation: "rot", Color: "color", Material: "material", Transparency: "tr", Anchored: "anchored", CanCollide: "canCollide", Shape: "shape" };

function rsIndex(sc) {
  const out = [];
  const add = (list, o, cls, path) => out.push({ list, o, cls, path });
  for (const p of sc.parts || []) add("parts", p, p.cls === "SpawnLocation" ? p.cls : p.shape === "Wedge" ? "WedgePart" : "Part", ["Workspace", p.group, p.name]);
  for (const s of sc.scripts || []) add("scripts", s, s.type || "Script", [...scriptTarget(s), s.name]);
  for (const r of sc.remotes || []) add("remotes", r, r.type || "RemoteEvent", [r.parent || "ReplicatedStorage", r.name]);
  for (const g of sc.guis || []) add("guis", g, g.type || "Frame", ["StarterGui", g.name]);
  return out.map((x) => ({ ...x, path: x.path.filter(Boolean).join(".") }));
}
function rsFind(sc, path) {
  const p = String(path || "").replace(/^game\./, "");
  const hit = rsIndex(sc).filter((x) => x.path === p);
  if (hit.length !== 1) throw new Error(hit.length ? `Path ganda (${hit.length}), ganti nama dulu: ${p}` : `Tidak ditemukan: ${p}. Cek rs_get_tree.`);
  return hit[0];
}

const RS = {
  rs_get_tree: { d: "Daftar path, class, jumlah anak. Filter opsional: path, name, class; halaman: limit (default 200), offset.", p: ["path", "name", "class", "limit", "offset"],
    run: (sc, a) => {
      const idx = rsIndex(sc), root = String(a.path || "").replace(/^game\./, "");
      const all = idx.filter((x) => (!root || x.path === root || x.path.startsWith(root + ".")) && (!a.class || x.cls === a.class) && (!a.name || String(x.o.name).toLowerCase().includes(String(a.name).toLowerCase())));
      const from = Math.max(0, Number(a.offset) || 0), lim = Math.min(2000, Math.max(1, Number(a.limit) || 200));
      return { total: all.length, items: all.slice(from, from + lim).map((x) => ({ path: x.path, class: x.cls, children: idx.filter((y) => y.path.startsWith(x.path + ".")).length })), next_offset: from + lim < all.length ? from + lim : null };
    } },
  rs_get_source: { d: "Source script bernomor baris.", p: ["path", "start_line", "end_line"], req: ["path"],
    run: (sc, a) => {
      const lines = String(rsFind(sc, a.path).o.source ?? "").split("\n");
      const s = Math.max(1, Number(a.start_line) || 1), e = Number(a.end_line) || lines.length;
      return lines.slice(s - 1, e).map((l, i) => `${s + i}: ${l}`).join("\n");
    } },
  rs_grep_scripts: { d: "Cari teks di semua script.", p: ["pattern"], req: ["pattern"],
    run: (sc, a) => rsIndex(sc).filter((x) => x.list === "scripts").flatMap((x) =>
      String(x.o.source ?? "").split("\n").map((l, i) => (l.includes(a.pattern) ? `${x.path}:${i + 1}: ${l}` : null)).filter(Boolean)).slice(0, 200).join("\n") || "Tidak ada hasil." },
  rs_get_properties: { d: "Properti satu instance.", p: ["path"], req: ["path"],
    run: (sc, a) => { const x = rsFind(sc, a.path); const { source, mesh, ...rest } = x.o; return { path: x.path, class: x.cls, properties: rest, sourceLength: source?.length }; } },
  rs_set_source: { d: "Ganti Source script.", p: ["path", "source"], req: ["path", "source"], edit: true,
    run: (sc, a) => {
      const x = rsFind(sc, a.path);
      if (x.list !== "scripts") throw new Error("Bukan script.");
      guardRemote(a.source);
      x.o.source = String(a.source);
      return { path: x.path };
    } },
  rs_set_properties: { d: "Ubah beberapa properti sekaligus, mis. {\"Position\":[0,5,0],\"Color\":\"White\"}. attributes (khusus part): {nama: nilai, atau null untuk hapus}.", p: ["path", "properties", "attributes"], req: ["path"], edit: true,
    run: (sc, a) => {
      const x = rsFind(sc, a.path);
      for (const [k, v] of Object.entries(a.properties || {})) {
        let key = x.list === "parts" ? RS_PART[k] : k === "Name" ? "name" : { Text: "text", Size: "size", Position: "position", BackgroundColor3: "backgroundColor", TextColor3: "textColor" }[k];
        if (!key || (x.list !== "guis" && x.list !== "parts" && k !== "Name")) throw new Error(`Properti belum didukung: ${k}`);
        if (key === "pos" && !("pos" in x.o)) key = "position";
        if (key === "rot" && !("rot" in x.o)) key = "rotation";
        if (key === "tr" && !("tr" in x.o)) key = "transparency";
        x.o[key] = Array.isArray(v) && typeof x.o[key] === "string" ? v.join(",") : v;
      }
      if (a.attributes) {
        if (x.list !== "parts") throw new Error("Atribut baru didukung untuk part.");
        x.o.attrs ||= {};
        for (const [k, v] of Object.entries(a.attributes)) { if (v === null) delete x.o.attrs[k]; else x.o.attrs[k] = v; }
      }
      return { path: x.path };
    } },
  rs_delete_instances: { d: "Hapus banyak instance sekaligus.", p: ["paths"], req: ["paths"], edit: true,
    run: (sc, a) => {
      const hits = a.paths.map((p) => rsFind(sc, p));
      for (const h of hits) sc[h.list] = sc[h.list].filter((o) => o !== h.o);
      return { deleted: hits.map((h) => h.path) };
    } },
  rs_clone_instance: { d: "Salin instance dengan nama baru.", p: ["path", "name"], req: ["path", "name"], edit: true,
    run: (sc, a) => {
      const x = rsFind(sc, a.path);
      if (sc[x.list].some((o) => o.name === a.name)) throw new Error("Nama sudah dipakai.");
      const copy = { ...structuredClone(x.o), name: String(a.name) };
      delete copy.id;
      sc[x.list].push(copy);
      return { name: copy.name };
    } }
};

RS.rs_move_instance = { d: "Pindah parent dan/atau ganti nama. parent: Workspace atau Workspace.NamaModel untuk part; service untuk script/remote.", p: ["path", "name", "parent"], req: ["path"], edit: true,
  run: (sc, a) => {
    const x = rsFind(sc, a.path);
    if (a.name) x.o.name = String(a.name);
    if (a.parent) {
      const parent = String(a.parent).replace(/^game\./, "");
      if (x.list === "parts") {
        if (parent !== "Workspace" && !parent.startsWith("Workspace.")) throw new Error("Part hanya bisa di Workspace.");
        x.o.group = parent.slice("Workspace.".length);
      } else if (x.list === "guis") throw new Error("Parent GUI belum bisa dipindah.");
      else x.o.parent = parent;
    }
    const path = rsIndex(sc).find((y) => y.o === x.o).path;
    rsFind(sc, path);
    return { path };
  } };
RS.rs_create = { d: "Buat instance: class Part/WedgePart/SpawnLocation/Script/LocalScript/ModuleScript/RemoteEvent/RemoteFunction.", p: ["class", "name", "parent", "properties", "source"], req: ["class", "name"], edit: true,
  run: (sc, a) => {
    const c = a.class, name = String(a.name), props = a.properties || {};
    let list, o;
    if (["Part", "WedgePart", "SpawnLocation"].includes(c)) {
      list = "parts";
      o = { name, cls: c === "SpawnLocation" ? c : "Part", shape: c === "WedgePart" ? "Wedge" : "Block", size: [4, 1, 2], pos: [0, 0.5, 0], rot: [0, 0, 0], color: "Medium stone grey", material: "Plastic", tr: 0, anchored: true, canCollide: true };
      const group = String(a.parent || "").replace(/^(game\.)?Workspace\.?/, "");
      if (group) o.group = group;
      for (const [k, v] of Object.entries(props)) { if (!RS_PART[k] || k === "Name") throw new Error(`Properti belum didukung: ${k}`); o[RS_PART[k]] = v; }
    } else if (SCRIPT_TYPES.includes(c)) {
      guardRemote(a.source);
      list = "scripts"; o = { name, type: c, source: String(a.source || ""), parent: a.parent };
    } else if (c === "RemoteEvent" || c === "RemoteFunction") {
      list = "remotes"; o = { name, type: c, parent: a.parent || "ReplicatedStorage" };
    } else throw new Error(`Class belum didukung: ${c}`);
    (sc[list] ||= []).push(o);
    const made = rsIndex(sc).find((x) => x.o === o).path;
    rsFind(sc, made);
    return { path: made };
  } };
RS.rs_batch = { d: "Banyak perubahan sekaligus dalam satu kali kirim; gagal satu, batal semua. ops: [{tool:\"rs_create\", ...argumen}].", p: ["ops"], req: ["ops"], edit: true,
  run: (sc, a) => ({ results: a.ops.map((op, i) => {
    const t = Object.hasOwn(RS, op.tool) && op.tool !== "rs_batch" ? RS[op.tool] : null;
    if (!t?.run) throw new Error(`ops[${i}]: tool tidak valid.`);
    try { return t.run(sc, op); } catch (e) { throw new Error(`ops[${i}]: ${e.message}`); }
  }) }) };
RS.rs_session_info = { d: "Ringkasan scene aktif: jumlah part, script, remote, GUI. Panggil pertama kali.", p: [],
  run: (sc) => ({ parts: (sc.parts || []).length, scripts: (sc.scripts || []).length, remotes: (sc.remotes || []).length, guis: (sc.guis || []).length }) };
RS.rs_undo = { d: "Undo perubahan part terakhir di editor. Script, remote, dan GUI TIDAK ikut kembali.", p: [] };
RS.rs_frame_shot = { d: "Arahkan kamera ke part/model lalu ambil gambarnya. target: path, mis. Workspace.Rumah. bearing: arah lihat dalam derajat.", p: ["target", "bearing"], req: ["target"] };
RS.rs_screenshot = { d: "Gambar viewport editor di HP, untuk memeriksa hasil secara visual.", p: [] };

const RS_TYPES = { ops: "array", offset: "number", limit: "number", bearing: "number", attributes: "object", start_line: "number", end_line: "number", properties: "object", paths: "array" };
const RS_TOOLS = Object.entries(RS).map(([name, t]) => ({
  name, description: t.d,
  inputSchema: { type: "object", required: t.req || [],
    properties: Object.fromEntries(t.p.map((k) => [k, { type: RS_TYPES[k] || "string", ...(k === "paths" ? { items: { type: "string" } } : k === "ops" ? { items: { type: "object" } } : {}) }])) }
}));

// Hitung posisi kamera dari kotak pembatas target (rotasi part diabaikan)
function rsFrame(sc, a) {
  const t = String(a.target || "").replace(/^game\./, "");
  const parts = rsIndex(sc).filter((x) => x.list === "parts" && (x.path === t || x.path.startsWith(t + "."))).map((x) => x.o);
  if (!parts.length) throw new Error(`Tidak ada part di: ${t}`);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of parts) {
    const pos = vec(p.pos ?? p.position, [0, 0, 0]), size = vec(p.size, [4, 1, 2]);
    for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], pos[i] - size[i] / 2); hi[i] = Math.max(hi[i], pos[i] + size[i] / 2); }
  }
  const [x, y, z] = lo.map((v, i) => (v + hi[i]) / 2);
  const radius = Math.hypot(...hi.map((v, i) => v - lo[i])) / 2;
  const theta = a.bearing === undefined ? 0.7 : (Number(a.bearing) || 0) * Math.PI / 180;
  return { x, y, z, distance: Math.max(6, radius * 2.6), theta, phi: 0.5 };
}

async function rsRun(name, a, sess) {
  await bridgeGuard(sess);
  if (name === "rs_undo") return enqueueWait(sess, "undo", {}, W);
  if (name === "rs_frame_shot") {
    const cam = await enqueueWait(sess, "set_camera", rsFrame(await fetchScene(sess), a), W);
    if (cam.status !== "success") throw new Error("App belum bisa mengatur kamera.");
  }
  if (name === "rs_screenshot" || name === "rs_frame_shot") {
    const shot = await enqueueWait(sess, "screenshot", {}, W);
    if (shot.status !== "success") throw new Error("App belum membalas screenshot.");
    return { image: String(shot.result).split(" ")[0] }; // buang teks tambahan setelah base64
  }
  const sc = await fetchScene(sess);
  const out = RS[name].run(sc, a);
  if (!RS[name].edit) return out;
  const r = await enqueueWait(sess, "sync_scene", { scene: sc }, W);
  return { ...out, status: r.status };
}

// Sambungkan ke MCP tanpa mengubah kode lama
const rsBaseList = toolList, rsBaseExec = executeTool;
toolList = () => [...rsBaseList(), ...RS_TOOLS];
executeTool = (n, a, s) => (Object.hasOwn(RS, n) ? rsRun(n, a, s) : rsBaseExec(n, a, s));
