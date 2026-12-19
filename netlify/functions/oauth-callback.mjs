import { getStore } from "@netlify/blobs";
import { randomBytes, createCipheriv } from "node:crypto";
const store = () => getStore({ name: "rostudio-data", consistency: "strong" });
const rand = (n=32) => randomBytes(n).toString("base64url");
function encrypt(value) {
  const raw = process.env.TOKEN_ENCRYPTION_KEY || "";
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error("TOKEN_ENCRYPTION_KEY harus base64 dari 32 byte.");
  const iv = randomBytes(12), cipher = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return { iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), data: data.toString("base64") };
}
export default async (req) => {
  const u = new URL(req.url); const code = u.searchParams.get("code"); const state = u.searchParams.get("state");
  if (u.searchParams.get("error")) return new Response(`Roblox OAuth gagal: ${u.searchParams.get("error")}`, { status: 400 });
  if (!code || !state) return new Response("Parameter code/state tidak ada.", { status: 400 });
  const pending = await store().get(`oauth:${state}`, { type: "json" });
  if (!pending) return new Response("State OAuth tidak ditemukan. Jangan refresh/buka ulang halaman ini; tutup lalu tekan Login Roblox lagi dari app.", { status: 400 });
  if (Date.now() - pending.createdAt > 15 * 60 * 1000) return new Response("State OAuth kedaluwarsa. Tekan Login Roblox lagi dari app.", { status: 400 });
  await store().delete(`oauth:${state}`);
  const form = new URLSearchParams({ grant_type: "authorization_code", code, code_verifier: pending.verifier, client_id: process.env.ROBLOX_CLIENT_ID, client_secret: process.env.ROBLOX_CLIENT_SECRET, redirect_uri: process.env.ROBLOX_REDIRECT_URI });
  const tokenRes = await fetch("https://apis.roblox.com/oauth/v1/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: form });
  const tokens = await tokenRes.json();
  if (!tokenRes.ok) return new Response(`Token exchange gagal: ${JSON.stringify(tokens)}`, { status: 400 });
  const userRes = await fetch("https://apis.roblox.com/oauth/v1/userinfo", { headers: { authorization: `Bearer ${tokens.access_token}` } });
  const user = await userRes.json();
  if (!userRes.ok || !user.sub) return new Response("Gagal mengambil profil Roblox.", { status: 400 });
  await store().setJSON(`roblox-user:${user.sub}`, encrypt({ tokens, user, updatedAt: Date.now() }));
  const appSession = rand(36);
  await store().setJSON(`app-session:${appSession}`, { userId: String(user.sub), username: user.preferred_username || "", displayName: user.name || "", createdAt: Date.now() });
  const target = `rostudio://oauth/callback?session=${encodeURIComponent(appSession)}&user=${encodeURIComponent(user.preferred_username || "")}`;
  const href = target.replace(/&/g, "&amp;");
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>RoStudio</title></head><body style="background:#0d0f13;color:#e8ebf1;font:16px system-ui,sans-serif;text-align:center;padding:48px 20px"><h3>Login Roblox berhasil</h3><p>Membuka RoStudio...</p><p><a id="a" href="${href}" style="display:inline-block;background:#2f6bff;color:#fff;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:600">Buka RoStudio</a></p><p style="color:#8a92a2;font-size:13px">Kalau app tidak terbuka, tekan tombol di atas. Jangan refresh halaman ini.</p><script>setTimeout(function(){location.href=document.getElementById("a").href},300)</script></body></html>`;
  return new Response(html, { status: 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
};
