package com.Ro.Studio;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ActivityInfo;
import android.database.Cursor;
import android.provider.DocumentsContract;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.OpenableColumns;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class MainActivity extends Activity {

    static final String SITE = "https://rostudio-mcp.netlify.app";
    static final String APP_REDIRECT = "rostudio://oauth/callback";

    WebView wv;
    SharedPreferences sp;

    volatile boolean pageReady = false;
    final List<String> pendingEvents = new java.util.concurrent.CopyOnWriteArrayList<String>();
    volatile Intent pendingIntent = null;
    volatile boolean intentHandled = false;
    volatile String pendingExportData = null;
    volatile String pendingExportName = "RoStudio_Project.rbxlx";
    volatile File pendingRawExportFile = null;
    final List<String> logBuf = new ArrayList<>();
    Vibrator vibrator;

    // =====================================================================
    // H1 : CSS + HEAD
    // =====================================================================
    static final String H1 =
        "<!doctype html><html><head><meta charset=\"utf-8\">\n" +
        "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover\">\n" +
        "<style>\n" +
        ":root{--bg:#0b0d12;--pn:#141821;--pn2:#1b2130;--ln:#283045;--tx:#eef2f8;--mt:#8791a5;--ac:#3b7cff;--ac2:#8b5cf6;--ok:#3ddc84;--er:#ff5d5d;--wn:#ffb020;--accent:#3b7cff}\n" +
                "[data-theme=\"light\"],[data-theme=\"studio-light\"]{--bg:#f4f6fb;--pn:#ffffff;--pn2:#eef2f8;--ln:#d4dae6;--tx:#121826;--mt:#6b7280}\n" +
        "[data-theme=\"high-contrast\"]{--bg:#000;--pn:#080808;--pn2:#151515;--ln:#777;--tx:#fff;--mt:#ddd;--accent:#55aaff}\n" +
        "[data-theme=\"retro-2013\"]{--bg:#20242b;--pn:#303640;--pn2:#3b4552;--ln:#566273;--tx:#f0f3f7;--mt:#b6c0cc;--accent:#2f83d5}\n" +
        "[data-theme=\"catppuccin-mocha\"]{--bg:#1e1e2e;--pn:#242438;--pn2:#313149;--ln:#45455f;--tx:#cdd6f4;--mt:#a6adc8;--accent:#89b4fa}\n" +
        "[data-theme=\"one-dark-pro\"]{--bg:#282c34;--pn:#21252b;--pn2:#303640;--ln:#414854;--tx:#abb2bf;--mt:#7f8794;--accent:#61afef}\n" +
        "[data-theme=\"rose-pine\"]{--bg:#191724;--pn:#1f1d2e;--pn2:#26233a;--ln:#403d52;--tx:#e0def4;--mt:#908caa;--accent:#c4a7e7}\n" +
        "[data-theme=\"rose-vampire\"]{--bg:#17131b;--pn:#211923;--pn2:#30202c;--ln:#563448;--tx:#f4e9ef;--mt:#b99baa;--accent:#eb4d75}\n" +
"*{box-sizing:border-box;-webkit-tap-highlight-color:transparent;user-select:none}\n" +
        "html,body{height:100%;margin:0;touch-action:none;overscroll-behavior:none}\n" +
        "body{background:var(--bg);color:var(--tx);font:13px/1.45 system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;display:flex;flex-direction:column;overflow:hidden}\n" +
        "button,input,textarea,select{font:inherit;color:inherit;user-select:text}\n" +
        "button{background:var(--pn2);border:1px solid var(--ln);border-radius:9px;padding:8px 12px;font-size:12.5px;cursor:pointer;transition:transform .08s,opacity .12s}\n" +
        "button:active{transform:scale(.97);opacity:.8}\n" +
        "button.pri{background:linear-gradient(135deg,var(--accent),#2b5fd9);border-color:transparent;color:#fff;font-weight:600}\n" +
        "button.dng{border-color:#7a2d2d;color:var(--er);background:#2a1618}\n" +
        "button.gh{background:transparent;border-color:var(--ln)}\n" +
        "button:disabled{opacity:.35}\n" +
        "input,textarea,select{width:100%;background:var(--bg);border:1px solid var(--ln);border-radius:9px;padding:8px 10px;outline:none;font-size:12.5px}\n" +
        "input:focus,textarea:focus{border-color:var(--accent)}\n" +
        "textarea{min-height:90px;font-family:ui-monospace,monospace;margin:8px 0}\n" +
        ".top{display:flex;align-items:center;gap:8px;padding:8px 12px;background:var(--pn);border-bottom:1px solid var(--ln);flex-wrap:wrap}\n" +
        ".brand{display:flex;align-items:center;gap:8px;font-weight:800;font-size:14px;flex:1;min-width:90px;letter-spacing:.2px}\n" +
        ".logo{width:24px;height:24px;border-radius:7px;background:linear-gradient(135deg,var(--accent),var(--ac2));box-shadow:0 0 14px rgba(59,124,255,.55);display:inline-flex;align-items:center;justify-content:center;color:#fff;font-size:13px;font-weight:800;line-height:1}\n" +
        ".top input{width:210px;padding:6px 10px}\n" +
        ".dot{width:8px;height:8px;border-radius:50%;background:var(--er);display:inline-block;margin-right:6px;box-shadow:0 0 8px var(--er)}\n" +
        ".dot.on{background:var(--ok);box-shadow:0 0 8px var(--ok)}\n" +
        ".app{flex:1;display:flex;min-height:0}\n" +
        ".side{width:190px;flex:none;background:var(--pn);border-right:1px solid var(--ln);padding:10px;overflow:auto;display:flex;flex-direction:column;gap:6px}\n" +
        ".side button{text-align:center;width:100%}\n" +
        ".grp{font-size:10px;letter-spacing:.1em;color:var(--mt);margin:12px 4px 2px;text-transform:uppercase}\n" +
        ".ni{border:0;background:none;color:var(--mt);text-align:left!important;padding:8px 10px;border-radius:8px}\n" +
        ".ni.on{background:#182a55;color:#cfe0ff;font-weight:600}\n" +
        ".content{flex:1;overflow:auto;padding:14px 16px}\n" +
        ".page{display:none}.page.on{display:block}\n" +
        ".hd{display:flex;align-items:center;justify-content:space-between}\n" +
        "h2{font-size:19px;margin:0}\n" +
        "h3{font-size:14px;margin:14px 0 4px}\n" +
        ".muted{color:var(--mt)}.small{font-size:11.5px}\n" +
        ".card{background:var(--pn);border:1px solid var(--ln);border-radius:14px;padding:13px;margin:12px 0}\n" +
        ".row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}\n" +
        ".row.sp{justify-content:space-between}\n" +
        ".row input{flex:1;min-width:0}\n" +
        ".cats{display:flex;gap:6px;margin:10px 0;overflow:auto}\n" +
        ".cats button{padding:5px 13px;border-radius:20px}\n" +
        ".cats button.on{background:#182a55;border-color:var(--accent);color:#cfe0ff}\n" +
        ".grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(116px,1fr));gap:10px}\n" +
        ".tpl{background:var(--pn);border:1px solid var(--ln);border-radius:12px;overflow:hidden;text-align:left;padding:0}\n" +
        ".tpl .th{height:80px;margin:8px;border-radius:9px;display:flex;align-items:center;justify-content:center;font-size:30px;font-weight:800;color:#fff;text-shadow:0 2px 8px rgba(0,0,0,.35)}\n" +
        ".tpl .tn{padding:0 10px 1px;font-weight:600;font-size:12px}\n" +
        ".tpl .tt{padding:0 10px 9px;font-size:11px;color:var(--mt)}\n" +
        ".tpl.soon{opacity:.5}\n" +
        ".bar{display:flex;gap:8px;align-items:center;padding:8px 12px;background:var(--pn);border-top:1px solid var(--ln)}\n" +
        ".bar span{white-space:nowrap;font-size:11.5px;color:var(--mt)}\n" +
        ".sheet{position:fixed;left:0;right:0;top:0;bottom:0;background:rgba(0,0,0,.68);backdrop-filter:blur(4px);display:none;align-items:center;justify-content:center;z-index:30;padding:8px}\n" +
        ".sheet.show{display:flex}\n" +
        ".sheet.tr{align-items:flex-start;justify-content:flex-end;padding:48px 10px}\n" +
        ".win{width:min(580px,100%);max-height:100%;display:flex;flex-direction:column;background:var(--pn);border:1px solid var(--ln);border-radius:14px;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.6)}\n" +
        ".win.sm{width:min(280px,100%)}\n" +
        ".sh{display:flex;align-items:center;justify-content:space-between;padding:11px 14px;border-bottom:1px solid var(--ln);font-weight:700;font-size:14px}\n" +
        ".sb{flex:1;overflow:auto;padding:12px 14px}\n" +
        ".chip{border-radius:7px;padding:3px 9px;font-size:10.5px;background:#13301e;color:var(--ok);border:1px solid #1f5231;font-weight:600}\n" +
        ".chip.off{background:#301616;color:var(--er);border-color:#5a2020}\n" +
        ".chip.n{background:var(--pn2);color:var(--mt);border-color:var(--ln)}\n" +
        ".chip.w{background:#33270d;color:var(--wn);border-color:#5c4514}\n" +
        ".tabs{display:flex;background:var(--bg);border:1px solid var(--ln);border-radius:10px;padding:3px;margin:12px 0}\n" +
        ".tabs button{flex:1;border:0;background:none;color:var(--mt);padding:7px 4px;border-radius:7px}\n" +
        ".tabs button.on{background:#252d40;color:var(--tx);font-weight:600}\n" +
        ".code{font:11.5px ui-monospace,monospace;background:var(--bg);border:1px solid var(--ln);border-radius:9px;padding:10px;overflow-wrap:anywhere;margin:8px 0;color:#a8c7ff}\n" +
        ".lbl{font-weight:600}\n" +
        ".seg{display:flex;gap:6px;overflow:auto;margin:10px 0}\n" +
        ".seg button{border-radius:18px;white-space:nowrap}\n" +
        ".seg button.on{border-color:var(--accent);color:#9fc0ff;background:#142242}\n" +
        ".kv{background:var(--pn2);border:1px solid var(--ln);border-radius:10px;padding:10px;margin:8px 0;overflow-wrap:anywhere}\n" +
        ".kv b{display:block;font-size:10.5px;color:var(--mt);font-weight:500;text-transform:uppercase;letter-spacing:.04em}\n" +
        ".log{font:11.5px/1.6 ui-monospace,monospace;white-space:pre-wrap;overflow-wrap:anywhere}\n" +
        ".li{display:block;width:100%;text-align:left;margin:6px 0}\n" +
        ".toast{position:fixed;left:50%;bottom:64px;transform:translateX(-50%) translateY(10px);background:#222938;border:1px solid var(--ln);padding:10px 16px;border-radius:22px;font-size:12.5px;opacity:0;transition:.22s;z-index:60;pointer-events:none;max-width:90%;box-shadow:0 8px 24px rgba(0,0,0,.5);display:flex;gap:10px;align-items:center}\n" +
        ".toast.show{opacity:1;transform:translateX(-50%) translateY(0);pointer-events:auto}\n" +
        ".toast button{padding:4px 10px;font-size:11px;border-radius:8px}\n" +
        ".spin{display:none;width:14px;height:14px;border:2px solid var(--ln);border-top-color:var(--accent);border-radius:50%;animation:sp .7s linear infinite}\n" +
        ".spin.on{display:inline-block}\n" +
        "@keyframes sp{to{transform:rotate(360deg)}}\n" +
        "details summary{color:var(--mt);font-size:11.5px;margin:8px 0}\n" +
        ".skel{background:linear-gradient(90deg,var(--pn2) 25%,#252d40 50%,var(--pn2) 75%);background-size:200% 100%;animation:sk 1.4s infinite;border-radius:8px;height:16px;margin:6px 0}\n" +
        "@keyframes sk{0%{background-position:200% 0}100%{background-position:-200% 0}}\n" +
        "@media(max-width:720px){\n" +
        ".app{flex-direction:column}\n" +
        ".side{width:100%;flex-direction:row;align-items:center;overflow-x:auto;border-right:0;border-bottom:1px solid var(--ln);padding:8px}\n" +
        ".side button{width:auto;white-space:nowrap}\n" +
        ".grp{display:none}\n" +
        ".top input{order:9;width:100%;flex-basis:100%}\n" +
        ".bar span{display:none}\n" +
        "}\n" +
        "#ed{position:fixed;left:0;right:0;top:0;bottom:0;background:var(--bg);display:none;flex-direction:column;z-index:20}\n" +
        "#ed.show{display:flex}\n" +
        ".edtop{display:flex;align-items:center;gap:8px;padding:6px 10px;background:var(--pn);border-bottom:1px solid var(--ln)}\n" +
        ".edtitle{flex:1;font-weight:700;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n" +
        ".edsaved{font-size:10px;color:var(--mt);white-space:nowrap;margin-right:6px}\n" +
        ".edsaved.dirty{color:var(--wn)}\n" +
        ".rtabs{display:flex;gap:2px;padding:4px 8px 0;background:var(--pn);overflow-x:auto}\n" +
        ".rtabs button{border:0;background:none;color:var(--mt);border-radius:7px 7px 0 0;padding:6px 12px}\n" +
        ".rtabs button.on{background:var(--pn2);color:var(--tx);font-weight:600}\n" +
        ".ribbon{display:flex;gap:5px;padding:6px 8px;background:var(--pn2);border-bottom:1px solid var(--ln);overflow-x:auto}\n" +
        ".ribbon button{display:flex;flex-direction:column;align-items:center;min-width:56px;padding:5px 7px;font-size:10.5px;border-color:transparent;background:none;white-space:nowrap;border-radius:9px}\n" +
        ".ribbon button b{font-size:17px;line-height:1.1;font-weight:400;margin-bottom:2px}\n" +
        ".ribbon button.on{background:#182a55;border-color:var(--accent);color:#cfe0ff}\n" +
        ".edmain{flex:1;display:flex;flex-direction:column;min-height:0}\n" +
        "#vp{flex:1;min-height:0;position:relative;overflow:hidden;background:radial-gradient(120% 90% at 50% 0%,#b8d0e4 0%,#8aa8c2 55%,#6d8aa4 100%)}\n" +
        "#vp canvas{display:block;touch-action:none;width:100%;height:100%}\n" +
        "#vpmsg{position:absolute;left:0;right:0;top:40%;text-align:center;color:#1a2433;font-size:13px;font-weight:600;pointer-events:none;text-shadow:0 1px 0 rgba(255,255,255,.4)}\n" +
        ".hud{position:absolute;inset:0;pointer-events:none;z-index:3}\n" +
        ".hud button,.hud .joy{pointer-events:auto}\n" +
        ".joy{position:absolute;width:118px;height:118px;border-radius:50%;background:rgba(15,20,32,.35);border:1.5px solid rgba(255,255,255,.25);backdrop-filter:blur(4px);touch-action:none}\n" +
        ".joy .knob{position:absolute;left:50%;top:50%;width:48px;height:48px;margin:-24px 0 0 -24px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#6ea2ff,#2b5fd9);border:2px solid rgba(255,255,255,.55);box-shadow:0 6px 16px rgba(0,0,0,.45);transition:transform .05s linear}\n" +
        ".joy .ring{position:absolute;inset:8px;border-radius:50%;border:1px dashed rgba(255,255,255,.18)}\n" +
        "#joyMove{left:14px;bottom:14px}\n" +
        "#joyMoveLbl{position:absolute;left:14px;bottom:136px;font-size:10px;color:#dfe9ff;background:rgba(10,14,22,.55);padding:2px 8px;border-radius:8px;pointer-events:none}\n" +
        "#camBtns{position:absolute;right:12px;bottom:14px;display:flex;flex-direction:column;gap:8px}\n" +
        "#camBtns button{width:46px;height:46px;border-radius:50%;padding:0;font-size:18px;font-weight:700;background:rgba(15,20,32,.55);border:1.5px solid rgba(255,255,255,.28);color:#fff;backdrop-filter:blur(4px)}\n" +
        "#camBtns button:active{background:rgba(59,124,255,.65)}\n" +
        "#camHint{position:absolute;left:50%;top:10px;transform:translateX(-50%);font-size:10.5px;color:#eaf1ff;background:rgba(10,14,22,.5);padding:4px 10px;border-radius:10px;pointer-events:none;white-space:nowrap}\n" +
        ".dock{height:40%;display:flex;flex-direction:column;border-top:1px solid var(--ln);background:var(--pn)}\n" +
        ".dtabs{display:flex;border-bottom:1px solid var(--ln)}\n" +
        ".dtabs button{flex:1;border:0;border-radius:0;background:none;color:var(--mt);padding:9px 4px}\n" +
        ".dtabs button.on{color:var(--tx);box-shadow:inset 0 -2px 0 var(--accent);font-weight:600}\n" +
        ".dbody{flex:1;overflow:auto;padding:8px}\n" +
        ".tr0{padding:6px 8px;border-radius:7px;white-space:nowrap;font-size:12.5px;cursor:pointer}\n" +
        ".tr0.sel{background:#182a55;color:#cfe0ff}\n" +
        ".tr0.dim{color:var(--mt)}\n" +
        ".pf{display:flex;align-items:center;gap:6px;margin:6px 0}\n" +
        ".pf>span{width:82px;color:var(--mt);font-size:11.5px;flex:none}\n" +
        ".pf input,.pf select{padding:5px 7px;min-width:0;background:var(--bg);border:1px solid var(--ln);border-radius:7px;color:var(--tx);font-size:12px;width:100%}\n" +
        ".tbx{display:grid;grid-template-columns:repeat(auto-fill,minmax(86px,1fr));gap:8px}\n" +
        ".tbx button{padding:9px 4px;text-align:center}\n" +
        "@media(min-width:860px){.edmain{flex-direction:row}.dock{width:310px;height:auto;border-top:0;border-left:1px solid var(--ln)}}\n" +
        "#ed.desktop-layout .edmain{flex-direction:row}\n" +
        "#ed.desktop-layout .dock{width:310px;height:auto;border-top:0;border-left:1px solid var(--ln)}\n" +
        "#ed.desktop-layout.dock-left .dock{border-left:0;border-right:1px solid var(--ln)}\n" +
        "#ed.dock-right .edmain{flex-direction:row}\n" +
        "#ed.dock-left .edmain{flex-direction:row-reverse}\n" +
        "#ed.dock-left .dock{width:310px;height:auto;border-top:0;border-right:1px solid var(--ln);border-left:0}\n" +
        "#ed.dock-bottom .edmain{flex-direction:column}\n" +
        "#ed.dock-bottom .dock{width:auto;height:40%;border-top:1px solid var(--ln);border-left:0}\n" +
        "#ed.dock-right .dock,#ed.dock-left .dock{width:clamp(190px,32vw,300px);height:auto;min-height:0;flex:none}" +
        ".modal{position:fixed;left:0;right:0;top:0;bottom:0;background:rgba(0,0,0,.72);display:none;align-items:center;justify-content:center;z-index:50;padding:10px}\n" +
        ".modal.show{display:flex}\n" +
        ".modal .win{width:min(720px,100%);max-height:92%}\n" +
        ".lua-ed{width:100%;min-height:220px;font:12px ui-monospace,monospace;background:var(--bg);border:1px solid var(--ln);border-radius:9px;padding:10px;color:#a8c7ff}\n" +
        ".lua-out{font:11px ui-monospace,monospace;background:#0a0e18;border:1px solid var(--ln);border-radius:9px;padding:10px;min-height:60px;max-height:180px;overflow:auto;color:#7ee0a5;white-space:pre-wrap}\n" +
        "</style></head><body data-theme=\"dark\">\n";

    // =====================================================================
    // H2 : BODY HALAMAN UTAMA
    // =====================================================================
    static final String H2 =
        "<div class=\"top\">\n" +
        "<div class=\"brand\"><span class=\"logo\">R</span>oStudio</div>\n" +
        "<input id=\"search\" placeholder=\"Search\" oninput=\"renderTpl()\">\n" +
        "<button onclick=\"openSheet('mcp')\"><span id=\"dot\" class=\"dot\"></span>MCP</button>\n" +
        "<button onclick=\"openSheet('set')\">&#9881; Settings</button>\n" +
        "<button id=\"accBtn\" class=\"pri\" onclick=\"account()\">Roblox Quick Sign-in</button>\n" +
        "</div>\n" +
        "<div class=\"app\">\n" +
        "<div class=\"side\">\n" +
        "<button class=\"pri\" onclick=\"newExp()\">+ New Place</button>\n" +
        "<button onclick=\"openFile()\">Open from File...</button>\n" +
        "<button onclick=\"openFolder()\">Open Folder...</button>\n" +
        "<div class=\"grp\">LIBRARY</div>\n" +
        "<button class=\"ni on\" data-p=\"home\" onclick=\"go('home')\">Templates</button>\n" +
        "<button class=\"ni\" data-p=\"saved\" onclick=\"go('saved')\">Saved</button>\n" +
        "<button class=\"ni\" data-p=\"recent\" onclick=\"go('recent')\">Recent</button>\n" +
        "<button class=\"ni\" data-p=\"files\" onclick=\"go('files')\">Files</button>\n" +
        "<button class=\"ni\" data-p=\"exp\" onclick=\"go('exp')\">Mine</button>\n" +
        "<button class=\"ni\" data-p=\"shared\" onclick=\"go('shared')\">Shared</button>\n" +
        "</div>\n" +
        "<div class=\"content\">\n" +
        "<div class=\"page on\" id=\"p-home\">\n" +
        "<div class=\"hd\"><h2>Home</h2><button onclick=\"refreshAll()\"><span id=\"spin\" class=\"spin\"></span> Refresh</button></div>\n" +
        "<h3 id=\"tplTitle\">Open a Template</h3>\n" +
        "<div class=\"muted small\">Pilih template, buka project, atau mulai dari place kosong.</div>\n" +
        "<div class=\"cats\" id=\"cats\"><button class=\"on\" onclick=\"cat('All',this)\">All</button><button onclick=\"cat('Blank',this)\">Blank</button><button onclick=\"cat('Gameplay',this)\">Gameplay</button><button onclick=\"cat('Themed',this)\">Themed</button></div>\n" +
        "<div class=\"grid\" id=\"tplGrid\"></div>\n" +
        "<div class=\"card\" id=\"cur\" style=\"display:none\"><div class=\"lbl\" id=\"curName\"></div><div class=\"muted small\" id=\"curIds\"></div>\n" +
        "<div class=\"row\" style=\"margin-top:10px\"><button onclick=\"cloud('get_universe')\">Get Universe</button><button onclick=\"cloud('get_place')\">Get Place</button><button class=\"pri\" onclick=\"edOpenPlace()\">Open in Editor</button></div>\n" +
        "<textarea id=\"lua\">print('Hello from RoStudio Open Cloud')</textarea>\n" +
        "<button class=\"pri\" onclick=\"cloud('run_luau')\">Run Luau (Cloud)</button>\n" +
        "<pre id=\"curOut\" class=\"log\"></pre></div>\n" +
        "<div class=\"card\"><div class=\"lbl\">Quick Builder (Offline)</div><div class=\"muted small\">Buat scene dasar secara offline.</div>\n" +
        "<div class=\"row\" style=\"margin-top:8px\"><button onclick=\"quickBuild('house')\">Rumah</button><button onclick=\"quickBuild('city')\">Kota</button><button onclick=\"quickBuild('car')\">Mobil</button><button onclick=\"quickBuild('tree')\">Pohon</button><button onclick=\"quickBuild('bridge')\">Jembatan</button></div></div>\n" +
        "</div>\n" +
        "<div class=\"page\" id=\"p-recent\"><div class=\"hd\"><h2>Recent</h2></div><div id=\"lRecent\" class=\"muted\"></div></div>\n" +
        "<div class=\"page\" id=\"p-files\"><div class=\"hd\"><h2>Recent Files</h2></div><div id=\"lFiles\" class=\"muted\"></div></div>\n" +
        "<div class=\"page\" id=\"p-saved\"><div class=\"hd\"><h2>Saved</h2></div><div class=\"muted small\" style=\"margin:6px 0 10px\">Scene yang kamu simpan dari editor (tombol Save). Ketuk untuk membuka.</div><div id=\"lSaved\" class=\"muted\"></div></div>\n" +
        "<div class=\"page\" id=\"p-exp\"><div class=\"hd\"><h2>My Experiences</h2><button onclick=\"loadPlaces(true)\"><span id=\"spin2\" class=\"spin\"></span> Refresh</button></div>\n" +
        "<div class=\"muted small\" style=\"margin:6px 0\">Experience publik milik akun Roblox yang sedang login.</div>\n" +
        "<div class=\"row\" style=\"margin:8px 0\"><input id=\"expQ\" placeholder=\"Cari nama atau Place ID...\" oninput=\"renderExp()\"></div>\n" +
        "<div id=\"lExp\"></div></div>\n" +
        "<div class=\"page\" id=\"p-shared\"><div class=\"hd\"><h2>Shared with Me</h2></div><div class=\"muted\" style=\"margin-top:10px\">Belum ada experience yang dibagikan.</div></div>\n" +
        "</div>\n" +
        "</div>\n" +
        "<div class=\"bar\"><span>Open by place ID or URL:</span><input id=\"placeIn\" placeholder=\"roblox.com/games/... or a place ID\"><button class=\"pri\" onclick=\"openPlace()\">Open</button></div>\n";

    // =====================================================================
    // H3 : EDITOR + SHEETS
    // =====================================================================
    static final String H3 =
        "<div id=\"ed\" class=\"dock-bottom\">\n" +
        "<div class=\"edtop\"><button onclick=\"edClose()\">&#8249; Home</button><span class=\"edtitle\" id=\"edTitle\"></span><span id=\"edSaved\" class=\"edsaved\"></span><button onclick=\"edSave()\">&#128190; Save</button><button class=\"bplay\" onclick=\"playGame()\">&#9654; Play</button><button class=\"bpub\" onclick=\"openPublish()\">&#9729; Publish</button><button onclick=\"edUndo()\">&#8630; Undo</button><button onclick=\"cycleDock()\">&#9776; Dock</button><button onclick=\"toggleTheme()\">&#9789;</button><button onclick=\"openSheet('mcp')\"><span id=\"dot2\" class=\"dot\"></span> MCP</button></div>\n" +
        "<div class=\"rtabs\" id=\"rtabs\"><button class=\"on\" onclick=\"openTab('home',this)\">Home</button><button onclick=\"openTab('model',this)\">Model</button><button onclick=\"openTab('avatar',this)\">Avatar</button><button onclick=\"openTab('ui',this)\">UI</button><button onclick=\"openTab('script',this)\">Script</button><button onclick=\"openTab('plugins',this)\">Plugins</button></div>\n" +
        "<div class=\"ribbon\" id=\"rbHome\">\n" +
        "<button id=\"rb-select\" class=\"on\" onclick=\"edTool('select')\"><b>&#8598;</b>Select</button>\n" +
        "<button onclick=\"edAdd('Block')\"><b>&#9645;</b>Block</button>\n" +
        "<button onclick=\"edAdd('Ball')\"><b>&#9679;</b>Sphere</button>\n" +
        "<button onclick=\"edAdd('Cylinder')\"><b>&#9638;</b>Cylinder</button>\n" +
        "<button onclick=\"edAdd('Wedge')\"><b>&#9704;</b>Wedge</button>\n" +
        "<button onclick=\"edDup()\"><b>&#10697;</b>Duplicate</button>\n" +
        "<button onclick=\"edDel()\"><b>&#128465;</b>Delete</button>\n" +
        "<button onclick=\"edFocus()\"><b>&#8982;</b>Focus</button>\n" +
        "<button onclick=\"xform(\'move\')\"><b>&#8596;</b>Move</button>\n" +
        "<button onclick=\"edAdd(\'Block\')\"><b>&#9645;</b>Box</button>\n" +
        "<button onclick=\"snapPanel()\"><b>&#8862;</b>Snap</button>\n" +
        "<button onclick=\"edScaleTool()\"><b>&#8596;</b>Scale</button>\n" +
        "<button onclick=\"edRotateTool()\"><b>&#8635;</b>Rotate</button>\n" +
        "<button onclick=\"edCopy()\"><b>&#128203;</b>Copy</button>\n" +
        "<button onclick=\"edPaste()\"><b>&#128203;</b>Paste</button>\n" +
        "<button onclick=\"edAlignMenu()\"><b>&#8862;</b>Align</button>\n" +
        "<button onclick=\"edArrayMenu()\"><b>&#8942;</b>Array</button>\n" +
        "<button onclick=\"edSendSel()\"><b>&#8682;</b>Send</button>\n" +
        "<button onclick=\"edSendAll()\"><b>&#8682;</b>Send All</button>\n" +
        "</div>\n" +
        "<div class=\"edmain\">\n" +
        "<div id=\"vp\">\n" +
        "<div id=\"vpmsg\"></div>\n" +
        "<div id=\"camHint\">1 jari: orbit &middot; 2 jari: zoom &middot; Joystick: gerak kamera (WASD)</div>\n" +
        "<div class=\"hud\">\n" +
        "<div id=\"joyMoveLbl\">GESER KAMERA (WASD)</div>\n" +
        "<div id=\"joyMove\" class=\"joy\"><div class=\"ring\"></div><div class=\"knob\" id=\"joyKnob\"></div></div>\n" +
        "<div id=\"camBtns\">\n" +
        "<button onclick=\"camUp(1)\" title=\"Naik\">&#9650;</button>\n" +
        "<button onclick=\"camUp(-1)\" title=\"Turun\">&#9660;</button>\n" +
        "<button onclick=\"camZoom(-1)\" title=\"Zoom In\">+</button>\n" +
        "<button onclick=\"camZoom(1)\" title=\"Zoom Out\">&minus;</button>\n" +
        "<button onclick=\"camPreset('top')\" title=\"Top\">T</button>\n" +
        "<button onclick=\"camPreset('front')\" title=\"Front\">F</button>\n" +
        "<button onclick=\"camPreset('iso')\" title=\"Iso\">I</button>\n" +
        "<button onclick=\"camReset()\" title=\"Reset\">&#8635;</button>\n" +
        "</div>\n" +
        "</div>\n" +
        "</div>\n" +
        "<div class=\"dock\">\n" +
        "<div class=\"dtabs\" id=\"dtabs\"><button class=\"on\" onclick=\"dtab('ex',this)\">Explorer</button><button onclick=\"dtab('pr',this)\">Properties</button><button onclick=\"dtab('tb',this)\">Toolbox</button><button onclick=\"dtab('tp',this)\">Tools</button></div>\n" +
        "<div class=\"dbody\" id=\"d-ex\"></div>\n" +
        "<div class=\"dbody\" id=\"d-pr\" style=\"display:none\"></div>\n" +
        "<div class=\"dbody\" id=\"d-tb\" style=\"display:none\"></div>\n" +
        "<div class=\"dbody\" id=\"d-tp\" style=\"display:none\"></div>\n" +
        "</div>\n" +
        "</div>\n" +
        "</div>\n" +
        "<div class=\"sheet\" id=\"s-mcp\"><div class=\"win\"><div class=\"sh\"><span>MCP Studio Bridge</span><button onclick=\"closeSheet()\">&#10005;</button></div><div class=\"sb\">\n" +
        "<div class=\"row sp\"><div class=\"row\"><span id=\"stOn\" class=\"chip off\">OFFLINE</span><span id=\"stRelay\" class=\"chip n\">Relay Off</span></div><button id=\"btnOnOff\" onclick=\"toggleOn()\">Turn On</button></div>\n" +
        "<div class=\"row\" style=\"margin-top:8px\"><span id=\"stHost\" class=\"chip n\"></span><span id=\"stStudio\" class=\"chip n\">Studio plugin: offline</span></div>\n" +
        "<div class=\"tabs\" id=\"mtabs\"><button class=\"on\" onclick=\"mtab('connect',this)\">Connect</button><button onclick=\"mtab('settings',this)\">Settings</button><button id=\"tabAct\" onclick=\"mtab('activity',this)\">Activity (0)</button></div>\n" +
        "<div id=\"t-connect\">\n" +
        "<div class=\"card\"><div class=\"row sp\"><div style=\"flex:1;min-width:150px\"><div class=\"lbl\">Permanent Cloud Link</div><div class=\"muted small\">Stable HTTPS endpoint &amp; 100-char Connect Code unik per device.</div></div><button id=\"btnTunnel\" onclick=\"toggleTunnel()\">Start Tunnel</button></div>\n" +
        "<div class=\"row sp\" style=\"margin-top:14px\"><span class=\"lbl\">Permanent MCP URL</span><span class=\"row\"><button onclick=\"tg('url')\">Show</button><button class=\"pri\" onclick=\"cp('url')\">Copy Permanent URL</button></span></div>\n" +
        "<div class=\"code\" id=\"vUrl\"></div>\n" +
        "<div class=\"row sp\"><span class=\"lbl\">100-Char Connect Code</span><span class=\"row\"><button onclick=\"tg('code')\">Show</button><button onclick=\"cp('code')\">Copy Code</button><button onclick=\"regen()\">Regenerate</button><button onclick=\"newTok()\">New Token</button></span></div>\n" +
        "<div class=\"code\" id=\"vCode\"></div>\n" +
        "<details><summary>Direct Tunnel URL (Fallback)</summary><div class=\"code\" id=\"vDirect\"></div></details></div>\n" +
        "<div class=\"card\"><div class=\"lbl\">Client Quick-Setup</div>\n" +
        "<div class=\"seg\" id=\"qsTabs\"><button class=\"on\" onclick=\"qsTab('claude',this)\">Claude</button><button onclick=\"qsTab('chatgpt',this)\">ChatGPT</button><button onclick=\"qsTab('cli',this)\">CLI / JSON</button></div>\n" +
        "<div id=\"qs\"></div></div>\n" +
        "</div>\n" +
        "<div id=\"t-settings\" style=\"display:none\">\n" +
        "<div class=\"card\"><div class=\"lbl\">Studio Plugin Pairing</div><div class=\"muted small\">Device ID dan Pair Token unik untuk RoStudio Bridge.</div>\n" +
        "<div class=\"kv\"><b>Device ID</b><span id=\"vDev\">-</span></div>\n" +
        "<div class=\"kv\"><b>Pair Token</b><span id=\"vPair\">-</span></div>\n" +
        "<div class=\"row\"><button onclick=\"tg('pair')\">Show</button><button onclick=\"cp('dev')\">Copy Device ID</button><button onclick=\"cp('pair')\">Copy Pair Token</button><button onclick=\"Android.refresh()\">Refresh</button></div></div>\n" +
        "<div class=\"card\"><div class=\"lbl\">Token &amp; Device</div><div class=\"muted small\">Setiap HP punya token MCP berbeda. Tekan New Token untuk buat token baru (token lama dicabut).</div>\n" +
        "<div class=\"row\" style=\"margin-top:8px\"><button class=\"dng\" onclick=\"newTok()\">New Token (beda)</button></div></div>\n" +
        "<div class=\"card\"><div class=\"lbl\">Prompt Tips untuk AI</div><div class=\"muted small\">Salin ini ke Claude/ChatGPT agar hasil 3D-nya rapi:</div>\n" +
        "<div class=\"code\">Gunakan tool studio_builder_prompt dulu. Lalu studio_batch_parts untuk membuat scene simetris, dan tools script/remote/gui untuk melengkapi.</div>\n" +
        "<button onclick=\"cp('prompt')\">Copy Prompt Tips</button></div>\n" +
        "</div>\n" +
        "<div id=\"t-activity\" style=\"display:none\">\n" +
        "<div class=\"card\"><div id=\"actList\" class=\"log muted\">Belum ada aktivitas.</div></div><button onclick=\"clearActs()\">Clear</button>\n" +
        "</div>\n" +
        "</div></div></div>\n" +
        "<div class=\"sheet tr\" id=\"s-acc\" onclick=\"if(event.target===this)closeSheet()\"><div class=\"win sm\"><div class=\"sb\" id=\"accBody\"></div></div></div>\n" +
        "<div class=\"sheet\" id=\"s-set\"><div class=\"win\"><div class=\"sh\"><span>Settings</span><button onclick=\"closeSheet()\">&#10005;</button></div><div class=\"sb\">\n" +
        "<div class=\"card\"><div class=\"lbl\">Roblox Account</div><div id=\"accInfo\" class=\"muted\" style=\"margin:6px 0 10px\">Belum login</div>\n" +
        "<div class=\"row\"><button class=\"pri\" onclick=\"Android.login()\">Login Roblox</button><button class=\"dng\" onclick=\"logout()\">Logout</button></div>\n" +
        "<div class=\"muted small\" style=\"margin-top:8px\">Login lewat browser lalu kembali ke rostudio://oauth/callback.</div></div>\n" +
        // ===== [1] CARD PUBLISH BARU =====
        "<div class=\"card\"><div class=\"lbl\">Publish ke Roblox</div>\n" +
        "<div class=\"muted small\" style=\"margin:6px 0\">Pilih place dari akun kamu, lalu publish scene aktif, versi Saved, atau File Asli (.rbxl).</div>\n" +
        "<div class=\"row\"><select id=\"pubPlace\" style=\"flex:1\"><option value=\"\">Pilih place...</option></select><button onclick=\"loadPlaces(true)\">Refresh</button></div>\n" +
        "<div class=\"row\" style=\"margin-top:8px\"><input id=\"pubPlaceId\" placeholder=\"atau Place ID manual\" style=\"flex:1\"><input id=\"pubUniverseId\" placeholder=\"Universe ID\" style=\"flex:1\"></div>\n" +
        "<div class=\"lbl\" style=\"margin-top:12px\">Sumber Publish</div>\n" +
        "<div class=\"seg\" id=\"pubSrcSeg\"><button class=\"on\" onclick=\"pubSrc('live',this)\">Scene Aktif</button><button onclick=\"pubSrc('saved',this)\">Saved</button><button onclick=\"pubSrc('raw',this)\">File Asli</button></div>\n" +
        "<div id=\"pubSrcLive\"><div class=\"muted small\">Publish scene yang sedang terbuka di editor. Hanya Part, Script, Remote, dan GUI dasar yang ikut (bukan Folder, mesh, atau animasi dari file import).</div></div>\n" +
        "<div id=\"pubSrcSaved\" style=\"display:none\">\n" +
        "<div class=\"muted small\">Pilih Saved yang mau dipublish.</div>\n" +
        "<select id=\"pubSavedSel\" style=\"margin-top:6px\"><option value=\"\">Pilih saved...</option></select></div>\n" +
        "<div id=\"pubSrcRaw\" style=\"display:none\">\n" +
        "<div class=\"muted small\">Upload file .rbxl persis seperti aslinya: semua Folder, GUI, Templates, mesh, dan animasi ikut. File muncul di sini otomatis setelah kamu import .rbxl lewat Open from File. Mendukung sampai 20 MB (diunggah langsung dari HP ke Roblox).</div>\n" +
        "<div class=\"row\" style=\"margin-top:6px\"><select id=\"pubRawSel\" style=\"flex:1\"><option value=\"\">Pilih file asli...</option></select><button class=\"dng\" onclick=\"rawDel()\">Hapus</button></div></div>\n" +
        "<div class=\"row\" style=\"margin-top:10px\"><button class=\"pri\" onclick=\"publishScene()\">Publish</button><button onclick=\"exportRbxlx()\">Export .rbxlx</button></div>\n" +
        "<div id=\"pubOut\" class=\"log muted\" style=\"margin-top:8px\"></div>\n" +
        // ===== [PATCH 1] BLOK API KEY ROBLOX =====
        "<div class=\"lbl\" style=\"margin-top:12px\">Roblox API Key (untuk publish)</div>\n" +
        "<div class=\"muted small\">Buat di create.roblox.com &rarr; Open Cloud &rarr; API Keys &rarr; scope universe-places (write) + add universe kamu</div>\n" +
        "<div class=\"row\" style=\"margin-top:6px\"><input id=\"apiKeyIn\" type=\"password\" placeholder=\"paste API Key Roblox...\" style=\"flex:1\"><button onclick=\"saveApiKey()\">Simpan</button></div>\n" +
        "<div class=\"muted small\" id=\"apiKeyStatus\" style=\"margin-top:4px\">Belum ada API Key</div>\n" +
        "<div class=\"lbl\" style=\"margin-top:14px\">Saved Versions</div>\n" +
        "<div class=\"muted small\">Simpan scene aktif ke versi bernama + tanggal. Bisa di-publish kapan saja.</div>\n" +
        "<div class=\"row\" style=\"margin-top:6px\"><input id=\"saveNameIn\" placeholder=\"Nama saved, mis. Rumah v1\" style=\"flex:1\"><button class=\"pri\" onclick=\"saveVersionNow()\">+ Simpan</button></div>\n" +
        "<div id=\"savedList\" style=\"margin-top:8px\"><div class=\"muted small\">Memuat...</div></div>\n" +
        "</div>\n" +
        "<div class=\"card\"><div class=\"lbl\">Server</div>\n" +
        "<div class=\"muted small\" style=\"margin:8px 0 4px\">Netlify URL</div><input id=\"siteIn\">\n" +
        "<div class=\"muted small\" style=\"margin:8px 0 4px\">Device name</div><input id=\"devIn\">\n" +
        "<div class=\"row\" style=\"margin-top:10px\"><button class=\"pri\" onclick=\"saveSet()\">Save</button></div></div>\n" +
        "<div class=\"card\"><div class=\"lbl\">Tampilan</div>\n" +
        "<div class=\"row\" style=\"margin-top:8px\"><button onclick=\"toggleTheme()\">Toggle Dark/Light</button><button onclick=\"pickAccent()\">Pilih Warna Aksen</button><button onclick=\"lockOrientation()\">Lock Landscape</button></div></div>\n" +
        "<div class=\"muted small\">RoStudio &middot; com.Ro.Studio &middot; v3</div>\n" +
        "</div></div></div>\n" +
        "<div class=\"sheet\" id=\"s-ask\" style=\"align-items:flex-end;z-index:40\"><div class=\"win\"><div class=\"sb\">\n" +
        "<div class=\"lbl\" id=\"cTitle\"></div><div class=\"muted\" id=\"cDesc\" style=\"margin:6px 0 12px\"></div>\n" +
        "<div class=\"row\"><button onclick=\"askNo()\">Batal</button><button class=\"pri\" id=\"cOk\" onclick=\"askGo()\">OK</button></div></div></div></div>\n" +
        "<div class=\"toast\" id=\"toast\"></div>\n" +
        "<div class=\"modal\" id=\"m-lua\"><div class=\"win\"><div class=\"sh\"><span id=\"luaTitle\">Script Editor</span><button onclick=\"closeModal('lua')\">&#10005;</button></div><div class=\"sb\">\n" +
        "<div class=\"row\" style=\"gap:6px;margin-bottom:7px\"><input id=\"luaFind\" placeholder=\"Find in script...\" style=\"flex:1;min-width:100px\" onkeydown=\"if(event.key==='Enter'){event.preventDefault();findScript(1)}\"><button onclick=\"findScript(-1)\">Prev</button><button onclick=\"findScript(1)\">Find Next</button><button onclick=\"replaceScript()\">Replace</button></div>\n" +
        "<div class=\"muted small\" id=\"luaFindInfo\" style=\"margin-bottom:5px\">Find: cari kata atau potongan kode.</div>\n" +
        "<textarea id=\"luaCode\" class=\"lua-ed\" spellcheck=\"false\"></textarea>\n" +
        "<div class=\"row\" style=\"margin-top:8px\"><button class=\"pri\" onclick=\"saveScript()\">Simpan</button><button onclick=\"testScript()\">Test Debug</button><button onclick=\"previewScript()\">Preview</button><button onclick=\"closeModal('lua')\">Batal</button></div>\n" +
        "<div class=\"muted small\" style=\"margin-top:8px\">Output debug:</div><div id=\"luaOut\" class=\"lua-out\"></div></div></div></div>\n" +
        "<div class=\"modal\" id=\"m-prev\"><div class=\"win\"><div class=\"sh\"><span id=\"prevTitle\">Preview</span><button onclick=\"closeModal('prev')\">&#10005;</button></div><div class=\"sb\" id=\"prevBody\"></div></div></div>\n" +
        "<div class=\"modal\" id=\"m-onboard\"><div class=\"win\"><div class=\"sh\"><span>Selamat Datang di RoStudio</span><button onclick=\"closeModal('onboard')\">&#10005;</button></div><div class=\"sb\" id=\"obBody\"></div></div></div>\n";

    // =====================================================================
    // H4 : JS UTAMA
    // =====================================================================
    static final String H4 =
        "<script>\n" +
        "var $=function(i){return document.getElementById(i)};\n" +
        "var CFG={site:'https://rostudio-mcp.netlify.app'};\n" +
        "var S={on:false,tunnel:false,token:'',dev:'',pair:'',localUid:'',conn:false,last:0,show:{},acts:[],place:null,cat:'All',q:'claude',user:'',cb:null,appSession:''};\n" +
        "var askNo2=null;\n" +
        "var TPL=[\n" +
        "{n:'Baseplate',c:'Blank',l:'B',bg:'linear-gradient(135deg,#9b8ec4,#6e6593)',a:{name:'Baseplate',size:'512,20,512',position:'0,-10,0',color:'Medium stone grey'}},\n" +
        "{n:'Classic Baseplate',c:'Blank',l:'C',bg:'linear-gradient(135deg,#7f8fc6,#58649a)',a:{name:'Classic Baseplate',size:'512,1,512',position:'0,-0.5,0',color:'Medium stone grey'}},\n" +
        "{n:'Flat Terrain',c:'Blank',l:'F',bg:'linear-gradient(135deg,#4a86e8,#2b5bb5)',a:{name:'Flat Ground',size:'1024,4,1024',position:'0,-2,0',color:'Bright green'}},\n" +
        "{n:'Modern House',c:'Themed',l:'H',bg:'linear-gradient(135deg,#d97757,#8c3f2b)',a:{name:'Floor',size:'36,1,28',position:'0,0,0',color:'White'}},\n" +
        "{n:'Platformer',c:'Gameplay',l:'P',bg:'linear-gradient(135deg,#6f8f99,#4b6770)',soon:0},\n" +
        "{n:'Laser Tag',c:'Gameplay',l:'L',bg:'linear-gradient(135deg,#d86a6a,#9a3f3f)',soon:0},\n" +
        "{n:'City Block',c:'Themed',l:'C',bg:'linear-gradient(135deg,#5a6b7a,#3a4a57)',a:{name:'Road',size:'80,1,80',position:'0,-0.5,0',color:'Black'}},\n" +
        "{n:'Tower',c:'Themed',l:'T',bg:'linear-gradient(135deg,#8a7fd9,#5a4aa8)',a:{name:'Floor',size:'10,1,10',position:'0,0,0',color:'Medium stone grey'}},\n" +
        "{n:'Bridge',c:'Themed',l:'B',bg:'linear-gradient(135deg,#7a9a8a,#4a6a5a)',a:{name:'Deck',size:'40,1,10',position:'0,5,0',color:'Medium stone grey'}},\n" +
        "{n:'Garden',c:'Themed',l:'G',bg:'linear-gradient(135deg,#6da85c,#3d7838)',a:{name:'Grass',size:'40,1,40',position:'0,-0.5,0',color:'Bright green'}},\n" +
        "{n:'Sports Car',c:'Themed',l:'S',bg:'linear-gradient(135deg,#d95a3a,#a82f1a)',soon:0},\n" +
        "{n:'Maze',c:'Gameplay',l:'M',bg:'linear-gradient(135deg,#7a7a7a,#4a4a4a)',soon:0}\n" +
        "];\n" +
        "function ld(k){try{return Android.load(k)||''}catch(e){return ''}}\n" +
        "function jl(k){try{return JSON.parse(ld(k)||'[]')}catch(e){return []}}\n" +
        "function toast(m,btnLabel,btnFn){var t=$('toast');var html='<span>'+String(m).replace(/</g,'&lt;')+'</span>';if(btnLabel){html+='<button onclick=\"('+btnFn+')(this)\">'+btnLabel+'</button>'}t.innerHTML=html;t.classList.add('show');clearTimeout(toast.h);toast.h=setTimeout(function(){t.classList.remove('show')},btnLabel?5200:2600)}\n" +
        "function short(s){s=String(s);return s.length>90?s.slice(0,90)+'...':s}\n" +
        "function act(m){S.acts.push('['+new Date().toLocaleTimeString()+'] '+m);if(S.acts.length>120)S.acts.shift();renderActs()}\n" +
        "function renderActs(){$('tabAct').textContent='Activity ('+S.acts.length+')';$('actList').textContent=S.acts.length?S.acts.slice().reverse().join('\\n'):'Belum ada aktivitas.'}\n" +
        "function clearActs(){S.acts=[];renderActs()}\n" +
        "function go(p){document.querySelectorAll('.page').forEach(function(x){x.classList.toggle('on',x.id==='p-'+p)});document.querySelectorAll('.ni').forEach(function(x){x.classList.toggle('on',x.getAttribute('data-p')===p)});renderLists()}\n" +
        "function newExp(){go('home');$('tplTitle').scrollIntoView()}\n" +
        // ===== [5] openSheet + loadSaved + [PATCH 3] loadApiKeyStatus =====
        "function openSheet(id){closeSheet();if(id==='acc')renderAcc();if(id==='set'){loadPlaces();loadSaved();setTimeout(loadApiKeyStatus,100)}document.getElementById('s-'+id).classList.add('show');if(id==='mcp')Android.refresh()}\n" +
        "function closeSheet(){document.querySelectorAll('.sheet.show').forEach(function(x){x.classList.remove('show')})}\n" +
        "function closeModal(n){document.getElementById('m-'+n).classList.remove('show')}\n" +
        "function onBack(){var a=document.querySelectorAll('.sheet.show,.modal.show');if(a.length){a[a.length-1].classList.remove('show');return true}if(window.ED&&ED.open){edClose();return true}return false}\n" +
        "function ask(t,d,ok,fn){askNo2=null;$('cTitle').textContent=t;$('cDesc').textContent=d;$('cOk').textContent=ok;S.cb=fn;$('s-ask').classList.add('show')}\n" +
        "function askNo(){S.cb=null;$('s-ask').classList.remove('show');if(window.askNo2){var f=askNo2;askNo2=null;f()}}\n" +
        "function askGo(){askNo2=null;var f=S.cb;S.cb=null;$('s-ask').classList.remove('show');if(f)f()}\n" +
        "function setUser(u){S.user=u||'';$('accBtn').textContent=S.user?('@'+S.user):'Quick Sign-in';$('accBtn').className=S.user?'':'pri';$('accInfo').textContent=S.user?('Login sebagai @'+S.user):'Belum login'}\n" +
        "function account(){openSheet('acc')}\n" +
        "function renderAcc(){var b=$('accBody');\n" +
        "if(S.user){b.innerHTML='<div class=\"lbl\" id=\"aU\"></div><div class=\"muted small\" style=\"margin-bottom:10px\">Signed in with Roblox</div><button class=\"li\" onclick=\"closeSheet();Android.login()\">Add account</button><button class=\"li dng\" onclick=\"closeSheet();logout()\">Sign out</button>';$('aU').textContent='@'+S.user}\n" +
        "else{b.innerHTML='<div class=\"lbl\">Not signed in</div><div class=\"muted small\" style=\"margin:4px 0 10px\">Sign in with browser untuk akun Roblox.</div><div class=\"row\"><button onclick=\"closeSheet()\">Cancel</button><button class=\"pri\" onclick=\"closeSheet();Android.login()\">Sign in</button></div>'}}\n" +
        "function logout(){Android.logout();setUser('');toast('Signed out')}\n" +
        "function saveSet(){var u=$('siteIn').value.trim().replace(/\\/+$/,'');if(!/^https:\\/\\/[^\\s]+$/.test(u)){toast('URL harus HTTPS');return}Android.save('site',u);Android.save('device',$('devIn').value.trim()||'RoStudio Android');CFG.site=u;renderMcp();toast('Disimpan')}\n" +
        "function cat(c,b){S.cat=c;document.querySelectorAll('#cats button').forEach(function(x){x.classList.toggle('on',x===b)});renderTpl()}\n" +
        "function renderTpl(){var g=$('tplGrid');g.innerHTML='';var q=($('search').value||'').toLowerCase();\n" +
        "TPL.filter(function(t){return(S.cat==='All'||t.c===S.cat)&&t.n.toLowerCase().indexOf(q)>-1}).forEach(function(t){\n" +
        "var b=document.createElement('button');b.className='tpl'+(t.soon?' soon':'');\n" +
        "b.innerHTML='<div class=\"th\" style=\"background:'+t.bg+'\">'+t.l+'</div><div class=\"tn\"></div><div class=\"tt\"></div>';\n" +
        "b.querySelector('.tn').textContent=t.n;b.querySelector('.tt').textContent=t.soon?'Segera hadir':t.c;\n" +
        "b.onclick=function(){tplOpen(t)};g.appendChild(b)});\n" +
        "if(!g.children.length)g.innerHTML='<div class=\"muted\">Tidak ada template.</div>'}\n" +
        "function tplOpen(t){if(t.soon){toast('Template ini belum tersedia');return}\n" +
        "if(t.n==='Modern House'){edOpen(t.n,houseParts());return}\n" +
        "if(t.n==='Platformer'){quickBuild('platformer');return}\n" +
        "if(t.n==='Laser Tag'){quickBuild('lasertag');return}\n" +
        "if(t.n==='City Block'){quickBuild('city');return}\n" +
        "if(t.n==='Tower'){quickBuild('tower');return}\n" +
        "if(t.n==='Bridge'){quickBuild('bridge');return}\n" +
        "if(t.n==='Garden'){quickBuild('garden');return}\n" +
        "edOpen(t.n,tplParts(t))}\n" +
        "function openPlace(){var v=$('placeIn').value.trim();if(!v){toast('Isi place ID atau URL');return}toast('Memeriksa place...');Android.resolvePlace(v)}\n" +
        "function showPlace(o){S.place=o;$('cur').style.display='block';$('curName').textContent=o.name;$('curIds').textContent='Universe '+o.universeId+' \\u00B7 Place '+o.placeId;$('curOut').textContent=''}\n" +
        "function addRecent(o){o.t=Date.now();var a=jl('recent').filter(function(x){return x.placeId!==o.placeId});a.unshift(o);Android.save('recent',JSON.stringify(a.slice(0,15)));renderLists()}\n" +
        "function addFile(o){o.t=Date.now();var a=jl('files').filter(function(x){return x.uri!==o.uri});a.unshift(o);Android.save('files',JSON.stringify(a.slice(0,25)));renderLists()}\n" +
        "function openFile(){Android.openFile()}\n" +
        "function openFolder(){Android.openFolder()}\n" +
        "function mk(e,items,empty){e.innerHTML='';if(!items.length){e.textContent=empty;return}\n" +
        "items.forEach(function(it){var b=document.createElement('button');b.className='li';b.textContent=it.label;b.onclick=it.fn;e.appendChild(b)})}\n" +
        "function placeItem(o){return{t:o.t||0,label:'\\u25B6 '+o.name+'  \\u00B7  '+o.placeId,fn:function(){showPlace(o);go('home')}}}\n" +
        "function fileItem(o){return{t:o.t||0,label:(o.kind==='folder'?'\\uD83D\\uDCC1 ':'\\uD83D\\uDCC4 ')+o.name,fn:function(){toast(o.name+' tersimpan di daftar Recent Files')}}}\n" +
        "function renderLists(){var p=jl('recent').map(placeItem),f=jl('files').map(fileItem);\n" +
        "mk($('lRecent'),p.concat(f).sort(function(a,b){return b.t-a.t}),'Belum ada item terbaru.');\n" +
        "mk($('lFiles'),f,'Belum ada file yang dibuka.');\n" +
        "mk($('lExp'),p,'Belum ada experience yang dibuka.')}\n" +
        "function refreshAll(){var s=$('spin');s.classList.add('on');renderTpl();renderLists();Android.refresh();setTimeout(function(){s.classList.remove('on')},900)}\n" +
        "function cloud(n){if(!S.place){toast('Buka place dulu');return}var a={universe_id:S.place.universeId};if(n!=='get_universe')a.place_id=S.place.placeId;if(n==='run_luau')a.script=$('lua').value;$('curOut').textContent='Menjalankan '+n+'...';act(n+' '+S.place.placeId);Android.callTool(n,JSON.stringify(a),'cloud')}\n" +
        "function houseParts(){return[\n" +
        "{name:'Floor',cls:'Part',shape:'Block',pos:[0,0,0],size:[36,1,28],color:'White',tr:0},\n" +
        "{name:'BackWall',cls:'Part',shape:'Block',pos:[0,7,-14],size:[36,14,1],color:'White',tr:0},\n" +
        "{name:'LeftWall',cls:'Part',shape:'Block',pos:[-18,7,0],size:[1,14,28],color:'White',tr:0},\n" +
        "{name:'RightWall',cls:'Part',shape:'Block',pos:[18,7,0],size:[1,14,28],color:'White',tr:0},\n" +
        "{name:'FrontLeftWall',cls:'Part',shape:'Block',pos:[-11,7,14],size:[14,14,1],color:'White',tr:0},\n" +
        "{name:'FrontRightWall',cls:'Part',shape:'Block',pos:[11,7,14],size:[14,14,1],color:'White',tr:0},\n" +
        "{name:'Roof',cls:'Part',shape:'Block',pos:[0,14.5,0],size:[40,1.5,32],color:'Bright red',tr:0},\n" +
        "{name:'Door',cls:'Part',shape:'Block',pos:[0,5,14],size:[6,10,0.5],color:'Bright blue',tr:0.2},\n" +
        "{name:'WindowL',cls:'Part',shape:'Block',pos:[-11,8,14],size:[6,6,0.3],color:'Bright blue',tr:0.5},\n" +
        "{name:'WindowR',cls:'Part',shape:'Block',pos:[11,8,14],size:[6,6,0.3],color:'Bright blue',tr:0.5},\n" +
        "{name:'SpawnLocation',cls:'SpawnLocation',shape:'Block',pos:[0,0.6,6],size:[6,1,6],color:'Medium stone grey',tr:0}\n" +
        "]}\n" +
        "function carParts(){var p=[];\n" +
        "p.push({name:'CarBody',cls:'Part',shape:'Block',pos:[0,3,0],size:[6,2,12],color:'Bright blue',tr:0});\n" +
        "p.push({name:'CarCabin',cls:'Part',shape:'Block',pos:[0,4.8,-0.5],size:[5,2,6],color:'Bright blue',tr:0});\n" +
        "p.push({name:'Windshield',cls:'Part',shape:'Block',pos:[0,4.8,2.8],size:[4.5,1.8,0.3],color:'Light blue',tr:0.5});\n" +
        "[[-3,2,4],[3,2,4],[-3,2,-4],[3,2,-4]].forEach(function(w,i){\n" +
        "p.push({name:'Wheel'+(i+1),cls:'Part',shape:'Cylinder',pos:[w[0],w[1],w[2]],size:[1,2,2],color:'Black',tr:0})});\n" +
        "p.push({name:'HeadlightL',cls:'Part',shape:'Block',pos:[-2,3,6.1],size:[1,0.8,0.3],color:'New Yeller',tr:0});\n" +
        "p.push({name:'HeadlightR',cls:'Part',shape:'Block',pos:[2,3,6.1],size:[1,0.8,0.3],color:'New Yeller',tr:0});\n" +
        "return p}\n" +
        "function treeParts(x,z){return[\n" +
        "{name:'Trunk',cls:'Part',shape:'Cylinder',pos:[x,4,z],size:[8,1.5,1.5],rot:[0,0,90],color:'Reddish brown',tr:0},\n" +
        "{name:'Leaves1',cls:'Part',shape:'Ball',pos:[x,10,z],size:[7,7,7],color:'Bright green',tr:0},\n" +
        "{name:'Leaves2',cls:'Part',shape:'Ball',pos:[x+2,8.5,z+1],size:[5,5,5],color:'Bright green',tr:0}\n" +
        "]}\n" +
        "function cityParts(){var parts=[];\n" +
        "for(var i=0;i<4;i++){var x=(i%2)*25-12;var z=Math.floor(i/2)*25-12;var h=12+i*4;\n" +
        "parts.push({name:'Building'+(i+1),cls:'Part',shape:'Block',pos:[x,h/2,z],size:[12,h,12],color:i%2?'Dark stone grey':'Medium stone grey',tr:0});\n" +
        "parts.push({name:'RoofB'+(i+1),cls:'Part',shape:'Wedge',pos:[x,h+2,z],size:[12,3,12],color:'Bright red',tr:0})}\n" +
        "parts.push({name:'Road',cls:'Part',shape:'Block',pos:[0,-0.5,0],size:[80,1,80],color:'Black',tr:0});\n" +
        "for(var j=0;j<4;j++){var tx=(j%2)*20-10;var tz=Math.floor(j/2)*20-10;parts=parts.concat(treeParts(tx+30,tz+30))}\n" +
        "return parts}\n" +
        "function bridgeParts(){var parts=[{name:'Deck',cls:'Part',shape:'Block',pos:[0,5,0],size:[40,1,10],color:'Medium stone grey',tr:0}];\n" +
        "for(var i=-2;i<=2;i++){parts.push({name:'Pillar'+(i+2),cls:'Part',shape:'Block',pos:[i*10,2.5,0],size:[2,5,2],color:'Dark stone grey',tr:0})}\n" +
        "parts.push({name:'RailL',cls:'Part',shape:'Block',pos:[0,6,-5],size:[40,1,0.5],color:'White',tr:0});\n" +
        "parts.push({name:'RailR',cls:'Part',shape:'Block',pos:[0,6,5],size:[40,1,0.5],color:'White',tr:0});\n" +
        "return parts}\n" +
        "function towerParts(){var parts=[];\n" +
        "for(var i=0;i<5;i++){parts.push({name:'Floor'+(i+1),cls:'Part',shape:'Block',pos:[0,i*4,0],size:[8,1,8],color:i%2?'Medium stone grey':'White',tr:0})}\n" +
        "parts.push({name:'TopLight',cls:'Part',shape:'Block',pos:[0,21,0],size:[1,1,1],color:'Bright yellow',tr:0});\n" +
        "return parts}\n" +
        "function gardenParts(){var parts=[{name:'Grass',cls:'Part',shape:'Block',pos:[0,-0.5,0],size:[40,1,40],color:'Bright green',tr:0}];\n" +
        "parts=parts.concat(treeParts(-12,-12));parts=parts.concat(treeParts(12,-12));\n" +
        "parts=parts.concat(treeParts(-12,12));parts=parts.concat(treeParts(12,12));\n" +
        "parts.push({name:'Path',cls:'Part',shape:'Block',pos:[0,0.2,0],size:[4,0.2,40],color:'Medium stone grey',tr:0});\n" +
        "return parts}\n" +
        "function quickBuild(kind){\n" +
        "if(kind==='house'){edOpen('House',houseParts());return}\n" +
        "if(kind==='car'){edOpen('Sports Car',carParts());return}\n" +
        "if(kind==='tree'){edOpen('Tree',treeParts(0,0));return}\n" +
        "if(kind==='city'){edOpen('City Block',cityParts());return}\n" +
        "if(kind==='bridge'){edOpen('Bridge',bridgeParts());return}\n" +
        "if(kind==='tower'){edOpen('Tower',towerParts());return}\n" +
        "if(kind==='garden'){edOpen('Garden',gardenParts());return}\n" +
        "if(kind==='platformer'){var parts=[{name:'Start',cls:'Part',shape:'Block',pos:[0,0,0],size:[12,1,12],color:'Bright green',tr:0}];\n" +
        "for(var i=1;i<=6;i++){parts.push({name:'Platform'+i,cls:'Part',shape:'Block',pos:[i*8, i*2, (i%2?3:-3)],size:[6,1,6],color:'Bright yellow',tr:0})}\n" +
        "parts.push({name:'Finish',cls:'Part',shape:'Block',pos:[56,14,0],size:[10,1,10],color:'Bright red',tr:0});edOpen('Platformer',parts);return}\n" +
        "if(kind==='lasertag'){var parts=[{name:'Arena',cls:'Part',shape:'Block',pos:[0,0,0],size:[40,1,40],color:'Dark stone grey',tr:0}];\n" +
        "for(var i=0;i<8;i++){var ang=i/8*Math.PI*2;parts.push({name:'Cover'+i,cls:'Part',shape:'Block',pos:[Math.cos(ang)*12,2,Math.sin(ang)*12],size:[2,4,2],color:i%2?'Bright red':'Bright blue',tr:0})}\n" +
        "edOpen('Laser Tag',parts);return}\n" +
        "toast('Builder tidak dikenal')}\n" +
        "function applyTheme(name){var allowed=['studio-dark','studio-light','high-contrast','retro-2013','catppuccin-mocha','one-dark-pro','rose-pine','rose-vampire'];if(allowed.indexOf(name)<0)name='studio-dark';document.body.setAttribute('data-theme',name);Android.save('theme',name);return name}\n" +
        "function toggleTheme(){var cur=document.body.getAttribute('data-theme')||'studio-dark';var next=(cur==='studio-light'||cur==='light')?'studio-dark':'studio-light';applyTheme(next);toast('Tema: '+(next==='studio-light'?'Studio Light':'Studio Dark'))}\n" +
        "function applyLayout(mode){var e=$('ed');mode=mode==='desktop'?'desktop':'mobile';if(e){e.classList.toggle('desktop-layout',mode==='desktop');e.classList.remove('dock-right','dock-left','dock-bottom');e.classList.add('dock-right')}Android.save('layout',mode);Android.save('dock','right');return mode}" +
        "function applyGraphics(mode){if(['auto','battery','high'].indexOf(mode)<0)mode='auto';Android.save('graphics',mode);if(ED.renderer){var px=mode==='battery'?0.8:(mode==='high'?Math.min(window.devicePixelRatio||1,2):Math.min(window.devicePixelRatio||1,1.25));ED.renderer.setPixelRatio(px);ED.renderer.setSize($('vp').clientWidth,$('vp').clientHeight,false)}return mode}\n" +
"function pickAccent(){var c=prompt('Warna aksen (hex):','#3b7cff');if(!c||!/^#[0-9a-fA-F]{6}$/.test(c)){toast('Format: #RRGGBB');return}document.documentElement.style.setProperty('--accent',c);Android.save('accent',c);toast('Aksen diubah')}\n" +
        "function lockOrientation(){Android.setOrientation('landscape');toast('Locked landscape')}\n" +
        "function loadPlaces(){var s=$('pubPlace');if(!s)return;if(!S.appSession){toast('Login Roblox dulu');return}s.innerHTML='<option value=\"\">Memuat...</option>';Android.callTool('studio_list_places',JSON.stringify({session:S.appSession}),'places')}\n" +
        "function fillPlaces(list){var s=$('pubPlace');if(!s)return;s.innerHTML='<option value=\"\">Pilih place...</option>';\n" +
        "if(!list||!list.length){s.innerHTML+='<option value=\"\">(kosong — pakai Place ID manual)</option>';return}\n" +
        "list.forEach(function(p){var o=document.createElement('option');o.value=(p.placeId||'')+'|'+(p.universeId||'');o.textContent=(p.name||'Place')+' ('+(p.placeId||'?')+')';s.appendChild(o)})}\n" +
        // ===== [3] publishScene BARU =====
        "function publishScene(){var sel=$('pubPlace').value,pid=$('pubPlaceId').value.trim(),uid=$('pubUniverseId').value.trim();\n" +
        "if(sel){var p=sel.split('|');pid=p[0];uid=p[1]}\n" +
        "if(!pid||!uid){toast('Pilih place atau isi Place ID + Universe ID');return}\n" +
        "if(!S.appSession){toast('Login Roblox dulu');return}\n" +
        "if(PUB_SRC==='saved'){var sid=$('pubSavedSel').value;if(!sid){toast('Pilih saved dulu');return}\n" +
        "$('pubOut').textContent='Publishing saved...';Android.savedPublish(sid,S.appSession,uid,pid,'Published');return}\n" +
        "if(!window.ED||!ED.parts){toast('Buka scene di editor dulu');return}\n" +
        "var scene=JSON.stringify({parts:ED.parts,scripts:ED.scripts||[],remotes:ED.remotes||[],guis:ED.guis||[],folders:ED.folders||[],lighting:ED.lighting||{}});\n" +
        "$('pubOut').textContent='Publishing...';act('Publish '+pid);\n" +
        "Android.callTool('studio_publish',JSON.stringify({session:S.appSession,universe_id:uid,place_id:pid,scene:scene,version_type:'Published'}),'pub')}\n" +
        "function exportRbxlx(){if(!window.ED||!ED.parts){toast('Buka scene dulu');return}var scene=JSON.stringify({parts:ED.parts,scripts:ED.scripts||[],remotes:ED.remotes||[],guis:ED.guis||[],folders:ED.folders||[],lighting:ED.lighting||{}});\n" +
        "$('pubOut').textContent='Exporting...';Android.callTool('studio_export_rbxlx',JSON.stringify({scene:scene}),'export')}\n" +
        // ===== [2] JS SAVED VERSIONS BARU =====
        "var PUB_SRC='live';\n" +
        "var SAVED_ITEMS=[];\n" +
        "function pubSrc(kind,btn){PUB_SRC=kind;\n" +
        "document.querySelectorAll('#pubSrcSeg button').forEach(function(b){b.classList.toggle('on',b===btn)});\n" +
        "$('pubSrcLive').style.display=kind==='live'?'block':'none';\n" +
        "$('pubSrcSaved').style.display=kind==='saved'?'block':'none';\n" +
        "if(kind==='saved')loadSaved()}\n" +
        "function loadSaved(){var e=$('savedList');if(e)e.innerHTML='<div class=\"muted small\">Memuat...</div>';try{Android.savedList()}catch(x){}}\n" +
        "function savedDate(it){return it.savedAt?new Date(it.savedAt).toLocaleString():(it.savedAtStr||'')}\n" +
        "function onSavedList(items){SAVED_ITEMS=items||[];var e=$('savedList');if(!e)return;\n" +
        "if(!SAVED_ITEMS.length){e.innerHTML='<div class=\"muted small\">Belum ada saved. Klik + Simpan untuk menyimpan scene.</div>'}\n" +
        "else{e.innerHTML='';SAVED_ITEMS.forEach(function(it){\n" +
        "var row=document.createElement('div');row.style.cssText='padding:8px;background:var(--pn2);border:1px solid var(--ln);border-radius:8px;margin:6px 0';\n" +
        "var t1=document.createElement('div');t1.style.fontWeight='600';t1.textContent=String(it.name||'(tanpa nama)');\n" +
        "var t2=document.createElement('div');t2.className='muted small';t2.textContent=savedDate(it)+' \\u00B7 '+(it.parts||0)+' part \\u00B7 '+(it.scripts||0)+' script \\u00B7 '+(it.guis||0)+' GUI';\n" +
        "var row2=document.createElement('div');row2.style.cssText='display:flex;gap:6px;margin-top:6px';\n" +
        "var b1=document.createElement('button');b1.textContent='Load';b1.onclick=function(){Android.savedLoad(it.id)};\n" +
        "var b2=document.createElement('button');b2.textContent='Publish';b2.className='pri';b2.onclick=function(){publishSaved(it.id)};\n" +
        "var b3=document.createElement('button');b3.textContent='\\uD83D\\uDDD1';b3.className='dng';b3.onclick=function(){ask('Hapus saved?','Saved ini akan dihapus: '+String(it.name||''),'Hapus',function(){Android.savedDelete(it.id)})};\n" +
        "row2.appendChild(b1);row2.appendChild(b2);row2.appendChild(b3);\n" +
        "row.appendChild(t1);row.appendChild(t2);row.appendChild(row2);e.appendChild(row)})}\n" +
        "var sel=$('pubSavedSel');\n" +
        "if(sel){var cur=sel.value;sel.innerHTML='<option value=\"\">Pilih saved...</option>';\n" +
        "SAVED_ITEMS.forEach(function(it){var o=document.createElement('option');o.value=it.id;o.textContent=String(it.name||'')+' \\u00B7 '+savedDate(it)+' \\u00B7 '+(it.parts||0)+' part';sel.appendChild(o)});\n" +
        "if(cur)sel.value=cur}}\n" +
        "function saveVersionNow(){var name=$('saveNameIn').value.trim();\n" +
        "if(!name){toast('Nama saved wajib diisi');return}\n" +
        "if(!window.ED||!ED.parts||!ED.parts.length){toast('Buka scene di editor dulu');return}\n" +
        "var scene=JSON.stringify({parts:ED.parts,scripts:ED.scripts||[],remotes:ED.remotes||[],guis:ED.guis||[],folders:ED.folders||[],lighting:ED.lighting||{}});\n" +
        "Android.savedSave(name,scene);$('saveNameIn').value=''}\n" +
        // ===== [PATCH 2] 3 FUNGSI API KEY =====
        "function saveApiKey(){var k=$('apiKeyIn').value.trim();if(!k||k.length<20){toast('API Key tidak valid');return}Android.saveApiKey(k);$('apiKeyIn').value=''}\n" +
        "function loadApiKeyStatus(){try{Android.apiKeyStatus()}catch(e){}}\n" +
        "function onApiKeyStatus(has,masked){var e=$('apiKeyStatus');if(!e)return;e.textContent=has?('API Key tersimpan: '+masked):'Belum ada API Key'}\n" +
        "function publishSaved(id){var sel=$('pubPlace').value,pid=$('pubPlaceId').value.trim(),uid=$('pubUniverseId').value.trim();\n" +
        "if(sel){var p=sel.split('|');pid=p[0];uid=p[1]}\n" +
        "if(!pid||!uid){toast('Pilih place atau isi Place ID + Universe ID');return}\n" +
        "if(!S.appSession){toast('Login Roblox dulu');return}\n" +
        "$('pubOut').textContent='Publishing saved...';\n" +
        "Android.savedPublish(id,S.appSession,uid,pid,'Published')}\n" +
        "</script>\n";

    // =====================================================================
    // H5 : JS EDITOR 3D + JOYSTICK + BRIDGE + 7 ACTION BARU
    // =====================================================================
    static final String H5 =
        "<script>\n" +
        "var ED={open:false,parts:[],scripts:[],remotes:[],guis:[],folders:[],lighting:{},sel:null,multi:[],clipboard:null,nid:1,renderer:null,scene:null,cam:null,meshes:{},box:null,th:0.7,ph:0.55,dist:45,tgt:null,ptrs:{},moved:0,pd:0,w:0,h:0,title:'',undo:[],redo:[],run:0,xray:false,perf:false,groups:[],snap:1,dirty:false,savedAt:0,rawKey:null};\n" +
        "var BC={'Medium stone grey':'#a3a2a5','Bright green':'#4b974b','Bright blue':'#0d69ac','Bright red':'#c4281c','Bright yellow':'#f5cd30','Bright orange':'#da8541','White':'#f2f3f3','Black':'#1b2a35','Dark stone grey':'#5d6168','Reddish brown':'#8c4b2f','Bright violet':'#7d4ec4','Cyan':'#38c6d9','Light blue':'#9fc3e9','New Yeller':'#ffff00','Really red':'#ff0000','Lime green':'#00ff00','Deep blue':'#002060','Navy blue':'#1b2a4a','Gold':'#d4a017','Silver':'#c0c0c0','Maroon':'#800000','Earth green':'#3a7d44','Sand yellow':'#d8c48a','Pastel yellow':'#fff59d','Pastel blue':'#a3d5ff'};\n" +
        "var MAT={Plastic:{rough:.65,metal:.1},Neon:{rough:.2,metal:0,em:1.8},Glass:{rough:.1,metal:.2,opacity:.4},Metal:{rough:.3,metal:.9},Wood:{rough:.85,metal:0},Concrete:{rough:.95,metal:0},Grass:{rough:.95,metal:0},Ice:{rough:.05,metal:.1,opacity:.7},ForceField:{rough:.1,metal:0,opacity:.5,em:.5}};\n" +
        "var SV=['Workspace','Players','Lighting','MaterialService','ReplicatedFirst','ReplicatedStorage','ServerScriptService','ServerStorage','StarterGui','StarterPack','StarterPlayer','Teams','SoundService','TextChatService'];\n" +
        "function nums(s){return String(s).split(',').map(function(x){return parseFloat(x)||0})}\n" +
        "function clamp(v,a,b){return Math.max(a,Math.min(b,v))}\n" +
        "function snapVal(v){return Math.round(v/ED.snap)*ED.snap}\n" +
        "function tplParts(t){var a=t.a,p=nums(a.position),z=nums(a.size);\n" +
        "return[{name:a.name,cls:'Part',shape:'Block',pos:p,size:z,color:a.color,tr:0},\n" +
        "{name:'SpawnLocation',cls:'SpawnLocation',shape:'Block',pos:[0,p[1]+z[1]/2+0.5,0],size:[6,1,6],color:'Medium stone grey',tr:0}]}\n" +
        "function edOpenPlace(){if(!S.place)return;edOpen(S.place.name,tplParts(TPL[0]))}\n" +
        "function hexOf(p){return BC[p.color]||'#a3a2a5'}\n" +
        "function matOf(p){var m=MAT[p.material]||MAT.Plastic;var mat=new THREE.MeshStandardMaterial({color:hexOf(p),roughness:p.rough!=null?p.rough:m.rough,metalness:p.metal!=null?p.metal:m.metal});\n" +
        "if(p.tr>0){mat.transparent=true;mat.opacity=1-p.tr}\n" +
        "if(m.em){mat.emissive=new THREE.Color(hexOf(p));mat.emissiveIntensity=m.em}\n" +
        "if(p.emissive){mat.emissive=new THREE.Color(hexOf(p));mat.emissiveIntensity=p.emissive}\n" +
        "if(m.opacity!=null&&p.tr===0){mat.transparent=true;mat.opacity=m.opacity}\n" +
        "if(ED.xray){mat.transparent=true;mat.opacity=.35}\n" +
        "if(p.shape==='Wedge')mat.side=THREE.DoubleSide;\n" +
        "return mat}\n" +
        "function edLoad3(cb){if(window.THREE){cb();return}$('vpmsg').textContent='Memuat 3D engine...';\n" +
        "var s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';\n" +
        "s.onload=function(){$('vpmsg').textContent='';cb()};\n" +
        "s.onerror=function(){$('vpmsg').textContent='Gagal memuat 3D engine (butuh internet).'};document.head.appendChild(s)}\n" +
        "function edOpen(title,parts){ED.slot='';ED.scripts=[];ED.remotes=[];ED.guis=[];ED.folders=[];ED.lighting={};ED.title=title;ED.nid=1;ED.sel=null;ED.multi=[];ED.undo=[];ED.redo=[];ED.dirty=false;ED.savedAt=Date.now();\n" +
        "ED.parts=parts.map(function(p){var cl=JSON.parse(JSON.stringify(p));cl.id=ED.nid++;if(!cl.rot)cl.rot=[0,0,0];return cl});\n" +
        "$('edTitle').textContent=title+' - RoStudio';$('ed').classList.add('show');ED.open=true;updateSaved();\n" +
        "edLoad3(function(){edInit();edRebuild();edGuiPreview();ED.tgt.set(0,3,0);ED.dist=45;ED.th=0.7;ED.ph=0.55;edCam();edTree();edProps();edToolbox();edToolsTab();if(!ED.run){ED.run=1;edLoop()}})}\n" +
        "function edClose(){if(ED.dirty){ask('Keluar tanpa simpan?','Ada perubahan yang belum disimpan. Simpan dulu?','Simpan & Keluar',function(){saveScene();ED.open=false;ED.run=0;$('ed').classList.remove('show');updateSaved()});askNo2=function(){ED.dirty=false;ED.open=false;ED.run=0;$('ed').classList.remove('show');updateSaved()};return}ED.open=false;ED.run=0;$('ed').classList.remove('show')}\n" +
        "function edInit(){if(ED.renderer)return;var vp=$('vp');\n" +
        "var gp=ld('graphics')||'auto';var r=new THREE.WebGLRenderer({antialias:gp!=='battery',powerPreference:gp==='battery'?'low-power':'high-performance'});var px=gp==='battery'?0.8:(gp==='high'?Math.min(window.devicePixelRatio||1,2):Math.min(window.devicePixelRatio||1,1.25));r.setPixelRatio(px);vp.insertBefore(r.domElement,$('vpmsg'));ED.renderer=r;\n" +
        "ED.scene=new THREE.Scene();ED.scene.background=new THREE.Color(0x9fb8c9);ED.scene.fog=new THREE.Fog(0x9fb8c9,300,1200);\n" +
        "ED.cam=new THREE.PerspectiveCamera(60,1,0.3,4000);ED.tgt=new THREE.Vector3(0,3,0);\n" +
        "var hemi=new THREE.HemisphereLight(0xffffff,0x4a5a6a,0.85);ED.scene.add(hemi);\n" +
        "var dl=new THREE.DirectionalLight(0xfff2e0,0.8);dl.position.set(60,120,40);ED.scene.add(dl);\n" +
        "var grid=new THREE.GridHelper(512,128,0x3f5368,0x7389a0);grid.position.y=0.03;ED.scene.add(grid);\n" +
        "var ax=new THREE.AxesHelper(18);ax.position.y=0.06;ED.scene.add(ax);\n" +
        "var el=r.domElement;\n" +
        "function cnt(){return Object.keys(ED.ptrs).length}\n" +
        "function pdist(){var k=Object.keys(ED.ptrs);if(k.length<2)return 0;var a=ED.ptrs[k[0]],b=ED.ptrs[k[1]];return Math.hypot(a.x-b.x,a.y-b.y)}\n" +
        "el.addEventListener('pointerdown',function(e){try{el.setPointerCapture(e.pointerId)}catch(x){}ED.ptrs[e.pointerId]={x:e.clientX,y:e.clientY};ED.moved=0;ED.pd=pdist();ED.was=cnt()});\n" +
        "el.addEventListener('pointermove',function(e){var p=ED.ptrs[e.pointerId];if(!p)return;var dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;\n" +
        "if(cnt()===1){ED.th-=dx*0.008;ED.ph=clamp(ED.ph+dy*0.008,0.06,1.5);ED.moved+=Math.abs(dx)+Math.abs(dy)}\n" +
        "else if(cnt()===2){var d=pdist();if(ED.pd>0&&d>0)ED.dist=clamp(ED.dist*ED.pd/d,3,1500);ED.pd=d;ED.moved+=10}\n" +
        "edCam()});\n" +
        "function up(e){var one=ED.was===1&&cnt()===1;delete ED.ptrs[e.pointerId];if(one&&ED.moved<6)edPick(e);ED.pd=0}\n" +
        "el.addEventListener('pointerup',up);el.addEventListener('pointercancel',function(e){delete ED.ptrs[e.pointerId]});\n" +
        "el.addEventListener('wheel',function(e){e.preventDefault();ED.dist=clamp(ED.dist*(e.deltaY>0?1.1:0.9),3,1500);edCam()},{passive:false})}\n" +
        "function edCam(){var c=ED.cam,d=ED.dist,t=ED.tgt;c.position.set(t.x+d*Math.sin(ED.th)*Math.cos(ED.ph),t.y+d*Math.sin(ED.ph),t.z+d*Math.cos(ED.th)*Math.cos(ED.ph));c.lookAt(t)}\n" +
        "function edLoop(){if(!ED.open||!ED.run)return;var vp=$('vp'),w=vp.clientWidth,h=vp.clientHeight;\n" +
        "if(w&&h&&(w!==ED.w||h!==ED.h)){ED.w=w;ED.h=h;ED.renderer.setSize(w,h);ED.cam.aspect=w/h;ED.cam.updateProjectionMatrix()}\n" +
        "ED.renderer.render(ED.scene,ED.cam);requestAnimationFrame(edLoop)}\n" +
        "function geomOf(shape){if(shape==='Ball')return new THREE.SphereGeometry(0.5,24,16);\n" +
        "if(shape==='Cylinder'){var g=new THREE.CylinderGeometry(0.5,0.5,1,24);g.rotateZ(Math.PI/2);return g}\n" +
        "if(shape==='Wedge'){var g=new THREE.BufferGeometry();var L0=[-.5,-.5,-.5],L1=[-.5,-.5,.5],L2=[-.5,.5,.5],R0=[.5,-.5,-.5],R1=[.5,-.5,.5],R2=[.5,.5,.5];\n" +
        "var tri=[L0,L2,L1,R0,R1,R2,L0,L1,R1,L0,R1,R0,L1,L2,R2,L1,R2,R1,L0,R0,R2,L0,R2,L2];var v=[];tri.forEach(function(q){v.push(q[0],q[1],q[2])});\n" +
        "g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(v),3));g.computeVertexNormals();return g}\n" +
        "return new THREE.BoxGeometry(1,1,1)}\n" +
        "function edMake(p){var m=new THREE.Mesh(geomOf(p.shape),matOf(p));m.userData.id=p.id;if(p.hidden)m.visible=false;ED.scene.add(m);ED.meshes[p.id]=m;edApply(p)}\n" +
        "function edApply(p){var m=ED.meshes[p.id];if(!m)return;\n" +
        "m.position.set(p.pos[0],p.pos[1],p.pos[2]);m.scale.set(p.size[0],p.size[1],p.size[2]);\n" +
        "if(p.rot){m.rotation.set(p.rot[0]*Math.PI/180,p.rot[1]*Math.PI/180,p.rot[2]*Math.PI/180)}\n" +
        "m.material.color.set(hexOf(p));m.material.transparent=p.tr>0||ED.xray;m.material.opacity=1-(p.tr||0);\n" +
        "if(ED.xray)m.material.opacity=.35;\n" +
        "m.visible=!p.hidden;\n" +
        "m.updateMatrixWorld();edBox()}\n" +
        "function edRebuild(){for(var k in ED.meshes){var m=ED.meshes[k];ED.scene.remove(m);m.geometry.dispose();m.material.dispose()}ED.meshes={};ED.parts.forEach(edMake);edBox()}\n" +
        "function edBox(){if(ED.box){ED.scene.remove(ED.box);ED.box=null}var m=ED.sel&&ED.meshes[ED.sel.id];if(m){m.updateMatrixWorld();ED.box=new THREE.BoxHelper(m,0x3b7cff);ED.scene.add(ED.box)}}\n" +
        "function edPick(e){var el=ED.renderer.domElement,r=el.getBoundingClientRect();\n" +
        "var v=new THREE.Vector2(((e.clientX-r.left)/r.width)*2-1,-((e.clientY-r.top)/r.height)*2+1);\n" +
        "var rc=new THREE.Raycaster();rc.setFromCamera(v,ED.cam);var arr=[];for(var k in ED.meshes)arr.push(ED.meshes[k]);\n" +
        "var h=rc.intersectObjects(arr)[0];edSelect(h?edById(h.object.userData.id):null)}\n" +
        "function edById(id){for(var i=0;i<ED.parts.length;i++)if(ED.parts[i].id===id)return ED.parts[i];return null}\n" +
        "function edSelect(p){ED.sel=p;ED.multi=p?[p]:[];edBox();edTree();edProps()}\n" +
        "function edTool(){}\n" +
        "function pushUndo(){ED.undo.push(JSON.parse(JSON.stringify(ED.parts)));if(ED.undo.length>30)ED.undo.shift();ED.redo=[];ED.dirty=true}\n" +
        "function edUndo(){if(!ED.undo.length){toast('Tidak ada undo');return}ED.redo.push(JSON.parse(JSON.stringify(ED.parts)));var st=ED.undo.pop();ED.parts=st;ED.sel=null;ED.multi=[];ED.dirty=true;edRebuild();edTree();edProps()}\n" +
        "function edAdd(shape,o){o=o||{};pushUndo();var t=ED.tgt;\n" +
        "var p={id:ED.nid++,name:o.name||'Part',cls:o.cls||'Part',shape:shape,rot:o.rot||(shape==='Cylinder'?[0,0,90]:[0,0,0]),pos:[snapVal(t.x),Math.max(1,snapVal(t.y)),snapVal(t.z)],\n" +
        "size:o.size||(shape==='Ball'?[4,4,4]:shape==='Cylinder'?[4,2,2]:shape==='Wedge'?[4,4,2]:[4,1,2]),color:o.color||'Bright blue',tr:o.tr||0,material:o.material||'Plastic'};\n" +
        "ED.parts.push(p);edMake(p);edSelect(p)}\n" +
        "function edDup(){var s=ED.sel;if(!s){toast('Pilih objek dulu');return}pushUndo();var cl=JSON.parse(JSON.stringify(s));cl.id=ED.nid++;cl.pos[0]+=s.size[0];ED.parts.push(cl);edMake(cl);edSelect(cl)}\n" +
        "function edDel(){var s=ED.sel;if(!s){toast('Pilih objek dulu');return}pushUndo();var m=ED.meshes[s.id];if(m){ED.scene.remove(m);m.geometry.dispose();m.material.dispose();delete ED.meshes[s.id]}\n" +
        "ED.parts=ED.parts.filter(function(x){return x!==s});edSelect(null)}\n" +
        "function edFocus(){var s=ED.sel;if(!s){ED.tgt.set(0,3,0);ED.dist=45}else{ED.tgt.set(s.pos[0],s.pos[1],s.pos[2]);ED.dist=clamp(Math.max.apply(null,s.size)*2.5+10,8,400)}edCam()}\n" +
        "function edScaleTool(){var s=ED.sel;if(!s){toast('Pilih part dulu');return}\n" +
        "var v=prompt('Scale X,Y,Z (stud):',s.size.join(','));if(!v)return;var n=nums(v);if(n.length!==3)return;pushUndo();s.size=n.map(function(x){return Math.max(.1,x)});edApply(s);edProps()}\n" +
        "function edRotateTool(){var s=ED.sel;if(!s){toast('Pilih part dulu');return}\n" +
        "var v=prompt('Rotate X,Y,Z (derajat):',(s.rot||[0,0,0]).join(','));if(!v)return;var n=nums(v);if(n.length!==3)return;pushUndo();s.rot=n;edApply(s);edProps()}\n" +
        "function edCopy(){if(!ED.sel){toast('Pilih part dulu');return}ED.clipboard=JSON.parse(JSON.stringify(ED.sel));toast('Disalin: '+ED.sel.name)}\n" +
        "function edPaste(){if(!ED.clipboard){toast('Clipboard kosong');return}pushUndo();var cl=JSON.parse(JSON.stringify(ED.clipboard));cl.id=ED.nid++;cl.name=cl.name+'_copy';cl.pos[0]+=cl.size[0];ED.parts.push(cl);edMake(cl);edSelect(cl)}\n" +
        "function edAlignMenu(){if(ED.multi.length<2){toast('Pilih 2+ part dulu (multi-select)');return}\n" +
        "var ax=['X','Y','Z'];var v=prompt('Align sumbu? (x/y/z)','x');if(!v)return;var i=ax.indexOf(v.toUpperCase());if(i<0)return;pushUndo();\n" +
        "var avg=0;ED.multi.forEach(function(p){avg+=p.pos[i]});avg/=ED.multi.length;\n" +
        "ED.multi.forEach(function(p){p.pos[i]=snapVal(avg);edApply(p)});toast('Aligned '+v);edProps()}\n" +
        "function edArrayMenu(){var s=ED.sel;if(!s){toast('Pilih part dulu');return}\n" +
        "var n=parseInt(prompt('Berapa banyak?','5')||'5',10);if(!n||n<2)return;\n" +
        "var off=prompt('Offset X,Y,Z per copy:','4,0,0');if(!off)return;var o=nums(off);pushUndo();\n" +
        "for(var i=1;i<n;i++){var cl=JSON.parse(JSON.stringify(s));cl.id=ED.nid++;cl.name=s.name+'_'+(i+1);cl.pos=[s.pos[0]+o[0]*i,s.pos[1]+o[1]*i,s.pos[2]+o[2]*i];ED.parts.push(cl);edMake(cl)}\n" +
        "toast('Array: '+n+' part');edTree()}\n" +
        "function edArgs(p){return{name:p.name,size:p.size.join(','),position:p.pos.join(','),rotation:(p.rot||[0,0,0]).join(','),color:p.color,material:p.material||'Plastic'}}\n" +
        "function edSendSel(){var s=ED.sel;if(!s){toast('Pilih objek dulu');return}act('studio_create_part '+s.name);toast('Mengirim ke Studio...');Android.callTool('studio_create_part',JSON.stringify(edArgs(s)),'tpl')}\n" +
        "function edSendAll(){var a=ED.parts.slice(0,60);if(!a.length){toast('Scene kosong');return}\n" +
        "ask('Kirim ke Studio',a.length+' part akan dibuat lewat Studio Bridge.','Kirim',function(){a.forEach(function(p,i){setTimeout(function(){act('studio_create_part '+p.name);Android.callTool('studio_create_part',JSON.stringify(edArgs(p)),'tpl')},i*300)});toast('Mengirim '+a.length+' part...')})}\n" +
        "function dtab(k,b){['ex','pr','tb','tp'].forEach(function(x){$('d-'+x).style.display=x===k?'block':'none'});document.querySelectorAll('#dtabs button').forEach(function(x){x.classList.toggle('on',x===b)})}\n" +
        "function cycleDock(){var e=$('ed');var cur=e.className;var pos=cur.indexOf('dock-right')>-1?'bottom':cur.indexOf('dock-left')>-1?'right':cur.indexOf('dock-bottom')>-1?'left':'right';\n" +
        "e.classList.remove('dock-right','dock-left','dock-bottom');e.classList.add('dock-'+pos);Android.save('dock',pos);toast('Dock: '+pos)}\n" +
        "function camPreset(p){if(p==='top'){ED.th=0;ED.ph=1.45}else if(p==='front'){ED.th=0;ED.ph=0.3}else if(p==='iso'){ED.th=0.7;ED.ph=0.55}edCam();toast('Camera: '+p)}\n" +
        "function camZoom(dir){ED.dist=clamp(ED.dist*(dir>0?1.22:0.82),3,1500);edCam()}\n" +
        "function camUp(d){ED.tgt.y=Math.max(0,ED.tgt.y+d*(ED.dist*0.04));edCam()}\n" +
        "function camReset(){ED.tgt.set(0,3,0);ED.dist=45;ED.th=0.7;ED.ph=0.55;edCam()}\n" +
        "function trRow(txt,cls,fn,dbl){var d=document.createElement('div');d.className='tr0 '+(cls||'');d.textContent=txt;if(fn)d.onclick=fn;if(dbl)d.ondblclick=dbl;$('d-ex').appendChild(d)}\n" +
        "function edTree(){var e=$('d-ex');e.innerHTML='';\n" +
        "var searchEl=document.createElement('input');searchEl.placeholder='Cari part/script...';searchEl.style.marginBottom='8px';searchEl.oninput=function(){edTreeFilter(searchEl.value)};e.appendChild(searchEl);\n" +
        "var list=document.createElement('div');list.id='treeList';e.appendChild(list);\n" +
        "function row(txt,cls,fn,dbl){var d=document.createElement('div');d.className='tr0 '+(cls||'');d.textContent=txt;if(fn)d.onclick=fn;if(dbl)d.ondblclick=dbl;list.appendChild(d)}\n" +
        "SV.forEach(function(s){if(s==='Workspace'){row('\\u25BE Workspace','');row('\\u00A0\\u00A0Camera','dim');row('\\u00A0\\u00A0Terrain','dim');\n" +
        "ED.parts.forEach(function(p){row('\\u00A0\\u00A0'+(p.cls==='SpawnLocation'?'\\u2691 ':'\\u25A3 ')+p.name+(p.hidden?' (hidden)':'')+(p.locked?' (locked)':''),ED.sel===p?'sel':'',function(){edSelect(p)})})}\n" +
        "else if(s==='ServerScriptService'||s==='ReplicatedStorage'||s==='StarterGui'){\n" +
        "row('\\u25BE '+s,'');\n" +
        "if(s==='ServerScriptService')(ED.scripts||[]).filter(function(x){return x.parent===s}).forEach(function(sc){row('\\u00A0\\u00A0\\uD83D\\uDCC4 '+sc.name,'dim',function(){openScriptEditor(sc)},function(){openScriptEditor(sc)})});\n" +
        "if(s==='ReplicatedStorage')(ED.remotes||[]).filter(function(x){return x.parent===s}).forEach(function(r){row('\\u00A0\\u00A0\\uD83D\\uDD18 '+r.name,'dim')});\n" +
        "if(s==='StarterGui')(ED.guis||[]).forEach(function(g){row('\\u00A0\\u00A0\\uD83D\\uDCF1 '+g.name,'dim')})}\n" +
        "else row('\\u25B8 '+s,'dim')})}\n" +
        "function edTreeFilter(q){if(!q){edTree();return}q=q.toLowerCase();var list=$('treeList');if(!list){edTree();return}list.innerHTML='';\n" +
        "ED.parts.filter(function(p){return p.name.toLowerCase().indexOf(q)>-1}).forEach(function(p){\n" +
        "var d=document.createElement('div');d.className='tr0 '+(ED.sel===p?'sel':'');d.textContent='\\u25A3 '+p.name;d.onclick=function(){edSelect(p)};list.appendChild(d)})}\n" +
        "function pf(label,el){var d=document.createElement('div');d.className='pf';var s=document.createElement('span');s.textContent=label;d.appendChild(s);d.appendChild(el);return d}\n" +
        "function inp(v,fn,num){var i=document.createElement('input');if(num){i.type='number';i.step='any'}i.value=v;i.onchange=function(){fn(i)};return i}\n" +
        "function vec3(p,key,min){var w=document.createElement('div');w.style.cssText='display:flex;gap:4px;width:100%';\n" +
        "[0,1,2].forEach(function(k){w.appendChild(inp(p[key][k],function(i){var n=parseFloat(i.value);if(isNaN(n)){i.value=p[key][k];return}if(min!=null&&n<min)n=min;p[key][k]=n;i.value=n;ED.dirty=true;edApply(p)},true))});return w}\n" +
        "function edProps(){var e=$('d-pr');e.innerHTML='';var p=ED.sel;if(!p){e.innerHTML='<div class=\"muted small\" style=\"padding:8px\">Pilih objek di Explorer atau ketuk di viewport.</div>';return}\n" +
        "e.appendChild(pf('Name',inp(p.name,function(i){p.name=i.value.trim()||p.name;ED.dirty=true;edTree()})));\n" +
        "var c=inp(p.cls,function(){});c.readOnly=true;e.appendChild(pf('ClassName',c));\n" +
        "e.appendChild(pf('Position',vec3(p,'pos')));e.appendChild(pf('Size',vec3(p,'size',0.05)));\n" +
        "e.appendChild(pf('Rotation',vec3(p,'rot')));\n" +
        "var sel=document.createElement('select');Object.keys(BC).forEach(function(k){var o=document.createElement('option');o.value=k;o.textContent=k;if(k===p.color)o.selected=true;sel.appendChild(o)});\n" +
        "sel.onchange=function(){p.color=sel.value;ED.dirty=true;edApply(p)};e.appendChild(pf('BrickColor',sel));\n" +
        "e.appendChild(pf('Transparency',inp(p.tr||0,function(i){var n=parseFloat(i.value);if(isNaN(n))n=0;n=clamp(n,0,1);p.tr=n;i.value=n;ED.dirty=true;edApply(p)},true)));\n" +
        "var sh=inp(p.shape,function(){});sh.readOnly=true;e.appendChild(pf('Shape',sh))}\n" +
        "function edToolbox(){var e=$('d-tb');e.innerHTML='';\n" +
        "var h=document.createElement('div');h.className='lbl';h.style.margin='4px 2px 8px';h.textContent='Toolbox';e.appendChild(h);\n" +
        "var g=document.createElement('div');g.className='tbx';e.appendChild(g);\n" +
        "var items=[['\\u25A3 Block','Block',{}],['\\u25CF Sphere','Ball',{}],['\\u25A5 Cyl','Cylinder',{}],['\\u25E2 Wedge','Wedge',{}],\n" +
        "['\\u2691 Spawn','Block',{name:'SpawnLocation',cls:'SpawnLocation',size:[6,1,6],color:'Medium stone grey'}],\n" +
        "['\\u25AC Wall','Block',{name:'Wall',size:[16,12,1],color:'White'}],['\\u25AD Floor','Block',{name:'Floor',size:[32,1,32],color:'Bright green'}],\n" +
        "['\\u25AB Door','Block',{name:'Door',size:[6,10,0.5],color:'Bright blue'}],['\\u25A4 Window','Block',{name:'Window',size:[6,6,0.3],color:'Light blue'}],\n" +
        "['\\u25A6 Tree','Cylinder',{name:'Trunk',size:[1,8,1],color:'Reddish brown'}],\n" +
        "['\\u25A8 Lamp','Block',{name:'Lamp',size:[1,1,1],color:'Bright yellow'}],\n" +
        "['\\u25AF Fence','Block',{name:'Fence',size:[0.5,3,0.5],color:'White'}],\n" +
        "['\\u25B1 Roof','Wedge',{name:'Roof',size:[16,4,16],color:'Bright red'}],\n" +
        "['\\u25B3 Stairs','Block',{name:'Stairs',size:[4,1,2],color:'Medium stone grey'}],\n" +
        "['\\u25BD Water','Block',{name:'Water',size:[40,1,40],color:'Cyan',tr:0.3}],\n" +
        "['\\u25C7 Rock','Ball',{name:'Rock',size:[3,3,3],color:'Dark stone grey'}],\n" +
        "['\\u25CB Car','Block',{name:'CarBody',size:[6,2,12],color:'Bright blue'}]];\n" +
        "items.forEach(function(x){var b=document.createElement('button');b.textContent=x[0];b.onclick=function(){edAdd(x[1],x[2])};g.appendChild(b)})}\n" +
        "function edToolsTab(){var e=$('d-tp');e.innerHTML='';\n" +
        "e.innerHTML='<div class=\"lbl\" style=\"margin:4px 2px 8px\">Tools &amp; Actions</div>'+\n" +
        "'<div class=\"row\"><button onclick=\"edNewScript()\">+ Script</button><button onclick=\"edNewRemote()\">+ Remote</button><button onclick=\"edNewGui()\">+ GUI</button><button onclick=\"edNewFolder()\">+ Folder</button></div>'+\n" +
        "'<div class=\"row\" style=\"margin-top:8px\"><button onclick=\"quickBuild(\\'house\\')\">Rumah</button><button onclick=\"quickBuild(\\'car\\')\">Mobil</button><button onclick=\"quickBuild(\\'tree\\')\">Pohon</button></div>'+\n" +
        "'<div class=\"row\" style=\"margin-top:8px\"><button onclick=\"saveScene()\">Save Scene</button><button onclick=\"loadScene()\">Load Scene</button><button onclick=\"showScene()\">Get Scene</button></div>'+\n" +
        "'<div class=\"row\" style=\"margin-top:8px\"><button onclick=\"edToggleXray()\">X-Ray</button><button onclick=\"edToggleSnap()\">Snap: 1</button><button onclick=\"edToggleLock()\">Lock/Unlock</button><button onclick=\"edToggleHide()\">Hide/Unhide</button></div>'}\n" +
        "function edToggleXray(){ED.xray=!ED.xray;ED.parts.forEach(function(p){edApply(p)});toast('X-Ray: '+(ED.xray?'ON':'OFF'))}\n" +
        "function edToggleSnap(){ED.snap=ED.snap===1?0.5:ED.snap===0.5?0.25:1;toast('Snap: '+ED.snap)}\n" +
        "function edToggleLock(){if(!ED.sel)return;ED.sel.locked=!ED.sel.locked;toast('Locked: '+ED.sel.locked)}\n" +
        "function edToggleHide(){if(!ED.sel)return;ED.sel.hidden=!ED.sel.hidden;edApply(ED.sel);edTree();toast('Hidden: '+ED.sel.hidden)}\n" +
        "var CUR_SCRIPT=null;\n" +
        "function openScriptEditor(sc){CUR_SCRIPT=sc;$('luaTitle').textContent='Editor: '+sc.name;$('luaCode').value=sc.source||'';$('luaFind').value='';$('luaFindInfo').textContent='Find: cari kata atau potongan kode.';$('luaOut').textContent='';document.getElementById('m-lua').classList.add('show')}\n" +
        "function findScript(dir){var ta=$('luaCode'),q=$('luaFind').value;if(!q){$('luaFindInfo').textContent='Masukkan teks yang ingin dicari.';return}var v=ta.value,at=ta.selectionEnd||0,idx=dir<0?v.lastIndexOf(q,Math.max(0,at-1)):v.indexOf(q,at);if(idx<0)idx=dir<0?v.lastIndexOf(q):v.indexOf(q);if(idx<0){$('luaFindInfo').textContent='Tidak ditemukan: '+q;return}ta.focus();ta.setSelectionRange(idx,idx+q.length);$('luaFindInfo').textContent='Ditemukan pada baris '+(v.slice(0,idx).split('\\n').length)+'.'}\n" +
        "function replaceScript(){var ta=$('luaCode'),q=$('luaFind').value;if(!q){$('luaFindInfo').textContent='Masukkan teks yang ingin dicari.';return}var a=ta.selectionStart,b=ta.selectionEnd;if(b<=a||ta.value.slice(a,b)!==q){var i=ta.value.indexOf(q);if(i<0){$('luaFindInfo').textContent='Tidak ditemukan: '+q;return}a=i;b=i+q.length}var rep=prompt('Ganti dengan:','');if(rep===null)return;ta.focus();ta.setRangeText(rep,a,b,'select');$('luaFindInfo').textContent='Teks diganti. Klik Simpan untuk menerapkan.'}\n" +
        "function saveScript(){if(!CUR_SCRIPT){toast('Tidak ada script');return}CUR_SCRIPT.source=$('luaCode').value;ED.dirty=true;toast('Script disimpan');closeModal('lua');Android.callTool('studio_create_script',JSON.stringify({name:CUR_SCRIPT.name,type:CUR_SCRIPT.type||'Script',source:CUR_SCRIPT.source,parent:CUR_SCRIPT.parent||'ServerScriptService'}),'tpl')}\n" +
        "function testScript(){var code=$('luaCode').value;$('luaOut').textContent='Testing...';act('Test script');\n" +
        "if(S.place&&S.place.universeId&&S.place.placeId){Android.callTool('run_luau',JSON.stringify({universe_id:S.place.universeId,place_id:S.place.placeId,script:code}),'lua')}\n" +
        "else{$('luaOut').textContent='(Preview lokal — butuh place untuk run di Roblox)\\n'+code.slice(0,300)}}\n" +
        "function previewScript(){var code=$('luaCode').value;openModal('prev','Preview Script','<pre class=\"code\">'+code.replace(/</g,'&lt;')+'</pre>')}\n" +
        "function openModal(n,t,body){$('prevTitle').textContent=t;$('prevBody').innerHTML=body;document.getElementById('m-'+n).classList.add('show')}\n" +
        "function edNewScript(){var n=prompt('Nama Script:','Script1');if(!n)return;ED.scripts=ED.scripts||[];ED.scripts.push({id:ED.nid++,name:n,type:'Script',source:'print(\"Hello from '+n+'\")',parent:'ServerScriptService'});ED.dirty=true;edTree();toast('Script dibuat: '+n)}\n" +
        "function edNewRemote(){var n=prompt('Nama RemoteEvent:','RemoteEvent1');if(!n)return;ED.remotes=ED.remotes||[];ED.remotes.push({id:ED.nid++,name:n,type:'RemoteEvent',parent:'ReplicatedStorage'});ED.dirty=true;edTree();toast('Remote dibuat: '+n)}\n" +
        "function edNewGui(){var n=prompt('Nama ScreenGui:','ScreenGui1');if(!n)return;ED.guis=ED.guis||[];ED.guis.push({id:ED.nid++,name:n,type:'ScreenGui',parent:'StarterGui'});ED.guis.push({id:ED.nid++,name:'Frame',type:'Frame',size:'{0,220},{0,110}',position:'{0,24},{0,24}',backgroundColor:'#26344f',text:'',parent:n});ED.guis.push({id:ED.nid++,name:'TextLabel',type:'TextLabel',size:'{0,180},{0,36}',position:'{0,20},{0,16}',backgroundColor:'transparent',textColor:'#ffffff',text:'RoStudio GUI Preview',parent:n});ED.dirty=true;edTree();edGuiPreview();toast('ScreenGui dibuat dan tampil di preview')}\n" +
        "function edGuiPreview(){var vp=$('vp');if(!vp)return;var old=$('guiPreviewLayer');if(old)old.remove();var layer=document.createElement('div');layer.id='guiPreviewLayer';layer.style.cssText='position:absolute;inset:0;z-index:12;pointer-events:none;overflow:hidden';vp.appendChild(layer);var list=ED.guis||[];if(!list.length)return;var roots=list.filter(function(g){return g.type==='ScreenGui'||g.type==='SurfaceGui'||g.type==='BillboardGui'});if(!roots.length)roots=[{name:'ScreenGui',type:'ScreenGui'}];roots.forEach(function(root){var canvas=document.createElement('div');canvas.style.cssText='position:absolute;inset:0;pointer-events:none';layer.appendChild(canvas);list.filter(function(g){return g!==root&&(g.parent===root.name||g.parent==='StarterGui'||!g.parent)}).forEach(function(g){if(['ScreenGui','SurfaceGui','BillboardGui','UICorner','UIStroke','UIListLayout','UIPadding'].indexOf(g.type)>=0)return;var el=document.createElement(g.type==='TextButton'?'button':'div');var pos=String(g.position||'{0,20},{0,20}').match(/\\{\\s*(-?[\\d.]+)\\s*,\\s*(-?[\\d.]+)\\s*\\}\\s*,\\s*\\{\\s*(-?[\\d.]+)\\s*,\\s*(-?[\\d.]+)\\s*\\}/);var siz=String(g.size||'{0,200},{0,80}').match(/\\{\\s*(-?[\\d.]+)\\s*,\\s*(-?[\\d.]+)\\s*\\}\\s*,\\s*\\{\\s*(-?[\\d.]+)\\s*,\\s*(-?[\\d.]+)\\s*\\}/);el.style.cssText='position:absolute;left:calc('+(pos?parseFloat(pos[1])*100:0)+'% + '+(pos?pos[2]:20)+'px);top:calc('+(pos?parseFloat(pos[3])*100:0)+'% + '+(pos?pos[4]:20)+'px);width:calc('+(siz?parseFloat(siz[1])*100:0)+'% + '+(siz?siz[2]:200)+'px);height:calc('+(siz?parseFloat(siz[3])*100:0)+'% + '+(siz?siz[4]:80)+'px);box-sizing:border-box;border:1px solid #8aa9ff66;border-radius:5px;display:flex;align-items:center;justify-content:center;text-align:center;overflow:hidden;font:13px sans-serif;pointer-events:none';el.style.background=g.backgroundColor||(g.type==='TextLabel'?'transparent':'#26344fdd');el.style.color=g.textColor||'#fff';el.textContent=g.text||g.name||g.type;canvas.appendChild(el)})})}\n" +
        "function edNewFolder(){var n=prompt('Nama Folder:','Folder1');if(!n)return;ED.folders=ED.folders||[];ED.folders.push({id:ED.nid++,name:n,type:'Folder'});ED.dirty=true;edTree();toast('Folder dibuat: '+n)}\n" +
        "function saveScene(){Android.save('scene_default',JSON.stringify({parts:ED.parts,scripts:ED.scripts||[],remotes:ED.remotes||[],guis:ED.guis||[],folders:ED.folders||[],lighting:ED.lighting||{}}));ED.dirty=false;ED.savedAt=Date.now();updateSaved()}\n" +
        "function edSave(){saveScene();toast('Scene disimpan \\u2713')}\n" +
        "function updateSaved(){var el=$('edSaved');if(!el)return;if(!ED.savedAt){el.textContent='';el.className='edsaved';return}if(ED.dirty){el.textContent='Belum tersimpan';el.className='edsaved dirty';return}var d=Math.floor((Date.now()-ED.savedAt)/1000);var txt=d<5?'Tersimpan baru saja':d<60?'Tersimpan '+d+'s lalu':d<3600?'Tersimpan '+Math.floor(d/60)+'m lalu':'';el.textContent=txt;el.className='edsaved'}\n" +
        "setInterval(updateSaved,5000);\n" +
        "function loadScene(){var raw=Android.load('scene_default');if(!raw){toast('Belum ada scene tersimpan');return}var d=JSON.parse(raw);ED.parts=d.parts||[];ED.scripts=d.scripts||[];ED.remotes=d.remotes||[];ED.guis=d.guis||[];ED.folders=d.folders||[];ED.lighting=d.lighting||{};ED.nid=(ED.parts.reduce(function(m,p){return Math.max(m,p.id||0)},0))+1;ED.dirty=false;ED.savedAt=Date.now();edRebuild();edTree();edProps();updateSaved();toast('Scene dimuat')}\n" +
        "function showScene(){toast('Parts: '+ED.parts.length+', Scripts: '+(ED.scripts||[]).length+', Remotes: '+(ED.remotes||[]).length+', GUI: '+(ED.guis||[]).length)}\n" +
        "setInterval(function(){if(ED.open&&ED.parts.length&&ED.dirty)saveScene()},30000);\n" +
        "function bridgeCmd(cmd){var a=cmd.args||{};\n" +
        "var before=ED.parts.map(function(p){return p.id});function bres(ok,msg){if(ok)msg=mcpAfter(cmd,before,msg);Android.bridgeResult(String(cmd.id),ok,String(msg))}\n" +
        "function run(){try{\n" +
        "var actn=cmd.action||'create_part';\n" +
        "function findByName(n){for(var i=0;i<ED.parts.length;i++)if(ED.parts[i].name===n)return ED.parts[i];return null}\n" +
        "function mkShape(s){s=String(s||'').toLowerCase();if(s.indexOf('ball')>=0||s.indexOf('sphere')>=0)return 'Ball';if(s.indexOf('cyl')>=0)return 'Cylinder';if(s.indexOf('wedge')>=0||s.indexOf('ramp')>=0)return 'Wedge';return 'Block'}\n" +
        "function addPart(it){var sh=mkShape(it.shape);var p={id:ED.nid++,name:it.name||'Part',cls:it.cls||'Part',shape:sh,pos:nums(it.position||'0,5,0'),size:nums(it.size||'4,1,2'),rot:nums(it.rotation||'0,0,0'),color:it.color||'Bright blue',tr:parseFloat(it.transparency)||0,material:it.material||'Plastic',parent:it.parent||'Workspace'};ED.parts.push(p);edMake(p);return p}\n" +
        "if(actn==='set_anchored'){var ap=ED.parts.filter(function(x){return x.name===a.name})[0];if(!ap){bres(false,'Part tidak ada: '+a.name);return}ap.anchored=a.anchored===false?false:undefined;bres(true,a.name+(ap.anchored===false?' unanchored':' anchored'));return}\n" +
        "if(actn==='create_anim'){var ap=ED.parts.filter(function(x){return x.name===a.part})[0];if(!ap){bres(false,'Part tidak ada: '+a.part);return}writeAnim({part:a.part,loop:a.loop!==false,keys:a.keys});bres(true,'Animasi Anim_'+a.part+' dibuat ('+a.keys.length+' keyframe)');return}\n" +
        "if(actn==='export_file'){ED.slot='';ED.title=a.name||'Export';ED.desc=a.description||'';saveScene();bres(true,'File tersimpan di Saved: '+ED.title+'. User bisa Export .rbxlx atau Publish.');return}\n" +
        "if(actn==='clear_scene'){pushUndo();ED.parts=[];edRebuild();edTree();edProps();bres(true,'Scene dibersihkan');return}\n" +
        "if(actn==='batch'){pushUndo();var arr=Array.isArray(a.parts)?a.parts:[];if(!arr.length)throw new Error('parts kosong');var i=0;function step(){if(i>=arr.length){edTree();edProps();bres(true,'Batch selesai: '+arr.length+' part');return}addPart(arr[i++]);if(i%5===0){edTree();edProps()}setTimeout(step,120)}step();return}\n" +
        "if(actn==='create_part'){pushUndo();var p=addPart(a);ED.sel=p;edProps();edTree();act('Bridge: '+p.name);bres(true,'Part dibuat: '+p.name);return}\n" +
        "if(actn==='update_part'){var t=findByName(a.name);if(!t)throw new Error('Part tidak ditemukan: '+a.name);pushUndo();if(a.props){var pr=a.props;if(pr.name)t.name=pr.name;if(pr.size)t.size=nums(pr.size);if(pr.position)t.pos=nums(pr.position);if(pr.rotation)t.rot=nums(pr.rotation);if(pr.color)t.color=pr.color;if(pr.transparency!=null)t.tr=parseFloat(pr.transparency);if(pr.shape)t.shape=mkShape(pr.shape);if(pr.material)t.material=pr.material}edApply(t);edTree();edProps();bres(true,'Update '+t.name);return}\n" +
        "if(actn==='delete_part'){var t=findByName(a.name);if(!t)throw new Error('Part tidak ditemukan');pushUndo();var m=ED.meshes[t.id];if(m){ED.scene.remove(m);m.geometry.dispose();m.material.dispose();delete ED.meshes[t.id]}ED.parts=ED.parts.filter(function(x){return x!==t});edTree();edProps();bres(true,'Hapus: '+a.name);return}\n" +
        "if(actn==='clone_part'){var t=findByName(a.name);if(!t)throw new Error('Part tidak ditemukan');pushUndo();var cl=JSON.parse(JSON.stringify(t));cl.id=ED.nid++;cl.name=a.newName||t.name+'_copy';var off=nums(a.offset||'4,0,0');cl.pos[0]+=off[0];cl.pos[1]+=off[1];cl.pos[2]+=off[2];ED.parts.push(cl);edMake(cl);edTree();edProps();bres(true,'Clone: '+cl.name);return}\n" +
        "if(actn==='move_part'){var t=findByName(a.name);if(!t)throw new Error('Part tidak ditemukan');pushUndo();t.pos=nums(a.position);edApply(t);edTree();edProps();bres(true,'Move: '+t.name);return}\n" +
        "if(actn==='scale_part'){var t=findByName(a.name);if(!t)throw new Error('Part tidak ditemukan');pushUndo();t.size=nums(a.size);edApply(t);edProps();bres(true,'Scale: '+t.name);return}\n" +
        "if(actn==='rotate_part'){var t=findByName(a.name);if(!t)throw new Error('Part tidak ditemukan');pushUndo();t.rot=nums(a.rotation);edApply(t);edProps();bres(true,'Rotate: '+t.name);return}\n" +
        "if(actn==='create_model'){pushUndo();var parts=Array.isArray(a.parts)?a.parts:[];parts.forEach(addPart);edRebuild();edTree();edProps();bres(true,'Model dibuat: '+a.name+' ('+parts.length+' part)');return}\n" +
        "if(actn==='create_script'){var sc={id:ED.nid++,name:a.name||'Script',type:a.type||'Script',source:a.source||'',parent:a.parent||'ServerScriptService'};ED.scripts=ED.scripts||[];ED.scripts.push(sc);edTree();act('Script: '+sc.name);bres(true,'Script dibuat: '+sc.name+' ('+sc.type+')');return}\n" +
        "if(actn==='update_script'){var sc=(ED.scripts||[]).find(function(x){return x.name===a.name});if(!sc)throw new Error('Script tidak ditemukan');sc.source=a.source||'';bres(true,'Script diupdate: '+sc.name);return}\n" +
        "if(actn==='delete_script'){ED.scripts=(ED.scripts||[]).filter(function(x){return x.name!==a.name});edTree();bres(true,'Script dihapus: '+a.name);return}\n" +
        "if(actn==='list_scripts'){bres(true,'Scripts: '+JSON.stringify(ED.scripts||[]));return}\n" +
        "if(actn==='create_remote'){var r={id:ED.nid++,name:a.name||'RemoteEvent',type:a.type||'RemoteEvent',parent:a.parent||'ReplicatedStorage'};ED.remotes=ED.remotes||[];ED.remotes.push(r);edTree();act('Remote: '+r.name);bres(true,'Remote dibuat: '+r.name+' ('+r.type+')');return}\n" +
        "if(actn==='delete_remote'){ED.remotes=(ED.remotes||[]).filter(function(x){return x.name!==a.name});edTree();bres(true,'Remote dihapus: '+a.name);return}\n" +
        "if(actn==='list_remotes'){bres(true,'Remotes: '+JSON.stringify(ED.remotes||[]));return}\n" +
        "if(actn==='create_gui'){var g={id:ED.nid++,name:a.name||'Gui',type:a.type||'Frame',size:a.size||'{0,200},{0,80}',position:a.position||'{0,20},{0,20}',text:a.text||'',backgroundColor:a.backgroundColor||'#1e2026',textColor:a.textColor||'#ffffff',parent:a.parent||'StarterGui'};ED.guis=ED.guis||[];ED.guis.push(g);edTree();act('GUI: '+g.name);bres(true,'GUI dibuat: '+g.name+' ('+g.type+')');return}\n" +
        "if(actn==='delete_gui'){ED.guis=(ED.guis||[]).filter(function(x){return x.name!==a.name});edTree();bres(true,'GUI dihapus: '+a.name);return}\n" +
        "if(actn==='create_folder'){var f={id:ED.nid++,name:a.name||'Folder',type:a.type||'Folder'};ED.folders=ED.folders||[];ED.folders.push(f);edTree();bres(true,'Folder dibuat: '+f.name);return}\n" +
        "if(actn==='create_light'){var lp=findByName(a.parentPart);if(!lp)throw new Error('Parent part tidak ada');lp.light={color:a.color||'#ffffff',brightness:a.brightness||2,range:a.range||16};edApply(lp);bres(true,'Light ditambahkan di '+lp.name);return}\n" +
        "if(actn==='set_lighting'){ED.lighting={ambient:a.ambient||'#ffffff',brightness:a.brightness||1,clockTime:a.clockTime||14,fogColor:a.fogColor||'#9fb8c9'};if(ED.scene){ED.scene.background=new THREE.Color(ED.lighting.fogColor)}bres(true,'Lighting diupdate');return}\n" +
        "if(actn==='set_attribute'){var t=findByName(a.name);if(!t)throw new Error('Part tidak ditemukan');t.attrs=t.attrs||{};t.attrs[a.attr]=a.value;bres(true,'Atribut '+a.attr+' = '+a.value+' di '+t.name);return}\n" +
        "if(actn==='get_scene'){var out={parts:ED.parts,scripts:ED.scripts||[],remotes:ED.remotes||[],guis:ED.guis||[],folders:ED.folders||[],lighting:ED.lighting||{}};bres(true,JSON.stringify(out));return}\n" +
        "if(actn==='save_scene'){var slot=a.slot||'default';storeScene(slot,(ED.title||'Scene')+' ['+slot+']');bres(true,'Scene disimpan ke slot: '+slot);return}\n" +
        "if(actn==='load_scene'){var slot=a.slot||'default';var raw=Android.load('scene_'+slot);if(!raw)throw new Error('Slot kosong');var d=JSON.parse(raw);ED.parts=d.parts||[];ED.scripts=d.scripts||[];ED.remotes=d.remotes||[];ED.guis=d.guis||[];ED.folders=d.folders||[];ED.lighting=d.lighting||{};ED.nid=(ED.parts.reduce(function(m,p){return Math.max(m,p.id||0)},0))+1;edRebuild();edTree();edProps();bres(true,'Scene dimuat dari slot: '+slot);return}\n" +
        // ===== 7 ACTION BARU =====
        "if(actn==='get_stats'){var s={parts:ED.parts.length,scripts:(ED.scripts||[]).length,remotes:(ED.remotes||[]).length,guis:(ED.guis||[]).length,folders:(ED.folders||[]).length,total:ED.parts.length+(ED.scripts||[]).length+(ED.remotes||[]).length+(ED.guis||[]).length+(ED.folders||[]).length};bres(true,JSON.stringify(s));return}\n" +
        "if(actn==='find_part'){var q=String(a.query||'').toLowerCase();var r=ED.parts.filter(function(p){return p.name.toLowerCase().indexOf(q)>-1}).map(function(p){return{name:p.name,shape:p.shape,pos:p.pos,size:p.size,color:p.color}});bres(true,JSON.stringify({count:r.length,parts:r}));return}\n" +
        "if(actn==='undo'){if(!ED.undo.length)throw new Error('Tidak ada undo');ED.redo.push(JSON.parse(JSON.stringify(ED.parts)));ED.parts=ED.undo.pop();ED.sel=null;ED.multi=[];ED.dirty=true;edRebuild();edTree();edProps();bres(true,'Undo berhasil');return}\n" +
        "if(actn==='measure'){var p1=findByName(a.part1),p2=findByName(a.part2);if(!p1||!p2)throw new Error('Part tidak ditemukan');var dx=p2.pos[0]-p1.pos[0],dy=p2.pos[1]-p1.pos[1],dz=p2.pos[2]-p1.pos[2];var d=Math.sqrt(dx*dx+dy*dy+dz*dz);bres(true,JSON.stringify({part1:p1.name,part2:p2.name,dx:Math.abs(dx),dy:Math.abs(dy),dz:Math.abs(dz),distance:Math.round(d*100)/100}));return}\n" +
        "if(actn==='group_parts'){var names=Array.isArray(a.partNames)?a.partNames:[];if(!names.length)throw new Error('partNames kosong');pushUndo();ED.groups=ED.groups||[];var gid=ED.nid++;var gname=a.name||'Model';ED.groups.push({id:gid,name:gname,parts:names});names.forEach(function(n){var p=findByName(n);if(p)p.group=gname});edTree();bres(true,'Group '+gname+' berisi '+names.length+' part');return}\n" +
        "if(actn==='set_camera'){if(a.x!=null&&a.y!=null&&a.z!=null)ED.tgt.set(a.x,a.y,a.z);if(a.distance!=null)ED.dist=clamp(a.distance,3,1500);if(a.theta!=null)ED.th=a.theta;if(a.phi!=null)ED.ph=clamp(a.phi,0.06,1.5);edCam();bres(true,'Kamera diupdate');return}\n" +
        "if(actn==='preview_scene'){ED.preview=true;if(ED.scene){ED.scene.fog=null;ED.scene.background=new THREE.Color(0x222a35)}edCam();toast('Preview Mode — kamera bebas');bres(true,'Preview Mode ON');return}\n" +
        "if(actn==='load_saved_scene'){var sc=a.scene||{};edOpen('Saved',sc.parts||[]);ED.scripts=sc.scripts||[];ED.remotes=sc.remotes||[];ED.guis=sc.guis||[];ED.folders=sc.folders||[];ED.lighting=sc.lighting||{};var mm=ED.nid;[ED.scripts,ED.remotes,ED.guis,ED.folders].forEach(function(l){l.forEach(function(x){if((x.id||0)>=mm)mm=x.id+1})});ED.nid=mm;edTree();bres(true,'Saved dimuat: '+ED.parts.length+' part');return}\n" +
        "throw new Error('Action tidak didukung: '+actn)\n" +
        "}catch(e){bres(false,String(e.message||e))}}\n" +
        "if(ED.open&&ED.scene){run();return}\n" +
        "if(!ED.open)mcpReopen();\n" +
        "var n=0,t=setInterval(function(){if(ED.open&&ED.scene){clearInterval(t);run()}else if(++n>48){clearInterval(t);bres(false,'Editor gagal dimuat (butuh internet).')}},250)}\n" +
        "function moveCam(dx,dy){\n" +
        "var spd=(ED.dist*0.06);\n" +
        "var fwd=new THREE.Vector3(-Math.sin(ED.th),0,-Math.cos(ED.th));\n" +
        "var right=new THREE.Vector3(Math.cos(ED.th),0,-Math.sin(ED.th));\n" +
        "ED.tgt.addScaledVector(fwd,-dy*spd);\n" +
        "ED.tgt.addScaledVector(right,dx*spd);\n" +
        "ED.tgt.y=Math.max(0,ED.tgt.y);\n" +
        "edCam()}\n" +
        "function initJoy(){var j=$('joyMove'),k=$('joyKnob'),act=false,cx=0,cy=0,R=44;\n" +
        "function center(){var r=j.getBoundingClientRect();cx=r.left+r.width/2;cy=r.top+r.height/2}\n" +
        "function move(x,y){var dx=x-cx,dy=y-cy,d=Math.hypot(dx,dy);if(d>R){dx=dx/d*R;dy=dy/d*R}\n" +
        "k.style.transform='translate('+dx+'px,'+dy+'px)';\n" +
        "if(Math.abs(dx)>4||Math.abs(dy)>4)moveCam(dx/R,dy/R)}\n" +
        "j.addEventListener('pointerdown',function(e){act=true;j.setPointerCapture(e.pointerId);center();move(e.clientX,e.clientY)});\n" +
        "j.addEventListener('pointermove',function(e){if(act)move(e.clientX,e.clientY)});\n" +
        "function end(){act=false;k.style.transform='translate(0,0)'}\n" +
        "j.addEventListener('pointerup',end);j.addEventListener('pointercancel',end);\n" +
        "window.addEventListener('resize',center)}\n" +
        "function openTab(k,b){document.querySelectorAll('#rtabs button').forEach(function(x){x.classList.toggle('on',x===b)});\n" +
        "if(k==='home'){$('rbHome').style.display='flex';return}\n" +
        "$('rbHome').style.display='none';\n" +
        "if(k==='model'){dtab('tb',$('dtabs').children[2]);toast('Tab Model: gunakan Toolbox');return}\n" +
        "if(k==='avatar'){edAdd('Block',{name:'DummyHead',size:[2,2,2],color:'Bright yellow'});edAdd('Block',{name:'DummyTorso',size:[2,3,1],color:'Bright blue'});edAdd('Block',{name:'DummyLegL',size:[1,2,1],color:'Bright green'});edAdd('Block',{name:'DummyLegR',size:[1,2,1],color:'Bright green'});toast('Avatar dummy dibuat');return}\n" +
        "if(k==='ui'){edNewGui();return}\n" +
        "if(k==='script'){edNewScript();return}\n" +
        "if(k==='plugins'){dtab('tp',$('dtabs').children[3]);toast('Tab Plugins: Tools & Actions');return}}\n" +
        "initJoy();\n" +
        "</script>\n" +
        "<script>\n" +
        "function mask(s,n){return s?s.slice(0,n)+'\\u2022'.repeat(16):'(belum ada)'}\n" +
        "function urlFull(){return CFG.site+'/api/mcp/'+S.token}\n" +
        "function urlView(){return S.token?(S.show.url?urlFull():CFG.site+'/api/mcp/'+mask(S.token,5)):'(Turn On dulu)'}\n" +
        "function mtab(k,b){['connect','settings','activity'].forEach(function(x){$('t-'+x).style.display=x==='connect'?'block':'none'});document.querySelectorAll('#mtabs button').forEach(function(x){x.classList.toggle('on',x===b)})}\n" +
        "function toggleOn(){if(S.on){Android.turnOff()}else{toast('Menyalakan MCP...');Android.turnOn()}}\n" +
        "function toggleTunnel(){Android.setTunnel(!S.tunnel)}\n" +
        "function regen(){ask('Regenerate Connect Code?','Kode lama dicabut. Perbarui connector di Claude/ChatGPT.','Regenerate',function(){Android.regenerate()})}\n" +
        "function newTok(){ask('Buat Token Baru?','Token MCP baru (beda) dibuat untuk device ini. Token lama dicabut.','Buat',function(){Android.newToken()})}\n" +
        "function tg(k){S.show[k]=!S.show[k];renderMcp()}\n" +
        "function cp(k){var m={url:urlFull(),code:S.token,dev:S.dev,pair:S.pair,name:'RoStudio',prompt:'Gunakan tool studio_builder_prompt dulu. Lalu studio_batch_parts untuk membuat scene simetris, dan tools script/remote/gui untuk melengkapi.',cmd:'claude mcp add --transport http rostudio '+urlFull(),json:'{\"mcpServers\":{\"rostudio\":{\"url\":\"'+urlFull()+'\"}}}'};\n" +
        "if(!S.token&&(k==='url'||k==='code'||k==='cmd'||k==='json')){toast('Tekan Turn On dulu');return}\n" +
        "if(!m[k]){toast('Belum ada data');return}Android.copy(m[k]);toast('Disalin');act('Copy '+k)}\n" +
        "function qsTab(k,b){S.q=k;document.querySelectorAll('#qsTabs button').forEach(function(x){x.classList.toggle('on',x===b)});renderQs()}\n" +
        "function renderQs(){var e=$('qs'),h='';\n" +
        "if(S.q==='claude'){h='<div class=\"muted small\">Claude iOS/Android/web: Settings \\u2192 Connectors \\u2192 Add custom connector.</div>'+\n" +
        "'<div class=\"kv\"><div class=\"row sp\"><div><b>Name</b>RoStudio</div><button onclick=\"cp(\\'name\\')\">Copy</button></div></div>'+\n" +
        "'<div class=\"kv\"><div class=\"row sp\"><div style=\"flex:1;min-width:0\"><b>MCP server URL</b><span id=\"qsU\"></span></div><button class=\"pri\" onclick=\"cp(\\'url\\')\">Copy Permanent URL</button></div></div>'}\n" +
        "else if(S.q==='chatgpt'){h='<div class=\"muted small\">ChatGPT: Settings \\u2192 Connectors \\u2192 buat connector baru. Authentication: none.</div>'+\n" +
        "'<div class=\"kv\"><div class=\"row sp\"><div><b>Name</b>RoStudio</div><button onclick=\"cp(\\'name\\')\">Copy</button></div></div>'+\n" +
        "'<div class=\"kv\"><div class=\"row sp\"><div style=\"flex:1;min-width:0\"><b>MCP server URL</b><span id=\"qsU\"></span></div><button class=\"pri\" onclick=\"cp(\\'url\\')\">Copy Permanent URL</button></div></div>'}\n" +
        "else{h='<div class=\"muted small\">Claude Code / Cursor:</div>'+\n" +
        "'<div class=\"code\" id=\"qsC1\"></div><button onclick=\"cp(\\'cmd\\')\">Copy command</button>'+\n" +
        "'<div class=\"code\" id=\"qsC2\"></div><button onclick=\"cp(\\'json\\')\">Copy JSON</button>'}\n" +
        "e.innerHTML=h;var u=urlView(),x;\n" +
        "if(x=$('qsU'))x.textContent=u;\n" +
        "if(x=$('qsC1'))x.textContent='claude mcp add --transport http rostudio '+u;\n" +
        "if(x=$('qsC2'))x.textContent='{\"mcpServers\":{\"rostudio\":{\"url\":\"'+u+'\"}}}'}\n" +
        "function renderMcp(){var has=!!S.token,live=S.conn&&Date.now()-S.last<45000;\n" +
        "$('dot').className='dot'+(S.on&&S.tunnel?' on':'');$('dot2').className='dot'+(S.on&&S.tunnel?' on':'');\n" +
        "$('stOn').textContent=S.on?'ONLINE':'OFFLINE';$('stOn').className='chip'+(S.on?'':' off');\n" +
        "$('stRelay').textContent=S.tunnel?'Relay Live':'Relay Off';$('stRelay').className='chip'+(S.tunnel?'':' n');\n" +
        "$('stHost').textContent=CFG.site.replace('https://','');\n" +
        "$('stStudio').textContent=live?'Studio plugin: connected':'Studio plugin: offline';$('stStudio').className='chip'+(live?'':' n');\n" +
        "$('btnOnOff').textContent=S.on?'Turn Off':'Turn On';\n" +
        "$('btnTunnel').textContent=S.tunnel?'Stop Tunnel':'Start Tunnel';$('btnTunnel').className=S.tunnel?'dng':'';$('btnTunnel').disabled=!S.on;\n" +
        "$('vUrl').textContent=has?urlView():'Tekan Turn On dulu.';\n" +
        "$('vCode').textContent=has?((S.show.code?S.token:mask(S.token,5))+' ('+S.token.length+' chars)'):'-';\n" +
        "$('vDirect').textContent=CFG.site+'/.netlify/functions/api?r=/mcp\\n(header: Authorization: Bearer <Connect Code>)';\n" +
        "$('vDev').textContent=S.dev||'-';$('vPair').textContent=S.pair?(S.show.pair?S.pair:mask(S.pair,3)):'-';\n" +
        "renderQs()}\n" +
        "function applyState(o){S.on=!!o.on;S.tunnel=!!o.tunnel;S.token=o.token||'';S.dev=o.deviceId||'';S.pair=o.pairToken||'';S.localUid=o.localUid||'';S.conn=!!o.connected;S.last=o.lastSeen||0;renderMcp()}\n" +
        "function onEv(t,ok,p){\n" +
        "if(t==='places'){S.placesLoading=false;if(ok){S.myPlaces=p;S.placesErr=''}else{S.placesErr=String(p)}fillPlaces(S.myPlaces||[]);renderExp();return}\n" +
        "if(t==='state'){applyState(p);return}\n" +
        "if(t==='place'){showPlace(p);addRecent(p);act('Open place '+p.placeId);toast('Place dibuka');return}\n" +
        "if(t==='imp'){impShow(p);return}\n" +
        "if(t==='file'){addFile(p);act('Open '+p.kind+' '+p.name);toast((p.kind==='folder'?'Folder':'File')+' ditambahkan: '+p.name);go('files');return}\n" +
        "if(t==='oauth'){setUser(p);try{S.appSession=Android.getAppSession()||S.appSession}catch(e){};S.myPlaces=null;loadPlaces(true);toast('Login Roblox berhasil');act('OAuth login: @'+p);return}\n" +
        "if(t==='tool:tpl'){act('studio_create_part '+(ok?'OK: ':'ERROR: ')+p);toast(ok?'Terkirim ke Studio':'Gagal: '+short(p));return}\n" +
        "if(t==='tool:cloud'){$('curOut').textContent=p;act('cloud '+(ok?'OK':'ERROR'));return}\n" +
        "if(t==='tool:places'){try{var d=JSON.parse(p);fillPlaces(d.places||[])}catch(e){toast('Gagal parse places')}return}\n" +
        "if(t==='tool:pub'){if(ok){$('pubOut').textContent=p;toast('Publish berhasil!');pubDone(p)}else{$('pubOut').textContent='ERROR: '+p;toast('Publish gagal')}return}\n" +
        "if(t==='tool:export'){if(ok){try{var d=JSON.parse(p);$('pubOut').textContent='Menyiapkan file '+d.size+' bytes...';Android.saveExport(d.xml,'RoStudio_Project.rbxlx')}catch(e){$('pubOut').textContent='ERROR: '+(e.message||e);toast('Export gagal')}}else{$('pubOut').textContent='ERROR: '+p;toast('Export gagal')}return}\n" +
        "if(t==='export:saved'){if(ok){$('pubOut').textContent=p;toast('File berhasil disimpan')}else{$('pubOut').textContent='ERROR: '+p;toast('Gagal menyimpan file')}return}\n" +
        "if(t==='tool:lua'){$('luaOut').textContent=p;return}\n" +
        // ===== [PATCH 4] HANDLER API KEY =====
        "if(t==='apikey:set'){toast(ok?('API Key tersimpan: '+p):('Gagal: '+short(p)));return}\n" +
        "if(t==='apikey:status'){try{var d=JSON.parse(p);onApiKeyStatus(!!d.has,d.masked||'')}catch(e){}return}\n" +
        // ===== [4] HANDLER SAVED BARU =====
        "if(t==='saved:list'){try{var sd=JSON.parse(p);onSavedList(sd.items||[])}catch(e){onSavedList([])}return}\n" +
        "if(t==='saved:saved'){if(ok){toast('Saved: '+p);loadSaved()}else{toast('Gagal simpan: '+short(p))}return}\n" +
        "if(t==='saved:loaded'){toast(ok?'Saved dimuat':'Gagal memuat: '+short(p));return}\n" +
        "if(t==='saved:deleted'){if(ok){loadSaved();toast('Dihapus')}else{toast('Gagal hapus: '+short(p))}return}\n" +
        "if(t==='saved:published'){if(ok){$('pubOut').textContent=p;toast('Publish berhasil!')}else{$('pubOut').textContent='ERROR: '+p;toast('Publish gagal')}return}\n" +
        "if(t==='msg'){toast(p);act(p);return}\n" +
        "if(t==='err'){toast(short(p));act('ERROR: '+p)}}\n" +
        "function init(){try{CFG=JSON.parse(Android.cfg())}catch(e){}\n" +
        "$('siteIn').value=CFG.site;$('devIn').value=ld('device')||'RoStudio Android';\n" +
        "setUser(ld('robloxUser'));S.appSession=(Android.getAppSession()||'');\n" +
        "var th=ld('theme');if(th)document.body.setAttribute('data-theme',th==='light'?'studio-light':(th==='dark'?'studio-dark':th));\n" +
        "var ac=ld('accent');if(ac)document.documentElement.style.setProperty('--accent',ac);\n" +
        "var dk=ld('dock')||'right';var ly=ld('layout')||'mobile';var ed=$('ed');if(ed){ed.classList.remove('dock-right','dock-left','dock-bottom');ed.classList.add('dock-'+(ly==='desktop'?'right':(dk==='bottom'?'right':dk)));ed.classList.toggle('desktop-layout',ly==='desktop')}" +
        "renderTpl();renderLists();renderActs();renderMcp();Android.refresh();\n" +
        "if(!ld('onboardingDone')){setTimeout(function(){showOnboarding()},1000)}\n" +
        "setInterval(function(){if($('s-mcp').classList.contains('show'))Android.refresh()},8000);\n" +
        "try{Android.ready()}catch(e){}\n" +
        "setTimeout(function(){try{S.appSession=Android.getAppSession()||S.appSession}catch(e){}},500);}\n" +
        "var OB={theme:'studio-dark',layout:'mobile',graphics:'auto',step:1};" +
        "function obPick(k,v){OB[k]=v;if(k==='theme')applyTheme(v);showOnboarding()}" +
        "function showOnboarding(){var h='';" +
        "if(OB.step===1){h+='<div class=\"muted small\">STEP 1 OF 3 · CHOOSE YOUR THEME</div><h2 style=\"margin:8px 0\">Choose your theme</h2><div class=\"muted small\">Pilih tampilan RoStudio. Tema bisa diubah lagi di Settings.</div><div class=\"grid\" style=\"grid-template-columns:repeat(2,minmax(0,1fr));margin-top:12px\">';" +
        "[['studio-dark','Studio Dark'],['studio-light','Studio Light'],['high-contrast','High Contrast'],['retro-2013','Retro 2013'],['catppuccin-mocha','Catppuccin Mocha'],['one-dark-pro','One Dark Pro'],['rose-pine','Rosé Pine'],['rose-vampire','Rose Vampire']].forEach(function(x){h+='<button type=\"button\" data-ob=\"theme:'+x[0]+'\" style=\"min-height:48px;border:2px solid '+(OB.theme===x[0]?'var(--accent)':'var(--ln)')+'\">'+x[1]+(OB.theme===x[0]?' ✓':'')+'</button>'});" +
        "h+='</div><div class=\"row\" style=\"margin-top:16px\"><button type=\"button\" data-ob-skip>Skip</button><button type=\"button\" class=\"pri\" style=\"flex:1\" data-ob-next>Next ›</button></div>';" +
        "}else if(OB.step===2){h+='<div class=\"muted small\">STEP 2 OF 3 · PICK YOUR LAYOUT</div><h2 style=\"margin:8px 0\">Choose your layout</h2><div class=\"muted small\">Atur posisi panel dan kontrol untuk layar kamu.</div><div class=\"row\" style=\"margin-top:16px\"><button type=\"button\" data-ob=\"layout:mobile\" style=\"flex:1;min-height:100px;border:2px solid '+(OB.layout==='mobile'?'var(--accent)':'var(--ln)')+'\">▣ Mobile Touch<br><span class=\"small\">Touch controls</span></button><button type=\"button\" data-ob=\"layout:desktop\" style=\"flex:1;min-height:100px;border:2px solid '+(OB.layout==='desktop'?'var(--accent)':'var(--ln)')+'\">▤ Desktop Studio<br><span class=\"small\">Docked panels</span></button></div><div class=\"row\" style=\"margin-top:16px\"><button type=\"button\" data-ob-back>‹ Back</button><button type=\"button\" class=\"pri\" style=\"flex:1\" data-ob-next>Next ›</button></div>';" +
        "}else{h+='<div class=\"muted small\">STEP 3 OF 3 · GRAPHICS PRESET</div><h2 style=\"margin:8px 0\">Graphics quality</h2><div class=\"muted small\">Pilih kualitas grafis sesuai kemampuan perangkat.</div><div class=\"row\" style=\"margin-top:16px\"><button type=\"button\" data-ob=\"graphics:auto\" class=\"'+(OB.graphics==='auto'?'pri':'')+'\">Auto</button><button type=\"button\" data-ob=\"graphics:battery\" class=\"'+(OB.graphics==='battery'?'pri':'')+'\">Battery saver</button><button type=\"button\" data-ob=\"graphics:high\" class=\"'+(OB.graphics==='high'?'pri':'')+'\">High</button></div><div class=\"row\" style=\"margin-top:16px\"><button type=\"button\" data-ob-back>‹ Back</button><button type=\"button\" class=\"pri\" style=\"flex:1\" data-ob-start>Start RoStudio ›</button></div>';" +
        "}" +
        "if(OB.theme)applyTheme(OB.theme);$('obBody').innerHTML=h;var root=$('obBody');" +
        "root.querySelectorAll('[data-ob]').forEach(function(b){b.addEventListener('click',function(){var p=this.getAttribute('data-ob').split(':');obPick(p[0],p.slice(1).join(':'))})});" +
        "var nx=root.querySelector('[data-ob-next]');if(nx)nx.addEventListener('click',function(){OB.step=Math.min(3,OB.step+1);showOnboarding()});" +
        "var bk=root.querySelector('[data-ob-back]');if(bk)bk.addEventListener('click',function(){OB.step=Math.max(1,OB.step-1);showOnboarding()});" +
        "var sk=root.querySelector('[data-ob-skip]');if(sk)sk.addEventListener('click',closeOnboarding);" +
        "var st=root.querySelector('[data-ob-start]');if(st)st.addEventListener('click',obStart);" +
        "$('m-onboard').classList.add('show')}" +
        "function obStart(){applyTheme(OB.theme);applyLayout(OB.layout);applyGraphics(OB.graphics);closeOnboarding();toast('Workspace siap digunakan')}" +
        "function closeOnboarding(){Android.save('onboardingDone','1');Android.save('onb','1');var legacy=document.getElementById('ob');if(legacy)legacy.remove();closeModal('onboard')}" +
        "init();\n" +
        "</script>\n" +
        "<script>\n" +
        "S.myPlaces=null;S.placesLoading=false;S.placesErr='';\n" +
        "function sceneObj(){return{parts:ED.parts,scripts:ED.scripts||[],remotes:ED.remotes||[],guis:ED.guis||[],folders:ED.folders||[],lighting:ED.lighting||{},rawKey:ED.rawKey||null}}\n" +
        "function sceneIdx(){return jl('scenes_idx')}\n" +
        "function slugify(n){return String(n||'scene').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,24)||'scene'}\n" +
        "function storeScene(slot,name){Android.save('scene_'+slot,JSON.stringify(sceneObj()));var a=sceneIdx().filter(function(x){return x.slot!==slot});a.unshift({slot:slot,name:name,t:Date.now(),n:ED.parts.length});Android.save('scenes_idx',JSON.stringify(a.slice(0,40)))}\n" +
        "function saveScene(){if(!ED.slot)ED.slot=slugify(ED.title)+'-'+Date.now().toString(36);storeScene(ED.slot,ED.title||'Scene');ED.dirty=false;ED.savedAt=Date.now();updateSaved();renderSaved()}\n" +
        "function migrateSaved(){var raw=ld('scene_default');if(!raw)return;var a=sceneIdx();if(a.some(function(x){return x.slot==='default'}))return;var n=0;try{n=(JSON.parse(raw).parts||[]).length}catch(e){return}a.push({slot:'default',name:'Scene tersimpan (lama)',t:0,n:n});Android.save('scenes_idx',JSON.stringify(a))}\n" +
        "function openSaved(slot){var raw=ld('scene_'+slot);if(!raw){toast('Data scene tidak ditemukan');return}var d;try{d=JSON.parse(raw)}catch(e){toast('Data scene rusak');return}\n" +
        "var it=sceneIdx().filter(function(x){return x.slot===slot})[0];\n" +
        "edOpen((it&&it.name)||'Scene',d.parts||[]);\n" +
        "ED.slot=slot;ED.scripts=d.scripts||[];ED.remotes=d.remotes||[];ED.guis=d.guis||[];ED.folders=d.folders||[];ED.lighting=d.lighting||{};\n" +
        "var m=ED.nid;[ED.scripts,ED.remotes,ED.guis,ED.folders].forEach(function(l){l.forEach(function(x){if((x.id||0)>=m)m=x.id+1})});ED.nid=m;\n" +
        "edTree();ED.dirty=false;updateSaved()}\n" +
        "function delSaved(slot){Android.save('scene_'+slot,'');Android.save('scenes_idx',JSON.stringify(sceneIdx().filter(function(x){return x.slot!==slot})));renderSaved();toast('Scene dihapus')}\n" +
        "function loadScene(){var a=sceneIdx();if(!a.length){toast('Belum ada scene tersimpan');return}var run=function(){openSaved(a[0].slot);toast('Dimuat: '+a[0].name)};if(ED.dirty)ask('Muat scene terakhir?','Perubahan yang belum disimpan akan hilang.','Muat',run);else run()}\n" +
        "function renderSaved(){var e=$('lSaved');if(!e)return;var a=sceneIdx();e.innerHTML='';\n" +
        "if(!a.length){e.className='muted';e.textContent='Belum ada scene yang disimpan. Buka editor lalu tekan Save.';return}\n" +
        "e.className='';\n" +
        "a.forEach(function(it){var row=document.createElement('div');row.className='row';row.style.margin='6px 0';\n" +
        "var b=document.createElement('button');b.className='li';b.style.cssText='flex:1;margin:0;min-width:0;width:auto';\n" +
        "var d=it.t?new Date(it.t).toLocaleString():'';b.textContent='\\uD83D\\uDCBE '+it.name+'  \\u00B7  '+(it.n||0)+' part'+(d?'  \\u00B7  '+d:'');\n" +
        "b.onclick=function(){openSaved(it.slot)};\n" +
        "var x=document.createElement('button');x.className='dng';x.textContent='Hapus';\n" +
        "x.onclick=function(){ask('Hapus scene?','\"'+it.name+'\" akan dihapus dari perangkat ini.','Hapus',function(){delSaved(it.slot)})};\n" +
        "row.appendChild(b);row.appendChild(x);e.appendChild(row)})}\n" +
        "function secHead(t){var d=document.createElement('div');d.className='grp';d.style.margin='14px 2px 4px';d.textContent=t;return d}\n" +
        "function note(e,t){var m=document.createElement('div');m.className='muted small';m.style.margin='4px 2px';m.textContent=t;e.appendChild(m);return m}\n" +
        "function addItems(e,items,empty){if(!items.length){note(e,empty);return}items.forEach(function(it){var b=document.createElement('button');b.className='li';b.textContent=it.label;b.onclick=it.fn;e.appendChild(b)})}\n" +
        "function openMyPlace(o){showPlace(o);addRecent(o);go('home');toast('Place dibuka: '+o.name)}\n" +
        "function renderExp(){var e=$('lExp');if(!e)return;var q=(($('expQ')||{}).value||'').trim().toLowerCase();e.innerHTML='';\n" +
        "function f(o){return !q||String(o.name).toLowerCase().indexOf(q)>-1||String(o.placeId).indexOf(q)>-1}\n" +
        "e.appendChild(secHead(S.user?('Akun @'+S.user):'Akun'));\n" +
        "if(!S.user){note(e,'Login Roblox untuk melihat experience akunmu.');var lb=document.createElement('button');lb.className='pri';lb.style.marginTop='8px';lb.textContent='Sign in';lb.onclick=function(){Android.login()};e.appendChild(lb)}\n" +
        "else if(S.placesLoading){note(e,'Memuat experience...')}\n" +
        "else if(S.placesErr){note(e,'Gagal memuat: '+short(S.placesErr));var rb=document.createElement('button');rb.style.marginTop='8px';rb.textContent='Coba lagi';rb.onclick=function(){loadPlaces(true)};e.appendChild(rb)}\n" +
        "else if(S.myPlaces){addItems(e,S.myPlaces.filter(f).map(function(o){return{label:'\\u25B6 '+o.name+'  \\u00B7  '+o.placeId,fn:function(){openMyPlace(o)}}}),q?'Tidak ada yang cocok.':'Tidak ada experience publik di akun ini. Pakai Place ID di bar bawah.')}\n" +
        "else{note(e,'Ketuk Refresh untuk memuat.')}\n" +
        "e.appendChild(secHead('Terakhir dibuka'));\n" +
        "addItems(e,jl('recent').filter(f).map(placeItem),'Belum ada experience yang dibuka.')}\n" +
        "function loadPlaces(force){if(!S.user){renderExp();if(force)toast('Login Roblox dulu');return}\n" +
        "if(S.myPlaces&&!force){fillPlaces(S.myPlaces);return}\n" +
        "if(S.placesLoading)return;S.placesLoading=true;S.placesErr='';renderExp();\n" +
        "var sp2=$('spin2');if(sp2)sp2.classList.add('on');\n" +
        "var s=$('pubPlace');if(s)s.innerHTML='<option value=\"\">Memuat...</option>';\n" +
        "try{Android.myPlaces()}catch(e){S.placesLoading=false;S.placesErr=String(e.message||e);renderExp()}\n" +
        "setTimeout(function(){var z=$('spin2');if(z)z.classList.remove('on')},1200)}\n" +
        "var _rl=renderLists;renderLists=function(){_rl();renderSaved();renderExp()};\n" +
        "var _go=go;go=function(p){_go(p);if(p==='exp'&&S.user&&!S.myPlaces&&!S.placesLoading)loadPlaces()};\n" +
        "var _lo=logout;logout=function(){_lo();S.myPlaces=null;S.placesErr='';renderExp();fillPlaces([])};\n" +
        "migrateSaved();renderLists();\n" +
        "if(S.user)setTimeout(function(){loadPlaces(true)},900);\n" +
        "</script>\n";

    static final String H6 =
        "<script>\n" +
        "var st=document.createElement('style');st.textContent='.edtop{gap:6px;overflow-x:auto}.edtop button{border-radius:11px;white-space:nowrap;flex:0 0 auto}.bplay{background:#1f9d55!important;color:#fff!important}.bpub{background:#3b7cff!important;color:#fff!important}.win .f{width:100%;box-sizing:border-box;margin:5px 0 10px}#ed.play .edtop,#ed.play .rtabs,#ed.play .ribbon,#ed.play #joyMove,#ed.play #joyMoveLbl,#ed.play #camBtns,#ed.play #camHint{display:none!important}#pl{position:absolute;inset:0;touch-action:none;z-index:20}#pl button{position:absolute;pointer-events:auto}#pj{position:absolute;left:24px;bottom:28px;width:120px;height:120px;border-radius:50%;background:#0006;border:2px solid #fff5}#pk{position:absolute;left:40px;top:40px;width:40px;height:40px;border-radius:50%;background:#fffc}#ps{position:absolute;left:8px;right:8px;top:54px;bottom:170px;overflow:auto;background:#10141ff2;border-radius:12px;padding:10px;display:none;color:#e6ecff}#ps pre{white-space:pre-wrap;font-size:11px;user-select:text}';document.head.appendChild(st);\n" +
        "function esc(s){return String(s||'').replace(/[&<>\"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c]})}\n" +
        "function panel(title,html){var s=$('s-x');if(!s){s=document.createElement('div');s.className='sheet';s.id='s-x';document.body.appendChild(s)}s.innerHTML='<div class=\"win\"><div class=\"sh\"><span>'+title+'</span><button onclick=\"closeSheet()\">&#10005;</button></div><div class=\"sb\">'+html+'</div></div>';openSheet('x')}\n" +
        "function savedOpts(){return sceneIdx().map(function(x){return '<option value=\"'+esc(x.slot)+'\">'+esc(x.name)+' ('+(x.n||0)+' part)</option>'}).join('')}\n" +
        "var _store=storeScene;storeScene=function(slot,name){var old=sceneIdx().filter(function(x){return x.slot===slot})[0];_store(slot,name);var a=sceneIdx();a[0].d=ED.desc!=null?ED.desc:(old&&old.d)||'';Android.save('scenes_idx',JSON.stringify(a));Android.save('last_slot',slot)};\n" +
        "var _open=edOpen;edOpen=function(t,p){stopPlay();ED.desc=null;ED.rawKey=null;_open(t,p)};\n" +
        "var _os=openSaved;openSaved=function(slot){_os(slot);var x=sceneIdx().filter(function(i){return i.slot===slot})[0];ED.desc=x?x.d||'':null;try{ED.rawKey=JSON.parse(ld('scene_'+slot)||'{}').rawKey||null}catch(e){}Android.save('last_slot',slot)};\n" +
        "edSave=function(){var x=sceneIdx().filter(function(i){return i.slot===ED.slot})[0];panel('&#128190; Simpan Project','Nama<input class=\"f\" id=\"sN\" maxlength=\"60\" value=\"'+esc(x?x.name:ED.title)+'\">Deskripsi<textarea class=\"f\" id=\"sD\" rows=\"3\" maxlength=\"300\">'+esc(x&&x.d)+'</textarea><button class=\"pri f\" onclick=\"doSave(0)\">Simpan</button>'+(ED.slot?'<button class=\"f\" onclick=\"doSave(1)\">Simpan sebagai baru</button>':''))};\n" +
        "function doSave(baru){var n=$('sN').value.trim();if(!n){toast('Nama wajib diisi');return}if(baru)ED.slot='';ED.title=n;ED.desc=$('sD').value.trim();saveScene();$('edTitle').textContent=n+' - RoStudio';closeSheet();toast('Tersimpan: '+n)}\n" +
        "var _rs=renderSaved;renderSaved=function(){_rs();var e=$('lSaved');if(!e)return;sceneIdx().forEach(function(x,i){if(x.d&&e.children[i]){var b=e.children[i].firstChild;b.style.whiteSpace='pre-line';b.textContent+='\\n'+x.d}})};\n" +
        "pubSrc=function(kind,btn){PUB_SRC=kind;document.querySelectorAll('#pubSrcSeg button').forEach(function(b){b.classList.toggle('on',b===btn)});$('pubSrcLive').style.display=kind==='live'?'block':'none';$('pubSrcSaved').style.display=kind==='saved'?'block':'none';$('pubSrcRaw').style.display=kind==='raw'?'block':'none';if(kind==='saved')$('pubSavedSel').innerHTML='<option value=\"\">Pilih saved...</option>'+savedOpts();if(kind==='raw')rawFill()};\n" +
        "function rawFill(){var s=$('pubRawSel');if(!s)return;var a=[];try{a=JSON.parse(Android.rawList()||'[]')}catch(e){}s.innerHTML='<option value=\"\">Pilih file asli...</option>'+a.map(function(x){return '<option value=\"'+esc(x.key)+'\">'+esc(x.name)+' ('+Math.round((x.size||0)/1024)+' KB)</option>'}).join('');if(ED.rawKey&&a.some(function(x){return x.key===ED.rawKey}))s.value=ED.rawKey}\n" +
        "function rawDel(){var k=$('pubRawSel').value;if(!k){toast('Pilih file dulu');return}ask('Hapus file asli?','File .rbxl tersimpan ini akan dihapus dari perangkat.','Hapus',function(){Android.rawDelete(k);rawFill();toast('Dihapus')})}\n" +
        "function openPublish(){openSheet('set');if(S.appSession)loadPlaces(true);setTimeout(function(){$('pubPlace').scrollIntoView({block:'center'})},150)}\n" +
        "publishScene=function(){var sel=$('pubPlace').value,pid=$('pubPlaceId').value.trim(),uid=$('pubUniverseId').value.trim();if(sel){var p=sel.split('|');pid=p[0];uid=p[1]}\n" +
        "if(!pid||!uid){toast('Pilih place atau isi Place ID + Universe ID');return}if(!S.appSession){toast('Login Roblox dulu');return}\n" +
        "if(PUB_SRC==='raw'){var rk=$('pubRawSel').value;if(!rk){toast('Pilih file asli dulu');return}ask('Publish file asli ke place '+pid+'?','Isi place itu akan DIGANTI persis dengan file .rbxl asli dan langsung live.','Publish',function(){$('pubOut').textContent='Publishing...';Android.rawPublish(rk,S.appSession,uid,pid,'Published')});return}\n" +
        "var sc;if(PUB_SRC==='saved'){var id=$('pubSavedSel').value;if(!id){toast('Pilih saved dulu');return}sc=ld('scene_'+id)}else{if(!ED.parts||!ED.parts.length){toast('Scene kosong / belum dibuka');return}sc=JSON.stringify(sceneObj())}\n" +
        "ask('Publish ke place '+pid+'?','Isi place itu akan DIGANTI dengan scene ini dan langsung live.','Publish',function(){$('pubOut').textContent='Publishing...';Android.callTool('studio_publish',JSON.stringify({session:S.appSession,universe_id:uid,place_id:pid,scene:sc,version_type:'Published'}),'pub')})};\n" +
        "exportRbxlx=function(){var raw=[];try{raw=JSON.parse(Android.rawList()||'[]')}catch(e){}var ro='<option value=\"\">Pilih file asli .rbxl...</option>'+raw.map(function(x){return '<option value=\"'+esc(x.key)+'\">'+esc(x.name)+' ('+Math.round((x.size||0)/1048576*100)/100+' MB)</option>'}).join('');panel('&#128230; Export Project','<div class=\"muted small\">Export scene editor sebagai .rbxlx atau salin file .rbxl asli sampai 20 MB tanpa mengubah isinya.</div><div class=\"lbl\">Scene Editor (.rbxlx)</div>Taruh scene di:<select class=\"f\" id=\"xB\"><option value=\"\">Baseplate baru</option>'+savedOpts()+'</select><button class=\"pri f\" onclick=\"doExport()\">Export .rbxlx</button><div class=\"lbl\" style=\"margin-top:14px\">File Asli (.rbxl)</div><select class=\"f\" id=\"xRaw\">'+ro+'</select><button class=\"f\" onclick=\"doRawExport()\">Export .rbxl asli</button>')};\n" +
        "function doRawExport(){var k=$('xRaw').value;if(!k){toast('Pilih file asli dulu');return}Android.rawExport(k)}\n" +
        "function doExport(){if(!ED.parts){toast('Buka scene dulu');return}var sc=JSON.parse(JSON.stringify(sceneObj())),id=$('xB').value;\n" +
        "if(id){var b=JSON.parse(ld('scene_'+id)||'{}');if(id!==ED.slot)['parts','scripts','remotes','guis','folders'].forEach(function(k){sc[k]=(b[k]||[]).concat(sc[k]||[])})}\n" +
        "else if(!sc.parts.some(function(p){return /baseplate/i.test(p.name)}))sc.parts.unshift({name:'Baseplate',cls:'Part',shape:'Block',pos:[0,-8,0],size:[512,16,512],color:'Dark stone grey',tr:0});\n" +
        "closeSheet();openSheet('set');$('pubOut').textContent='Exporting...';Android.callTool('studio_export_rbxlx',JSON.stringify({scene:JSON.stringify(sc)}),'export')}\n" +
        "function mcpReopen(){var s=ld('last_slot');if(s&&sceneIdx().some(function(x){return x.slot===s}))openSaved(s);else edOpen('Scene',tplParts(TPL[0]))}\n" +
        "function mcpAfter(cmd,before,msg){var a=cmd.args||{},act=cmd.action||'create_part';if(act==='export_file'||/^(get_|list_|find|measure|set_camera|preview)/.test(act))return msg;\n" +
        "var nw=ED.parts.filter(function(p){return before.indexOf(p.id)<0&&!p.group});if(nw.length>1){var n=a.model||a.name||String(nw[0].name).split(/[_ \\-0-9]/)[0]||'Model';nw.forEach(function(p){p.group=n});edTree()}\n" +
        "saveScene();return msg+' [project aktif: '+ED.title+']'}\n" +
        "var OPEN={};\n" +
        "edTree=function(){var e=$('d-ex');e.innerHTML='<input placeholder=\"Cari part...\" oninput=\"edTreeFilter(this.value)\"><div id=\"treeList\"></div>';var l=$('treeList');\n" +
        "function row(d,t,fn){var r=document.createElement('div');r.className='tr0';r.style.paddingLeft=(8+d*16)+'px';r.textContent=t;if(fn)r.onclick=fn;l.appendChild(r);return r}\n" +
        "function node(d,key,label,fill){var o=OPEN[key]!==false;row(d,(o?'\\u25BE ':'\\u25B8 ')+label,function(){OPEN[key]=!o;edTree()});if(o)fill(d+1)}\n" +
        "function scripts(d,f){(ED.scripts||[]).filter(f).forEach(function(s){row(d,'\\uD83D\\uDCDC '+s.name,function(){openScriptEditor(s)})})}\n" +
        "function part(d,p){var r=row(d,'\\uD83E\\uDDF1 '+p.name,function(){edSelect(p)});if(ED.sel===p)r.className+=' sel'}\n" +
        "SV.forEach(function(s){node(0,s,s,function(d){\n" +
        "if(s==='Workspace'){row(d,'\\uD83C\\uDFA5 Camera');row(d,'\\u26F0 Terrain');var g={};ED.parts.forEach(function(p){if(p.group)(g[p.group]=g[p.group]||[]).push(p);else part(d,p)});Object.keys(g).forEach(function(n){if(OPEN['m:'+n]==null)OPEN['m:'+n]=false;node(d,'m:'+n,'\\uD83D\\uDCE6 '+n+' ('+g[n].length+')',function(k){g[n].forEach(function(p){part(k,p)})})})}\n" +
        "if(s==='StarterPlayer'){node(d,'sps','StarterPlayerScripts',function(k){scripts(k,function(x){return x.type==='LocalScript'&&x.parent!=='StarterCharacterScripts'&&x.parent!=='StarterGui'})});node(d,'scs','StarterCharacterScripts',function(k){scripts(k,function(x){return x.parent==='StarterCharacterScripts'})});return}\n" +
        "scripts(d,function(x){return x.parent===s&&!(x.type==='LocalScript'&&s==='ServerScriptService')});\n" +
        "(ED.remotes||[]).filter(function(x){return (x.parent||'ReplicatedStorage')===s}).forEach(function(x){row(d,'\\uD83D\\uDD18 '+x.name)});\n" +
        "if(s==='StarterGui')(ED.guis||[]).forEach(function(x){row(d,'\\uD83D\\uDCF1 '+x.name)})})})};\n" +
        "var PL=null;\n" +
        "function stopPlay(){if(!PL)return;cancelAnimationFrame(PL.raf);ED.scene.remove(PL.me);PL.ui.remove();$('ed').classList.remove('play');$('dtabs').parentNode.style.display='';PL=null;edCam();window.dispatchEvent(new Event('resize'))}\n" +
        "function showScripts(){var p=$('ps');p.style.display=p.style.display==='block'?'none':'block';p.innerHTML=(ED.scripts||[]).map(function(s){return '<b>\\uD83D\\uDCDC '+esc(s.name)+'</b> <small>'+esc(s.type)+'</small><pre>'+esc(s.source)+'</pre>'}).join('')||'Belum ada script.'}\n" +
        "function playGame(){if(!ED.scene){toast('Editor belum siap');return}stopPlay();$('ed').classList.add('play');$('dtabs').parentNode.style.display='none';window.dispatchEvent(new Event('resize'));\n" +
        "var ui=document.createElement('div');ui.id='pl';ui.innerHTML='<button class=\"dng\" style=\"left:10px;top:10px\" onclick=\"stopPlay()\">&#9632; Stop</button><button style=\"right:10px;top:10px\" onclick=\"showScripts()\">&#128220; Script</button><div id=\"ps\"></div><div id=\"pj\"><div id=\"pk\"></div></div><button id=\"pjp\" style=\"right:28px;bottom:48px;width:78px;height:78px;border-radius:50%;font-size:26px\">&#11014;</button>';$('vp').appendChild(ui);\n" +
        "var me=new THREE.Group();function box(w,h,d,c,x,y){var m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({color:c}));m.position.set(x,y,0);me.add(m)}box(2,2,1,0x0d69ac,0,0);box(1.2,1.2,1.2,0xf5cd30,0,1.6);box(.9,2,1,0x4b974b,-.5,-2);box(.9,2,1,0x4b974b,.5,-2);box(.9,2,1,0xf5cd30,-1.5,0);box(.9,2,1,0xf5cd30,1.5,0);ED.scene.add(me);\n" +
        "var solid=[],spawn=null;ED.parts.forEach(function(p){var m=ED.meshes[p.id];if(!m||p.hidden||p.canCollide===false)return;var b=new THREE.Box3().setFromObject(m);solid.push(b);if(p.cls==='SpawnLocation'||/spawn/i.test(p.name))spawn=p});\n" +
        "var home=spawn?[spawn.pos[0],spawn.pos[1]+8,spawn.pos[2]]:[0,30,0];me.position.set(home[0],home[1],home[2]);\n" +
        "PL={ui:ui,me:me,mx:0,my:0,vy:0,ground:false,yaw:ED.th,pitch:.4,last:0};\n" +
        "var j=$('pj'),jid=null,lid=null,lx=0,ly=0;\n" +
        "function stick(ev){var r=j.getBoundingClientRect(),x=(ev.clientX-r.left-60)/45,y=(ev.clientY-r.top-60)/45,n=Math.max(1,Math.hypot(x,y));PL.mx=x/n;PL.my=y/n;$('pk').style.transform='translate('+PL.mx*40+'px,'+PL.my*40+'px)'}\n" +
        "j.onpointerdown=function(ev){ev.stopPropagation();jid=ev.pointerId;j.setPointerCapture(jid);stick(ev)};j.onpointermove=function(ev){if(ev.pointerId===jid)stick(ev)};j.onpointerup=j.onpointercancel=function(){jid=null;PL.mx=PL.my=0;$('pk').style.transform=''};\n" +
        "ui.onpointerdown=function(ev){ev.stopPropagation();if(ev.target===ui){lid=ev.pointerId;lx=ev.clientX;ly=ev.clientY}};ui.onpointermove=function(ev){ev.stopPropagation();if(ev.pointerId!==lid)return;PL.yaw-=(ev.clientX-lx)*.008;PL.pitch=clamp(PL.pitch+(ev.clientY-ly)*.006,-.2,1.3);lx=ev.clientX;ly=ev.clientY};ui.onpointerup=function(ev){ev.stopPropagation();if(ev.pointerId===lid)lid=null};\n" +
        "$('pjp').onpointerdown=function(ev){ev.stopPropagation();if(PL.ground)PL.vy=50};\n" +
        "function hit(){var p=me.position,a=new THREE.Box3(new THREE.Vector3(p.x-1,p.y-3,p.z-.8),new THREE.Vector3(p.x+1,p.y+2,p.z+.8));for(var i=0;i<solid.length;i++){var b=solid[i];if(a.min.x<b.max.x&&a.max.x>b.min.x&&a.min.y<b.max.y&&a.max.y>b.min.y&&a.min.z<b.max.z&&a.max.z>b.min.z)return b}return null}\n" +
        "function tick(t){if(!PL)return;var dt=Math.min(.033,(t-(PL.last||t))/1000),p=me.position;PL.last=t;\n" +
        "var f=PL.my,r=PL.mx,s=Math.sin(PL.yaw),c=Math.cos(PL.yaw),dx=(r*c+f*s)*16*dt,dz=(-r*s+f*c)*16*dt;\n" +
        "[['x',dx],['z',dz]].forEach(function(m){p[m[0]]+=m[1];var b=hit();if(b){if(b.max.y-(p.y-3)<=2.2&&PL.ground)p.y=b.max.y+3.01;else p[m[0]]-=m[1]}});\n" +
        "if(dx||dz)me.rotation.y=Math.atan2(dx,dz);PL.vy-=130*dt;var dy=PL.vy*dt;p.y+=dy;PL.ground=false;var b=hit();if(b){if(dy<0){p.y=b.max.y+3.001;PL.ground=true}else p.y-=dy;PL.vy=0}\n" +
        "if(p.y<-60){p.set(home[0],home[1],home[2]);PL.vy=0}\n" +
        "ED.cam.position.set(p.x+s*Math.cos(PL.pitch)*24,p.y+2+Math.sin(PL.pitch)*24,p.z+c*Math.cos(PL.pitch)*24);ED.cam.lookAt(p.x,p.y+2,p.z);ED.renderer.render(ED.scene,ED.cam);PL.raf=requestAnimationFrame(tick)}\n" +
        "PL.raf=requestAnimationFrame(tick)}\n" +
        "var _cl=edClose;edClose=function(){stopPlay();_cl()};\n" +
        "renderSaved();\n" +
        "</script>\n";

    static final String H7 =
        "<script>\n" +
        "var css=document.createElement('style');css.textContent='#ed.dock-right .dock,#ed.dock-left .dock{width:240px;height:auto}#ed.dock-bottom .dock{width:auto;height:34%}@media(orientation:landscape){.dock{width:240px}}#ed.big .dock,#ed.big .rtabs,#ed.big .ribbon{display:none!important}.edtop button svg{width:15px;height:15px;vertical-align:-3px;margin-right:4px}#ld{position:fixed;inset:0;z-index:999;background:#080b14e6;display:none;flex-direction:column;align-items:center;justify-content:center;gap:14px;color:#fff}#ld i{width:54px;height:54px;border-radius:14px;background:linear-gradient(135deg,#3b7cff,#8b5cf6);animation:sp 1.1s ease-in-out infinite}@keyframes sp{50%{transform:rotate(180deg) scale(.7);border-radius:50%}}#po{position:absolute;left:8px;top:54px;max-width:70%;max-height:30%;overflow:auto;font:11px monospace;color:#fff;background:#0008;border-radius:8px;padding:6px;white-space:pre-wrap}#po:empty{display:none}#pb{position:absolute;right:120px;bottom:40px;display:flex;gap:8px}#pb button{position:static}';document.head.appendChild(css);\n" +
        "var IC={'edClose':'M15 5l-7 7 7 7','edSave':'M5 3h11l3 3v15H5zM8 3v5h7M8 21v-7h8v7','playGame':'M7 4l13 8-13 8z','openPublish':'M7 18a5 5 0 010-10 6 6 0 0111 2 4 4 0 010 8M12 19v-8m-3 3l3-3 3 3','edUndo':'M9 7L4 12l5 5M4 12h10a6 6 0 016 6','cycleDock':'M3 5h18v14H3zM15 5v14','edBig':'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5'};\n" +
        "function svg(k){return '<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linejoin=\"round\"><path d=\"'+IC[k]+'\"/></svg>'}\n" +
        "var big=document.createElement('button');big.setAttribute('onclick','edBig()');big.textContent='Layar';document.querySelector('.edtop').appendChild(big);\n" +
        "function edBig(){$('ed').classList.toggle('big');window.dispatchEvent(new Event('resize'))}\n" +
        "document.querySelectorAll('.edtop button').forEach(function(b){var k=(b.getAttribute('onclick')||'').split('(')[0];if(IC[k]){var t=b.textContent.replace(/[^A-Za-z ]/g,'').trim();b.innerHTML=svg(k)+t}});\n" +
        "if($('camBtns'))[['\\u25B2',.15],['\\u25BC',-.15]].forEach(function(d){var b=document.createElement('button');b.textContent=d[0];b.onclick=function(){ED.ph=Math.max(-1.45,Math.min(1.45,ED.ph+d[1]));edCam()};$('camBtns').appendChild(b)});\n" +
        "var ld0=document.createElement('div');ld0.id='ld';ld0.innerHTML='<i></i><b>Mempublish ke Roblox...</b><small>Jangan tutup aplikasi</small>';document.body.appendChild(ld0);\n" +
        "new MutationObserver(function(){var t=$('pubOut').textContent;ld0.style.display=t==='Publishing...'?'flex':'none'}).observe($('pubOut'),{childList:true,characterData:true,subtree:true});\n" +
        "function pubDone(p){var m=String(p).match(/(?:place_id\\W+|games\\/)(\\d+)/);if(!m)return;var u='https://www.roblox.com/games/start?placeId='+m[1];panel('Publish berhasil','<p style=\"word-break:break-all\">'+u+'</p><button class=\"pri f\" onclick=\"Android.openUrl(\\''+u+'\\')\">Masuk ke Game</button><button class=\"f\" style=\"background:#e5484d;color:#fff;border-color:#e5484d\" onclick=\"closeSheet()\">Lain kali</button>')}\n" +
        "var LUA=`\n" +
        "local J=js.global\n" +
        "__co,__now,__touch={},0,{}\n" +
        "local function out(...) local t={} for i=1,select('#',...) do t[#t+1]=tostring((select(i,...))) end J:rsPrint(table.concat(t,' ')) end\n" +
        "print,warn=out,out\n" +
        "local function run(f,...) local co=coroutine.create(f) local ok,e=coroutine.resume(co,...) if not ok then out('ERROR: '..tostring(e)) elseif coroutine.status(co)~='dead' then __co[#__co+1]={co=co,at=__now+(tonumber(e) or 0)} end end\n" +
        "function wait(n) coroutine.yield(n or 0.03) return n end\n" +
        "task={wait=wait,spawn=function(f,...) run(f,...) end,delay=function(n,f,...) local a={...} run(function() wait(n) f(table.unpack(a)) end) end,defer=function(f,...) run(f,...) end}\n" +
        "local V={} V.__index=function(v,k) if k=='Magnitude' then return math.sqrt(v.X^2+v.Y^2+v.Z^2) elseif k=='Unit' then local m=v.Magnitude return m>0 and v/m or v end end\n" +
        "local function v3(x,y,z) return setmetatable({X=x or 0,Y=y or 0,Z=z or 0},V) end\n" +
        "V.__add=function(a,b) return v3(a.X+b.X,a.Y+b.Y,a.Z+b.Z) end V.__sub=function(a,b) return v3(a.X-b.X,a.Y-b.Y,a.Z-b.Z) end\n" +
        "V.__mul=function(a,b) if type(a)=='number' then a,b=b,a end if type(b)=='number' then return v3(a.X*b,a.Y*b,a.Z*b) end return v3(a.X*b.X,a.Y*b.Y,a.Z*b.Z) end V.__div=function(a,b) return v3(a.X/b,a.Y/b,a.Z/b) end\n" +
        "Vector3={new=v3,zero=v3()}\n" +
        "Color3={new=function(r,g,b) return {R=r or 0,G=g or 0,B=b or 0} end,fromRGB=function(r,g,b) return {R=r/255,G=g/255,B=b/255} end}\n" +
        "local CM={__mul=function(a) return a end}\n" +
        "CFrame={new=function(x,y,z) local p=type(x)=='table' and x or v3(x,y,z) return setmetatable({Position=p},CM) end,Angles=function() return setmetatable({Position=v3()},CM) end}\n" +
        "TweenInfo={new=function(t) return {Time=t} end}\n" +
        "local function any(n) return setmetatable({Name=n},{__index=function(t,k) local c=any(k) rawset(t,k,c) return c end}) end\n" +
        "Enum=any('Enum')\n" +
        "local function signal() local s={h={}} function s:Connect(f) self.h[#self.h+1]=f return {Disconnect=function() for i,g in ipairs(self.h) do if g==f then table.remove(self.h,i) break end end end} end function s:Fire(...) for _,f in ipairs(self.h) do run(f,...) end end return s end\n" +
        "local M,I={},{}\n" +
        "local GUIC={ScreenGui=1,Frame=1,TextButton=1,TextLabel=1,ImageLabel=1,ScrollingFrame=1,UICorner=1,UIStroke=1}\n" +
        "UDim2={new=function(xs,xo,ys,yo) return {X={Scale=xs or 0,Offset=xo or 0},Y={Scale=ys or 0,Offset=yo or 0}} end,fromScale=function(x,y) return UDim2.new(x,0,y,0) end,fromOffset=function(x,y) return UDim2.new(0,x,0,y) end}\n" +
        "UDim={new=function(s,o) return {Scale=s or 0,Offset=o or 0} end}\n" +
        "Vector2={new=function(x,y) return {X=x or 0,Y=y or 0} end}\n" +
        "local gn,gobj=0,{}\n" +
        "function __gi(o) gn=gn+1 rawset(o,'__g',gn) gobj[gn]=o J:guiNew(gn,o.ClassName) local p=o.__p\n" +
        " if o.ClassName=='TextButton' then local s=signal() p.Activated=s p.MouseButton1Click=s p.MouseButton1Down=s p.MouseEnter=signal() p.MouseLeave=signal() J:guiOn(gn) end end\n" +
        "function __gset(o,k,v) local g=rawget(o,'__g') local t=type(v)\n" +
        " if k=='Parent' then local pg=v and rawget(v,'__g') or 0 J:guiParent(g,pg) return end\n" +
        " if o.ClassName=='UIStroke' then if t=='table' and v.R then J:guiSetStroke(g,k,v.R,v.G,v.B) elseif k=='Thickness' or k=='Transparency' then J:guiSetStroke(g,k,v) end return end\n" +
        " if t=='table' then if v.R then J:guiSet(g,k,v.R,v.G,v.B) elseif type(v.X)=='table' then J:guiSet(g,k,v.X.Scale,v.X.Offset,v.Y.Scale,v.Y.Offset) elseif v.Scale then J:guiSet(g,k,v.Scale,v.Offset) elseif v.X then J:guiSet(g,k,v.X,v.Y) end\n" +
        " elseif t=='number' or t=='string' then J:guiSet(g,k,v) elseif t=='boolean' then J:guiSet(g,k,v and 1 or 0) end end\n" +
        "J.RS_click=function(_,id) local o=gobj[id] if o then o.__p.Activated:Fire() end end\n" +
        "local classes={BasePart={Part=1,MeshPart=1,SpawnLocation=1,WedgePart=1}}\n" +
        "local function new(class,name,parent) local o=setmetatable({__p={ClassName=class,Name=name or class,__kids={}}},M) if parent then o.Parent=parent end return o end\n" +
        "M.__index=function(o,k) local p=rawget(o,'__p') local id=rawget(o,'__id')\n" +
        " if id then if k=='Position' then return v3(J:rsGet(id,0),J:rsGet(id,1),J:rsGet(id,2)) elseif k=='CFrame' then return {Position=o.Position} elseif k=='Transparency' then return J:rsGet(id,3) elseif k=='CanCollide' then return J:rsGet(id,4)==1 end end\n" +
        " if p[k]~=nil then return p[k] end if I[k] then return I[k] end for _,c in ipairs(p.__kids) do if c.Name==k then return c end end end\n" +
        "M.__newindex=function(o,k,v) local p=rawget(o,'__p') local id=rawget(o,'__id')\n" +
        " if rawget(o,'__g') then __gset(o,k,v) end\n" +
        " if k=='Parent' then local old=p.Parent if old then for i,c in ipairs(old.__p.__kids) do if c==o then table.remove(old.__p.__kids,i) break end end end p.Parent=v if v then table.insert(v.__p.__kids,o) end return end\n" +
        " if id then if k=='Position' then J:rsSet(id,'pos',v.X,v.Y,v.Z) return elseif k=='CFrame' then J:rsSet(id,'pos',v.Position.X,v.Position.Y,v.Position.Z) return elseif k=='Transparency' then J:rsSet(id,'tr',v) return elseif k=='CanCollide' then J:rsSet(id,'cc',v and 1 or 0) return elseif k=='Color' then J:rsSet(id,'col',v.R,v.G,v.B) end end\n" +
        " p[k]=v end\n" +
        "function I:GetChildren() return {table.unpack(self.__p.__kids)} end\n" +
        "function I:GetDescendants() local r={} local function f(x) for _,c in ipairs(x.__p.__kids) do r[#r+1]=c f(c) end end f(self) return r end\n" +
        "function I:FindFirstChild(n) for _,c in ipairs(self.__p.__kids) do if c.Name==n then return c end end end\n" +
        "function I:WaitForChild(n) local c=self:FindFirstChild(n) local i=0 while not c and i<50 do wait(0.1) i=i+1 c=self:FindFirstChild(n) end return c end\n" +
        "function I:FindFirstChildOfClass(n) for _,c in ipairs(self.__p.__kids) do if c.ClassName==n then return c end end end\n" +
        "function I:IsA(n) return self.ClassName==n or (classes[n] and classes[n][self.ClassName]~=nil) or false end\n" +
        "function I:Destroy() local id=rawget(self,'__id') if id then J:rsSet(id,'gone') end self.Parent=nil end\n" +
        "function I:SetNetworkOwner() end\n" +
        "Instance={new=function(c,parent) local o=new(c,c,parent) local p=o.__p if GUIC[c] then __gi(o) if parent then __gset(o,'Parent',parent) end end if c=='RemoteEvent' or c=='RemoteFunction' then __mk(o) elseif c=='IntValue' or c=='NumberValue' then p.Value=0 end return o end}\n" +
        "game=new('DataModel','game') workspace=new('Workspace','Workspace',game) game.__p.Workspace=workspace\n" +
        "local Players=new('Players','Players',game) Players.__p.PlayerAdded=signal() Players.__p.PlayerRemoving=signal()\n" +
        "local plr=new('Player','Player') plr.__p.UserId=1 plr.__p.CharacterAdded=signal()\n" +
        "local char=new('Model','Player',workspace) local hum=new('Humanoid','Humanoid',char) local root=new('Part','HumanoidRootPart',char) char.__p.HumanoidRootPart=root\n" +
        "hum.__p.WalkSpeed,hum.__p.JumpPower,hum.__p.Health,hum.__p.MaxHealth=16,50,100,100\n" +
        "function __mk(o) local p=o.__p p.OnServerEvent=signal() p.OnClientEvent=signal() p.FireServer=function(_,...) p.OnServerEvent:Fire(plr,...) end p.FireClient=function(_,_,...) p.OnClientEvent:Fire(...) end p.FireAllClients=function(_,...) p.OnClientEvent:Fire(...) end p.InvokeServer=function(_,...) if p.OnServerInvoke then return p.OnServerInvoke(plr,...) end end p.InvokeClient=function() end end\n" +
        "function __remote(n,c,s) local o=new(c,n,game:GetService(s)) __mk(o) end\n" +
        "function I:TakeDamage(n) self.Health=self.Health-n end\n" +
        "function I:MoveTo() end\n" +
        "plr.__p.Character=char Players.__p.LocalPlayer=plr plr.__p.PlayerGui=new('PlayerGui','PlayerGui',plr)\n" +
        "function Players:noop() end\n" +
        "I.GetPlayerFromCharacter=function(_,c) if c==char then return plr end end\n" +
        "I.GetPlayers=function() return Players.__p.joined and {plr} or {} end\n" +
        "local store={} local DS={GetDataStore=function() return {GetAsync=function(_,k) return store[k] end,SetAsync=function(_,k,v) store[k]=v end,UpdateAsync=function(_,k,f) store[k]=f(store[k]) end} end}\n" +
        "local RS=new('RunService','RunService',game) RS.__p.Heartbeat=signal()\n" +
        "local CAS={BindAction=function(_,n,f) J:rsButton(n,function(_,down) run(f,n,down==1 and Enum.UserInputState.Begin or Enum.UserInputState.End) end) end,SetTitle=function() end}\n" +
        "local keys={}\n" +
        "UIS={InputBegan=signal(),InputEnded=signal(),IsKeyDown=function(_,k) return keys[k and k.Name or '']==true end,MouseEnabled=true,KeyboardEnabled=true,TouchEnabled=false}\n" +
        "local function fire(t,n,d) local inp={KeyCode=Enum.KeyCode[n],UserInputType=t,UserInputState=d==1 and Enum.UserInputState.Begin or Enum.UserInputState.End} if d==1 then UIS.InputBegan:Fire(inp,false) else UIS.InputEnded:Fire(inp,false) end end\n" +
        "J.RS_key=function(_,n,d) keys[n]=d==1 or nil fire(Enum.UserInputType.Keyboard,n,d) end\n" +
        "J.RS_mouse=function(_,n,d) fire(Enum.UserInputType[n],'Unknown',d) end\n" +
        "local TW={Create=function(_,part,info,goal) local o={} function o:Play() local d=info.Time or 1 if not goal.CFrame and not goal.Position then run(function() wait(d) for k,v in pairs(goal) do part[k]=v end end) return end local from,to=part.Position,goal.CFrame and goal.CFrame.Position or goal.Position run(function() local t=0 while t<d do t=t+0.03 part.Position=from+(to-from)*math.min(t/d,1) wait(0.03) end end) end return o end}\n" +
        "I.GetService=function(_,n) if n=='TweenService' then return TW end if n=='UserInputService' then return UIS end if n=='DataStoreService' then return DS elseif n=='ContextActionService' then return CAS end return game:FindFirstChild(n) or new(n,n,game) end\n" +
        "I.BindToClose=function() end\n" +
        "function __it(a,...) if type(a)=='table' and not getmetatable(a) then return pairs(a) end return a,... end\n" +
        "function __part(id,name,class,group) local parent=workspace if group~='' then parent=workspace:FindFirstChild(group) or new('Model',group,workspace) end local o=new(class,name,parent) o.__p.Touched=signal() rawset(o,'__id',id) __touch[id]=o end\n" +
        "function __script(name,svc) local par=game:GetService(svc) return new('Script',name,par) end\n" +
        "function __exec(f) run(f) end\n" +
        "function __join() Players.__p.joined=true Players.PlayerAdded:Fire(plr) plr.CharacterAdded:Fire(char) end\n" +
        "J.RS_step=function(_,dt,x,y,z) __now=__now+dt root.__p.Position=v3(x,y,z) local q=__co __co={} for _,t in ipairs(q) do if t.at<=__now then local ok,e=coroutine.resume(t.co) if not ok then out('ERROR: '..tostring(e)) elseif coroutine.status(t.co)~='dead' then t.at=__now+(tonumber(e) or 0) __co[#__co+1]=t end else __co[#__co+1]=t end end RS.Heartbeat:Fire(dt) end\n" +
        "J.RS_touch=function(_,id) local o=__touch[id] if o and o.Parent then o.Touched:Fire(root) end end\n" +
        "J.RS_hum=function(_,k) return hum[k] end\n" +
        "J.RS_heal=function() hum.Health=100 end\n" +
        "`;\n" +
        "var fengariP=null;\n" +
        "function needLua(){if(window.fengari)return Promise.resolve();if(!fengariP)fengariP=new Promise(function(ok,no){var u=['https://cdn.jsdelivr.net/npm/fengari-web@0.1.4/dist/fengari-web.js','https://unpkg.com/fengari-web@0.1.4/dist/fengari-web.js'],i=0;function go(){if(i>=u.length){fengariP=null;no();return}var s=document.createElement('script');s.src=u[i++];s.onload=ok;s.onerror=function(){s.remove();go()};document.head.appendChild(s)}go()});return fengariP}\n" +
        "function toLua(c){return c.replace(/([A-Za-z_][\\w.\\[\\]]*)[ \\t]*([-+*\\/])=[ \\t]*([^;\\n]+?)(?=[ \\t]+end\\b|;|[ \\t]*--|[ \\t]*$)/gm,'$1 = $1 $2 ($3)').replace(/\\bfor\\s+([\\w\\s,]+?)\\s+in\\s+(.+?)\\s+do\\b/g,'for $1 in __it($2) do')}\n" +
        "function rsPrint(t){var e=$('po');if(e){e.textContent+=t+'\\n';e.scrollTop=1e6}}\n" +
        "function rsGet(id,i){var o=PL.objs[id];if(!o)return 0;return i<3?o.m.position.getComponent(i):i===3?o.tr:o.cc}\n" +
        "function rsSet(id,k,a,b,c){var o=PL&&PL.objs[id];if(!o)return;if(k==='pos')o.m.position.set(a,b,c);else if(k==='tr'){o.tr=a;o.m.material.transparent=a>0;o.m.material.opacity=1-a}else if(k==='cc')o.cc=a;else if(k==='col'){if(o.m.material.color)o.m.material.color.setRGB(a,b,c)}else{o.m.visible=false;o.cc=0;o.gone=1}o.box.setFromObject(o.m)}\n" +
        "function rsButton(n,fn){var b=document.createElement('button');b.textContent=n;b.onpointerdown=function(e){e.stopPropagation();fn(1)};b.onpointerup=function(e){e.stopPropagation();fn(0)};$('pb').appendChild(b)}\n" +
        "stopPlay=function(){if(!PL)return;cancelAnimationFrame(PL.raf);ED.scene.remove(PL.me);Object.keys(PL.objs).forEach(function(i){var o=PL.objs[i];o.m.material=o.mat;o.m.position.copy(o.pos);o.m.visible=o.vis});PL.ui.remove();$('ed').classList.remove('play');$('dtabs').parentNode.style.display='';PL=null;edCam();window.dispatchEvent(new Event('resize'))};\n" +
        "playGame=function(){if(!ED.scene){toast('Editor belum siap');return}stopPlay();$('ed').classList.add('play');$('dtabs').parentNode.style.display='none';window.dispatchEvent(new Event('resize'));\n" +
        "var ui=document.createElement('div');ui.id='pl';ui.innerHTML='<button class=\"dng\" style=\"left:10px;top:10px\" onclick=\"stopPlay()\">Stop</button><button style=\"right:10px;top:10px\" onclick=\"showScripts()\">Script</button><div id=\"po\"></div><div id=\"ps\"></div><div id=\"pb\"></div><div id=\"pj\"><div id=\"pk\"></div></div><button id=\"pjp\" style=\"right:28px;bottom:36px;width:78px;height:78px;border-radius:50%\">Lompat</button>';$('vp').appendChild(ui);\n" +
        "var me=new THREE.Group(),limbs=[];function box(par,w,h,d,c,x,y){var m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({color:c}));m.position.set(x,y,0);par.add(m)}box(me,2,2,1,0x0d69ac,0,0);box(me,1.2,1.2,1.2,0xf5cd30,0,1.6);\n" +
        "[[-.5,-1,0x4b974b,1],[.5,-1,0x4b974b,-1],[-1.5,1,0xf5cd30,-1],[1.5,1,0xf5cd30,1]].forEach(function(l){var g=new THREE.Group();g.position.set(l[0],l[1],0);box(g,.9,2,1,l[2],0,-1);me.add(g);limbs.push({g:g,s:l[3],arm:l[1]>0})});ED.scene.add(me);\n" +
        "var objs={},spawn=null;ED.parts.forEach(function(p){var m=ED.meshes[p.id];if(!m)return;var o={p:p,m:m,mat:m.material,pos:m.position.clone(),vis:m.visible,tr:p.tr||0,cc:p.hidden||p.canCollide===false?0:1,box:new THREE.Box3().setFromObject(m),on:false};if(m.material&&m.material.clone)m.material=m.material.clone();objs[p.id]=o;if(p.cls==='SpawnLocation'||/spawn/i.test(p.name))spawn=p});\n" +
        "var home=spawn?[spawn.pos[0],spawn.pos[1]+8,spawn.pos[2]]:[0,30,0];me.position.set(home[0],home[1],home[2]);\n" +
        "PL={ui:ui,me:me,objs:objs,mx:0,my:0,vy:0,ground:false,yaw:ED.th,pitch:.4,last:0,walk:0,lua:false};var me0=PL;\n" +
        "var j=$('pj'),jid=null,lid=null,lx=0,ly=0;\n" +
        "function stick(e){var r=j.getBoundingClientRect(),x=(e.clientX-r.left-60)/45,y=(e.clientY-r.top-60)/45,n=Math.max(1,Math.hypot(x,y));PL.mx=x/n;PL.my=y/n;$('pk').style.transform='translate('+PL.mx*40+'px,'+PL.my*40+'px)'}\n" +
        "j.onpointerdown=function(e){e.stopPropagation();jid=e.pointerId;j.setPointerCapture(jid);stick(e)};j.onpointermove=function(e){if(e.pointerId===jid)stick(e)};j.onpointerup=j.onpointercancel=function(){jid=null;PL.mx=PL.my=0;$('pk').style.transform=''};\n" +
        "ui.onpointerdown=function(e){e.stopPropagation();if(e.target===ui){lid=e.pointerId;lx=e.clientX;ly=e.clientY}};ui.onpointermove=function(e){e.stopPropagation();if(e.pointerId!==lid)return;PL.yaw-=(e.clientX-lx)*.008;PL.pitch=clamp(PL.pitch+(e.clientY-ly)*.006,-1.2,1.45);lx=e.clientX;ly=e.clientY};ui.onpointerup=function(e){e.stopPropagation();if(e.pointerId===lid)lid=null};\n" +
        "function hum(k,d){return PL.lua?window.RS_hum(k):d}\n" +
        "$('pjp').onpointerdown=function(e){e.stopPropagation();if(PL.ground)PL.vy=hum('JumpPower',50)};\n" +
        "needLua().then(function(){if(PL!==me0)return;var L=window.fengari;L.load(LUA)();ED.parts.forEach(function(p){if(objs[p.id])window.RS_tmp=[String(p.id),p.name,p.cls||'Part',p.group||''],L.load('local t=js.global.RS_tmp __part(t[0],t[1],t[2],t[3])')()});\n" +
        "(ED.remotes||[]).forEach(function(r){window.RS_tmp=[r.name,r.type||'RemoteEvent',r.parent||'ReplicatedStorage'];L.load('local t=js.global.RS_tmp __remote(t[0],t[1],t[2])')()});\n" +
        "(ED.scripts||[]).forEach(function(s){window.RS_tmp=[s.name,s.parent||'ServerScriptService'];try{L.load('local t=js.global.RS_tmp local n,p=t[0],t[1] __exec(function() local script=__script(n,p)\\n'+toLua(s.source||'')+'\\nend)')()}catch(e){rsPrint(s.name+': '+e.message)}});L.load('__join()')();PL.lua=true;var n=(ED.scripts||[]).length;rsPrint(n?'Lua aktif: '+n+' script jalan':'Lua aktif, tapi scene ini belum punya script. Tambah lewat + Fitur atau minta AI.')})\n" +
        ".catch(function(e){rsPrint('Mesin Lua gagal dimuat: '+(e&&e.message||'cek internet'))});\n" +
        "function hit(){var p=me.position,a=new THREE.Box3(new THREE.Vector3(p.x-1,p.y-3,p.z-.8),new THREE.Vector3(p.x+1,p.y+2,p.z+.8));for(var i in objs){var o=objs[i];if(o.cc&&a.intersectsBox(o.box)&&a.min.y<o.box.max.y-.0005)return o.box}return null}\n" +
        "function tick(t){if(!PL)return;var dt=Math.min(.033,(t-(PL.last||t))/1000),p=me.position;PL.last=t;\n" +
        "var sp=hum('WalkSpeed',16),s=Math.sin(PL.yaw),c=Math.cos(PL.yaw),dx=(PL.mx*c+PL.my*s)*sp*dt,dz=(-PL.mx*s+PL.my*c)*sp*dt;\n" +
        "[['x',dx],['z',dz]].forEach(function(m){p[m[0]]+=m[1];var b=hit();if(b){if(b.max.y-(p.y-3)<=2.2&&PL.ground)p.y=b.max.y+3.001;else p[m[0]]-=m[1]}});\n" +
        "if(dx||dz){me.rotation.y=Math.atan2(dx,dz);PL.walk+=dt*sp*.7}\n" +
        "limbs.forEach(function(l){l.g.rotation.x=!PL.ground?(l.arm?-2.6:.25*l.s):(dx||dz)?Math.sin(PL.walk)*.9*l.s:Math.sin(t/600)*.04*l.s});\n" +
        "PL.vy-=130*dt;var dy=PL.vy*dt;p.y+=dy;PL.ground=false;var b=hit();if(b){if(dy<0){p.y=b.max.y+3;PL.ground=true}else p.y-=dy;PL.vy=0}\n" +
        "if(PL.lua){for(var i in objs){var o=objs[i],n=!o.gone&&o.box.distanceToPoint(new THREE.Vector3(p.x,p.y-3,p.z))<.9;if(n&&!o.on)window.RS_touch(i);o.on=n}window.RS_step(dt,p.x,p.y,p.z);if(window.RS_hum('Health')<=0){window.RS_heal();p.y=-99;rsPrint('Kamu mati, respawn')}}\n" +
        "if(p.y<-60){p.set(home[0],home[1],home[2]);PL.vy=0}\n" +
        "var cp=Math.cos(PL.pitch);ED.cam.position.set(p.x+s*cp*24,p.y+2+Math.sin(PL.pitch)*24,p.z+c*cp*24);ED.cam.lookAt(p.x,p.y+2,p.z);ED.renderer.render(ED.scene,ED.cam);PL.raf=requestAnimationFrame(tick)}\n" +
        "PL.raf=requestAnimationFrame(tick)};\n" +
        "var th=document.createElement('style');th.textContent='.edtop{background:linear-gradient(180deg,#1b2233,#121725);border-bottom:1px solid #2a3550}.edtop button,.ribbon button,.win button{transition:transform .12s,background .2s}.edtop button:active,.ribbon button:active,.win button:active{transform:scale(.93)}.bplay{background:linear-gradient(135deg,#22c55e,#15803d)!important;box-shadow:0 4px 14px #22c55e55}.bpub{background:linear-gradient(135deg,#4f8cff,#7c5cff)!important;box-shadow:0 4px 14px #4f8cff55}.ribbon button{border-radius:12px}.ribbon button b{display:flex;justify-content:center;align-items:center;height:24px}.ribbon button b svg{width:22px;height:22px;color:#8fb4ff}.ribbon button.on{box-shadow:0 0 0 1px #4f8cff,0 4px 14px #4f8cff44}.dtabs button.on{color:#8fb4ff}.win{border-radius:20px;box-shadow:0 20px 60px #000a;animation:pop .2s ease-out}@keyframes pop{from{transform:translateY(16px) scale(.97);opacity:0}}.grid2{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:6px 0 14px}.grid2 button{padding:12px;border-radius:12px}';document.head.appendChild(th);\n" +
        "var cube='M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9';\n" +
        "var RI={Select:'M5 3l14 8-6 2-3 6z',Block:'M3 8h18v9H3z',Sphere:'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18',Cylinder:'M5 6c0-4 14-4 14 0v12c0 4-14 4-14 0zM5 6c0 4 14 4 14 0',Wedge:'M3 19h18V5z',Duplicate:'M8 8h12v12H8zM4 16V4h12',Delete:'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14',Focus:'M12 8a4 4 0 100 8 4 4 0 000-8M12 2v4M12 18v4M2 12h4M18 12h4',Scale:'M4 20L20 4M14 4h6v6M10 20H4v-6',Rotate:'M20 12a8 8 0 11-3-6.2M20 4v5h-5',Copy:'M9 9h11v11H9zM5 15V4h11',Paste:'M8 4H5v17h14V4h-3M8 2h8v5H8z',Align:'M4 3v18M8 7h12M8 13h8',Array:'M4 4h5v5H4zM15 4h5v5h-5zM4 15h5v5H4zM15 15h5v5h-5z',Send:'M3 11l18-8-8 18-2-8z'};\n" +
        "document.querySelectorAll('.ribbon button').forEach(function(b){var i=b.querySelector('b');if(!i)return;var t=b.textContent.replace(i.textContent,'').trim().split(' ')[0];i.innerHTML='<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linejoin=\"round\" stroke-linecap=\"round\"><path d=\"'+(RI[t]||cube)+'\"/></svg>'});\n" +
        "var _cy=cycleDock;cycleDock=function(){_cy();requestAnimationFrame(function(){window.dispatchEvent(new Event('resize'));edCam()})};\n" +
        "var TS={'Leaderboard koin':['Script','ServerScriptService','game.Players.PlayerAdded:Connect(function(p)\\n local ls = Instance.new(\"Folder\")\\n ls.Name = \"leaderstats\"\\n local c = Instance.new(\"IntValue\")\\n c.Name = \"Coins\"\\n c.Parent = ls\\n ls.Parent = p\\nend)'],\n" +
        "'Kill brick (Kill_)':['Script','ServerScriptService','for _, part in workspace:GetDescendants() do\\n if part:IsA(\"BasePart\") and part.Name:match(\"^Kill_\") then\\n  part.Touched:Connect(function(hit)\\n   local h = hit.Parent:FindFirstChildOfClass(\"Humanoid\")\\n   if h then h.Health = 0 end\\n  end)\\n end\\nend'],\n" +
        "'Speed boost (Boost_)':['Script','ServerScriptService','for _, part in workspace:GetDescendants() do\\n if part:IsA(\"BasePart\") and part.Name:match(\"^Boost_\") then\\n  part.Touched:Connect(function(hit)\\n   local h = hit.Parent:FindFirstChildOfClass(\"Humanoid\")\\n   if h then\\n    h.WalkSpeed = 40\\n    task.wait(3)\\n    h.WalkSpeed = 16\\n   end\\n  end)\\n end\\nend']};\n" +
        "function addTpl(n){var t=TS[n];ED.scripts=ED.scripts||[];if(ED.scripts.some(function(s){return s.name===n})){toast('Script sudah ada');return}ED.scripts.push({id:Date.now(),name:n,type:t[0],parent:t[1],source:t[2]});edTree();closeSheet();toast('Script ditambahkan, jangan lupa Save')}\n" +
        "function view(th_,ph){ED.th=th_;ED.ph=ph;edCam();closeSheet()}\n" +
        "function fitur(){var g={};ED.parts.forEach(function(p){if(p.group)g[p.group]=1});panel('Fitur','<b>Kamera</b><div class=\"grid2\"><button onclick=\"view(0,1.45)\">Atas</button><button onclick=\"view(0,0)\">Depan</button><button onclick=\"view(1.57,0)\">Samping</button><button onclick=\"view(.78,.6)\">Isometrik</button></div><b>Script siap pakai</b><div class=\"grid2\">'+Object.keys(TS).map(function(n){return '<button onclick=\"addTpl(\\''+n+'\\')\">'+n+'</button>'}).join('')+'</div><b>Info scene</b><p>'+ED.parts.length+' part &middot; '+Object.keys(g).length+' model &middot; '+(ED.scripts||[]).length+' script</p>')}\n" +
        "var fb=document.createElement('button');fb.textContent='+ Fitur';fb.onclick=fitur;var tb=document.querySelector('.edtop');tb.insertBefore(fb,tb.querySelector('.bpub').nextSibling);\n" +
        "var $s=document.createElement('style');$s.textContent='#xf{position:absolute;left:50%;bottom:8px;transform:translateX(-50%);z-index:15;background:#141a28f2;border:1px solid #2a3550;border-radius:16px;padding:8px 10px;width:min(440px,94%);color:#e6ecff;font-size:12px;box-shadow:0 10px 30px #0008}#xf .r{display:flex;align-items:center;gap:6px;margin:3px 0}#xf .r b{width:14px}#xf input[type=range]{flex:1;accent-color:#4f8cff}#xf button{padding:4px 9px;border-radius:9px}#xf .v{width:54px;text-align:right}#xf .ch.on{background:#4f8cff;color:#fff}.pgr{display:flex;justify-content:space-between;align-items:center;margin-top:8px}.pgr button{width:44px;height:38px;border-radius:12px}.it{display:block;width:100%;text-align:left;padding:10px;margin:4px 0;border-radius:10px}.plus{float:right;width:22px;height:22px;line-height:20px;text-align:center;border-radius:7px;background:#4f8cff33;color:#8fb4ff;font-weight:700}#ab{position:absolute;right:10px;top:10px;z-index:15}';document.head.appendChild($s);\n" +
        "function icon(d){return '<svg viewBox=\"0 0 24 24\" width=\"20\" height=\"20\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"'+d+'\"/></svg>'}\n" +
        "var XM='',XK={move:'pos',rot:'rot',scale:'size'},XS={move:[.5,1,5,10],rot:[5,15,45,90],scale:[.5,1,2,5]},XT={move:'Move',rot:'Rotate',scale:'Scale'},XSTEP={move:1,rot:15,scale:1};\n" +
        "function xform(m){if(!ED.sel){toast('Pilih part dulu');return}XM=m;var p=ED.sel,k=XK[m],o=$('xf');if(o)o.remove();o=document.createElement('div');o.id='xf';\n" +
        "var h='<div class=\"r\"><b style=\"width:auto\">'+XT[m]+' &middot; '+esc(p.name)+'</b><span style=\"flex:1\"></span>'+XS[m].map(function(s){return '<button class=\"ch'+(s===XSTEP[m]?' on':'')+'\" data-s=\"'+s+'\">'+s+(m==='rot'?'&deg;':'')+'</button>'}).join('')+'<button id=\"xa\">'+(p.anchored===false?'Unanchor':'Anchor')+'</button><button id=\"xx\">&#10005;</button></div>';\n" +
        "['X','Y','Z'].forEach(function(a,i){h+='<div class=\"r\"><b>'+a+'</b><button data-d=\"-1\" data-i=\"'+i+'\">&minus;</button><input type=\"range\" min=\"-10\" max=\"10\" step=\"1\" value=\"0\" data-i=\"'+i+'\"><button data-d=\"1\" data-i=\"'+i+'\">+</button><span class=\"v\" id=\"xv'+i+'\"></span></div>'});\n" +
        "o.innerHTML=h;$('vp').appendChild(o);o.onpointerdown=function(e){e.stopPropagation()};o.onpointermove=function(e){e.stopPropagation()};\n" +
        "function arr(){return p[k]=(p[k]||[0,0,0]).slice()}function val(){var a=arr();for(var i=0;i<3;i++)$('xv'+i).textContent=Math.round(a[i]*100)/100}\n" +
        "function set(i,v){var a=arr();a[i]=Math.round(v*1000)/1000;if(m==='scale')a[i]=Math.max(.1,a[i]);p[k]=a;edApply(p);edBox();val()}\n" +
        "val();o.querySelectorAll('.ch').forEach(function(b){b.onclick=function(){XSTEP[m]=+b.dataset.s;xform(m)}});\n" +
        "o.querySelectorAll('button[data-d]').forEach(function(b){b.onclick=function(){pushUndo();set(+b.dataset.i,arr()[+b.dataset.i]+(+b.dataset.d)*XSTEP[m]);edProps()}});\n" +
        "o.querySelectorAll('input').forEach(function(r){var i=+r.dataset.i,base=0;r.onpointerdown=function(){pushUndo();base=arr()[i]};r.oninput=function(){set(i,base+(+r.value)*XSTEP[m]/2)};r.onchange=function(){r.value=0;edProps()}});\n" +
        "$('xa').onclick=function(){toggleAnchor();xform(m)};$('xx').onclick=function(){o.remove();XM=''}}\n" +
        "edMoveTool=function(){xform('move')};edRotateTool=function(){xform('rot')};edScaleTool=function(){xform('scale')};\n" +
        "function toggleAnchor(){var l=ED.multi&&ED.multi.length?ED.multi:(ED.sel?[ED.sel]:[]);if(!l.length){toast('Pilih part dulu');return}var v=l[0].anchored===false;pushUndo();l.forEach(function(p){p.anchored=v?undefined:false});toast(v?'Anchored':'Unanchored');edProps()}\n" +
        "function grp(){var l=ED.multi&&ED.multi.length?ED.multi:(ED.sel?[ED.sel]:[]);if(!l.length){toast('Pilih part dulu');return}var n=prompt('Masukkan ke Model (kosong = keluar dari Model):',l[0].group||'Model');if(n===null)return;pushUndo();l.forEach(function(p){p.group=n.trim()||undefined});edTree();toast(l.length+' part dipindah')}\n" +
        "var _sl=edSelect;edSelect=function(p){_sl(p);if(XM&&p)xform(XM)};\n" +
        "(function(){var rb=$('rbHome'),ro=rb.querySelector('button[onclick=\"edRotateTool()\"]');[['Move','M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l-3 3M21 12l-3-3M21 12l-3 3','xform(\\'move\\')',1],['Anchor','M12 3a2 2 0 100 4 2 2 0 000-4M12 7v14M6 11H3a9 9 0 0018 0h-3','toggleAnchor()',0],['Group','M3 7h8l2 2h8v10H3z','grp()',0]].forEach(function(b){var e=document.createElement('button');e.setAttribute('onclick',b[2]);e.innerHTML='<b>'+icon(b[1])+'</b>'+b[0];rb.insertBefore(e,b[3]?ro:ro.nextSibling)})})();\n" +
        "var $t=edTree;edTree=function(){$t();document.querySelectorAll('#treeList .tr0').forEach(function(r){if(r.style.paddingLeft!=='8px')return;var n=r.textContent.replace(/^[\\u25BE\\u25B8]\\s*/,'');if(SV.indexOf(n)<0)return;var s=document.createElement('span');s.className='plus';s.textContent='+';s.onclick=function(e){e.stopPropagation();addMenu(n,0)};r.appendChild(s)})};\n" +
        "function mkp(shape,pr){return function(){edAdd(shape);var p=ED.parts[ED.parts.length-1];Object.assign(p,pr);edApply(p);edSelect(p)}}\n" +
        "function mks(n,t,par,src){return function(){ED.scripts=ED.scripts||[];ED.scripts.push({id:Date.now()+Math.random(),name:n,type:t,parent:par,source:src});edTree()}}\n" +
        "function mkr(n,t,par){return function(){ED.remotes=ED.remotes||[];ED.remotes.push({id:ED.nid++,name:n,type:t,parent:par});edTree()}}\n" +
        "function itemsFor(s){var L=[];if(s==='Workspace'){L=[['Block',mkp('Block',{})],['Sphere',mkp('Ball',{})],['Cylinder',mkp('Cylinder',{})],['Wedge',mkp('Wedge',{})],['SpawnLocation',mkp('Block',{name:'SpawnLocation',cls:'SpawnLocation',size:[6,1,6]})],['Wall',mkp('Block',{name:'Wall',size:[20,12,1]})],['Floor',mkp('Block',{name:'Floor',size:[30,1,30]})],['Pillar',mkp('Cylinder',{name:'Pillar',size:[14,2,2]})],['Ramp',mkp('Wedge',{name:'Ramp',size:[8,6,12]})],['Kill brick',mkp('Block',{name:'Kill_Brick',color:'Bright red'})],['Coin',mkp('Cylinder',{name:'Coin_1',size:[.4,3,3],color:'Bright yellow'})],['Boost pad',mkp('Block',{name:'Boost_Pad',size:[8,.5,8],color:'Cyan'})],['Door',mkp('Block',{name:'Door',size:[6,10,1],color:'Brown'})]]}\n" +
        "var def=s==='StarterPlayer'||s==='StarterGui'?['LocalScript','LocalScript']:['Script','Script'];L.push(['Script',mks('Script','Script',s==='Workspace'?'ServerScriptService':s,'print(\"Hello\")')]);if(s!=='Workspace'){L.push(['LocalScript',mks('LocalScript','LocalScript',s==='ServerScriptService'?'StarterPlayer':s,'print(\"Hello client\")')])}L.push(['ModuleScript',mks('Module','ModuleScript',s==='Workspace'?'ReplicatedStorage':s,'local M = {}\\nreturn M')],['RemoteEvent',mkr('RemoteEvent','RemoteEvent','ReplicatedStorage')],['RemoteFunction',mkr('RemoteFunction','RemoteFunction','ReplicatedStorage')],['BindableEvent',mkr('BindableEvent','BindableEvent',s)]);Object.keys(TS).forEach(function(n){L.push([n,function(){addTpl(n)}])});return L}\n" +
        "var AM={};function addMenu(s,pg){var L=AM[s]=itemsFor(s),n=Math.ceil(L.length/10);pg=Math.max(0,Math.min(n-1,pg));var h=L.slice(pg*10,pg*10+10).map(function(x,i){return '<button class=\"it\" onclick=\"addItem(\\''+s+'\\','+(pg*10+i)+')\">'+esc(x[0])+'</button>'}).join('');\n" +
        "panel('Tambah ke '+esc(s),h+'<div class=\"pgr\"><button '+(pg?'':'disabled')+' onclick=\"addMenu(\\''+s+'\\','+(pg-1)+')\">'+icon('M15 5l-7 7 7 7')+'</button><span>'+(pg+1)+' / '+n+'</span><button '+(pg<n-1?'':'disabled')+' onclick=\"addMenu(\\''+s+'\\','+(pg+1)+')\">'+icon('M9 5l7 7-7 7')+'</button></div>')}\n" +
        "function addItem(s,i){AM[s][i][1]();closeSheet();toast('Ditambahkan: '+AM[s][i][0])}\n" +
        "function getAnim(n){var s=(ED.scripts||[]).filter(function(x){return x.name==='Anim_'+n})[0],m=s&&String(s.source).match(/--\\[\\[ANIM:([\\s\\S]*?)\\]\\]/);try{return m?JSON.parse(m[1]):{part:n,keys:[],loop:true}}catch(e){return{part:n,keys:[],loop:true}}}\n" +
        "function animSrc(a){var f=function(v){return (v||[0,0,0]).join(', ')},k=a.keys.map(function(x){return '  {t = '+x.t+', pos = Vector3.new('+f(x.pos)+'), rot = Vector3.new('+f(x.rot)+')}'}).join(',\\n');\n" +
        "return '--[[ANIM:'+JSON.stringify(a)+']]\\nlocal TweenService = game:GetService(\"TweenService\")\\nlocal part = workspace:FindFirstChild(\"'+a.part+'\", true)\\nlocal keys = {\\n'+k+'\\n}\\nlocal function pose(k)\\n  return CFrame.new(k.pos) * CFrame.Angles(math.rad(k.rot.X), math.rad(k.rot.Y), math.rad(k.rot.Z))\\nend\\nif part and #keys > 1 then\\n  repeat\\n    part.CFrame = pose(keys[1])\\n    for i = 2, #keys do\\n      local dt = keys[i].t - keys[i - 1].t\\n      TweenService:Create(part, TweenInfo.new(dt, Enum.EasingStyle.Sine), {CFrame = pose(keys[i])}):Play()\\n      task.wait(dt)\\n    end\\n  until not '+(a.loop?'true':'false')+'\\nend'}\n" +
        "function writeAnim(a){ED.scripts=ED.scripts||[];var n='Anim_'+a.part,s=ED.scripts.filter(function(x){return x.name===n})[0];if(s)s.source=animSrc(a);else ED.scripts.push({id:Date.now(),name:n,type:'Script',parent:'ServerScriptService',source:animSrc(a)});edTree()}\n" +
        "function animPanel(){var p=ED.sel;if(!p){toast('Pilih part yang mau dianimasikan');return}var a=getAnim(p.name),t=a.keys.length?a.keys[a.keys.length-1].t+1:0;\n" +
        "panel('Animasi: '+esc(p.name),'<div>'+(a.keys.map(function(k,i){return '<div class=\"row sp\">t='+k.t+'s &middot; pos '+k.pos.join(', ')+' &middot; rot '+(k.rot||[0,0,0]).join(', ')+'<button onclick=\"animDel('+i+')\">&#10005;</button></div>'}).join('')||'<p>Belum ada keyframe. Atur posisi part, lalu simpan di waktu 0.</p>')+'</div>Waktu (detik)<input class=\"f\" id=\"at\" type=\"number\" step=\"0.1\" value=\"'+t+'\"><label><input type=\"checkbox\" id=\"al\" '+(a.loop?'checked':'')+'> Ulangi (loop)</label><div class=\"grid2\"><button class=\"pri\" onclick=\"animKey()\">Simpan keyframe</button><button onclick=\"closeSheet();animPlay()\">Anim Preview</button></div>')}\n" +
        "function animKey(){var p=ED.sel,a=getAnim(p.name),t=+$('at').value||0;a.loop=$('al').checked;a.keys=a.keys.filter(function(k){return k.t!==t}).concat([{t:t,pos:p.pos.slice(),rot:(p.rot||[0,0,0]).slice()}]).sort(function(x,y){return x.t-y.t});writeAnim(a);animPanel()}\n" +
        "function animDel(i){var p=ED.sel,a=getAnim(p.name);a.keys.splice(i,1);writeAnim(a);animPanel()}\n" +
        "var AN=null;function animPlay(){var p=ED.sel;if(!p){toast('Pilih part dulu');return}var a=getAnim(p.name),m=ED.meshes[p.id];if(a.keys.length<2){toast('Butuh min. 2 keyframe');return}animStop();var T=a.keys[a.keys.length-1].t,t0=performance.now(),b=document.createElement('button');b.id='ab';b.className='dng';b.textContent='Stop Anim';b.onclick=animStop;$('vp').appendChild(b);\n" +
        "function L(x,y,u){return x+(y-x)*u}function tick(now){if(!AN)return;var t=(now-t0)/1000;if(a.loop)t%=T;else if(t>T){animStop();return}var i=1;while(i<a.keys.length-1&&a.keys[i].t<t)i++;var k0=a.keys[i-1],k1=a.keys[i],u=Math.max(0,Math.min(1,(t-k0.t)/Math.max(.001,k1.t-k0.t)));m.position.set(L(k0.pos[0],k1.pos[0],u),L(k0.pos[1],k1.pos[1],u),L(k0.pos[2],k1.pos[2],u));var r0=k0.rot||[0,0,0],r1=k1.rot||[0,0,0],D=Math.PI/180;m.rotation.set(L(r0[0],r1[0],u)*D,L(r0[1],r1[1],u)*D,L(r0[2],r1[2],u)*D);AN.raf=requestAnimationFrame(tick)}\n" +
        "AN={p:p};AN.raf=requestAnimationFrame(tick)}\n" +
        "function animStop(){if(!AN)return;cancelAnimationFrame(AN.raf);edApply(AN.p);AN=null;var b=$('ab');if(b)b.remove()}\n" +
        "function scriptPreview(){panel('Script Preview',((ED.scripts||[]).map(function(s){return '<b>'+esc(s.name)+'</b> <small>'+esc(s.type)+' &middot; '+esc(s.parent)+'</small><pre style=\"white-space:pre-wrap;font-size:11px;user-select:text\">'+esc(s.source)+'</pre>'}).join('')||'Belum ada script.')+'<button class=\"pri f\" onclick=\"closeSheet();playGame()\">Jalankan di Play</button>')}\n" +
        "var _fi=fitur;fitur=function(){_fi();var b=document.querySelector('#s-x .sb');if(b)b.insertAdjacentHTML('beforeend','<b>Animasi &amp; Script</b><div class=\"grid2\"><button onclick=\"animPanel()\">Buat animasi</button><button onclick=\"closeSheet();animPlay()\">Anim Preview</button><button onclick=\"scriptPreview()\">Script Preview</button></div>')};\n" +
        "function nearestBC(r,g,b){var best='Medium stone grey',d=1e9;Object.keys(BC).forEach(function(k){var h=BC[k],R=parseInt(h.slice(1,3),16),G=parseInt(h.slice(3,5),16),B=parseInt(h.slice(5,7),16),x=(R-r)*(R-r)+(G-g)*(G-g)+(B-b)*(B-b);if(x<d){d=x;best=k}});return best}\n" +
        "function parseRbxlx(t){var doc=new DOMParser().parseFromString(t,'text/xml');if(doc.querySelector('parsererror'))throw new Error('XML tidak valid');var parts=[],scripts=[],remotes=[];\n" +
        "function P(it,n){var pr=[].slice.call(it.children).filter(function(c){return c.tagName==='Properties'})[0];return pr&&[].slice.call(pr.children).filter(function(c){return c.getAttribute('name')===n})[0]}\n" +
        "function tx(e,k){var c=e&&e.querySelector(k);return c?parseFloat(c.textContent):0}\n" +
        "function nm(it){var e=P(it,'Name');return e?e.textContent:it.getAttribute('class')}\n" +
        "var SC={Script:1,LocalScript:1,ModuleScript:1},RM={RemoteEvent:1,RemoteFunction:1,BindableEvent:1,BindableFunction:1},BP={Part:1,SpawnLocation:1,WedgePart:1,MeshPart:1,TrussPart:1,CornerWedgePart:1};\n" +
        "function walk(el,cx){[].slice.call(el.children).filter(function(c){return c.tagName==='Item'}).forEach(function(it){var cls=it.getAttribute('class'),c2={svc:cx.svc,model:cx.model};\n" +
        "if(!cx.svc){if(SV.indexOf(cls)>-1)c2.svc=cls;else return}\n" +
        "else if(cls==='Model'||cls==='Folder')c2.model=nm(it);\n" +
        "else if(BP[cls]){var cf=P(it,'CFrame'),sz=P(it,'size')||P(it,'Size'),m=function(k){return tx(cf,k)},r=[[m('R00'),m('R01'),m('R02')],[m('R10'),m('R11'),m('R12')],[m('R20'),m('R21'),m('R22')]],D=180/Math.PI,rot=[Math.atan2(-r[1][2],r[2][2])*D,Math.asin(Math.max(-1,Math.min(1,r[0][2])))*D,Math.atan2(-r[0][1],r[0][0])*D].map(function(x){return Math.round(x*100)/100});\n" +
        "var col=P(it,'Color3uint8'),n=col?(parseInt(col.textContent)>>>0):0,cr=(n>>16)&255,cg=(n>>8)&255,cb=n&255,c3=P(it,'Color');if(!col&&c3){cr=tx(c3,'R')*255;cg=tx(c3,'G')*255;cb=tx(c3,'B')*255}\n" +
        "var sh=P(it,'shape')||P(it,'Shape'),sv=sh?parseInt(sh.textContent):1,shape=cls==='WedgePart'||cls==='CornerWedgePart'?'Wedge':sv===0?'Ball':sv===2?'Cylinder':'Block',an=P(it,'Anchored'),cc=P(it,'CanCollide'),tr=P(it,'Transparency');\n" +
        "var p={name:nm(it),cls:cls==='SpawnLocation'?'SpawnLocation':'Part',shape:shape,pos:[m('X'),m('Y'),m('Z')].map(function(x){return Math.round(x*1000)/1000}),size:[tx(sz,'X')||4,tx(sz,'Y')||1,tx(sz,'Z')||2],rot:rot,color:nearestBC(cr,cg,cb),tr:tr?parseFloat(tr.textContent)||0:0,material:'Plastic'};if(cx.model)p.group=cx.model;if(an&&an.textContent==='false')p.anchored=false;if(cc&&cc.textContent==='false')p.canCollide=false;parts.push(p)}\n" +
        "else if(SC[cls]){var s=P(it,'Source'),sv2=cx.svc==='Workspace'?'ServerScriptService':cx.svc;if(cls==='LocalScript'&&sv2!=='StarterPlayer'&&sv2!=='StarterGui')sv2='StarterPlayer';scripts.push({id:Date.now()+Math.random(),name:nm(it),type:cls,parent:sv2,source:s?s.textContent:''})}\n" +
        "else if(RM[cls])remotes.push({id:0,name:nm(it),type:cls,parent:cx.svc==='Workspace'?'ReplicatedStorage':cx.svc});\n" +
        "walk(it,c2)})}\n" +
        "walk(doc.documentElement,{});return{parts:parts,scripts:scripts,remotes:remotes}}\n" +
        "function luaMeta(path,text){var b=path.split('/').pop().replace(/\\.(lua|luau|txt)$/i,''),ty='Script';if(/\\.server$/i.test(b))b=b.replace(/\\.server$/i,'');else if(/\\.client$/i.test(b)){b=b.replace(/\\.client$/i,'');ty='LocalScript'}else if(/\\n\\s*return\\s+[\\w.{]+\\s*$/.test('\\n'+text.trim()))ty='ModuleScript';else if(/LocalPlayer/.test(text))ty='LocalScript';\n" +
        "return{id:Date.now()+Math.random(),name:b,type:ty,parent:ty==='Script'?'ServerScriptService':ty==='LocalScript'?'StarterPlayer':'ReplicatedStorage',source:text}}\n" +
        "function entKind(e){var l=e.path.toLowerCase();return e.bin?'bin':/\\.rbxlx$/.test(l)||/\\.json$/.test(l)?'scene':'script'}\n" +
        "var IM=null,IS={},IF='all';\n" +
        "function openFile(){Android.pickFile()}\n" +
        "function openFolder(){panel('Open Folder','<p>Pilih sumber:</p><button class=\"pri f\" onclick=\"closeSheet();Android.openFolder()\">Folder di HP</button><button class=\"f\" onclick=\"closeSheet();Android.pickZip()\">File ZIP</button><p class=\"muted small\">Dibaca: .rbxlx, .json, .lua, .luau, .txt. File lain diabaikan.</p>')}\n" +
        "function impShow(p){if(typeof p==='string'){toast(p);return}if(p.bad){panel('Format tidak didukung','<p>Open File hanya menerima <b>.rbxl</b> dan <b>.rbxlx</b>. Untuk .lua/.json pakai Open Folder atau ZIP.</p>');return}\n" +
        "IM=p;IS={};IF='all';p.entries.forEach(function(e,i){e.k=entKind(e);IS[i]=e.k!=='bin'&&!e.big});impList()}\n" +
        "function impList(){var p=IM,rows=p.entries.map(function(e,i){return[e,i]}).filter(function(x){return IF==='all'||x[0].k===IF});\n" +
        "var chips=['all','scene','script'].map(function(f){return '<button class=\"ch'+(IF===f?' on':'')+'\" style=\"padding:6px 12px;border-radius:10px\" onclick=\"IF=\\''+f+'\\';impList()\">'+({all:'Semua',scene:'Scene',script:'Script'})[f]+'</button>'}).join(' ');\n" +
        "var n=Object.keys(IS).filter(function(k){return IS[k]}).length;\n" +
        "panel('Import: '+esc(p.name),'<div class=\"row\" style=\"gap:6px;margin-bottom:8px\">'+chips+'</div><div style=\"max-height:46vh;overflow:auto\">'+(rows.map(function(x){var e=x[0],i=x[1],dis=e.k==='bin'||e.big;return '<label class=\"it\"><input type=\"checkbox\" '+(IS[i]?'checked':'')+(dis?' disabled':'')+' onchange=\"IS['+i+']=this.checked;impCount()\"> '+esc(e.path)+' <small>'+({scene:'Scene',script:'Script',bin:'Binary project (diproses editor, maks. 20 MB)',raw:'File asli (hanya untuk publish, terlalu besar untuk editor)'})[e.k]+(e.big?' - terlalu besar':'')+'</small></label>'}).join('')||'<p>Tidak ada file yang cocok.</p>')+'</div><button class=\"pri f\" id=\"impB\" onclick=\"impGo()\">Import ('+n+')</button>')}\n" +
        "function impCount(){var n=Object.keys(IS).filter(function(k){return IS[k]}).length;$('impB').textContent='Import ('+n+')'}\n" +
        "var IMPORT_PENDING=null;function impGo(){var sc=null,scr=[],bad=0,title=IM.name.replace(/\\.\\w+$/ ,'');\n" +
        "IM.entries.forEach(function(e,i){if(!IS[i])return;try{if(e.k==='scene'){var s;if(/\\.json$/i.test(e.path)){var j=JSON.parse(e.text);s={parts:Array.isArray(j)?j:j.parts||[],scripts:j.scripts||[],remotes:j.remotes||[]};s.parts=s.parts.filter(function(x){return x&&x.pos&&x.size})}else s=parseRbxlx(e.text);if(!s.parts.length&&!s.scripts.length&&!s.remotes.length){bad++;return}if(!sc)sc=s;else{sc.parts=sc.parts.concat(s.parts);sc.scripts=sc.scripts.concat(s.scripts);sc.remotes=sc.remotes.concat(s.remotes)}}else if(e.k==='script')scr.push(luaMeta(e.path,e.text||''))}catch(x){bad++}});\n" +
        "if(!sc&&!scr.length){toast('Tidak ada yang bisa di-import'+(bad?' ('+bad+' gagal dibaca)':''));return}\n" +
        "IMPORT_PENDING={scene:sc,scripts:scr,title:title,bad:bad};closeSheet();panel('Project siap','<div class=\"muted small\">File berhasil dibaca. Mau langsung publish ke Roblox atau edit project dulu?</div><div class=\"grid2\" style=\"margin-top:14px\"><button class=\"pri\" onclick=\"finishImport(\\'edit\\')\">Edit dulu</button><button class=\"bpub\" onclick=\"finishImport(\\'publish\\')\">Langsung Publish</button></div><div class=\"muted small\" style=\"margin-top:8px\">Publish akan membuka pengaturan tujuan dan konfirmasi. Tidak ada yang dipublikasikan tanpa konfirmasi.</div>') }\n" +
        "function finishImport(mode){var q=IMPORT_PENDING;if(!q)return;var sc=q.scene,scr=q.scripts||[];if(sc||!ED.open){edOpen(q.title,sc&&sc.parts.length?sc.parts:tplParts(TPL[0]));ED.scripts=sc?sc.scripts:[];ED.remotes=sc?sc.remotes.map(function(r){r.id=ED.nid++;return r}):[]}ED.scripts=(ED.scripts||[]).concat(scr);ED.dirty=true;edTree();saveScene();IMPORT_PENDING=null;toast('Import selesai: '+(sc?sc.parts.length:0)+' part, '+ED.scripts.length+' script'+(q.bad?', '+q.bad+' gagal':''));if(mode==='publish'){setTimeout(function(){openPublish()},120)}}\n" +
        "function lz4(s,o,n,dl){var d=new Uint8Array(dl),p=0,e=o+n;while(o<e){var t=s[o++],l=t>>4;if(l===15){var b;do{b=s[o++];l+=b}while(b===255)}for(var i=0;i<l;i++)d[p++]=s[o++];if(o>=e)break;var f=s[o]|s[o+1]<<8;o+=2;var m=t&15;if(m===15){var c;do{c=s[o++];m+=c}while(c===255)}m+=4;for(var k=0;k<m;k++){d[p]=d[p-f];p++}}return d}\n" +
        "function zs(b){if(!window.fzstd)throw new Error('Dekoder ZSTD tidak tersedia');return window.fzstd.decompress(b)}\n" +
        "var CR={2:[1,0,0,0,1,0,0,0,1],3:[1,0,0,0,0,-1,0,1,0],5:[1,0,0,0,-1,0,0,0,-1],6:[1,0,0,0,0,1,0,-1,0],7:[0,1,0,1,0,0,0,0,-1],9:[0,0,1,1,0,0,0,1,0],10:[0,-1,0,1,0,0,0,0,1],12:[0,0,-1,1,0,0,0,-1,0],13:[0,1,0,0,0,1,1,0,0],14:[0,0,-1,0,1,0,1,0,0],16:[0,-1,0,0,0,-1,1,0,0],17:[0,0,1,0,-1,0,1,0,0],20:[-1,0,0,0,1,0,0,0,-1],21:[-1,0,0,0,0,1,0,1,0],23:[-1,0,0,0,-1,0,0,0,1],24:[-1,0,0,0,0,-1,0,-1,0],25:[0,1,0,-1,0,0,0,0,1],27:[0,0,-1,-1,0,0,0,1,0],28:[0,-1,0,-1,0,0,0,0,-1],30:[0,0,1,-1,0,0,0,-1,0],31:[0,1,0,0,0,-1,-1,0,0],32:[0,0,1,0,1,0,-1,0,0],34:[0,-1,0,0,0,1,-1,0,0],35:[0,0,-1,0,-1,0,-1,0,0]};\n" +
        "function parseRbxl(b64){var bin=atob(b64),u=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);\n" +
        "if(String.fromCharCode.apply(null,u.slice(0,8))!=='<roblox!')throw new Error('Bukan file RBXL');var o=32,cls={},inst={},TD=new TextDecoder();\n" +
        "function chunks(){var r=[];while(o+16<=u.length){var nm=String.fromCharCode(u[o],u[o+1],u[o+2],u[o+3]),dv=new DataView(u.buffer,o+4,12),cl=dv.getUint32(0,true),ul=dv.getUint32(4,true);o+=16;var d=cl?((u[o]===40&&u[o+1]===181&&u[o+2]===47&&u[o+3]===253)?zs(u.subarray(o,o+cl)):lz4(u,o,cl,ul)):u.slice(o,o+ul);o+=cl||ul;r.push([nm,d]);if(nm.charAt(0)==='E'&&nm.charAt(1)==='N')break}return r}\n" +
        "function rd(d){var dv=new DataView(d.buffer,d.byteOffset,d.byteLength),p=0;return{dv:dv,d:d,get p(){return p},set p(v){p=v},u32:function(){var v=dv.getUint32(p,true);p+=4;return v},u8:function(){return d[p++]},str:function(){var l=dv.getUint32(p,true);p+=4;var s=TD.decode(d.subarray(p,p+l));p+=l;return s},\n" +
        "il:function(n){var a=new Array(n),b=p;for(var i=0;i<n;i++)a[i]=((d[b+i]<<24)|(d[b+n+i]<<16)|(d[b+2*n+i]<<8)|d[b+3*n+i])>>>0;p+=4*n;return a},\n" +
        "zz:function(n){return this.il(n).map(function(v){return(v>>>1)^-(v&1)})},\n" +
        "fl:function(n){var b=new DataView(new ArrayBuffer(4));return this.il(n).map(function(v){b.setUint32(0,((v>>>1)|((v&1)<<31))>>>0);return b.getFloat32(0)})}}}\n" +
        "var ch=chunks();ch.forEach(function(c){if(c[0]==='INST'){var r=rd(c[1]),id=r.u32(),nm=r.str();r.u8();var n=r.u32(),refs=r.zz(n),a=0;refs=refs.map(function(v){a+=v;return a});cls[id]={name:nm,refs:refs};refs.forEach(function(x){inst[x]={cls:nm,pr:{},kids:[],par:-1}})}});\n" +
        "ch.forEach(function(c){if(c[0]!=='PROP')return;try{var r=rd(c[1]),id=r.u32(),pn=r.str(),ty=r.u8(),ci=cls[id];if(!ci)return;var n=ci.refs.length,v=null;\n" +
        "if(ty===1){v=[];for(var i=0;i<n;i++)v.push(r.str())}else if(ty===2){v=[];for(i=0;i<n;i++)v.push(r.u8()===1)}else if(ty===3)v=r.zz(n);else if(ty===4)v=r.fl(n);else if(ty===18)v=r.il(n);else if(ty===14){var x=r.fl(n),y=r.fl(n),z=r.fl(n);v=x.map(function(a,i){return[a,y[i],z[i]]})}\n" +
        "else if(ty===26){var R=c[1].subarray(r.p,r.p+n),G=c[1].subarray(r.p+n,r.p+2*n),B=c[1].subarray(r.p+2*n,r.p+3*n);v=[];for(i=0;i<n;i++)v.push([R[i],G[i],B[i]])}\n" +
        "else if(ty===16){var rots=[];for(i=0;i<n;i++){var t=r.u8();if(t===0){var m=[];for(var k=0;k<9;k++){m.push(r.dv.getFloat32(r.p,true));r.p+=4}rots.push(m)}else rots.push(CR[t]||CR[2])}var X=r.fl(n),Y=r.fl(n),Z=r.fl(n);v=rots.map(function(m,i){return{p:[X[i],Y[i],Z[i]],r:m}})}\n" +
        "if(v)ci.refs.forEach(function(ref,i){inst[ref].pr[pn]=v[i]})}catch(e){}});\n" +
        "ch.forEach(function(c){if(c[0]==='PRNT'){var r=rd(c[1]);r.u8();var n=r.u32(),ca=0,pa=0,cs=r.zz(n).map(function(v){ca+=v;return ca}),ps=r.zz(n).map(function(v){pa+=v;return pa});cs.forEach(function(k,i){var q=inst[k];if(!q)return;q.par=ps[i];if(inst[ps[i]])inst[ps[i]].kids.push(q)})}});\n" +
        "var parts=[],scripts=[],remotes=[],SC={Script:1,LocalScript:1,ModuleScript:1},RM={RemoteEvent:1,RemoteFunction:1,BindableEvent:1,BindableFunction:1},BP={Part:1,SpawnLocation:1,WedgePart:1,MeshPart:1,TrussPart:1,CornerWedgePart:1};\n" +
        "function walk(q,cx){q.kids.forEach(function(it){var cl=it.cls,pr=it.pr,c2={svc:cx.svc,model:cx.model},nm=pr.Name||cl;\n" +
        "if(!cx.svc){if(cl==='DataModel')c2.svc=null;else if(SV.indexOf(cl)>-1)c2.svc=cl;else if(!cx.root)c2.svc='Workspace';else return}\n" +
        "else if(cl==='Model'||cl==='Folder')c2.model=nm;\n" +
        "else if(BP[cl]){var cf=pr.CFrame||{p:[0,0,0],r:CR[2]},r=cf.r,D=180/Math.PI,rot=[Math.atan2(-r[5],r[8])*D,Math.asin(Math.max(-1,Math.min(1,r[2])))*D,Math.atan2(-r[1],r[0])*D].map(function(x){return Math.round(x*100)/100}),sz=pr.size||pr.Size||[4,1,2],col=pr.Color3uint8||[163,162,165],sv=pr.shape!=null?pr.shape:1;\n" +
        "var p={name:nm,cls:cl==='SpawnLocation'?'SpawnLocation':'Part',shape:cl==='WedgePart'||cl==='CornerWedgePart'?'Wedge':sv===0?'Ball':sv===2?'Cylinder':'Block',pos:cf.p.map(function(x){return Math.round(x*1000)/1000}),size:sz,rot:rot,color:nearestBC(col[0],col[1],col[2]),tr:pr.Transparency||0,material:'Plastic'};if(cx.model)p.group=cx.model;if(pr.Anchored===false)p.anchored=false;if(pr.CanCollide===false)p.canCollide=false;parts.push(p)}\n" +
        "else if(SC[cl]){var sv2=cx.svc==='Workspace'?'ServerScriptService':cx.svc;if(cl==='LocalScript'&&sv2!=='StarterPlayer'&&sv2!=='StarterGui')sv2='StarterPlayer';scripts.push({id:Date.now()+Math.random(),name:nm,type:cl,parent:sv2,source:pr.Source||''})}\n" +
        "else if(RM[cl])remotes.push({id:0,name:nm,type:cl,parent:cx.svc==='Workspace'?'ReplicatedStorage':cx.svc});\n" +
        "walk(it,c2)})}\n" +
        "Object.keys(inst).forEach(function(k){var q=inst[k];if(q.par===-1){var h={kids:[q]};walk(h,{root:q.cls!=='DataModel'})}});\n" +
        "return{parts:parts,scripts:scripts,remotes:remotes}}\n" +
        "var TH={'Studio Dark':null,'Studio Light':{bg:'#f4f6fb',pn:'#ffffff',pn2:'#eef2f8',ln:'#d4dae6',tx:'#121826',mt:'#6b7280',ac:'#3b7cff'},'High Contrast':{bg:'#000',pn:'#0a0a0a',pn2:'#161616',ln:'#6b6b6b',tx:'#fff',mt:'#c8c8c8',ac:'#4da3ff'},'Retro 2013':{bg:'#e6e9ee',pn:'#fff',pn2:'#eceff4',ln:'#b9bec9',tx:'#1c2230',mt:'#5b6475',ac:'#1f6fd1'},'Catppuccin Mocha':{bg:'#1e1e2e',pn:'#181825',pn2:'#313244',ln:'#45475a',tx:'#cdd6f4',mt:'#a6adc8',ac:'#89b4fa'},'One Dark Pro':{bg:'#21252b',pn:'#282c34',pn2:'#2c313a',ln:'#3e4451',tx:'#abb2bf',mt:'#7f8794',ac:'#61afef'},'Ros\\u00e9 Pine':{bg:'#191724',pn:'#1f1d2e',pn2:'#26233a',ln:'#403d52',tx:'#e0def4',mt:'#908caa',ac:'#ebbcba'},'Rose Vampire':{bg:'#120a0e',pn:'#1a0f14',pn2:'#26151c',ln:'#43232e',tx:'#f3dde3',mt:'#a8808c',ac:'#e11d48'}};\n" +
        "function setTheme(n){var t=TH[n],s=document.documentElement.style;['bg','pn','pn2','ln','tx','mt','ac'].forEach(function(k){if(t)s.setProperty('--'+k,t[k]);else s.removeProperty('--'+k)});if(t)s.setProperty('--accent',t.ac);else s.removeProperty('--accent');Android.save('theme',n);toast('Tema: '+n)}\n" +
        "try{var tn=ld('theme');if(tn&&TH[tn])setTheme(tn)}catch(e){}\n" +
        "entKind=function(e){var l=e.path.toLowerCase();if(e.rawKey&&!e.b64)return 'raw';return e.bin?'bin':/\\.(rbxlx|rbxl|rbxm|json)$/.test(l)?'scene':'script'};\n" +
        "var _ig=impGo;impGo=function(){var btn=$('impB');if(btn){btn.disabled=true;btn.textContent='Menyiapkan import...'}var progress=IM.entries.some(function(e,i){return IS[i]&&e.b64&&!e.text});if(progress)toast('Memproses file project besar. Jangan tutup aplikasi...');setTimeout(function(){var rk=null,ed=0;IM.entries.forEach(function(e,i){if(!IS[i])return;if(e.rawKey&&!rk)rk=e.rawKey;if(e.k==='raw')return;ed++;if(e.b64&&!e.text){try{var s=parseRbxl(e.b64);e.text=JSON.stringify(s);e.path=e.path.replace(/\\.rbxm?$/i,'')+'.json'}catch(x){toast('RBXL gagal dibaca: '+x.message);IS[i]=false;ed--}}});if(ed)_ig();else closeSheet();if(rk){ED.rawKey=rk;if(ED.open&&ed)saveScene();if(!ed){toast('File asli tersimpan. Pilih sumber File Asli untuk publish.');setTimeout(function(){openSheet('set');var bs=document.querySelectorAll('#pubSrcSeg button');pubSrc('raw',bs[2]);var sl=$('pubRawSel');if(sl)sl.value=rk},250)}else toast('File asli disimpan. Publish: pilih File Asli agar semua isinya ikut')}},60)};\n" +
        "var GR=null,GE={};\n" +
        "function gcol(r,g,b,a){return 'rgba('+Math.round(r*255)+','+Math.round(g*255)+','+Math.round(b*255)+','+a+')'}\n" +
        "function guiNew(id,c){var e=null;if(c==='ScreenGui'){e=document.createElement('div');e.style.cssText='position:absolute;inset:0;pointer-events:none'}else if(c==='Frame'||c==='TextLabel'||c==='TextButton'||c==='ScrollingFrame'||c==='ImageLabel'){e=document.createElement(c==='TextButton'?'button':'div');e.style.cssText='position:absolute;box-sizing:border-box;margin:0;padding:0;border:0;font-family:sans-serif;color:#000;display:flex;align-items:center;justify-content:center;text-align:center;overflow:hidden;pointer-events:'+(c==='TextButton'?'auto':'none');e.dataset.bg='1,1,1,1'}\n" +
        "GE[id]={e:e,c:c,bg:[1,1,1],bt:c==='Frame'||c==='TextButton'||c==='TextLabel'?0:1};if(e&&c!=='ScreenGui'){e.style.background='#fff'}}\n" +
        "function guiParent(id,pid){var g=GE[id];if(!g)return;if(g.c==='UICorner'||g.c==='UIStroke'){g.par=pid;return}if(!g.e)return;var p=pid&&GE[pid]&&GE[pid].e;(p||GR).appendChild(g.e)}\n" +
        "function guiOn(id){var g=GE[id];if(g&&g.e)g.e.onclick=function(){window.RS_click(id)}}\n" +
        "function gudim(g,k,a,b,c2,d){var e=g.e;if(!e)return;var s=e.style;if(k==='Size'){s.width='calc('+a*100+'% + '+b+'px)';s.height='calc('+c2*100+'% + '+d+'px)'}else{s.left='calc('+a*100+'% + '+b+'px)';s.top='calc('+c2*100+'% + '+d+'px)'}}\n" +
        "function guiSet(id,k,a,b,c2,d){var g=GE[id];if(!g)return;var e=g.e,s=e&&e.style;\n" +
        "if(g.c==='UICorner'&&k==='CornerRadius'){var p=GE[g.par];if(p&&p.e)p.e.style.borderRadius=a?(a*50+'%'):(b+'px');return}\n" +
        "if(g.c==='UIStroke'){g[k]=a;var p2=GE[g.par];if(p2&&p2.e){var q=g.Color||[1,1,1];p2.e.style.boxShadow='inset 0 0 0 '+(g.Thickness||1)+'px '+gcol(q[0],q[1],q[2],1-(g.Transparency||0))}return}\n" +
        "if(!e)return;\n" +
        "if(k==='Size'||k==='Position')gudim(g,k,a,b,c2,d);\n" +
        "else if(k==='AnchorPoint')s.transform='translate('+(-a*100)+'%,'+(-b*100)+'%)';\n" +
        "else if(k==='BackgroundColor3'){g.bg=[a,b,c2];s.background=gcol(a,b,c2,1-g.bt)}\n" +
        "else if(k==='BackgroundTransparency'){g.bt=a;s.background=gcol(g.bg[0],g.bg[1],g.bg[2],1-a)}\n" +
        "else if(k==='Text')e.textContent=a;\n" +
        "else if(k==='TextColor3')s.color=gcol(a,b,c2,1);\n" +
        "else if(k==='TextSize')s.fontSize=a+'px';\n" +
        "else if(k==='TextScaled'){if(a)s.fontSize='3.6vmin'}\n" +
        "else if(k==='Visible')s.display=a?'flex':'none';\n" +
        "else if(k==='ZIndex')s.zIndex=a;\n" +
        "else if(k==='Rotation')s.rotate=a+'deg'}\n" +
        "function guiSetStroke(id,k,a,b,c2){var g=GE[id];if(!g)return;if(k==='Color')g.Color=[a,b,c2];else g[k]=a;guiSet(id,'x')}\n" +
        "var _pg=playGame;playGame=function(){_pg();var ui=$('pl');if(!ui||!PL)return;var me0=PL;\n" +
        "GR=document.createElement('div');GR.style.cssText='position:absolute;inset:0;pointer-events:none;z-index:17';ui.insertBefore(GR,ui.firstChild);GE={};\n" +
        "var st=ui.querySelector('button.dng');st.style.cssText='left:50%;transform:translateX(-50%);top:8px;background:#e5484d;color:#fff;padding:6px 16px;border-radius:14px';st.textContent='Stop';\n" +
        "var fps=document.createElement('span');fps.style.cssText='position:absolute;top:14px;left:calc(50% + 56px);color:#fff;font:12px monospace;text-shadow:0 1px 3px #000';ui.appendChild(fps);\n" +
        "var mb=document.createElement('button');mb.style.cssText='left:10px;top:8px;width:38px;height:38px;border-radius:12px;background:#0007;color:#fff';mb.innerHTML=icon('M4 6h16M4 12h16M4 18h16');mb.onclick=function(){leaveAsk()};ui.appendChild(mb);\n" +
        "var nt=document.createElement('div');nt.style.cssText='position:absolute;color:#fff;font:bold 12px sans-serif;text-shadow:0 1px 3px #000;transform:translate(-50%,-100%);pointer-events:none;z-index:16';nt.textContent='Player';ui.appendChild(nt);\n" +
        "var sp=document.createElement('div');sp.style.cssText='position:absolute;left:50%;top:52px;transform:translateX(-50%);background:#101522ee;color:#fff;padding:6px 14px;border-radius:16px;font-size:12px;z-index:30';sp.textContent='Starting Play...';ui.appendChild(sp);setTimeout(function(){sp.remove()},900);\n" +
        "var fr=0,t0=performance.now(),V=new THREE.Vector3();(function lp(now){if(PL!==me0)return;fr++;if(now-t0>=1000){fps.textContent=fr+' fps';fr=0;t0=now}var r=$('vp').getBoundingClientRect();V.copy(me0.me.position);V.y+=3.6;V.project(ED.cam);nt.style.left=(V.x*.5+.5)*r.width+'px';nt.style.top=(-V.y*.5+.5)*r.height+'px';nt.style.display=V.z<1?'block':'none';requestAnimationFrame(lp)})(performance.now())};\n" +
        "function leaveAsk(){var d=document.createElement('div');d.style.cssText='position:absolute;inset:0;background:#000a;z-index:40;display:flex;align-items:center;justify-content:center;pointer-events:auto';d.innerHTML='<div style=\"background:#1c2230;color:#fff;padding:18px;border-radius:16px;text-align:center\"><p style=\"margin:0 0 14px\">Are you sure you want to leave?</p><button style=\"position:static;padding:10px 22px;border-radius:12px;background:#3b7cff;color:#fff;margin:4px\" id=\"lvY\">Leave</button><button style=\"position:static;padding:10px 18px;border-radius:12px;margin:4px\" id=\"lvN\">Don\\'t Leave</button></div>';$('pl').appendChild(d);$('lvN').onclick=function(){d.remove()};$('lvY').onclick=function(){stopPlay()}}\n" +
        "var $c=document.createElement('style');$c.textContent='#xf{bottom:54px}#bb{position:absolute;left:50%;bottom:8px;transform:translateX(-50%);z-index:14;display:flex;gap:6px;background:#141a28f2;border:1px solid #2a3550;border-radius:14px;padding:6px 8px}#bb button{padding:6px 10px;border-radius:10px;font-size:12px}#ed.play #bb{display:none}#kb{position:absolute;left:50%;bottom:6px;transform:translateX(-50%);background:#10141fee;border-radius:12px;padding:6px;z-index:25;display:none;pointer-events:auto}#kb div{display:flex;justify-content:center;gap:3px;margin:3px 0}#kb button{position:static!important;min-width:30px;height:30px;border-radius:7px;background:#2a3350;color:#fff;font-size:12px}#kb button.dn{background:#4f8cff}#ob{position:fixed;inset:0;z-index:1200;background:#080b14f2;display:flex;align-items:center;justify-content:center}#ob .cd{background:var(--pn);color:var(--tx);border-radius:20px;padding:18px;width:min(520px,92%);max-height:90%;overflow:auto}#ob .g3{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:12px 0}#ob .g3 button{padding:14px 6px;border-radius:12px}';document.head.appendChild($c);\n" +
        "var SNAP={g:+(ld('snapg')||1),r:+(ld('snapr')||15)};XSTEP.move=SNAP.g;XSTEP.rot=SNAP.r;\n" +
        "function snapPanel(){panel('Controls / Snap','<b>Grid snap (stud)</b><div class=\"grid2\">'+[.25,.5,1,2,4].map(function(v){return '<button class=\"'+(SNAP.g===v?'pri':'')+'\" onclick=\"setSnap(\\'g\\','+v+')\">'+v+'</button>'}).join('')+'</div><b>Rotate snap (derajat)</b><div class=\"grid2\">'+[5,15,30,45,90].map(function(v){return '<button class=\"'+(SNAP.r===v?'pri':'')+'\" onclick=\"setSnap(\\'r\\','+v+')\">'+v+'&deg;</button>'}).join('')+'</div><b>Ruang transform</b><div class=\"grid2\"><button class=\"'+(ED.space==='local'?'':'pri')+'\" onclick=\"ED.space=\\'global\\';snapPanel()\">Global</button><button class=\"'+(ED.space==='local'?'pri':'')+'\" onclick=\"ED.space=\\'local\\';snapPanel()\">Local</button></div>')}\n" +
        "function setSnap(k,v){SNAP[k]=v;Android.save('snap'+k,String(v));XSTEP[k==='g'?'move':'rot']=v;if(k==='g')XSTEP.scale=Math.min(v,1);snapPanel()}\n" +
        "function ungroup(){var l=ED.multi&&ED.multi.length?ED.multi:(ED.sel?[ED.sel]:[]);if(!l.length)return;pushUndo();l.forEach(function(p){p.group=undefined});edTree();toast('Keluar dari Model')}\n" +
        "function lockSel(){if(!ED.sel)return;ED.sel.locked=!ED.sel.locked;toast(ED.sel.locked?'Locked':'Unlocked')}\n" +
        "function bbar(){var o=$('bb');if(o)o.remove();if(!ED.sel||$('ed').classList.contains('play'))return;o=document.createElement('div');o.id='bb';var B=[[(ED.space==='local'?'Local':'Global'),\"ED.space=ED.space==='local'?'global':'local';bbar()\"],['Snap','snapPanel()'],['Lock','lockSel()'],['Group','grp()'],['Ungroup','ungroup()'],['Delete','edDel()']];o.innerHTML=B.map(function(b){return '<button onclick=\"'+b[1]+'\">'+b[0]+'</button>'}).join('');o.onpointerdown=function(e){e.stopPropagation()};$('vp').appendChild(o)}\n" +
        "var _sb=edSelect;edSelect=function(p){_sb(p);bbar()};\n" +
        "function rigR6(){var P=[['Head',[2,1,1],[10,4.5,0],'Bright yellow'],['Torso',[2,2,1],[10,3,0],'Bright blue'],['Left Arm',[1,2,1],[8.5,3,0],'Bright yellow'],['Right Arm',[1,2,1],[11.5,3,0],'Bright yellow'],['Left Leg',[1,2,1],[9.5,1,0],'Bright green'],['Right Leg',[1,2,1],[10.5,1,0],'Bright green']];pushUndo();P.forEach(function(x){edAdd('Block');var p=ED.parts[ED.parts.length-1];Object.assign(p,{name:x[0],size:x[1],pos:x[2],color:x[3],group:'Rig'});edApply(p)});edTree();toast('Rig R6 ditambahkan')}\n" +
        "var _if=itemsFor;itemsFor=function(s){var L=_if(s);if(s==='Workspace')L.push(['Rig R6',rigR6]);return L};\n" +
        "function perfPanel(){var n=0,t0=performance.now();(function f(t){n++;if(t-t0<1000){requestAnimationFrame(f);return}var i=ED.renderer.info.render;panel('Performa','<p>FPS: <b>'+n+'</b></p><p>Draw calls: <b>'+i.calls+'</b> &middot; Segitiga: <b>'+i.triangles+'</b></p><p>Part: <b>'+ED.parts.length+'</b> &middot; Script: <b>'+(ED.scripts||[]).length+'</b> &middot; Remote: <b>'+(ED.remotes||[]).length+'</b></p><p class=\"muted small\">Tidak ada batas jumlah Part dari aplikasi. Performa bergantung pada perangkat dan kompleksitas scene.</p>')})(t0)}\n" +
        "var _f3=fitur;fitur=function(){_f3();var b=document.querySelector('#s-x .sb');if(b)b.insertAdjacentHTML('beforeend','<b>Alat</b><div class=\"grid2\"><button onclick=\"snapPanel()\">Controls / Snap</button><button onclick=\"perfPanel()\">Performa</button></div>')};\n" +
        "var KR=['1234567890','QWERTYUIOP','ASDFGHJKL','ZXCVBNM'],KH={};\n" +
        "function sendKey(n,d){KH[n]=d;try{window.RS_key(n,d)}catch(e){}}\n" +
        "function kbToggle(){var k=$('kb');if(k)k.style.display=k.style.display==='block'?'none':'block'}\n" +
        "var _pg2=playGame;playGame=function(){_pg2();var ui=$('pl');if(!ui||!PL)return;var me0=PL;\n" +
        "var k=document.createElement('div');k.id='kb';k.innerHTML=KR.map(function(r){return '<div>'+r.split('').map(function(c){return '<button data-k=\"'+c+'\">'+c+'</button>'}).join('')+'</div>'}).join('')+'<div><button data-k=\"Space\" style=\"min-width:140px\">Space</button><button data-k=\"LeftShift\">Shift</button><button data-k=\"LeftControl\">Ctrl</button><button id=\"lmb\">LMB</button><button id=\"rmb\">RMB</button></div>';ui.appendChild(k);\n" +
        "k.querySelectorAll('button[data-k]').forEach(function(b){b.onpointerdown=function(e){e.stopPropagation();b.classList.add('dn');sendKey(b.dataset.k,1)};b.onpointerup=b.onpointerleave=function(){if(b.classList.contains('dn')){b.classList.remove('dn');sendKey(b.dataset.k,0)}}});\n" +
        "['lmb','rmb'].forEach(function(id,i){var b=$(id);b.onpointerdown=function(e){e.stopPropagation();window.RS_mouse(i?'MouseButton2':'MouseButton1',1)};b.onpointerup=function(){window.RS_mouse(i?'MouseButton2':'MouseButton1',0)}});\n" +
        "var kb=document.createElement('button');kb.style.cssText='right:96px;top:10px';kb.textContent='Keyboard';kb.onclick=kbToggle;ui.appendChild(kb);\n" +
        "function map(e){var c=e.key.length===1?e.key.toUpperCase():e.key;return c===' '?'Space':c==='Shift'?'LeftShift':c==='Control'?'LeftControl':c}\n" +
        "function kd(e){if(PL!==me0)return;var n=map(e);if(!KH[n])sendKey(n,1)}function ku(e){if(PL!==me0)return;sendKey(map(e),0)}\n" +
        "document.addEventListener('keydown',kd);document.addEventListener('keyup',ku);\n" +
        "var iv=setInterval(function(){if(PL!==me0){clearInterval(iv);document.removeEventListener('keydown',kd);document.removeEventListener('keyup',ku);KH={};return}\n" +
        "if(KH.W||KH.A||KH.S||KH.D){PL.mx=(KH.D?1:0)-(KH.A?1:0);PL.my=(KH.S?1:0)-(KH.W?1:0)}else if(PL.kact){PL.mx=PL.my=0}PL.kact=!!(KH.W||KH.A||KH.S||KH.D);\n" +
        "if(KH.Space&&PL.ground)PL.vy=window.RS_hum?window.RS_hum('JumpPower'):50},50)};\n" +
        "</script>\n";

    static final String H8 =
        "<script>\n" +
        "!function(f){typeof module!='undefined'&&typeof exports=='object'?module.exports=f():typeof define!='undefined'&&define.amd?define(['fzstd',f]):(typeof self!='undefined'?self:this).fzstd=f()}(function(){var _e={};\"use strict\";var r=ArrayBuffer,t=Uint8Array,e=Uint16Array,n=Int16Array,a=Uint32Array,s=Int32Array,i=function(r,e,n){if(t.prototype.slice)return t.prototype.slice.call(r,e,n);(null==e||e<0)&&(e=0),(null==n||n>r.length)&&(n=r.length);var a=new t(n-e);return a.set(r.subarray(e,n)),a},o=function(r,e,n,a){if(t.prototype.fill)return t.prototype.fill.call(r,e,n,a);for((null==n||n<0)&&(n=0),(null==a||a>r.length)&&(a=r.length);n<a;++n)r[n]=e;return r},u=function(r,e,n,a){if(t.prototype.copyWithin)return t.prototype.copyWithin.call(r,e,n,a);for((null==n||n<0)&&(n=0),(null==a||a>r.length)&&(a=r.length);n<a;)r[e++]=r[n++]};_e.ZstdErrorCode={InvalidData:0,WindowSizeTooLarge:1,InvalidBlockType:2,FSEAccuracyTooHigh:3,DistanceTooFarBack:4,UnexpectedEOF:5};var h=[\"invalid zstd data\",\"window size too large (>2046MB)\",\"invalid block type\",\"FSE accuracy too high\",\"match distance too far back\",\"unexpected EOF\"],f=function(r,t,e){var n=Error(t||h[r]);if(n.code=r,Error.captureStackTrace&&Error.captureStackTrace(n,f),!e)throw n;return n},l=function(r,t,e){for(var n=0,a=0;n<e;++n)a|=r[t++]<<(n<<3);return a},v=function(r,t){return(r[t]|r[t+1]<<8|r[t+2]<<16|r[t+3]<<24)>>>0},c=function(r,e){var n=r[0]|r[1]<<8|r[2]<<16;if(3126568==n&&253==r[3]){var a=r[4],i=a>>5&1,o=a>>2&1,u=3&a,h=a>>6;8&a&&f(0);var c=6-i,b=3==u?4:u,y=l(r,c,b),p=h?1<<h:i,w=l(r,c+=b,p)+(1==h&&256),g=w;if(!i){var d=1<<10+(r[5]>>3);g=d+(d>>3)*(7&r[5])}g>2145386496&&f(1);var m=new t((1==e?w||g:e?0:g)+12);return m[0]=1,m[4]=4,m[8]=8,{b:c+p,y:0,l:0,d:y,w:e&&1!=e?e:m.subarray(12),e:g,o:new s(m.buffer,0,3),u:w,c:o,m:Math.min(131072,g)}}if(25481893==(n>>4|r[3]<<20))return v(r,4)+8;f(0)},b=function(r){for(var t=0;1<<t<=r;++t);return t-1},y=function(a,s,i){var o=4+(s<<3),u=5+(15&a[s]);u>i&&f(3);for(var h=1<<u,l=h,v=-1,c=-1,y=-1,p=h,w=new r(512+(h<<2)),g=new n(w,0,256),d=new e(w,0,256),m=new e(w,512,h),z=512+(h<<1),E=new t(w,z,h),k=new t(w,z+h);v<255&&l>0;){var A=b(l+1),T=o>>3,x=(1<<A+1)-1,F=(a[T]|a[T+1]<<8|a[T+2]<<16)>>(7&o)&x,S=(1<<A)-1,B=x-l-1,I=F&S;if(I<B?(o+=A,F=I):(o+=A+1,F>S&&(F-=B)),g[++v]=--F,-1==F?(l+=F,E[--p]=v):l-=F,!F)do{var U=o>>3;c=(a[U]|a[U+1]<<8)>>(7&o)&3,o+=2,v+=c}while(3==c)}(v>255||l)&&f(0);for(var D=0,M=(h>>1)+(h>>3)+3,W=h-1,O=0;O<=v;++O){var j=g[O];if(j<1)d[O]=-j;else for(y=0;y<j;++y){E[D]=O;do{D=D+M&W}while(D>=p)}}for(D&&f(0),y=0;y<h;++y){var C=d[E[y]]++,H=k[y]=u-b(C);m[y]=(C<<H)-h}return[o+7>>3,{b:u,s:E,n:k,t:m}]},p=function(r,n){var a=0,s=-1,i=new t(292),u=r[n],h=i.subarray(0,256),l=i.subarray(256,268),v=new e(i.buffer,268);if(u<128){var c=y(r,n+1,6),p=c[1],w=c[0]<<3,g=r[n+=u];g||f(0);for(var d=0,m=0,z=p.b,E=z,k=(++n<<3)-8+b(g);!((k-=z)<w);){var A=k>>3;if(h[++s]=p.s[d+=(r[A]|r[A+1]<<8)>>(7&k)&(1<<z)-1],(k-=E)<w)break;h[++s]=p.s[m+=(r[A=k>>3]|r[A+1]<<8)>>(7&k)&(1<<E)-1],z=p.n[d],d=p.t[d],E=p.n[m],m=p.t[m]}++s>255&&f(0)}else{for(s=u-127;a<s;a+=2){var T=r[++n];h[a]=T>>4,h[a+1]=15&T}++n}var x=0;for(a=0;a<s;++a)(I=h[a])>11&&f(0),x+=I&&1<<I-1;var F=b(x)+1,S=1<<F,B=S-x;for(B&B-1&&f(0),h[s++]=b(B)+1,a=0;a<s;++a){var I;++l[h[a]=(I=h[a])&&F+1-I]}var U=new t(S<<1),D=U.subarray(0,S),M=U.subarray(S);for(v[F]=0,a=F;a>0;--a){var W=v[a];o(M,a,W,v[a-1]=W+l[a]*(1<<F-a))}for(v[0]!=S&&f(0),a=0;a<s;++a){var O=h[a];if(O){var j=v[O];o(D,a,j,v[O]=j+(1<<F-O))}}return[n,{n:M,b:F,s:D}]},w=y(new t([81,16,99,140,49,198,24,99,12,33,196,24,99,102,102,134,70,146,4]),0,6)[1],g=y(new t([33,20,196,24,99,140,33,132,16,66,8,33,132,16,66,8,33,68,68,68,68,68,68,68,68,36,9]),0,6)[1],d=y(new t([32,132,16,66,102,70,68,68,68,68,36,73,2]),0,5)[1],m=function(r,t){for(var e=r.length,n=new s(e),a=0;a<e;++a)n[a]=t,t+=1<<r[a];return n},z=new t(new s([0,0,0,0,16843009,50528770,134678020,202050057,269422093]).buffer,0,36),E=m(z,0),k=new t(new s([0,0,0,0,0,0,0,0,16843009,50528770,117769220,185207048,252579084,16]).buffer,0,53),A=m(k,3),T=function(r,t,e){var n=r.length,a=t.length,s=r[n-1],i=(1<<e.b)-1,o=-e.b;s||f(0);for(var u=0,h=e.b,l=(n<<3)-8+b(s)-h,v=-1;l>o&&v<a;){var c=l>>3;t[++v]=e.s[u=(u<<h|(r[c]|r[c+1]<<8|r[c+2]<<16)>>(7&l))&i],l-=h=e.n[u]}l==o&&v+1==a||f(0)},x=function(r,t,e){var n=6,a=t.length+3>>2,s=a<<1,i=a+s;T(r.subarray(n,n+=r[0]|r[1]<<8),t.subarray(0,a),e),T(r.subarray(n,n+=r[2]|r[3]<<8),t.subarray(a,s),e),T(r.subarray(n,n+=r[4]|r[5]<<8),t.subarray(s,i),e),T(r.subarray(n),t.subarray(i),e)},F=function(r,n,a){var s,u=n.b,h=r[u],l=h>>1&3;n.l=1&h;var v=h>>3|r[u+1]<<5|r[u+2]<<13,c=(u+=3)+v;if(1==l){if(u>=r.length)return;return n.b=u+1,a?(o(a,r[u],n.y,n.y+=v),a):o(new t(v),r[u])}if(!(c>r.length)){if(0==l)return n.b=c,a?(a.set(r.subarray(u,c),n.y),n.y+=v,a):i(r,u,c);if(2==l){var m=r[u],F=3&m,S=m>>2&3,B=m>>4,I=0,U=0;F<2?1&S?B|=r[++u]<<4|(2&S&&r[++u]<<12):B=m>>3:(U=S,S<2?(B|=(63&r[++u])<<4,I=r[u]>>6|r[++u]<<2):2==S?(B|=r[++u]<<4|(3&r[++u])<<12,I=r[u]>>2|r[++u]<<6):(B|=r[++u]<<4|(63&r[++u])<<12,I=r[u]>>6|r[++u]<<2|r[++u]<<10)),++u;var D=a?a.subarray(n.y,n.y+n.m):new t(n.m),M=D.length-B;if(0==F)D.set(r.subarray(u,u+=B),M);else if(1==F)o(D,r[u++],M);else{var W=n.h;if(2==F){var O=p(r,u);I+=u-(u=O[0]),n.h=W=O[1]}else W||f(0);(U?x:T)(r.subarray(u,u+=I),D.subarray(M),W)}var j=r[u++];if(j){255==j?j=32512+(r[u++]|r[u++]<<8):j>127&&(j=j-128<<8|r[u++]);var C=r[u++];3&C&&f(0);for(var H=[g,d,w],L=2;L>-1;--L){var Z=C>>2+(L<<1)&3;if(1==Z){var q=new t([0,0,r[u++]]);H[L]={s:q.subarray(2,3),n:q.subarray(0,1),t:new e(q.buffer,0,1),b:0}}else 2==Z?(u=(s=y(r,u,9-(1&L)))[0],H[L]=s[1]):3==Z&&(n.t||f(0),H[L]=n.t[L])}var G=n.t=H,J=G[0],K=G[1],N=G[2],P=r[c-1];P||f(0);var Q=(c<<3)-8+b(P)-N.b,R=Q>>3,V=0,X=(r[R]|r[R+1]<<8)>>(7&Q)&(1<<N.b)-1,Y=(r[R=(Q-=K.b)>>3]|r[R+1]<<8)>>(7&Q)&(1<<K.b)-1,$=(r[R=(Q-=J.b)>>3]|r[R+1]<<8)>>(7&Q)&(1<<J.b)-1;for(++j;--j;){var _=N.s[X],rr=N.n[X],tr=J.s[$],er=J.n[$],nr=K.s[Y],ar=K.n[Y],sr=1<<nr,ir=sr+((r[R=(Q-=nr)>>3]|r[R+1]<<8|r[R+2]<<16|r[R+3]<<24)>>>(7&Q)&sr-1);R=(Q-=k[tr])>>3;var or=A[tr]+((r[R]|r[R+1]<<8|r[R+2]<<16)>>(7&Q)&(1<<k[tr])-1);R=(Q-=z[_])>>3;var ur=E[_]+((r[R]|r[R+1]<<8|r[R+2]<<16)>>(7&Q)&(1<<z[_])-1);if(R=(Q-=rr)>>3,X=N.t[X]+((r[R]|r[R+1]<<8)>>(7&Q)&(1<<rr)-1),R=(Q-=er)>>3,$=J.t[$]+((r[R]|r[R+1]<<8)>>(7&Q)&(1<<er)-1),R=(Q-=ar)>>3,Y=K.t[Y]+((r[R]|r[R+1]<<8)>>(7&Q)&(1<<ar)-1),ir>3)n.o[2]=n.o[1],n.o[1]=n.o[0],n.o[0]=ir-=3;else{var hr=ir-(0!=ur);hr?(ir=3==hr?n.o[0]-1:n.o[hr],hr>1&&(n.o[2]=n.o[1]),n.o[1]=n.o[0],n.o[0]=ir):ir=n.o[0]}for(L=0;L<ur;++L)D[V+L]=D[M+L];M+=ur;var fr=(V+=ur)-ir;if(fr<0){var lr=-fr,vr=n.e+fr;for(lr>or&&(lr=or),L=0;L<lr;++L)D[V+L]=n.w[vr+L];V+=lr,or-=lr,fr=0}for(L=0;L<or;++L)D[V+L]=D[fr+L];V+=or}if(V!=M)for(;M<D.length;)D[V++]=D[M++];else V=D.length;a?n.y+=V:D=i(D,0,V)}else if(a){if(n.y+=B,M)for(L=0;L<B;++L)D[L]=D[M+L]}else M&&(D=i(D,M));return n.b=c,D}f(2)}},S=function(r,e){if(1==r.length)return r[0];for(var n=new t(e),a=0,s=0;a<r.length;++a){var i=r[a];n.set(i,s),s+=i.length}return n};function B(r,t){for(var e=[],n=+!t,a=0,s=0;r.length;){var i=c(r,n||t);if(\"object\"==typeof i){for(n?(t=null,i.w.length==i.u&&(e.push(t=i.w),s+=i.u)):(e.push(t),i.e=0);!i.l;){var o=F(r,i,t);o||f(5),t?i.e=i.y:(e.push(o),s+=o.length,u(i.w,0,o.length),i.w.set(o,i.w.length-o.length))}a=i.b+4*i.c}else a=i;r=r.subarray(a)}return S(e,s)}_e.decompress=B;var I=function(){function r(r){this.ondata=r,this.c=[],this.l=0,this.z=0}return r.prototype.push=function(r,e){if(\"number\"==typeof this.s){var n=Math.min(r.length,this.s);r=r.subarray(n),this.s-=n}var a=r.length+this.l;if(!this.s){if(e){if(!a)return void this.ondata(new t(0),!0);a<5&&f(5)}else if(a<18)return this.c.push(r),void(this.l=a);if(this.l&&(this.c.push(r),r=S(this.c,a),this.c=[],this.l=0),\"number\"==typeof(this.s=c(r)))return this.push(r,e)}if(\"number\"!=typeof this.s){if(a<(this.z||3))return e&&f(5),this.c.push(r),void(this.l=a);if(this.l&&(this.c.push(r),r=S(this.c,a),this.c=[],this.l=0),!this.z&&a<(this.z=2&r[this.s.b]?4:3+(r[this.s.b]>>3|r[this.s.b+1]<<5|r[this.s.b+2]<<13)))return e&&f(5),this.c.push(r),void(this.l=a);for(this.z=0;;){var s=F(r,this.s);if(!s){e&&f(5);var i=r.subarray(this.s.b);return this.s.b=0,this.c.push(i),void(this.l+=i.length)}if(this.ondata(s,!1),u(this.s.w,0,s.length),this.s.w.set(s,this.s.w.length-s.length),this.s.l){var o=r.subarray(this.s.b);return this.s=4*this.s.c,void this.push(o,e)}}}else e&&f(5)},r}();_e.Decompress=I;return _e})\n" +
        "</script><script>\n" +
        "var $d=document.createElement('style');$d.textContent='#rail{position:absolute;right:6px;top:56px;z-index:13;display:flex;flex-direction:column;gap:4px;background:#141a28e6;border:1px solid #2a3550;border-radius:14px;padding:5px}#rail button{display:flex;flex-direction:column;align-items:center;gap:1px;font-size:9px;padding:4px 3px;border-radius:9px;min-width:42px;background:transparent;color:var(--tx)}#ed.play #rail{display:none}#vm{position:fixed;right:10px;bottom:10px;width:216px;z-index:1400;background:#0e121cf0;border:1px solid #2a3550;border-radius:12px;color:#cfd8ee;font-size:11px;touch-action:none}#vm .h{display:flex;justify-content:space-between;padding:5px 8px;border-bottom:1px solid #2a3550}#vm .pad{height:72px;margin:6px;border:1px dashed #3a4666;border-radius:8px;display:flex;align-items:center;justify-content:center;color:#6d7a99;touch-action:none}#vm .bt{display:flex;gap:4px;padding:0 6px 6px}#vm .bt button{flex:1;padding:6px 0;border-radius:8px;font-size:11px}#vm .bt button.on{background:#4f8cff;color:#fff}#vc{position:fixed;width:18px;height:18px;z-index:1500;pointer-events:none;left:0;top:0}';document.head.appendChild($d);\n" +
        "var VM={x:Math.round(innerWidth/2),y:Math.round(innerHeight/2),hold:false,on:false};\n" +
        "function vmEv(t,o){var el=document.elementFromPoint(VM.x,VM.y);if(!el)return;var b=o&&o.button||0,d={bubbles:true,cancelable:true,clientX:VM.x,clientY:VM.y,button:b,buttons:t==='up'?0:(b===2?2:1),pointerId:77,pointerType:'mouse',isPrimary:true,view:window},pn={down:'pointerdown',move:'pointermove',up:'pointerup'}[t],mn={down:'mousedown',move:'mousemove',up:'mouseup'}[t];try{el.dispatchEvent(new PointerEvent(pn,d))}catch(e){}el.dispatchEvent(new MouseEvent(mn,d));if(o&&o.click)el.dispatchEvent(new MouseEvent('click',d))}\n" +
        "function vmClick(b){vmEv('down',{button:b});vmEv('up',{button:b,click:b===0});if(b===2){var el=document.elementFromPoint(VM.x,VM.y);if(el)el.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:VM.x,clientY:VM.y,button:2}))}}\n" +
        "function vmDraw(){var c=$('vc');if(c){c.style.transform='translate('+VM.x+'px,'+VM.y+'px)'}}\n" +
        "function vmToggle(){var o=$('vm');if(o){o.remove();$('vc').remove();VM.on=false;return}VM.on=true;var c=document.createElement('div');c.id='vc';c.innerHTML='<svg viewBox=\"0 0 24 24\" width=\"18\" height=\"18\"><path d=\"M3 2l17 8-7 2-3 7z\" fill=\"#fff\" stroke=\"#000\" stroke-width=\"1.5\"/></svg>';document.body.appendChild(c);vmDraw();\n" +
        "o=document.createElement('div');o.id='vm';o.innerHTML='<div class=\"h\"><span>Virtual Mouse</span><span id=\"vx\" style=\"cursor:pointer\">&#10005;</span></div><div class=\"pad\" id=\"vpad\">Slide &bull; Tap &bull; 2 Finger Scroll</div><div class=\"bt\"><button id=\"vl\">LMB</button><button id=\"vk\">Lock</button><button id=\"vr\">RMB</button><button id=\"vmm\">MMB</button></div>';document.body.appendChild(o);\n" +
        "$('vx').onclick=vmToggle;$('vl').onclick=function(){vmClick(0)};$('vr').onclick=function(){vmClick(2)};$('vmm').onclick=function(){vmClick(1)};\n" +
        "$('vk').onclick=function(){VM.hold=!VM.hold;$('vk').classList.toggle('on',VM.hold);vmEv(VM.hold?'down':'up',{button:0})};\n" +
        "var P={},moved=0,t0=0,pad=$('vpad');pad.onpointerdown=function(e){pad.setPointerCapture(e.pointerId);P[e.pointerId]=[e.clientX,e.clientY];if(Object.keys(P).length===1){moved=0;t0=performance.now()}};\n" +
        "pad.onpointermove=function(e){var q=P[e.pointerId];if(!q)return;var dx=e.clientX-q[0],dy=e.clientY-q[1];P[e.pointerId]=[e.clientX,e.clientY];var n=Object.keys(P).length;moved+=Math.abs(dx)+Math.abs(dy);if(n>=2){var el=document.elementFromPoint(VM.x,VM.y);if(el)el.dispatchEvent(new WheelEvent('wheel',{bubbles:true,cancelable:true,clientX:VM.x,clientY:VM.y,deltaY:-dy*4}));return}\n" +
        "VM.x=Math.max(0,Math.min(innerWidth-2,VM.x+dx*1.4));VM.y=Math.max(0,Math.min(innerHeight-2,VM.y+dy*1.4));vmDraw();if(VM.hold)vmEv('move')};\n" +
        "pad.onpointerup=pad.onpointercancel=function(e){var n=Object.keys(P).length;delete P[e.pointerId];if(n===1&&moved<8&&performance.now()-t0<300)vmClick(0)}}\n" +
        "var GZ={g:null,d:null,m:''},RC=null,AX=null,AC=[0xff4d4d,0x3ddc84,0x4f8cff];\n" +
        "function gzInit(){if(!RC){RC=new THREE.Raycaster();AX=[new THREE.Vector3(1,0,0),new THREE.Vector3(0,1,0),new THREE.Vector3(0,0,1)]}}\n" +
        "function gzHide(){if(GZ.g){ED.scene.remove(GZ.g);GZ.g=null}}\n" +
        "function gzShow(m){gzHide();if(!ED.sel||!ED.scene)return;gzInit();GZ.m=m;var g=new THREE.Group();function mat(c,o){return new THREE.MeshBasicMaterial({color:c,depthTest:false,transparent:true,opacity:o==null?1:o})}\n" +
        "for(var i=0;i<3;i++){var a=new THREE.Group(),c=AC[i];a.userData.axis=i;\n" +
        "if(m==='rot'){var r=new THREE.Mesh(new THREE.TorusGeometry(1.2,.03,8,48),mat(c)),h=new THREE.Mesh(new THREE.TorusGeometry(1.2,.16,6,32),mat(c,0));a.add(r,h);if(i===0)a.rotation.y=Math.PI/2;if(i===1)a.rotation.x=Math.PI/2}\n" +
        "else{var sh=new THREE.Mesh(new THREE.CylinderGeometry(.04,.04,1.2,8),mat(c));sh.position.y=.6;var tip=m==='move'?new THREE.Mesh(new THREE.ConeGeometry(.14,.35,12),mat(c)):new THREE.Mesh(new THREE.BoxGeometry(.28,.28,.28),mat(c));tip.position.y=1.35;var hit=new THREE.Mesh(new THREE.CylinderGeometry(.22,.22,1.6,6),mat(c,0));hit.position.y=.8;a.add(sh,tip,hit);if(i===0)a.rotation.z=-Math.PI/2;if(i===2)a.rotation.x=Math.PI/2}\n" +
        "a.traverse(function(o){o.renderOrder=999;o.userData.axis=i});g.add(a)}\n" +
        "GZ.g=g;ED.scene.add(g);(function tk(){if(GZ.g!==g)return;if(!ED.sel||!$('xf')){gzHide();return}var p=ED.sel,d=ED.cam.position.distanceTo(new THREE.Vector3(p.pos[0],p.pos[1],p.pos[2]));g.position.set(p.pos[0],p.pos[1],p.pos[2]);g.scale.setScalar(Math.max(.3,d*.11));ED.renderer.render(ED.scene,ED.cam);requestAnimationFrame(tk)})()}\n" +
        "var _xf=xform;xform=function(m){_xf(m);gzShow(m)};\n" +
        "function gzRay(e){var r=ED.renderer.domElement.getBoundingClientRect();RC.setFromCamera(new THREE.Vector2(((e.clientX-r.left)/r.width)*2-1,-((e.clientY-r.top)/r.height)*2+1),ED.cam);return RC.ray}\n" +
        "function lineT(ray,o,d){var w=o.clone().sub(ray.origin),b=d.dot(ray.direction),dd=d.dot(w),e=ray.direction.dot(w),den=1-b*b;return den<1e-6?0:(b*e-dd)/den}\n" +
        "function rotA(ray,o,i){var n=AX[i],pl=new THREE.Plane(n,-n.dot(o)),h=new THREE.Vector3();if(!ray.intersectPlane(pl,h))return 0;h.sub(o);var u=AX[(i+1)%3],v=AX[(i+2)%3];return Math.atan2(h.dot(v),h.dot(u))}\n" +
        "var vp0=$('vp');\n" +
        "vp0.addEventListener('pointerdown',function(e){if(!GZ.g||!ED.sel||e.target===null)return;var ray=gzRay(e);RC.ray.copy(ray);var hit=RC.intersectObjects(GZ.g.children,true)[0];if(!hit)return;var i=hit.object.userData.axis,p=ED.sel,o=new THREE.Vector3(p.pos[0],p.pos[1],p.pos[2]);pushUndo();\n" +
        "GZ.d={i:i,m:GZ.m,p:p,o:o,t0:GZ.m==='rot'?rotA(ray,o,i):lineT(ray,o,AX[i]),pos:p.pos.slice(),rot:(p.rot||[0,0,0]).slice(),size:p.size.slice()};e.stopPropagation();e.preventDefault()},true);\n" +
        "['touchstart','touchmove','touchend'].forEach(function(n){vp0.addEventListener(n,function(e){if(GZ.d||(n==='touchstart'&&GZ.g&&gzTouchHit(e))){if(n==='touchstart'&&!GZ.d)GZ.pend=true;e.stopPropagation();e.cancelable&&e.preventDefault()}},{capture:true,passive:false})});\n" +
        "function gzTouchHit(e){var t=e.touches[0];if(!t||!ED.sel)return false;RC.ray.copy(gzRay(t));return RC.intersectObjects(GZ.g.children,true).length>0}\n" +
        "window.addEventListener('pointermove',function(e){var D=GZ.d;if(!D)return;var ray=gzRay(e),p=D.p,i=D.i,s;\n" +
        "if(D.m==='move'){var v=D.pos[i]+lineT(ray,D.o,AX[i])-D.t0;s=SNAP.g;v=Math.round(v/s)*s;var a=p.pos.slice();a[i]=Math.round(v*1000)/1000;p.pos=a}\n" +
        "else if(D.m==='rot'){var dl=rotA(ray,D.o,i)-D.t0;if(dl>Math.PI)dl-=2*Math.PI;if(dl<-Math.PI)dl+=2*Math.PI;var dg=dl*180/Math.PI,r=D.rot[i]+dg;s=SNAP.r;r=Math.round(r/s)*s;var b=D.rot.slice();b[i]=r;p.rot=b}\n" +
        "else{var z=D.size[i]+2*(lineT(ray,D.o,AX[i])-D.t0);z=Math.max(.1,Math.round(z*4)/4);var c=D.size.slice();c[i]=z;p.size=c}\n" +
        "edApply(p);edBox();gzLbl(e,D)},true);\n" +
        "window.addEventListener('pointerup',function(){var gl=$('gl');if(gl)gl.remove();if(GZ.d){var m=GZ.d.m;GZ.d=null;edProps();if($('xf'))xform(m)}},true);\n" +
        "function railBtn(l,d,f){return '<button onclick=\"'+f+'\">'+icon(d)+l+'</button>'}\n" +
        "(function(){var r=document.createElement('div');r.id='rail';r.innerHTML=railBtn('Toolbox','M12 3l8 4.5v9L12 21l-8-4.5v-9z','addMenu(\\'Workspace\\',0)')+railBtn('Scripts','M8 8l-4 4 4 4M16 8l4 4-4 4M14 5l-4 14','scriptPreview()')+railBtn('Anim','M5 4h14v16H5zM5 9h14M5 15h14','animPanel()')+railBtn('Rigs','M12 4a2 2 0 100 4 2 2 0 000-4M12 8v6M8 10l4 2 4-2M9 21l3-7 3 7','rigPanel()')+railBtn('Perf','M3 12h4l3-8 4 16 3-8h4','perfPanel()')+railBtn('Mouse','M5 3l14 7-6 2-2 6z','vmToggle()')+railBtn('Snap','M4 4h16v16H4zM12 4v16M4 12h16','snapPanel()');$('vp').appendChild(r)})();\n" +
        "var RG={t:'R6',f:0,pr:0,g:'Rig'},PRS=[['Avatar',['Bright yellow','Bright blue','Bright green']],['Blocky',['Medium stone grey','Bright red','Dark stone grey']],['Mannequin',['White','White','White']]];\n" +
        "function rigPanel(){var o=function(k,vs){return vs.map(function(v){return '<button class=\"'+(RG[k[0]]===v[0]?'pri':'')+'\" onclick=\"RG.'+k[1]+'='+JSON.stringify(v[0])+';rigPanel()\">'+v[1]+'</button>'}).join('')};\n" +
        "panel('Rig Builder','<b>Tipe</b><div class=\"grid2\">'+o(['t','t'],[['R6','R6'],['R15','R15']])+'</div><b>Tubuh</b><div class=\"grid2\">'+o(['f','f'],[[0,'Masculine'],[1,'Feminine']])+'</div><b>Preset</b><div class=\"grid2\">'+PRS.map(function(x,i){return '<button class=\"'+(RG.pr===i?'pri':'')+'\" onclick=\"RG.pr='+i+';rigPanel()\">'+x[0]+'</button>'}).join('')+'</div><b>Masukkan ke</b><div class=\"grid2\">'+o(['g','g'],[['Rig','Workspace'],['StarterCharacter','StarterCharacter']])+'</div><button class=\"pri f\" onclick=\"rigBuild()\">Insert Rig</button>')}\n" +
        "function rigBuild(){var w=RG.f?.88:1,c=PRS[RG.pr][1],hd=c[0],tr=c[1],lg=c[2],P=RG.t==='R6'?[['Head',[2,1,1],[0,4.5,0],hd],['Torso',[2*w,2,1],[0,3,0],tr],['Left Arm',[1,2,1],[-1.5*w,3,0],hd],['Right Arm',[1,2,1],[1.5*w,3,0],hd],['Left Leg',[1,2,1],[-.5,1,0],lg],['Right Leg',[1,2,1],[.5,1,0],lg]]:[['Head',[1.2,1.2,1.2],[0,5.6,0],hd],['UpperTorso',[2*w,1.6,1],[0,4.5,0],tr],['LowerTorso',[2*w,.4,1],[0,3.5,0],tr],['LeftUpperArm',[1,1.2,1],[-1.5*w,4.8,0],hd],['LeftLowerArm',[1,1.1,1],[-1.5*w,3.7,0],hd],['LeftHand',[1,.3,1],[-1.5*w,3,0],hd],['RightUpperArm',[1,1.2,1],[1.5*w,4.8,0],hd],['RightLowerArm',[1,1.1,1],[1.5*w,3.7,0],hd],['RightHand',[1,.3,1],[1.5*w,3,0],hd],['LeftUpperLeg',[1,1.2,1],[-.5,2.6,0],lg],['LeftLowerLeg',[1,1.1,1],[-.5,1.5,0],lg],['LeftFoot',[1,.3,1],[-.5,.8,0],lg],['RightUpperLeg',[1,1.2,1],[.5,2.6,0],lg],['RightLowerLeg',[1,1.1,1],[.5,1.5,0],lg],['RightFoot',[1,.3,1],[.5,.8,0],lg]];\n" +
        "pushUndo();P.forEach(function(x){edAdd('Block');var p=ED.parts[ED.parts.length-1];Object.assign(p,{name:x[0],size:x[1],pos:[x[2][0]+12,x[2][1],x[2][2]],color:x[3],group:RG.g});edApply(p)});edTree();closeSheet();toast('Rig '+RG.t+' ditambahkan ('+P.length+' part)')}\n" +
        "var _f4=fitur;fitur=function(){_f4();var b=document.querySelector('#s-x .sb');if(b)b.insertAdjacentHTML('beforeend','<b>Input</b><div class=\"grid2\"><button onclick=\"closeSheet();vmToggle()\">Virtual Mouse</button><button onclick=\"rigPanel()\">Rig Builder</button></div>')};\n" +
        "var $v=document.createElement('style');$v.textContent='#ed.vid .rtabs{display:none!important}#ed.vid .edtop{padding:4px 6px;gap:5px}#ed.vid .edtop button{padding:6px 10px;border-radius:12px;font-size:12px}#ed.vid .vhide{display:none!important}#ed.vid .ribbon{background:#0f1420;border:1px solid #232c42;border-radius:16px;margin:4px 8px;padding:3px 6px;gap:2px}#ed.vid .ribbon button{background:transparent;border:0;border-radius:12px;min-width:50px;padding:5px 4px;font-size:10px;color:var(--mt)}#ed.vid .ribbon button.on{background:#3b7cff;color:#fff;box-shadow:0 4px 12px #3b7cff66}#ed.vid .ribbon button.on b svg{color:#fff}#ed.vid .ribbon button b svg{width:20px;height:20px}#tfps{opacity:.85;font-size:10px;margin-left:4px}#rail{max-height:74%;overflow-y:auto}#bb .nm{align-self:center;max-width:110px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px;color:var(--mt);padding:0 6px;border-right:1px solid #2a3550}#camBtns{background:#141a28e6;border:1px solid #2a3550;border-radius:14px;padding:3px}#out pre{font-size:11px;white-space:pre-wrap;user-select:text;max-height:50vh;overflow:auto}';document.head.appendChild($v);\n" +
        "(function(){var ed=$('ed');ed.classList.add('vid');var tb=document.querySelector('.edtop');\n" +
        "[].forEach.call(tb.querySelectorAll('button'),function(b){if(/Dock|Layar|MCP|Fitur/.test(b.textContent))b.classList.add('vhide')});\n" +
        "var m=document.createElement('button');m.innerHTML=icon('M4 6h16M4 12h16M4 18h16');m.onclick=menuEd;tb.insertBefore(m,tb.firstChild);\n" +
        "var pb=tb.querySelector('.bplay');if(pb)pb.insertAdjacentHTML('beforeend','<small id=\"tfps\"></small>');\n" +
        "var n=0,t0=performance.now();(function f(t){n++;if(t-t0>=1000){var e=$('tfps');if(e)e.textContent=n+' fps';n=0;t0=t}requestAnimationFrame(f)})(t0)})();\n" +
        "function menuEd(){var B=[['Home','edClose()'],['Save','edSave()'],['Publish','openPublish()'],['Undo','edUndo()'],['Dock',\"clickTop('Dock')\"],['Layar',\"clickTop('Layar')\"],['MCP',\"clickTop('MCP')\"],['+ Fitur',\"clickTop('Fitur')\"],['Ribbon klasik (tab)','ribbonMode()'],['Performa','perfPanel()']];panel('Menu','<div class=\"grid2\">'+B.map(function(b){return '<button onclick=\"closeSheet();'+b[1]+'\">'+b[0]+'</button>'}).join('')+'</div>')}\n" +
        "function clickTop(t){var b=[].filter.call(document.querySelectorAll('.edtop button'),function(x){return x.textContent.indexOf(t)>-1})[0];if(b)b.click()}\n" +
        "function ribbonMode(){$('ed').classList.toggle('vid');toast($('ed').classList.contains('vid')?'Mode video':'Ribbon klasik')}\n" +
        "var _xm=xform;xform=function(m){_xm(m);toolOn(m)};\n" +
        "function toolOn(m){var map={move:\"xform('move')\",rot:'edRotateTool()',scale:'edScaleTool()'};[].forEach.call(document.querySelectorAll('.ribbon button'),function(b){var o=b.getAttribute('onclick')||'';Object.keys(map).forEach(function(k){if(o.indexOf(map[k])>-1)b.classList.toggle('on',m===k)})})}\n" +
        "setInterval(function(){if(!$('xf')&&XM===''){var on=document.querySelector('.ribbon button.on');if(on&&/xform|edRotateTool|edScaleTool/.test(on.getAttribute('onclick')||''))toolOn('')}},700);\n" +
        "var _bb=bbar;bbar=function(){_bb();var o=$('bb');if(o&&ED.sel)o.insertAdjacentHTML('afterbegin','<span class=\"nm\">'+esc(ED.sel.name)+'</span>')};\n" +
        "var OUT=[],_rp=rsPrint;rsPrint=function(t){OUT.push(String(t));if(OUT.length>300)OUT.shift();_rp(t)};\n" +
        "function outPanel(){panel('Output','<div id=\"out\"><pre>'+(OUT.map(esc).join('\\n')||'Belum ada output. Jalankan Play.')+'</pre></div><button class=\"f\" onclick=\"OUT.length=0;outPanel()\">Bersihkan</button>')}\n" +
        "function terrainPanel(){var T=[['Grass','Bright green',0],['Sand','Brick yellow',0],['Snow','White',0],['Rock','Dark stone grey',0],['Water','Bright blue',.4]];panel('Terrain','<p class=\"muted small\">Alas besar 200x200 di bawah baseplate.</p><div class=\"grid2\">'+T.map(function(t,i){return '<button onclick=\"terr('+i+')\">'+t[0]+'</button>'}).join('')+'</div>');window.TT=T}\n" +
        "function terr(i){var t=window.TT[i];pushUndo();edAdd('Block');var p=ED.parts[ED.parts.length-1];Object.assign(p,{name:'Terrain_'+t[0],size:[200,1,200],pos:[0,-.45,0],color:t[1],tr:t[2]});edApply(p);edTree();closeSheet();toast('Terrain '+t[0])}\n" +
        "function pluginPanel(){panel('Plugins','<p class=\"muted small\">Plugin lokal = script Lua yang kamu import.</p><button class=\"pri f\" onclick=\"closeSheet();openFolder()\">Import Local (Folder / ZIP)</button><button class=\"f\" onclick=\"scriptPreview()\">Lihat script di project</button>')}\n" +
        "(function(){var r=$('rail');r.innerHTML=railBtn('Output','M4 5h16v14H4zM8 10l3 2-3 2M13 15h4','outPanel()')+railBtn('Toolbox','M12 3l8 4.5v9L12 21l-8-4.5v-9z','addMenu(\\'Workspace\\',0)')+railBtn('Terrain','M3 19l6-10 4 6 3-4 5 8z','terrainPanel()')+railBtn('Scripts','M8 8l-4 4 4 4M16 8l4 4-4 4M14 5l-4 14','scriptPreview()')+railBtn('Anim','M5 4h14v16H5zM5 9h14M5 15h14','animPanel()')+railBtn('Plugins','M9 3v4M15 3v4M7 7h10v5a5 5 0 01-10 0zM12 17v4','pluginPanel()')+railBtn('Rigs','M12 4a2 2 0 100 4 2 2 0 000-4M12 8v6M8 10l4 2 4-2M9 21l3-7 3 7','rigPanel()')+railBtn('Perf','M3 12h4l3-8 4 16 3-8h4','perfPanel()')+railBtn('Mouse','M5 3l14 7-6 2-2 6z','vmToggle()')+railBtn('Snap','M4 4h16v16H4zM12 4v16M4 12h16','snapPanel()')})();\n" +
        "toolOn('');\n" +
        "pubDone=function(p){var m=String(p).match(/(?:place_id\\W+|games\\/)(\\d+)/);if(!m)return;var u='https://www.roblox.com/games/start?placeId='+m[1];panel('Play di Roblox','<p>Publish berhasil. Buka game ini di aplikasi Roblox asli (script Luau, GUI, dan fisika jalan penuh).</p><button class=\"pri f\" onclick=\"Android.openUrl(\\''+u+'\\')\">Buka di Roblox</button><button class=\"f\" style=\"background:#e5484d;color:#fff;border-color:#e5484d\" onclick=\"closeSheet()\">Lain kali</button>')};\n" +
        "function playRoblox(){panel('Play di Roblox','<p>Ini mem-publish scene ke place kamu (<b>menggantikan isinya</b>), lalu membuka game di aplikasi Roblox asli. Pakai place khusus untuk tes.</p><button class=\"pri f\" onclick=\"closeSheet();openPublish()\">Lanjut ke Publish</button><button class=\"f\" onclick=\"closeSheet()\">Batal</button>')}\n" +
        "var _me=menuEd;menuEd=function(){_me();var g=document.querySelector('#s-x .grid2');if(g)g.insertAdjacentHTML('afterbegin','<button onclick=\"playRoblox()\">Play di Roblox</button>')};\n" +
        "function gzLbl(e,D){var l=$('gl');if(!l){l=document.createElement('div');l.id='gl';l.style.cssText='position:fixed;z-index:1600;pointer-events:none;background:#101522;color:#fff;font:bold 12px monospace;padding:3px 8px;border-radius:8px;border:1px solid #3b7cff';document.body.appendChild(l)}var p=D.p,i=D.i,v=D.m==='move'?p.pos[i]-D.pos[i]:D.m==='rot'?p.rot[i]-D.rot[i]:p.size[i];l.textContent=(D.m==='rot'?(v>0?'+':'')+Math.round(v)+'\\u00b0':(D.m==='move'&&v>0?'+':'')+Math.round(v*1000)/1000);l.style.left=(e.clientX+14)+'px';l.style.top=(e.clientY-34)+'px'}\n" +
        "var _pg3=playGame;playGame=function(){_pg3();var ui=$('pl');if(!ui||!PL)return;\n" +
        "function pill(css){var d=document.createElement('div');d.style.cssText='position:absolute;display:flex;align-items:center;gap:6px;background:#000a;border-radius:16px;padding:3px 8px;z-index:19;pointer-events:auto;'+css;return d}\n" +
        "var st=ui.querySelector('button.dng'),fp=ui.querySelector('span'),tp=pill('right:10px;top:8px');\n" +
        "[st].forEach(function(b){b.style.cssText='position:static;transform:none;background:#e5484d;color:#fff;padding:5px 12px;border-radius:12px;font-size:12px'});\n" +
        "var pe=document.createElement('span');pe.innerHTML=icon('M12 4a3 3 0 100 6 3 3 0 000-6M5 20a7 7 0 0114 0');var ey=document.createElement('span');ey.innerHTML=icon('M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12M12 9a3 3 0 100 6 3 3 0 000-6');[pe,ey].forEach(function(x){x.style.cssText='color:#fff;display:flex'});fp.style.cssText='position:static;color:#fff;font:11px monospace';\n" +
        "tp.appendChild(st);tp.appendChild(pe);tp.appendChild(ey);tp.appendChild(fp);ui.appendChild(tp);\n" +
        "var old=[].filter.call(ui.querySelectorAll('button'),function(b){return b.querySelector('svg')&&b.style.left==='10px'})[0];if(old)old.remove();\n" +
        "var lp=pill('left:10px;top:8px;padding:3px 6px');var lg=document.createElement('span');lg.innerHTML='<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\"><rect x=\"4\" y=\"4\" width=\"16\" height=\"16\" rx=\"3\" transform=\"rotate(12 12 12)\" fill=\"#fff\"/><rect x=\"9\" y=\"9\" width=\"6\" height=\"6\" transform=\"rotate(12 12 12)\" fill=\"#101522\"/></svg>';var mn=document.createElement('span');mn.innerHTML=icon('M4 6h16M4 12h16M4 18h16');mn.style.cssText='color:#fff;display:flex;cursor:pointer';mn.onclick=leaveAsk;var ch=document.createElement('span');ch.innerHTML=icon('M4 5h16v11H9l-5 4z');ch.style.cssText='color:#fff;display:flex';lp.appendChild(lg);lp.appendChild(mn);lp.appendChild(ch);ui.appendChild(lp);\n" +
        "var jp=$('pjp');jp.textContent='';jp.innerHTML=icon('M12 19V6M6 12l6-6 6 6');jp.style.cssText='right:28px;bottom:36px;width:64px;height:64px;border-radius:50%;background:#ffffff33;border:2px solid #ffffff88;color:#fff;display:flex;align-items:center;justify-content:center';\n" +
        "[].forEach.call(ui.querySelectorAll('button'),function(b){if(b.textContent==='Script'||b.textContent==='Keyboard'){b.style.top='52px';b.style.fontSize='11px';b.style.padding='4px 9px';b.style.borderRadius='10px'}})};\n" +
        "var $f=document.createElement('style');$f.textContent='#ed.vid .edmain{position:absolute;left:0;right:0;top:0;bottom:0}#ed.vid .edtop,#ed.vid .ribbon{position:absolute;z-index:12;background:transparent!important;border:0!important;pointer-events:none;box-shadow:none}#ed.vid .edtop{top:0;left:0;right:0}#ed.vid .ribbon{top:50px;left:8px;right:auto;width:fit-content;max-width:calc(100% - 16px);margin:0!important;background:#0c111bb8!important;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid #ffffff1f!important;pointer-events:auto}#ed.vid .edtop>*{pointer-events:auto}#ed.vid .edtop button{background:#0c111bb8;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid #ffffff1f;color:#fff}#ed.vid .edtop .bplay{background:linear-gradient(135deg,#22c55e,#15803d)}#ed.vid .edtop .bpub{background:linear-gradient(135deg,#4f8cff,#7c5cff)}#ed.vid .edtitle,#ed.vid .edsaved{color:#fff;text-shadow:0 1px 4px #000;background:#0c111b80;border-radius:10px;padding:3px 8px}#ed.vid .dock{padding-top:104px;box-sizing:border-box;background:#10151fd9;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}#ed.vid .ribbon button{color:#c9d3ea}#rail,#camBtns,#bb,#xf{backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}';document.head.appendChild($f);\n" +
        "function relayout(){setTimeout(function(){window.dispatchEvent(new Event('resize'));try{edCam()}catch(e){}},80)}\n" +
        "var _rm=ribbonMode;ribbonMode=function(){_rm();relayout()};relayout();\n" +
        "var $g=document.createElement('style');$g.textContent='#ed.vid:not(.dockon) .dock{display:none!important}#ed.vid.dockon .dock{position:absolute!important;left:8px!important;right:auto!important;top:104px;bottom:8px;width:min(300px,46%)!important;height:auto!important;padding-top:0;border-radius:16px;z-index:11;border:1px solid #ffffff1f;overflow:hidden}#ed.vid .edmain,#ed.vid #vp{width:100%}';document.head.appendChild($g);\n" +
        "function dockToggle(){$('ed').classList.toggle('dockon');relayout()}\n" +
        "$('rail').insertAdjacentHTML('afterbegin',railBtn('Panel','M4 5h16v14H4zM9 5v14','dockToggle()'));\n" +
        "relayout();\n" +
        "</script>\n";


    static final String H9 =
        "<script>\n" +
        "/* RoStudio patch A: beranda + toolbar editor + menu */\n" +
        "function ic9(d,w){w=w||18;return '<svg viewBox=\"0 0 24 24\" width=\"'+w+'\" height=\"'+w+'\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"'+d+'\"/></svg>'}\n" +
        "(function(){\n" +
        "var css=[\n" +
        "'.top{gap:6px;padding:10px 12px}',\n" +
        "'.brand{font-size:15px;letter-spacing:.3px}',\n" +
        "'.top .ib{width:38px;height:38px;padding:0;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--pn2);flex:none}',\n" +
        "'#accBtn{border-radius:20px;padding:8px 14px}',\n" +
        "'.top input{border-radius:12px;padding:10px 12px}',\n" +
        "'.app>.side{display:flex;flex-direction:column;gap:10px;width:208px;padding:12px}',\n" +
        "'.navrow{display:flex;flex-direction:column;gap:2px;order:1}',\n" +
        "'.actrow{display:flex;flex-direction:column;gap:8px;order:0}',\n" +
        "'.actrow button{display:flex;align-items:center;justify-content:center;gap:6px;padding:11px;border-radius:12px}',\n" +
        "'.app>.side .ni{padding:10px 12px;border-radius:10px}',\n" +
        "'.bar{padding:10px 12px}.bar span{display:none!important}.bar input{border-radius:12px;padding:10px 12px}.bar button{border-radius:12px;padding:9px 16px}',\n" +
        "'.rgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;margin-top:12px}',\n" +
        "'.rc{background:var(--pn);border:1px solid var(--ln);border-radius:14px;overflow:hidden;text-align:left;padding:0;display:block;width:100%}',\n" +
        "'.rc .th{height:96px;display:flex;align-items:center;justify-content:center;font-size:34px;font-weight:800;color:#fff;text-shadow:0 2px 8px #0006}',\n" +
        "'.rc .tn{padding:8px 10px 0;font-weight:600;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',\n" +
        "'.rc .tt{padding:0 10px 10px;font-size:11px;color:var(--mt)}',\n" +
        "'.empty{text-align:center;border:1px solid var(--ln);background:var(--pn);border-radius:16px;padding:26px 16px;margin-top:14px}',\n" +
        "'.empty .ei{width:56px;height:56px;border-radius:50%;background:#16224a;margin:0 auto 12px;display:flex;align-items:center;justify-content:center;color:#6f9bff}',\n" +
        "'@media(max-width:720px){',\n" +
        "'.app>.side{width:100%;flex-direction:column;padding:0;border:0;overflow:visible;gap:0}',\n" +
        "'.navrow{flex-direction:row;order:0;overflow-x:auto;border-bottom:1px solid var(--ln);padding:0 8px;gap:0}',\n" +
        "'.app>.side .ni{border-radius:0;border-bottom:2px solid transparent;padding:12px 14px;white-space:nowrap;width:auto}',\n" +
        "'.app>.side .ni.on{background:none;color:var(--tx);border-bottom-color:var(--accent)}',\n" +
        "'.actrow{flex-direction:row;order:1;padding:12px}',\n" +
        "'.actrow button{flex:1;width:auto}',\n" +
        "'}',\n" +
        "'#ed .edtop,#ed .rtabs,#ed .ribbon{display:none!important}',\n" +
        "'#tbar{position:absolute;left:0;right:0;top:0;z-index:13;display:flex;flex-wrap:wrap;gap:6px;padding:6px 8px;pointer-events:none;align-items:center}',\n" +
        "'#tbar>*{pointer-events:auto}',\n" +
        "'#tbar .pl{display:flex;gap:1px;background:#0c111bcc;border:1px solid #ffffff1f;border-radius:16px;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);padding:3px}',\n" +
        "'#tbar .lf{order:1}#tbar .sp{order:2;flex:1;pointer-events:none}#tbar .rt{order:3;align-items:center}#tbar .mid{order:4;flex-basis:100%;overflow-x:auto;scrollbar-width:none}',\n" +
        "'#tbar .mid::-webkit-scrollbar{display:none}',\n" +
        "'#tbar .tb{display:flex;flex-direction:column;align-items:center;gap:1px;min-width:46px;padding:4px 5px;border:0;background:transparent;color:#c9d3ea;border-radius:12px;font-size:9.5px;flex:none;white-space:nowrap}',\n" +
        "'#tbar .tb.on{background:#3b7cff;color:#fff}',\n" +
        "'#tbPlay{display:flex;align-items:center;gap:6px;border:0;border-radius:13px;padding:7px 14px;background:linear-gradient(135deg,#4f8cff,#3b5bff);color:#fff;font-weight:700}',\n" +
        "'#tbPlay small{opacity:.85;font-weight:500;font-size:10px}',\n" +
        "'#tbar .av{width:36px;height:36px;border-radius:50%;padding:0;background:#111;color:#fff;border:1px solid #ffffff33;font-weight:700;margin-left:2px}',\n" +
        "'@media(min-width:721px){#tbar .sp{display:none}#tbar .mid{order:2;flex:1;flex-basis:0;min-width:0}}',\n" +
        "'#rail{top:108px;right:6px;max-height:calc(100% - 200px)}',\n" +
        "'@media(min-width:721px){#rail{top:62px;max-height:calc(100% - 72px)}}',\n" +
        "'#ed.vid .dock{padding-top:108px}@media(min-width:721px){#ed.vid .dock{padding-top:62px}}',\n" +
        "'#camHint,#joyMoveLbl{display:none!important}',\n" +
        "'#camBtns{right:64px;bottom:16px;gap:6px}#camBtns button{width:42px;height:42px}',\n" +
        "'#ed.nofly #joyMove{display:none!important}',\n" +
        "'#vcube{position:absolute;right:60px;top:112px;z-index:13;width:46px;height:46px;border-radius:12px;background:#0c111bcc;color:#fff;border:1px solid #ffffff33;font-size:10px;padding:0}',\n" +
        "'@media(min-width:721px){#vcube{top:66px}}',\n" +
        "'#ed.play #tbar,#ed.play #vcube{display:none!important}',\n" +
        "'#bb{max-width:calc(100% - 16px);overflow-x:auto}',\n" +
        "'.cgrid{display:grid;grid-template-columns:repeat(6,1fr);gap:8px;margin:6px 0}.cgrid .sw{height:40px;border-radius:10px;padding:0;border:2px solid #ffffff33}'\n" +
        "].join('\\n');\n" +
        "var st=document.createElement('style');st.textContent=css;document.head.appendChild(st);\n" +
        "})();\n" +
        "\n" +
        "/* ---------- BERANDA ---------- */\n" +
        "(function(){\n" +
        "var side=document.querySelector('.side');\n" +
        "if(side&&!side.getAttribute('data-v4')){\n" +
        " side.setAttribute('data-v4','1');\n" +
        " var acts=[].filter.call(side.children,function(b){return b.tagName==='BUTTON'&&!b.classList.contains('ni')});\n" +
        " var nav=document.createElement('div');nav.className='navrow';\n" +
        " var act=document.createElement('div');act.className='actrow';\n" +
        " var lab={recent:'Recent',home:'Templates',saved:'Saved',exp:'Mine',shared:'Shared',files:'Files'};\n" +
        " ['recent','home','saved','exp','shared','files'].forEach(function(k){var b=side.querySelector('.ni[data-p=\"'+k+'\"]');if(b){b.textContent=lab[k];nav.appendChild(b)}});\n" +
        " var al=[ic9('M12 5v14M5 12h14')+' New Place',ic9('M6 3h9l4 4v14H6zM15 3v5h4')+' File',ic9('M3 6h6l2 3h10v10H3z')+' Folder'];\n" +
        " acts.forEach(function(b,i){b.innerHTML=al[i]||b.innerHTML;act.appendChild(b)});\n" +
        " side.innerHTML='';side.appendChild(nav);side.appendChild(act);\n" +
        "}\n" +
        "var tp=document.querySelector('.top');\n" +
        "if(tp){\n" +
        " var br=tp.querySelector('.brand');if(br)br.innerHTML='<span class=\"logo\">R</span>rostudio';\n" +
        " var bs=tp.querySelectorAll('button');\n" +
        " if(bs[1]){bs[1].className='ib';bs[1].innerHTML=ic9('M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6',18)}\n" +
        " var tb0=document.createElement('button');tb0.className='ib';tb0.id='thBtn';tb0.setAttribute('onclick','toggleTheme()');tb0.innerHTML=ic9('M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z',18);\n" +
        " if(bs[1])tp.insertBefore(tb0,bs[1]);\n" +
        "}\n" +
        "if($('search'))$('search').placeholder='Search templates, places, files...';\n" +
        "if($('placeIn'))$('placeIn').placeholder='Open by Place ID or Roblox URL...';\n" +
        "var h2=document.querySelector('#p-recent h2');if(h2)h2.textContent='Recent Places';\n" +
        "})();\n" +
        "var _su4=setUser;\n" +
        "setUser=function(u){_su4(u);if(!u&&$('accBtn'))$('accBtn').textContent='Sign in'};\n" +
        "if(!S.user&&$('accBtn'))$('accBtn').textContent='Sign in';\n" +
        "\n" +
        "function ago4(t){if(!t)return 'Tersimpan';var d=Math.floor((Date.now()-t)/1000);if(d<60)return 'Baru saja';if(d<3600)return Math.floor(d/60)+' menit lalu';if(d<86400)return Math.floor(d/3600)+' jam lalu';return Math.floor(d/86400)+' hari lalu'}\n" +
        "var GR4=['#9b8ec4,#6e6593','#4a86e8,#2b5bb5','#d97757,#8c3f2b','#6da85c,#3d7838','#8a7fd9,#5a4aa8','#d86a6a,#9a3f3f','#5a6b7a,#3a4a57'];\n" +
        "function card4(name,sub,fn){\n" +
        " name=String(name||'?');var b=document.createElement('button');b.className='rc';var h=0,i;\n" +
        " for(i=0;i<name.length;i++)h=(h*31+name.charCodeAt(i))>>>0;\n" +
        " b.innerHTML='<div class=\"th\" style=\"background:linear-gradient(135deg,'+GR4[h%GR4.length]+')\"></div><div class=\"tn\"></div><div class=\"tt\"></div>';\n" +
        " b.querySelector('.th').textContent=name.charAt(0).toUpperCase();\n" +
        " b.querySelector('.tn').textContent=name;b.querySelector('.tt').textContent=sub;b.onclick=fn;return b}\n" +
        "function renderRecent4(){\n" +
        " var e=$('lRecent');if(!e)return;\n" +
        " var items=[];\n" +
        " try{sceneIdx().forEach(function(x){items.push({t:x.t||0,n:x.name,s:(x.n||0)+' part \\u00b7 '+ago4(x.t),f:function(){openSaved(x.slot)}})})}catch(er){}\n" +
        " jl('recent').forEach(function(o){items.push({t:o.t||0,n:o.name,s:'Place '+o.placeId+' \\u00b7 '+ago4(o.t),f:function(){showPlace(o);go('home')}})});\n" +
        " jl('files').forEach(function(o){items.push({t:o.t||0,n:o.name,s:(o.kind==='folder'?'Folder':'File')+' \\u00b7 '+ago4(o.t),f:function(){toast(o.name)}})});\n" +
        " items.sort(function(a,b){return b.t-a.t});\n" +
        " e.className='';e.innerHTML='';\n" +
        " if(!items.length){\n" +
        "  e.innerHTML='<div class=\"empty\"><div class=\"ei\">'+ic9('M12 8v4l3 2M12 3a9 9 0 100 18 9 9 0 000-18z',26)+'</div><div class=\"lbl\" style=\"font-size:15px\">No recent places yet</div><div class=\"muted small\" style=\"margin:6px 0 14px\">Place yang kamu buka atau simpan akan muncul di sini untuk dibuka sekali ketuk.</div><button class=\"pri\" onclick=\"go(\\'home\\')\">Browse Templates</button></div>';\n" +
        "  return}\n" +
        " var g=document.createElement('div');g.className='rgrid';\n" +
        " items.forEach(function(it){g.appendChild(card4(it.n,it.s,it.f))});\n" +
        " e.appendChild(g)}\n" +
        "var _rl4=renderLists;\n" +
        "renderLists=function(){_rl4();renderRecent4()};\n" +
        "\n" +
        "/* ---------- PENGATURAN SENTUH ---------- */\n" +
        "var CTD={haptic:1,dtap:1,lpress:1,vmouse:0,vkb:0,classic:1,fps:1,mini:1};\n" +
        "function CT(k){var v=ld('ctl_'+k);if(v==='')return !!CTD[k];return v==='1'}\n" +
        "function CS(k,v){Android.save('ctl_'+k,v?'1':'0')}\n" +
        "function hap(){try{if(CT('haptic'))Android.vibrate(8)}catch(e){}}\n" +
        "function ctlToggle(k){\n" +
        " CS(k,!CT(k));\n" +
        " if(k==='vmouse'){var want=CT('vmouse');if(want&&!VM.on)vmToggle();if(!want&&VM.on)vmToggle()}\n" +
        " hap();edMenu('controls')}\n" +
        "\n" +
        "/* ---------- TOOLBAR EDITOR ---------- */\n" +
        "var TB={tool:'select',snap:true,sg:1,fly:true,cube:0,multi:false};\n" +
        "function tbBtn(id,label,d,fn){return '<button class=\"tb\" id=\"'+id+'\" onclick=\"'+fn+'\">'+ic9(d,19)+'<span>'+label+'</span></button>'}\n" +
        "(function(){\n" +
        "var ed=$('ed');if(!ed||$('tbar'))return;\n" +
        "var tb=document.createElement('div');tb.id='tbar';\n" +
        "tb.innerHTML=\n" +
        "'<div class=\"pl lf\">'+\n" +
        "tbBtn('tbM','Menu','M4 6h16M4 12h16M4 18h16','edMenu()')+\n" +
        "tbBtn('tbU','Undo','M9 7L4 12l5 5M4 12h10a6 6 0 016 6','edUndo()')+\n" +
        "tbBtn('tbR','Redo','M15 7l5 5-5 5M20 12H10a6 6 0 00-6 6','edRedo()')+\n" +
        "tbBtn('tbFind','Cari','M11 4a7 7 0 100 14 7 7 0 000-14zM21 21l-4.5-4.5','cmdPalette()')+\n" +
        "'</div><div class=\"sp\"></div>'+\n" +
        "'<div class=\"pl mid\">'+\n" +
        "tbBtn('tbSel','Select','M5 3l14 8-6 2-3 6z',\"tbTool('select')\")+\n" +
        "tbBtn('tbMov','Move','M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l-3 3M21 12l-3-3M21 12l-3 3',\"tbTool('move')\")+\n" +
        "tbBtn('tbSca','Scale','M4 20L20 4M14 4h6v6M10 20H4v-6',\"tbTool('scale')\")+\n" +
        "tbBtn('tbRot','Rotate','M20 12a8 8 0 11-3-6.2M20 4v5h-5',\"tbTool('rot')\")+\n" +
        "tbBtn('tbXf','Xform','M4 4h16v16H4zM8 8h8v8H8z','xfPanel()')+\n" +
        "tbBtn('tbBox','Box','M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8',\"hap();edAdd('Block')\")+\n" +
        "tbBtn('tbSnap','Snap','M4 4h16v16H4zM12 4v16M4 12h16','tbSnap()')+\n" +
        "tbBtn('tbFoc','Focus','M12 8a4 4 0 100 8 4 4 0 000-8M12 2v4M12 18v4M2 12h4M18 12h4','hap();edFocus()')+\n" +
        "tbBtn('tbFly','Fly','M3 11l18-8-8 18-2-8z','tbFly()')+\n" +
        "tbBtn('tbMul','Multi','M4 4h10v10H4zM10 10h10v10H10z','tbMulti()')+\n" +
        "tbBtn('tbAnc','Anchor','M12 3a2 2 0 100 4 2 2 0 000-4M12 7v14M6 11H3a9 9 0 0018 0h-3','hap();toggleAnchor();tbMark()')+\n" +
        "tbBtn('tbLck','Lock','M6 11h12v9H6zM8 11V8a4 4 0 018 0v3','hap();lockSel();tbMark()')+\n" +
        "tbBtn('tbCol','Color','M12 3a9 9 0 100 18c1 0 2-1 1-2s0-2 1-2h3a3 3 0 003-3c0-6-4-11-8-11z','colorPanel()')+\n" +
        "'</div>'+\n" +
        "'<div class=\"pl rt\"><button id=\"tbPlay\" onclick=\"playGame()\">'+ic9('M7 4l13 8-13 8z',16)+'Play<small id=\"tbFps\"></small></button>'+\n" +
        "'<button class=\"tb\" style=\"min-width:40px;flex-direction:row\" onclick=\"addMenu(\\'Workspace\\',0)\">'+ic9('M12 5v14M5 12h14',20)+'</button>'+\n" +
        "'<button class=\"av\" id=\"tbAv\" onclick=\"prefPanel()\">R</button></div>';\n" +
        "ed.appendChild(tb);\n" +
        "var cb=$('camBtns');\n" +
        "if(cb)cb.innerHTML='<button onclick=\"camUp(1)\">&#9650;</button><button onclick=\"camUp(-1)\">&#9660;</button>';\n" +
        "var vp=$('vp');\n" +
        "if(vp&&!$('vcube')){var c=document.createElement('button');c.id='vcube';c.setAttribute('onclick','cubeNext()');c.textContent='Iso';vp.appendChild(c)}\n" +
        "var rail=$('rail');\n" +
        "if(rail){\n" +
        " var rb=function(l,d,f){return '<button onclick=\"'+f+'\">'+ic9(d,18)+l+'</button>'};\n" +
        " rail.innerHTML=\n" +
        " rb('Output','M4 5h16v14H4zM8 10l3 2-3 2M13 15h4','outPanel()')+\n" +
        " rb('Library','M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9','libPanel()')+\n" +
        " rb('Terrain','M3 19l6-10 4 6 3-4 5 8z','terrainPanel()')+\n" +
        " rb('Scripts','M8 8l-4 4 4 4M16 8l4 4-4 4M14 5l-4 14','scriptsPanel()')+\n" +
        " rb('Clips','M5 4h14v16H5zM5 9h14M5 15h14','animPanel()')+\n" +
        " rb('Plugins','M9 3v4M15 3v4M7 7h10v5a5 5 0 01-10 0zM12 17v4','pluginPanel()')+\n" +
        " rb('Assets','M4 5h16v14H4zM4 14l5-5 4 4 3-3 4 4','assetsPanel()')+\n" +
        " rb('Tools+','M14 6l4 4-9 9H5v-4zM13 7l4 4','toolsPanel()')+\n" +
        " rb('Check','M5 12l4 4 10-10','sceneCheck()')+\n" +
        " rb('Rigs','M12 4a2 2 0 100 4 2 2 0 000-4M12 8v6M8 10l4 2 4-2M9 21l3-7 3 7','rigPanel2()')+\n" +
        " rb('Perf','M3 12h4l3-8 4 16 3-8h4','perfPanel()')+\n" +
        " rb('Panel','M4 5h16v14H4zM9 5v14','dockToggle()');\n" +
        "}\n" +
        "})();\n" +
        "\n" +
        "function tbMark(){\n" +
        " var m={select:'tbSel',move:'tbMov',scale:'tbSca',rot:'tbRot'};\n" +
        " Object.keys(m).forEach(function(k){var b=$(m[k]);if(b)b.classList.toggle('on',TB.tool===k)});\n" +
        " var s=$('tbSnap');if(s)s.classList.toggle('on',TB.snap);\n" +
        " var f=$('tbFly');if(f)f.classList.toggle('on',TB.fly);\n" +
        " var a=$('tbAnc');if(a)a.classList.toggle('on',!!ED.sel&&ED.sel.anchored!==false);\n" +
        " var l=$('tbLck');if(l)l.classList.toggle('on',!!ED.sel&&!!ED.sel.locked);\n" +
        " var mu=$('tbMul');if(mu)mu.classList.toggle('on',!!TB.multi)}\n" +
        "function tbTool(m){\n" +
        " hap();\n" +
        " if(m==='select'){TB.tool='select';var o=$('xf');if(o)o.remove();XM='';try{gzHide()}catch(e){}tbMark();return}\n" +
        " if(!ED.sel){toast('Pilih part dulu');TB.tool='select';tbMark();return}\n" +
        " TB.tool=m;xform(m);tbMark()}\n" +
        "function tbSnap(){\n" +
        " hap();TB.snap=!TB.snap;\n" +
        " if(TB.snap){SNAP.g=TB.sg||1}else{TB.sg=SNAP.g>0.05?SNAP.g:1;SNAP.g=0.01}\n" +
        " ED.snap=SNAP.g;XSTEP.move=SNAP.g;tbMark();toast('Snap: '+(TB.snap?SNAP.g+' stud':'off'))}\n" +
        "function tbFly(){hap();TB.fly=!TB.fly;$('ed').classList.toggle('nofly',!TB.fly);tbMark();toast('Fly: '+(TB.fly?'on':'off'))}\n" +
        "function edRedo(){\n" +
        " if(!ED.redo||!ED.redo.length){toast('Tidak ada redo');return}\n" +
        " ED.undo.push(JSON.parse(JSON.stringify(ED.parts)));\n" +
        " ED.parts=ED.redo.pop();ED.sel=null;ED.multi=[];ED.dirty=true;\n" +
        " edRebuild();edTree();edProps();if(typeof bbar==='function')bbar()}\n" +
        "function cubeNext(){\n" +
        " var L=['Front','Top','Right','Iso'];TB.cube=(TB.cube+1)%L.length;var k=L[TB.cube];\n" +
        " if(k==='Front'){ED.th=0;ED.ph=.3}else if(k==='Top'){ED.th=0;ED.ph=1.45}else if(k==='Right'){ED.th=1.57;ED.ph=.3}else{ED.th=.7;ED.ph=.55}\n" +
        " edCam();var c=$('vcube');if(c)c.textContent=k}\n" +
        "setInterval(function(){\n" +
        " var f=$('tfps'),o=$('tbFps');if(o)o.textContent=(CT('fps')&&f)?f.textContent:'';\n" +
        " if(!$('xf')&&TB.tool!=='select'){TB.tool='select'}\n" +
        " var av=$('tbAv');if(av)av.textContent=(S.user||'R').charAt(0).toUpperCase();\n" +
        " tbMark()},700);\n" +
        "\n" +
        "/* ---------- WARNA + TRANSFORM ---------- */\n" +
        "function remake4(p){\n" +
        " var m=ED.meshes[p.id];\n" +
        " if(m){ED.scene.remove(m);m.geometry.dispose();m.material.dispose();delete ED.meshes[p.id]}\n" +
        " edMake(p);edBox()}\n" +
        "function selList4(){return (ED.multi&&ED.multi.length)?ED.multi:(ED.sel?[ED.sel]:[])}\n" +
        "function colorPanel(){\n" +
        " if(!ED.sel){toast('Pilih part dulu');return}\n" +
        " var h='<div class=\"cgrid\">'+Object.keys(BC).map(function(k){return '<button class=\"sw\" style=\"background:'+BC[k]+'\" title=\"'+k+'\" onclick=\"applyColor(\\''+k+'\\')\"></button>'}).join('')+'</div>';\n" +
        " h+='<div class=\"muted small\" style=\"margin-top:8px\">Bahan</div><div class=\"grid2\">'+Object.keys(MAT).map(function(m){return '<button onclick=\"applyMat(\\''+m+'\\')\">'+m+'</button>'}).join('')+'</div>';\n" +
        " panel('Warna: '+esc(ED.sel.name),h)}\n" +
        "function applyColor(k){pushUndo();selList4().forEach(function(p){p.color=k;edApply(p)});edProps();closeSheet();toast('Warna: '+k)}\n" +
        "function applyMat(m){pushUndo();selList4().forEach(function(p){p.material=m;remake4(p)});edProps();closeSheet();toast('Bahan: '+m)}\n" +
        "function xfPanel(){\n" +
        " var p=ED.sel;if(!p){toast('Pilih part dulu');return}\n" +
        " var h='';\n" +
        " [['Position','pos'],['Rotation','rot'],['Size','size']].forEach(function(r){\n" +
        "  h+='<div class=\"lbl\" style=\"margin-top:8px\">'+r[0]+'</div><div class=\"row\">'+[0,1,2].map(function(i){return '<input type=\"number\" step=\"any\" id=\"xfp_'+r[1]+i+'\" value=\"'+((p[r[1]]||[0,0,0])[i])+'\">'}).join('')+'</div>'});\n" +
        " h+='<button class=\"pri f\" style=\"margin-top:12px\" onclick=\"xfApply()\">Apply</button>';\n" +
        " panel('Transform: '+esc(p.name),h)}\n" +
        "function xfApply(){\n" +
        " var p=ED.sel;if(!p)return;pushUndo();\n" +
        " ['pos','rot','size'].forEach(function(k){\n" +
        "  var a=[0,1,2].map(function(i){var v=parseFloat($('xfp_'+k+i).value);return isNaN(v)?0:v});\n" +
        "  if(k==='size')a=a.map(function(x){return Math.max(.05,x)});\n" +
        "  p[k]=a});\n" +
        " edApply(p);edProps();closeSheet();toast('Transform diterapkan')}\n" +
        "\n" +
        "/* ---------- MENU STUDIO (Place / Controls / Display) ---------- */\n" +
        "var MN_ITEMS=[\n" +
        " ['Clip Editor','animPanel()'],['Rig Builder','rigPanel2()'],['Plugins','pluginPanel()'],\n" +
        " ['Manage Plugins','scriptsPanel()'],['Import Local Plugin','closeSheet();openFolder()'],['Game Settings','gameSettings()'],\n" +
        " ['Studio Settings',\"edMenu('display')\"],['Avatar Settings','avatarSettings()'],['Device Simulator','deviceSim()'],\n" +
        " ['Controller','controllerPanel()'],['MCP Server',\"closeSheet();openSheet('mcp')\"],['Collaborate','collabPanel()'],\n" +
        " ['Library','libPanel()'],['Scene Check','sceneCheck()'],['Command Palette','cmdPalette()'],['Preferensi','prefPanel()']];\n" +
        "function mnTabs(t){\n" +
        " return '<div class=\"tabs\" style=\"margin:0 0 10px\">'+[['place','Place'],['controls','Controls'],['display','Display']].map(function(x){return '<button class=\"'+(t===x[0]?'on':'')+'\" onclick=\"edMenu(\\''+x[0]+'\\')\">'+x[1]+'</button>'}).join('')+'</div>'}\n" +
        "function edMenu(tab){\n" +
        " var t=(typeof tab==='string')?tab:'place',h=mnTabs(t);\n" +
        " if(t==='place'){\n" +
        "  h+='<div class=\"grid2\"><button class=\"pri\" onclick=\"closeSheet();edSave()\">Save Project</button><button onclick=\"closeSheet();openPublish()\">Publish</button><button onclick=\"closeSheet();exportRbxlx()\">Export .rbxlx</button><button onclick=\"closeSheet();edSendSel()\">Kirim ke Studio</button></div>';\n" +
        "  h+='<div class=\"grp\" style=\"margin:6px 2px\">STUDIO</div><div class=\"grid2\">'+MN_ITEMS.map(function(x){return '<button onclick=\"'+x[1]+'\">'+x[0]+'</button>'}).join('')+'</div>';\n" +
        "  h+='<div class=\"grid2\"><button onclick=\"closeSheet();edClose()\">Home</button><button onclick=\"closeSheet();dockToggle()\">Explorer / Properties</button></div>'}\n" +
        " else if(t==='controls'){\n" +
        "  var C=[['haptic','Haptic Feedback'],['dtap','Double-Tap to Focus'],['lpress','Long-Press Quick Menu'],['vmouse','Virtual Mouse'],['vkb','Virtual Keyboard (Play)'],['classic','Classic Thumbstick'],['mini','Minimap (Play)']];\n" +
        "  h+='<div class=\"grp\">TOUCH</div>'+C.map(function(c){return '<div class=\"row sp\" style=\"margin:8px 0\"><span>'+c[1]+'</span><button class=\"'+(CT(c[0])?'pri':'')+'\" style=\"min-width:56px\" onclick=\"ctlToggle(\\''+c[0]+'\\')\">'+(CT(c[0])?'On':'Off')+'</button></div>'}).join('');\n" +
        "  h+='<div class=\"muted small\">Classic Thumbstick off = D-pad. Virtual Keyboard on = papan tombol langsung tampil saat Play.</div>'}\n" +
        " else{\n" +
        "  h+='<div class=\"grp\">TEMA</div><div class=\"grid2\">'+Object.keys(TH).map(function(n){return '<button onclick=\"setTheme(\\''+n+'\\')\">'+n+'</button>'}).join('')+'</div>';\n" +
        "  h+='<div class=\"grp\">GRAFIS</div><div class=\"grid2\"><button onclick=\"applyGraphics(\\'auto\\');toast(\\'Grafis: auto\\')\">Auto</button><button onclick=\"applyGraphics(\\'battery\\');toast(\\'Grafis: hemat baterai\\')\">Hemat baterai</button><button onclick=\"applyGraphics(\\'high\\');toast(\\'Grafis: tinggi\\')\">Tinggi</button></div>';\n" +
        "  h+='<div class=\"grp\">TAMPILAN</div><div class=\"row sp\" style=\"margin:8px 0\"><span>Tampilkan FPS</span><button class=\"'+(CT('fps')?'pri':'')+'\" style=\"min-width:56px\" onclick=\"ctlToggle(\\'fps\\');edMenu(\\'display\\')\">'+(CT('fps')?'On':'Off')+'</button></div>';\n" +
        "  h+='<div class=\"grid2\"><button onclick=\"gridToggle()\">Grid on/off</button><button onclick=\"edToggleXray()\">X-Ray</button><button onclick=\"closeSheet();lockOrientation()\">Lock Landscape</button><button onclick=\"pickAccent()\">Warna aksen</button></div>'}\n" +
        " panel(esc(ED.title||'RoStudio'),h)}\n" +
        "menuEd=function(){edMenu()};\n" +
        "function gridToggle(){\n" +
        " if(!ED.scene)return;var on=null;\n" +
        " ED.scene.children.forEach(function(o){if(o.type==='GridHelper'||o.type==='AxesHelper'){if(on===null)on=!o.visible;o.visible=on}});\n" +
        " toast('Grid: '+(on?'on':'off'))}\n" +
        "\n" +
        "/* ---------- AWAL ---------- */\n" +
        "tbMark();\n" +
        "go('recent');\n" +
        "</script>\n";

    static final String H10 =
        "<script>\n" +
        "/* RoStudio patch B v5: Library, generator, tools, multi-select, scene check, rig */\n" +
        "(function(){\n" +
        "var css=[\n" +
        "'.grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:6px 0 12px}',\n" +
        "'.fc{display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 4px;border-radius:14px}',\n" +
        "'.fc.sel{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent)}',\n" +
        "'.fig{height:74px;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:2px}',\n" +
        "'.fig .h{width:22px;height:20px;border-radius:5px}.fig .t{width:36px;height:26px;border-radius:5px}.fig .l{width:28px;height:22px;border-radius:5px}',\n" +
        "'.chk{display:flex;align-items:center;gap:8px;padding:8px 2px}.chk input{width:auto}',\n" +
        "'.lgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:8px;margin-top:6px}',\n" +
        "'.lc{display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 6px;border-radius:14px;font-size:11.5px;text-align:center}',\n" +
        "'.lc .lb{width:38px;height:38px;border-radius:12px;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:16px;color:#fff;box-shadow:0 6px 16px #0006}',\n" +
        "'.warn{display:flex;gap:8px;align-items:center;justify-content:space-between;padding:9px 10px;border-radius:12px;margin:6px 0;border:1px solid var(--ln);background:var(--pn2)}',\n" +
        "'.warn.bad{border-color:#7a2d2d}.warn.ok{border-color:#1f5231}'\n" +
        "].join('\\n');\n" +
        "var st=document.createElement('style');st.textContent=css;document.head.appendChild(st);\n" +
        "})();\n" +
        "\n" +
        "/* ---------- HELPER PREFAB ---------- */\n" +
        "var RS5=1234;\n" +
        "function rnd5(){RS5=(RS5*1103515245+12345)&0x7fffffff;return RS5/0x7fffffff}\n" +
        "function pp(n,sh,pos,sz,col,ex){var o={name:n,cls:'Part',shape:sh,pos:pos,size:sz,color:col,tr:0};if(ex)for(var k in ex)o[k]=ex[k];return o}\n" +
        "function cyl(n,pos,h,d,col,ex){var e={rot:[0,0,90]};if(ex)for(var k in ex)e[k]=ex[k];return pp(n,'Cylinder',pos,[h,d,d],col,e)}\n" +
        "function rep(N,fn){var a=[],i;for(i=0;i<N;i++)a=a.concat(fn(i));return a}\n" +
        "function shift5(arr,x,z){return arr.map(function(p){var c=JSON.parse(JSON.stringify(p));c.pos[0]+=x;c.pos[2]+=z;return c})}\n" +
        "function coin5(i,x,y,z){return pp('Coin_'+i,'Cylinder',[x,y,z],[.4,3,3],'Bright yellow',{rot:[0,90,0],material:'Neon'})}\n" +
        "function tree5(x,z){return shift5(treeParts(0,0),x,z)}\n" +
        "function lamp5(x,z){return [cyl('LampPole',[x,6,z],12,.6,'Black'),pp('LampHead','Block',[x,12.3,z],[2.4,.6,1.4],'Black'),pp('LampLight','Block',[x,11.8,z],[1.6,.3,1],'New Yeller',{material:'Neon'})]}\n" +
        "function hut5(x,z,col){\n" +
        " return [\n" +
        "  pp('Floor','Block',[x,.5,z],[12,1,10],'Medium stone grey'),\n" +
        "  pp('WallBack','Block',[x,4.5,z-4.5],[12,7,1],'White'),\n" +
        "  pp('WallL','Block',[x-5.5,4.5,z],[1,7,10],'White'),\n" +
        "  pp('WallR','Block',[x+5.5,4.5,z],[1,7,10],'White'),\n" +
        "  pp('WallFrontL','Block',[x-3.5,4.5,z+4.5],[5,7,1],'White'),\n" +
        "  pp('WallFrontR','Block',[x+3.5,4.5,z+4.5],[5,7,1],'White'),\n" +
        "  pp('Lintel','Block',[x,7,z+4.5],[2,2,1],'White'),\n" +
        "  pp('Roof','Block',[x,8.6,z],[14,1.4,12],col),\n" +
        "  pp('Window','Block',[x+5.5,5,z],[.3,3,3],'Light blue',{tr:.5})]}\n" +
        "\n" +
        "/* ---------- LIBRARY ---------- */\n" +
        "var LIBC=['#4f8cff','#3ddc84','#ff9f43','#ff5d7a','#8b5cf6'];\n" +
        "var LIB=[\n" +
        "{c:'Bangunan',items:[\n" +
        " {n:'Dinding',g:function(){return [pp('Wall','Block',[0,6,0],[20,12,1],'White')]}},\n" +
        " {n:'Dinding jendela',g:function(){return [pp('WallL','Block',[-7,6,0],[6,12,1],'White'),pp('WallR','Block',[7,6,0],[6,12,1],'White'),pp('WallTop','Block',[0,10.5,0],[8,3,1],'White'),pp('WallBot','Block',[0,1.5,0],[8,3,1],'White'),pp('Glass','Block',[0,6,0],[8,6,.3],'Light blue',{tr:.5})]}},\n" +
        " {n:'Pintu',g:function(){return [pp('PostL','Block',[-3.5,5,0],[1,10,1.4],'White'),pp('PostR','Block',[3.5,5,0],[1,10,1.4],'White'),pp('Top','Block',[0,10.5,0],[8,1,1.4],'White'),pp('Door','Block',[0,5,0],[6,10,.4],'Reddish brown')]}},\n" +
        " {n:'Tangga',g:function(){return rep(10,function(i){return [pp('Step'+(i+1),'Block',[0,i+.5,i*2],[8,1,2],'Medium stone grey')]})}},\n" +
        " {n:'Tangga spiral',g:function(){return [cyl('Pole',[0,6,0],12,1.4,'Dark stone grey')].concat(rep(14,function(i){var a=i*.45;return [pp('Step'+(i+1),'Block',[Math.cos(a)*5,i*.8+.4,Math.sin(a)*5],[6,.8,2.2],'Medium stone grey',{rot:[0,-a*180/Math.PI,0]})]}))}},\n" +
        " {n:'Pilar',g:function(){return [pp('Base','Block',[0,.5,0],[5,1,5],'White'),cyl('Column',[0,7,0],12,3,'White'),pp('Cap','Block',[0,13.5,0],[5,1,5],'White')]}},\n" +
        " {n:'Gerbang',g:function(){return [cyl('PillarL',[-6,7,0],14,2.5,'White'),cyl('PillarR',[6,7,0],14,2.5,'White'),pp('Beam','Block',[0,15,0],[17,2.5,3],'White'),pp('Crown','Block',[0,16.8,0],[13,1,2],'Gold')]}},\n" +
        " {n:'Piramida',g:function(){return rep(8,function(i){var s=16-i*2;return [pp('Layer'+(i+1),'Block',[0,i*2+1,0],[s,2,s],'Sand yellow')]})}},\n" +
        " {n:'Pagar',g:function(){return rep(9,function(i){return [pp('Post'+(i+1),'Block',[(i-4)*2.5,2,0],[.6,4,.6],'White')]}).concat([pp('RailTop','Block',[0,3.2,0],[21,.4,.3],'White'),pp('RailLow','Block',[0,1.4,0],[21,.4,.3],'White')])}},\n" +
        " {n:'Atap',g:function(){return [pp('Roof','Wedge',[0,2.5,0],[16,5,12],'Bright red')]}},\n" +
        " {n:'Menara jaga',g:function(){return [pp('LegA','Block',[-3,5,-3],[1,10,1],'Reddish brown'),pp('LegB','Block',[3,5,-3],[1,10,1],'Reddish brown'),pp('LegC','Block',[-3,5,3],[1,10,1],'Reddish brown'),pp('LegD','Block',[3,5,3],[1,10,1],'Reddish brown'),pp('Deck','Block',[0,10.5,0],[9,1,9],'Sand yellow'),pp('Roof','Wedge',[0,13.5,0],[10,3,10],'Bright red')]}},\n" +
        " {n:'Jembatan',g:function(){return bridgeParts()}}]},\n" +
        "{c:'Alam',items:[\n" +
        " {n:'Pohon',g:function(){return treeParts(0,0)}},\n" +
        " {n:'Pinus',g:function(){return [cyl('Trunk',[0,3,0],6,1.4,'Reddish brown'),pp('Layer1','Block',[0,6.5,0],[8,2,8],'Earth green'),pp('Layer2','Block',[0,8.5,0],[6,2,6],'Earth green'),pp('Layer3','Block',[0,10.5,0],[3.6,2,3.6],'Earth green')]}},\n" +
        " {n:'Semak',g:function(){return [pp('BushA','Ball',[0,1.2,0],[3.4,2.6,3.4],'Earth green'),pp('BushB','Ball',[1.8,.9,.6],[2.2,1.8,2.2],'Bright green')]}},\n" +
        " {n:'Batu',g:function(){return [pp('RockA','Ball',[0,1.2,0],[3.6,2.4,3.2],'Dark stone grey'),pp('RockB','Ball',[2.4,.8,1],[2.2,1.6,2.2],'Medium stone grey'),pp('RockC','Ball',[-2,.6,-1],[1.5,1.2,1.5],'Dark stone grey')]}},\n" +
        " {n:'Jamur',g:function(){return [cyl('Stem',[0,1,0],2,1,'White'),pp('Cap','Ball',[0,2.4,0],[3.4,1.6,3.4],'Really red')]}},\n" +
        " {n:'Bunga',g:function(){var cs=['Really red','Bright yellow','Bright violet','Bright orange','Pastel blue','White'];return rep(6,function(i){var a=i*1.05,x=Math.cos(a)*2.2,z=Math.sin(a)*2.2;return [cyl('Stem'+i,[x,.7,z],1.4,.2,'Earth green'),pp('Bloom'+i,'Ball',[x,1.6,z],[.9,.9,.9],cs[i%6])]})}},\n" +
        " {n:'Kolam',g:function(){return [pp('Water','Block',[0,.2,0],[16,.4,16],'Cyan',{tr:.35,material:'Glass'}),pp('EdgeN','Block',[0,.5,-8.5],[18,1,1],'Dark stone grey'),pp('EdgeS','Block',[0,.5,8.5],[18,1,1],'Dark stone grey'),pp('EdgeW','Block',[-8.5,.5,0],[1,1,16],'Dark stone grey'),pp('EdgeE','Block',[8.5,.5,0],[1,1,16],'Dark stone grey')]}},\n" +
        " {n:'Api unggun',g:function(){return [pp('LogA','Cylinder',[0,.6,0],[4,.9,.9],'Reddish brown',{rot:[0,30,0]}),pp('LogB','Cylinder',[0,.6,0],[4,.9,.9],'Reddish brown',{rot:[0,110,0]}),pp('Fire','Ball',[0,1.8,0],[1.6,2.4,1.6],'Bright orange',{material:'Neon'})].concat(rep(6,function(i){var a=i*1.047;return [pp('Stone'+i,'Ball',[Math.cos(a)*3,.5,Math.sin(a)*3],[1.2,1,1.2],'Dark stone grey')]}))}},\n" +
        " {n:'Awan',g:function(){return [pp('CloudA','Ball',[0,20,0],[8,4,5],'White',{tr:.1}),pp('CloudB','Ball',[4,20.8,1],[6,3.6,4],'White',{tr:.1}),pp('CloudC','Ball',[-4,20.4,-1],[6,3.2,4],'White',{tr:.1})]}}]},\n" +
        "{c:'Properti',items:[\n" +
        " {n:'Meja kursi',g:function(){return [pp('Top','Block',[0,3,0],[6,.5,4],'Reddish brown'),pp('LegA','Block',[-2.6,1.5,-1.6],[.5,3,.5],'Reddish brown'),pp('LegB','Block',[2.6,1.5,-1.6],[.5,3,.5],'Reddish brown'),pp('LegC','Block',[-2.6,1.5,1.6],[.5,3,.5],'Reddish brown'),pp('LegD','Block',[2.6,1.5,1.6],[.5,3,.5],'Reddish brown'),pp('ChairA','Block',[-1.5,1.8,3.6],[1.6,.4,1.6],'Sand yellow'),pp('ChairB','Block',[1.5,1.8,3.6],[1.6,.4,1.6],'Sand yellow')]}},\n" +
        " {n:'Kasur',g:function(){return [pp('Frame','Block',[0,1,0],[6,1.4,10],'Reddish brown'),pp('Mattress','Block',[0,2,0],[5.6,1,9.4],'White'),pp('Pillow','Block',[0,2.8,-3.6],[3.6,.7,1.6],'Pastel blue')]}},\n" +
        " {n:'Sofa',g:function(){return [pp('Seat','Block',[0,1.4,0],[8,1.6,3.2],'Navy blue'),pp('Back','Block',[0,3,-1.4],[8,2.2,.8],'Navy blue'),pp('ArmL','Block',[-4.2,2,0],[.8,2.4,3.2],'Navy blue'),pp('ArmR','Block',[4.2,2,0],[.8,2.4,3.2],'Navy blue')]}},\n" +
        " {n:'Tiang lampu',g:function(){return lamp5(0,0)}},\n" +
        " {n:'Peti',g:function(){return [pp('Crate','Block',[0,1.5,0],[3,3,3],'Reddish brown'),pp('StrapA','Block',[0,1.5,0],[3.1,.4,3.1],'Dark stone grey'),pp('StrapB','Block',[0,1.5,0],[.4,3.1,3.1],'Dark stone grey')]}},\n" +
        " {n:'Tong',g:function(){return [cyl('Barrel',[0,1.6,0],3.2,2.4,'Navy blue'),cyl('RingA',[0,.8,0],.3,2.5,'Silver'),cyl('RingB',[0,2.4,0],.3,2.5,'Silver')]}},\n" +
        " {n:'Bangku',g:function(){return [pp('Seat','Block',[0,1.6,0],[6,.5,1.8],'Reddish brown'),pp('Back','Block',[0,2.8,-.8],[6,1.5,.4],'Reddish brown'),pp('LegA','Block',[-2.6,.8,0],[.5,1.6,1.6],'Black'),pp('LegB','Block',[2.6,.8,0],[.5,1.6,1.6],'Black')]}},\n" +
        " {n:'Papan petunjuk',g:function(){return [cyl('Post',[0,2.5,0],5,.4,'Reddish brown'),pp('Board','Block',[0,5,0],[4,2,.3],'Sand yellow')]}},\n" +
        " {n:'Kotak surat',g:function(){return [cyl('Post',[0,1.8,0],3.6,.4,'Dark stone grey'),pp('Box','Block',[0,3.9,0],[1.6,1.2,2.2],'Bright red')]}}]},\n" +
        "{c:'Gameplay',items:[\n" +
        " {n:'Spawn pad',g:function(){return [pp('SpawnLocation','Block',[0,.6,0],[6,1,6],'Medium stone grey',{cls:'SpawnLocation'})]}},\n" +
        " {n:'Checkpoint',g:function(){return [pp('Checkpoint_1','Block',[0,.4,0],[7,.8,7],'Bright green',{cls:'SpawnLocation',material:'Neon'}),cyl('FlagPole',[0,4,0],7,.3,'Silver'),pp('Flag','Block',[1.2,6.6,0],[2.4,1.4,.2],'Bright green')]}},\n" +
        " {n:'Kill strip',g:function(){return [pp('Kill_Strip','Block',[0,.3,0],[14,.6,4],'Really red',{material:'Neon'})]}},\n" +
        " {n:'Boost pad',g:function(){return [pp('Boost_Pad','Block',[0,.25,0],[8,.5,8],'Cyan',{material:'Neon'})]}},\n" +
        " {n:'Jump pad',g:function(){return [pp('Jump_Pad','Block',[0,.25,0],[6,.5,6],'Bright violet',{material:'Neon'})]}},\n" +
        " {n:'Teleporter',g:function(){return [cyl('TeleIn_1',[-8,.25,0],.5,6,'Bright blue',{material:'Neon'}),cyl('TeleOut_1',[8,.25,0],.5,6,'Bright orange',{material:'Neon'})]}},\n" +
        " {n:'Barisan koin',g:function(){return rep(5,function(i){return [coin5(i+1,(i-2)*6,2.5,0)]})}},\n" +
        " {n:'Garis finish',g:function(){return rep(8,function(i){return [pp('Finish'+i,'Block',[(i-3.5)*2,.1,0],[2,.2,2],i%2?'Black':'White')]})}},\n" +
        " {n:'Platform obby',g:function(){return rep(6,function(i){return [pp('Platform'+(i+1),'Block',[Math.sin(i*1.4)*6,i*1.2+.5,i*9],[6,1,6],['Bright blue','Bright red','Bright yellow','Bright violet','Cyan','Bright orange'][i])]})}}]},\n" +
        "{c:'Kendaraan',items:[\n" +
        " {n:'Mobil',g:function(){return carParts()}},\n" +
        " {n:'Perahu',g:function(){return [pp('Hull','Block',[0,1,0],[6,2,16],'Reddish brown'),pp('Bow','Wedge',[0,1,9.5],[6,2,3],'Reddish brown'),pp('Cabin','Block',[0,3.4,-2],[4,2.8,5],'White'),cyl('Mast',[0,7,2],8,.4,'Silver'),pp('Sail','Block',[0,7.5,3],[.2,5,4],'White')]}},\n" +
        " {n:'Pesawat',g:function(){return [pp('Body','Cylinder',[0,3.4,0],[14,2.4,2.4],'White'),pp('Wing','Block',[0,3.2,0],[3,.3,16],'Bright red'),pp('Tail','Block',[-6,5,0],[1.6,3,.3],'Bright red'),pp('TailWing','Block',[-6,3.6,0],[1.6,.2,5],'Bright red'),pp('Cockpit','Ball',[4.6,3.9,0],[3,1.6,1.8],'Light blue',{tr:.4})]}}]}\n" +
        "];\n" +
        "function addParts5(arr,label){\n" +
        " pushUndo();var t=ED.tgt,ox=Math.round(t.x),oz=Math.round(t.z),made=[];\n" +
        " arr.forEach(function(p){var c=JSON.parse(JSON.stringify(p));c.id=ED.nid++;c.rot=c.rot||[0,0,0];c.pos=[c.pos[0]+ox,c.pos[1],c.pos[2]+oz];if(label)c.group=label;ED.parts.push(c);edMake(c);made.push(c)});\n" +
        " edTree();edProps();ED.dirty=true;return made}\n" +
        "var LB={cat:0};\n" +
        "function libPanel(c){\n" +
        " if(typeof c==='number')LB.cat=c;\n" +
        " var L=LIB[LB.cat];\n" +
        " var h='<div class=\"seg\">'+LIB.map(function(x,i){return '<button class=\"'+(i===LB.cat?'on':'')+'\" onclick=\"libPanel('+i+')\">'+x.c+'</button>'}).join('')+'</div>';\n" +
        " h+='<div class=\"lgrid\">'+L.items.map(function(it,i){return '<button class=\"lc\" onclick=\"libAdd('+LB.cat+','+i+')\"><span class=\"lb\" style=\"background:'+LIBC[LB.cat%LIBC.length]+'\">'+it.n.charAt(0)+'</span>'+it.n+'</button>'}).join('')+'</div>';\n" +
        " panel('Library',h)}\n" +
        "function libAdd(ci,i){\n" +
        " var it=LIB[ci].items[i],made=addParts5(it.g(),it.n);\n" +
        " closeSheet();hap();toast(it.n+' ditambahkan ('+made.length+' part)')}\n" +
        "\n" +
        "/* ---------- TEMPLATE GENERATOR ---------- */\n" +
        "function ground5(w,col){return pp('Ground','Block',[0,-.5,0],[w,1,w],col||'Earth green')}\n" +
        "function spawn5(x,y,z){return pp('SpawnLocation','Block',[x,y,z],[6,1,6],'Medium stone grey',{cls:'SpawnLocation'})}\n" +
        "function genMaze(){\n" +
        " var N=9,C=6,rs=7,i,j;\n" +
        " function rd(){rs=(rs*1103515245+12345)&0x7fffffff;return rs/0x7fffffff}\n" +
        " var vis=[],R=[],D=[];\n" +
        " for(i=0;i<N;i++){vis[i]=[];R[i]=[];D[i]=[];for(j=0;j<N;j++){vis[i][j]=0;R[i][j]=1;D[i][j]=1}}\n" +
        " var st=[[0,0]];vis[0][0]=1;\n" +
        " while(st.length){\n" +
        "  var c=st[st.length-1],x=c[0],y=c[1],nb=[];\n" +
        "  if(x>0&&!vis[x-1][y])nb.push([x-1,y,'L']);if(x<N-1&&!vis[x+1][y])nb.push([x+1,y,'R']);\n" +
        "  if(y>0&&!vis[x][y-1])nb.push([x,y-1,'U']);if(y<N-1&&!vis[x][y+1])nb.push([x,y+1,'D']);\n" +
        "  if(!nb.length){st.pop();continue}\n" +
        "  var n=nb[Math.floor(rd()*nb.length)];\n" +
        "  if(n[2]==='R')R[x][y]=0;if(n[2]==='L')R[n[0]][n[1]]=0;if(n[2]==='D')D[x][y]=0;if(n[2]==='U')D[n[0]][n[1]]=0;\n" +
        "  vis[n[0]][n[1]]=1;st.push([n[0],n[1]])}\n" +
        " var o=-N*C/2,S=N*C,P=[ground5(S+10,'Medium stone grey')];\n" +
        " P.push(pp('WallN','Block',[0,3,o],[S+1,6,1],'Dark stone grey'),pp('WallS','Block',[0,3,o+S],[S+1,6,1],'Dark stone grey'),pp('WallW','Block',[o,3,0],[1,6,S+1],'Dark stone grey'),pp('WallE','Block',[o+S,3,0],[1,6,S+1],'Dark stone grey'));\n" +
        " for(i=0;i<N;i++)for(j=0;j<N;j++){\n" +
        "  var cx=o+i*C+C/2,cz=o+j*C+C/2;\n" +
        "  if(R[i][j]&&i<N-1)P.push(pp('WallR','Block',[cx+C/2,3,cz],[1,6,C+1],'Dark stone grey'));\n" +
        "  if(D[i][j]&&j<N-1)P.push(pp('WallD','Block',[cx,3,cz+C/2],[C+1,6,1],'Dark stone grey'))}\n" +
        " P.push(spawn5(o+C/2,.6,o+C/2));\n" +
        " P.push(pp('Finish','Block',[o+S-C/2,.3,o+S-C/2],[4,.6,4],'Gold',{material:'Neon'}));\n" +
        " return P}\n" +
        "function genObby(){\n" +
        " var P=[pp('Start','Block',[0,0,0],[14,1,14],'Bright green'),spawn5(0,.6,0)],x,y=0,z=0,i;\n" +
        " var cols=['Bright blue','Bright red','Bright yellow','Bright violet','Cyan','Bright orange'];\n" +
        " for(i=1;i<=24;i++){\n" +
        "  z+=9+(i%3)*2;x=Math.sin(i*1.3)*8;y+=(i%4===0)?2:.4;\n" +
        "  if(i%8===0)P.push(pp('Checkpoint_'+(i/8),'Block',[x,y+.4,z],[8,.8,8],'Bright green',{cls:'SpawnLocation',material:'Neon'}));\n" +
        "  else P.push(pp('Platform'+i,'Block',[x,y,z],[6,1,6],cols[i%6]))}\n" +
        " P.push(pp('Finish','Block',[0,y+.5,z+12],[12,1,12],'Gold',{material:'Neon'}));\n" +
        " P.push(pp('Kill_Lava','Block',[0,-8,z/2],[120,1,z+80],'Really red',{material:'Neon'}));\n" +
        " return P}\n" +
        "function genTrack(){\n" +
        " var P=[ground5(170,'Bright green')],n=30,i;\n" +
        " for(i=0;i<n;i++){\n" +
        "  var a=i/n*Math.PI*2,x=Math.cos(a)*52,z=Math.sin(a)*34,dx=-Math.sin(a)*52,dz=Math.cos(a)*34,yaw=-Math.atan2(dz,dx)*180/Math.PI,nl=Math.hypot(dx,dz),nx=dz/nl,nz=-dx/nl;\n" +
        "  P.push(pp('Road','Block',[x,.15,z],[16,.3,13],'Dark stone grey',{rot:[0,yaw,0]}));\n" +
        "  P.push(pp('Curb','Block',[x+nx*7,.3,z+nz*7],[16,.6,1],i%2?'Really red':'White',{rot:[0,yaw,0]}));\n" +
        "  P.push(pp('Curb','Block',[x-nx*7,.3,z-nz*7],[16,.6,1],i%2?'White':'Really red',{rot:[0,yaw,0]}))}\n" +
        " P.push(pp('StartLine','Block',[52,.4,0],[2,.2,13],'White'));\n" +
        " P.push(spawn5(46,.6,0));\n" +
        " for(i=0;i<8;i++)P=P.concat(tree5(Math.cos(i*.8)*80,Math.sin(i*.8)*60));\n" +
        " return P}\n" +
        "function genVillage(){\n" +
        " var P=[ground5(150,'Bright green'),pp('PathX','Block',[0,.05,0],[140,.2,5],'Sand yellow'),pp('PathZ','Block',[0,.06,0],[5,.2,140],'Sand yellow'),spawn5(0,.6,6)];\n" +
        " var cols=['Bright red','Bright blue','Bright orange','Bright violet','Maroon','Deep blue'],pos=[[-24,-22],[24,-22],[-24,22],[24,22],[-52,0],[52,0]];\n" +
        " pos.forEach(function(q,i){P=P.concat(hut5(q[0],q[1],cols[i]))});\n" +
        " [[-12,-8],[12,8],[-12,12],[12,-12],[-40,-30],[40,30],[-40,34],[40,-34]].forEach(function(q){P=P.concat(tree5(q[0],q[1]))});\n" +
        " [[-5,-10],[5,10],[-5,30],[5,-30]].forEach(function(q){P=P.concat(lamp5(q[0],q[1]))});\n" +
        " P=P.concat(shift5(LIB[1].items[6].g(),0,-40));\n" +
        " return P}\n" +
        "function genIsland(){\n" +
        " var P=[pp('Sea','Block',[0,-1.6,0],[400,1,400],'Cyan',{tr:.35,material:'Glass'}),\n" +
        "  cyl('SandBase',[0,-.4,0],3,74,'Sand yellow'),cyl('SandMid',[0,1.2,0],2.4,58,'Sand yellow'),cyl('Grass',[0,2.6,0],1.6,40,'Bright green'),spawn5(0,3.9,0)],i;\n" +
        " for(i=0;i<5;i++){var a=i*1.25+.4,x=Math.cos(a)*(10+i*2),z=Math.sin(a)*(10+i*2);\n" +
        "  P.push(cyl('PalmTrunk',[x,8,z],10,1.2,'Reddish brown'),pp('Leaf','Ball',[x,13.6,z],[7,1.4,7],'Earth green'),pp('Leaf','Ball',[x,14.4,z],[4,1.2,4],'Bright green'))}\n" +
        " P=P.concat(shift5(LIB[1].items[3].g(),16,-10),shift5(LIB[1].items[7].g(),-12,8));\n" +
        " return P}\n" +
        "function genArena(){\n" +
        " var P=[ground5(80,'Dark stone grey')],i,n=22;\n" +
        " for(i=0;i<n;i++){var a=i/n*Math.PI*2;P.push(pp('Wall','Block',[Math.cos(a)*36,5,Math.sin(a)*36],[15,10,2],i%2?'Medium stone grey':'Dark stone grey',{rot:[0,-(a*180/Math.PI+90),0]}))}\n" +
        " [[-10,-8],[10,8],[0,0],[-14,12],[14,-12],[0,-18],[0,18]].forEach(function(q,k){P.push(pp('Cover'+k,'Block',[q[0],2.5,q[1]],[5,5,2],k%2?'Bright red':'Bright blue'))});\n" +
        " P.push(spawn5(-28,.6,0),spawn5(28,.6,0));\n" +
        " P[P.length-2].color='Bright blue';P[P.length-1].color='Bright red';\n" +
        " return P}\n" +
        "function genSkyline(){\n" +
        " var P=[ground5(200,'Dark stone grey')],i,j;RS5=99;\n" +
        " for(i=-3;i<=3;i++)for(j=-3;j<=3;j++){\n" +
        "  if(i===0||j===0)continue;\n" +
        "  var h=10+Math.floor(rnd5()*50),c=['Medium stone grey','Dark stone grey','Light blue','Navy blue','Silver'][Math.floor(rnd5()*5)];\n" +
        "  P.push(pp('Tower','Block',[i*26,h/2,j*26],[16,h,16],c),pp('Top','Block',[i*26,h+.5,j*26],[10,1,10],'Black'))}\n" +
        " P.push(pp('RoadX','Block',[0,.05,0],[200,.2,10],'Black'),pp('RoadZ','Block',[0,.06,0],[10,.2,200],'Black'),spawn5(0,.6,0));\n" +
        " return P}\n" +
        "var GEN={'Maze':genMaze,'Sports Car':function(){return [ground5(80,'Medium stone grey'),spawn5(-24,.6,-24)].concat(carParts())},'Obby Course':genObby,'Race Track':genTrack,'Village':genVillage,'Island':genIsland,'Arena PvP':genArena,'Skyline':genSkyline};\n" +
        "\n" +
        "/* ---------- TEMPLATE SCRIPT BARU ---------- */\n" +
        "TS['Koin pickup + leaderstats']=['Script','ServerScriptService',[\n" +
        " 'local Players = game:GetService(\"Players\")',\n" +
        " 'Players.PlayerAdded:Connect(function(plr)',\n" +
        " ' local ls = Instance.new(\"Folder\")',\n" +
        " ' ls.Name = \"leaderstats\"',\n" +
        " ' local c = Instance.new(\"IntValue\")',\n" +
        " ' c.Name = \"Coins\"',\n" +
        " ' c.Parent = ls',\n" +
        " ' ls.Parent = plr',\n" +
        " 'end)',\n" +
        " 'for _, part in workspace:GetDescendants() do',\n" +
        " ' if part:IsA(\"BasePart\") and string.sub(part.Name, 1, 5) == \"Coin_\" then',\n" +
        " '  local taken = false',\n" +
        " '  part.Touched:Connect(function(hit)',\n" +
        " '   if taken then return end',\n" +
        " '   local plr = Players:GetPlayerFromCharacter(hit.Parent)',\n" +
        " '   if not plr then return end',\n" +
        " '   taken = true',\n" +
        " '   local ls = plr:FindFirstChild(\"leaderstats\")',\n" +
        " '   if ls then ls.Coins.Value = ls.Coins.Value + 1 end',\n" +
        " '   part:Destroy()',\n" +
        " '  end)',\n" +
        " ' end',\n" +
        " 'end'].join('\\n')];\n" +
        "TS['Jump pad (Jump_)']=['Script','ServerScriptService',[\n" +
        " 'for _, part in workspace:GetDescendants() do',\n" +
        " ' if part:IsA(\"BasePart\") and string.sub(part.Name, 1, 5) == \"Jump_\" then',\n" +
        " '  part.Touched:Connect(function(hit)',\n" +
        " '   local h = hit.Parent:FindFirstChildOfClass(\"Humanoid\")',\n" +
        " '   if h then',\n" +
        " '    h.UseJumpPower = true',\n" +
        " '    h.JumpPower = 120',\n" +
        " '    h.Jump = true',\n" +
        " '    task.wait(1)',\n" +
        " '    h.JumpPower = 50',\n" +
        " '   end',\n" +
        " '  end)',\n" +
        " ' end',\n" +
        " 'end'].join('\\n')];\n" +
        "TS['Checkpoint (Checkpoint_)']=['Script','ServerScriptService',[\n" +
        " 'local Players = game:GetService(\"Players\")',\n" +
        " 'for _, part in workspace:GetDescendants() do',\n" +
        " ' if part:IsA(\"SpawnLocation\") and string.sub(part.Name, 1, 11) == \"Checkpoint_\" then',\n" +
        " '  part.Touched:Connect(function(hit)',\n" +
        " '   local plr = Players:GetPlayerFromCharacter(hit.Parent)',\n" +
        " '   if plr then plr.RespawnLocation = part end',\n" +
        " '  end)',\n" +
        " ' end',\n" +
        " 'end'].join('\\n')];\n" +
        "TS['Teleporter (TeleIn_ / TeleOut_)']=['Script','ServerScriptService',[\n" +
        " 'for _, part in workspace:GetDescendants() do',\n" +
        " ' if part:IsA(\"BasePart\") and string.sub(part.Name, 1, 7) == \"TeleIn_\" then',\n" +
        " '  local target = workspace:FindFirstChild(\"TeleOut_\" .. string.sub(part.Name, 8), true)',\n" +
        " '  part.Touched:Connect(function(hit)',\n" +
        " '   local hrp = hit.Parent:FindFirstChild(\"HumanoidRootPart\")',\n" +
        " '   if hrp and target then hrp.CFrame = CFrame.new(target.Position + Vector3.new(0, 4, 0)) end',\n" +
        " '  end)',\n" +
        " ' end',\n" +
        " 'end'].join('\\n')];\n" +
        "TS['Siklus siang-malam']=['Script','ServerScriptService',[\n" +
        " 'local L = game:GetService(\"Lighting\")',\n" +
        " 'while true do',\n" +
        " ' L.ClockTime = (L.ClockTime + 0.05) % 24',\n" +
        " ' task.wait(0.1)',\n" +
        " 'end'].join('\\n')];\n" +
        "TS['Pesan selamat datang']=['LocalScript','StarterPlayer',[\n" +
        " 'local Players = game:GetService(\"Players\")',\n" +
        " 'local gui = Instance.new(\"ScreenGui\")',\n" +
        " 'gui.Parent = Players.LocalPlayer:WaitForChild(\"PlayerGui\")',\n" +
        " 'local label = Instance.new(\"TextLabel\")',\n" +
        " 'label.Size = UDim2.new(0, 320, 0, 60)',\n" +
        " 'label.Position = UDim2.new(0.5, -160, 0, 24)',\n" +
        " 'label.Text = \"Selamat datang di game-ku!\"',\n" +
        " 'label.TextSize = 22',\n" +
        " 'label.Parent = gui',\n" +
        " 'task.wait(4)',\n" +
        " 'gui:Destroy()'].join('\\n')];\n" +
        "\n" +
        "/* ---------- TOOLS+ ---------- */\n" +
        "function afterEdit5(l){l.forEach(edApply);edBox();edProps();edTree();ED.dirty=true;multiBoxes()}\n" +
        "function needSel5(){var l=selList4();if(!l.length){toast('Pilih part dulu');return null}return l}\n" +
        "function cloneP5(p,nm){var c=JSON.parse(JSON.stringify(p));c.id=ED.nid++;if(nm)c.name=nm;return c}\n" +
        "function toolsPanel(){\n" +
        " var B=[['Drop ke tanah','tDrop()'],['Reset rotasi','tRot0()'],['Pusat ke origin','tCenter()'],['Snap ke grid','tSnapGrid()'],['Warna acak','tRandColor()'],['Ukuran acak','tRandSize()'],['Scatter','tScatter()'],['Array radial','tRadial()'],['Array grid','tGrid()'],['Tumpuk','tStack()'],['Mirror X','tMirror(0)'],['Mirror Z','tMirror(2)'],['Ukur jarak','tMeasure()'],['Multi-select','closeSheet();tbMulti()'],['Panel Multi','multiPanel()'],['Scene Check','sceneCheck()']];\n" +
        " panel('Tools+','<div class=\"muted small\" style=\"margin-bottom:8px\">Bekerja pada part terpilih ('+selList4().length+').</div><div class=\"grid2\">'+B.map(function(b){return '<button onclick=\"'+b[1]+'\">'+b[0]+'</button>'}).join('')+'</div>')}\n" +
        "function tDrop(){var l=needSel5();if(!l)return;pushUndo();l.forEach(function(p){p.pos[1]=p.size[1]/2});afterEdit5(l);closeSheet();toast('Part dijatuhkan ke tanah')}\n" +
        "function tRot0(){var l=needSel5();if(!l)return;pushUndo();l.forEach(function(p){p.rot=[0,0,0]});afterEdit5(l);closeSheet();toast('Rotasi direset')}\n" +
        "function tCenter(){\n" +
        " var l=needSel5();if(!l)return;pushUndo();\n" +
        " var cx=0,cz=0;l.forEach(function(p){cx+=p.pos[0];cz+=p.pos[2]});cx/=l.length;cz/=l.length;\n" +
        " l.forEach(function(p){p.pos=[p.pos[0]-cx,p.pos[1],p.pos[2]-cz]});afterEdit5(l);closeSheet();toast('Dipusatkan ke origin')}\n" +
        "function tSnapGrid(){var l=needSel5();if(!l)return;pushUndo();var s=Math.max(.25,SNAP.g>.05?SNAP.g:1);l.forEach(function(p){p.pos=p.pos.map(function(v){return Math.round(v/s)*s})});afterEdit5(l);closeSheet();toast('Snap ke grid '+s)}\n" +
        "function tRandColor(){var l=needSel5();if(!l)return;pushUndo();var k=Object.keys(BC);l.forEach(function(p){p.color=k[Math.floor(Math.random()*k.length)]});afterEdit5(l);closeSheet();toast('Warna diacak')}\n" +
        "function tRandSize(){var l=needSel5();if(!l)return;pushUndo();l.forEach(function(p){var f=.7+Math.random()*.6;p.size=p.size.map(function(v){return Math.max(.1,Math.round(v*f*10)/10)})});afterEdit5(l);closeSheet();toast('Ukuran diacak')}\n" +
        "function tScatter(){\n" +
        " var s=ED.sel;if(!s){toast('Pilih part dulu');return}\n" +
        " var n=parseInt(prompt('Jumlah salinan:','8'),10),r=parseFloat(prompt('Radius (stud):','30'));\n" +
        " if(!n||!r||n<1||n>200)return;pushUndo();\n" +
        " for(var i=0;i<n;i++){var c=cloneP5(s,s.name+'_s'+(i+1));c.pos=[s.pos[0]+(Math.random()*2-1)*r,s.pos[1],s.pos[2]+(Math.random()*2-1)*r];c.rot=[0,Math.random()*360,0];ED.parts.push(c);edMake(c)}\n" +
        " edTree();ED.dirty=true;closeSheet();toast('Scatter: '+n+' salinan')}\n" +
        "function tRadial(){\n" +
        " var s=ED.sel;if(!s){toast('Pilih part dulu');return}\n" +
        " var n=parseInt(prompt('Jumlah salinan:','8'),10),c0=ED.tgt;\n" +
        " if(!n||n<2||n>200)return;pushUndo();\n" +
        " var dx=s.pos[0]-c0.x,dz=s.pos[2]-c0.z,r=Math.hypot(dx,dz)||10,a0=Math.atan2(dz,dx);\n" +
        " for(var i=1;i<n;i++){var a=a0+i/n*Math.PI*2,c=cloneP5(s,s.name+'_r'+i),r0=(s.rot||[0,0,0]);c.pos=[c0.x+Math.cos(a)*r,s.pos[1],c0.z+Math.sin(a)*r];c.rot=[r0[0],-(a-a0)*180/Math.PI+r0[1],r0[2]];ED.parts.push(c);edMake(c)}\n" +
        " edTree();ED.dirty=true;closeSheet();toast('Array radial: '+n)}\n" +
        "function tGrid(){\n" +
        " var s=ED.sel;if(!s){toast('Pilih part dulu');return}\n" +
        " var nx=parseInt(prompt('Jumlah kolom (X):','4'),10),nz=parseInt(prompt('Jumlah baris (Z):','4'),10),sp=parseFloat(prompt('Jarak (stud):',String(Math.round(s.size[0]*1.5))));\n" +
        " if(!nx||!nz||!sp||nx*nz>400)return;pushUndo();\n" +
        " for(var i=0;i<nx;i++)for(var j=0;j<nz;j++){if(!i&&!j)continue;var c=cloneP5(s,s.name+'_g'+i+'_'+j);c.pos=[s.pos[0]+i*sp,s.pos[1],s.pos[2]+j*sp];ED.parts.push(c);edMake(c)}\n" +
        " edTree();ED.dirty=true;closeSheet();toast('Array grid: '+(nx*nz))}\n" +
        "function tStack(){\n" +
        " var s=ED.sel;if(!s){toast('Pilih part dulu');return}\n" +
        " var n=parseInt(prompt('Jumlah tumpukan:','5'),10);if(!n||n<2||n>100)return;pushUndo();\n" +
        " for(var i=1;i<n;i++){var c=cloneP5(s,s.name+'_t'+i);c.pos=[s.pos[0],s.pos[1]+s.size[1]*i,s.pos[2]];ED.parts.push(c);edMake(c)}\n" +
        " edTree();ED.dirty=true;closeSheet();toast('Tumpukan: '+n)}\n" +
        "function tMirror(ax){\n" +
        " var l=needSel5();if(!l)return;pushUndo();var made=[];\n" +
        " l.forEach(function(p){var c=cloneP5(p,p.name+'_m');c.pos=c.pos.slice();c.pos[ax]=-c.pos[ax];var r=(c.rot||[0,0,0]).slice();if(ax===0){r[1]=-r[1];r[2]=-r[2]}else{r[0]=-r[0];r[1]=-r[1]}c.rot=r;ED.parts.push(c);edMake(c);made.push(c)});\n" +
        " edTree();ED.dirty=true;closeSheet();toast('Mirror '+(ax===0?'X':'Z')+': '+made.length+' part')}\n" +
        "function tMeasure(){\n" +
        " var l=selList4();\n" +
        " if(l.length<2){toast('Aktifkan Multi lalu pilih 2 part');return}\n" +
        " var a=l[0],b=l[1],d=Math.hypot(a.pos[0]-b.pos[0],a.pos[1]-b.pos[1],a.pos[2]-b.pos[2]);\n" +
        " panel('Ukur jarak','<div class=\"kv\"><b>'+esc(a.name)+' ke '+esc(b.name)+'</b>'+(Math.round(d*100)/100)+' stud</div><div class=\"kv\"><b>Selisih X / Y / Z</b>'+[0,1,2].map(function(i){return Math.round(Math.abs(a.pos[i]-b.pos[i])*100)/100}).join(' / ')+'</div>')}\n" +
        "\n" +
        "/* ---------- MULTI-SELECT ---------- */\n" +
        "var MH=[];\n" +
        "function multiBoxes(){\n" +
        " MH.forEach(function(h){try{ED.scene.remove(h)}catch(e){}});MH=[];\n" +
        " if(!ED.scene||!window.THREE)return;\n" +
        " if(ED.multi&&ED.multi.length>1)ED.multi.forEach(function(p){var m=ED.meshes[p.id];if(m){var h=new THREE.BoxHelper(m,0xffb020);ED.scene.add(h);MH.push(h)}})}\n" +
        "var _es5=edSelect;\n" +
        "edSelect=function(p){\n" +
        " if(TB.multi&&p){\n" +
        "  var m=(ED.multi||[]).slice(),i=m.indexOf(p);\n" +
        "  if(i>-1)m.splice(i,1);else m.push(p);\n" +
        "  _es5(p);ED.multi=m;ED.sel=m.length?m[m.length-1]:null;\n" +
        "  try{edBox()}catch(e){}}\n" +
        " else _es5(p);\n" +
        " multiBoxes();tbMark()};\n" +
        "function tbMulti(){\n" +
        " hap();TB.multi=!TB.multi;\n" +
        " if(!TB.multi){ED.multi=ED.sel?[ED.sel]:[];multiBoxes()}\n" +
        " tbMark();toast(TB.multi?'Multi-select aktif: ketuk part untuk menambah/mengurangi':'Multi-select mati')}\n" +
        "var _bb5=bbar;\n" +
        "bbar=function(){_bb5();var o=$('bb');if(o&&ED.multi&&ED.multi.length>1)o.insertAdjacentHTML('beforeend','<button onclick=\"multiPanel()\">Multi ('+ED.multi.length+')</button>')};\n" +
        "setInterval(function(){MH.forEach(function(h){try{h.update()}catch(e){}})},500);\n" +
        "function alignM(i,mode){\n" +
        " var l=selList4();if(l.length<2){toast('Pilih 2+ part');return}pushUndo();\n" +
        " var lo=1e9,hi=-1e9;\n" +
        " l.forEach(function(p){lo=Math.min(lo,p.pos[i]-p.size[i]/2);hi=Math.max(hi,p.pos[i]+p.size[i]/2)});\n" +
        " l.forEach(function(p){var v=p.pos.slice();v[i]=mode==='min'?lo+p.size[i]/2:mode==='max'?hi-p.size[i]/2:(lo+hi)/2;p.pos=v});\n" +
        " afterEdit5(l);toast('Align '+['X','Y','Z'][i]+' '+mode)}\n" +
        "function distM(i){\n" +
        " var l=selList4().slice();if(l.length<3){toast('Pilih 3+ part');return}pushUndo();\n" +
        " l.sort(function(a,b){return a.pos[i]-b.pos[i]});\n" +
        " var a=l[0].pos[i],b=l[l.length-1].pos[i],st=(b-a)/(l.length-1);\n" +
        " l.forEach(function(p,k){var v=p.pos.slice();v[i]=a+st*k;p.pos=v});\n" +
        " afterEdit5(l);toast('Distribusi '+['X','Y','Z'][i])}\n" +
        "function dupM(){\n" +
        " var l=needSel5();if(!l)return;pushUndo();var made=[];\n" +
        " l.forEach(function(p){var c=cloneP5(p,p.name+'_copy');c.pos=[p.pos[0]+4,p.pos[1],p.pos[2]];ED.parts.push(c);edMake(c);made.push(c)});\n" +
        " ED.multi=made;ED.sel=made[made.length-1];edTree();edBox();multiBoxes();ED.dirty=true;closeSheet();toast('Duplikat '+made.length+' part')}\n" +
        "function delM(){\n" +
        " var l=needSel5();if(!l)return;pushUndo();\n" +
        " l.slice().forEach(function(p){var m=ED.meshes[p.id];if(m){ED.scene.remove(m);m.geometry.dispose();m.material.dispose();delete ED.meshes[p.id]}});\n" +
        " ED.parts=ED.parts.filter(function(x){return l.indexOf(x)<0});\n" +
        " ED.multi=[];ED.sel=null;edBox();edTree();edProps();multiBoxes();if(typeof bbar==='function')bbar();ED.dirty=true;closeSheet();toast('Dihapus '+l.length+' part')}\n" +
        "function multiPanel(){\n" +
        " var n=selList4().length,h='<div class=\"row sp\"><span><b>'+n+'</b> part dipilih</span><button class=\"'+(TB.multi?'pri':'')+'\" onclick=\"tbMulti();multiPanel()\">Multi: '+(TB.multi?'On':'Off')+'</button></div>';\n" +
        " ['X','Y','Z'].forEach(function(a,i){h+='<div class=\"lbl\" style=\"margin-top:10px\">Align '+a+'</div><div class=\"grid3\" style=\"margin:4px 0\"><button onclick=\"alignM('+i+',\\'min\\')\">Min</button><button onclick=\"alignM('+i+',\\'mid\\')\">Tengah</button><button onclick=\"alignM('+i+',\\'max\\')\">Max</button></div>'});\n" +
        " h+='<div class=\"lbl\" style=\"margin-top:10px\">Distribusi merata</div><div class=\"grid3\" style=\"margin:4px 0\"><button onclick=\"distM(0)\">X</button><button onclick=\"distM(1)\">Y</button><button onclick=\"distM(2)\">Z</button></div>';\n" +
        " h+='<div class=\"grid2\" style=\"margin-top:12px\"><button onclick=\"closeSheet();grp()\">Group</button><button onclick=\"closeSheet();ungroup()\">Ungroup</button><button onclick=\"dupM()\">Duplicate</button><button class=\"dng\" onclick=\"delM()\">Delete</button><button onclick=\"closeSheet();toggleAnchor()\">Anchor</button><button onclick=\"colorPanel()\">Warna</button><button onclick=\"tMirror(0)\">Mirror X</button><button onclick=\"tMirror(2)\">Mirror Z</button></div>';\n" +
        " panel('Multi-select',h)}\n" +
        "\n" +
        "/* ---------- SCENE CHECK ---------- */\n" +
        "function sceneCheck(){\n" +
        " var P=ED.parts,un=0,sp=0,names={},dup=0,big=0,low=0,hid=0,tri=0;\n" +
        " P.forEach(function(p){\n" +
        "  if(p.anchored===false)un++;if(p.cls==='SpawnLocation'||/spawn/i.test(p.name))sp++;\n" +
        "  names[p.name]=(names[p.name]||0)+1;if(p.hidden)hid++;\n" +
        "  if(Math.max(p.size[0],p.size[1],p.size[2])>600)big++;\n" +
        "  if(p.pos[1]<-60)low++;\n" +
        "  tri+=p.shape==='Ball'?768:p.shape==='Cylinder'?96:p.shape==='Wedge'?8:12});\n" +
        " Object.keys(names).forEach(function(k){if(names[k]>1&&!/^(Part|Wall|Step|Platform|Stone|Road|Curb|Tower|Top|Leaf|Layer|Post|Cover|Finish|Coin|Leaves|Pillar|Wheel|Stem|Bloom|Window|Building)/.test(k))dup+=names[k]-1});\n" +
        " function row(ok,t,btn){return '<div class=\"warn '+(ok?'ok':'bad')+'\"><span>'+t+'</span>'+(btn&&!ok?'<button onclick=\"'+btn[1]+'\">'+btn[0]+'</button>':'')+'</div>'}\n" +
        " var h='<div class=\"grid3\"><div class=\"kv\"><b>Part</b>'+P.length+'</div><div class=\"kv\"><b>Script</b>'+(ED.scripts||[]).length+'</div><div class=\"kv\"><b>Segitiga</b>'+tri+'</div></div>';\n" +
        " h+=row(sp>0,sp>0?'SpawnLocation ada ('+sp+')':'Belum ada SpawnLocation',['Tambah spawn','scFixSpawn()']);\n" +
        " h+=row(un===0,un===0?'Semua part anchored':un+' part unanchored',['Anchor semua','scFixAnchor()']);\n" +
        " h+=row(big===0,big===0?'Tidak ada part raksasa':big+' part lebih dari 600 stud');\n" +
        " h+=row(low===0,low===0?'Tidak ada part jatuh jauh':low+' part berada di bawah -60');\n" +
        " h+=row(dup===0,dup===0?'Nama part unik':dup+' nama part ganda (selain nama umum)');\n" +
        " h+=row(P.length<2500,P.length<2500?'Jumlah part aman untuk HP':'Part sangat banyak, performa bisa turun');\n" +
        " h+='<div class=\"muted small\" style=\"margin-top:8px\">Part tersembunyi: '+hid+'. Segitiga adalah perkiraan.</div>';\n" +
        " panel('Scene Check',h)}\n" +
        "function scFixSpawn(){addParts5([spawn5(0,.6,0)],'Spawn');closeSheet();toast('SpawnLocation ditambahkan')}\n" +
        "function scFixAnchor(){pushUndo();ED.parts.forEach(function(p){p.anchored=undefined});ED.dirty=true;edProps();closeSheet();toast('Semua part anchored')}\n" +
        "\n" +
        "/* ---------- RIG BUILDER ---------- */\n" +
        "var RG2={t:'R15',fem:0,pr:0,anch:1,cloth:0,skin:'',anim:0,as:'Rig',tab:'pre'};\n" +
        "var PR2=[\n" +
        " {n:'Avatar',skin:'Bright yellow',torso:'Bright blue',legs:'Bright green',cloth:'Bright red',hat:'Dark stone grey'},\n" +
        " {n:'Blocky',skin:'Medium stone grey',torso:'Bright red',legs:'Dark stone grey',cloth:'Bright orange',hat:'Black'},\n" +
        " {n:'Mannequin',skin:'White',torso:'White',legs:'White',cloth:'Silver',hat:'White'},\n" +
        " {n:'Robot',skin:'Silver',torso:'Cyan',legs:'Dark stone grey',cloth:'Deep blue',hat:'Gold'},\n" +
        " {n:'Zombie',skin:'Earth green',torso:'Navy blue',legs:'Reddish brown',cloth:'Maroon',hat:'Black'},\n" +
        " {n:'Ninja',skin:'Sand yellow',torso:'Black',legs:'Black',cloth:'Really red',hat:'Black'}];\n" +
        "function figHtml(p){return '<div class=\"fig\"><span class=\"h\" style=\"background:'+BC[p.skin]+'\"></span><span class=\"t\" style=\"background:'+BC[p.torso]+'\"></span><span class=\"l\" style=\"background:'+BC[p.legs]+'\"></span></div>'}\n" +
        "function rgSeg(k,v,l){var js=(typeof v==='string')?\"'\"+v+\"'\":v;return '<button class=\"'+(RG2[k]===v?'pri':'')+'\" onclick=\"RG2.'+k+'='+js+';rigPanel2()\">'+l+'</button>'}\n" +
        "function outfits4(){return jl('outfits')}\n" +
        "function rigPanel2(tab){\n" +
        " if(typeof tab==='string')RG2.tab=tab;\n" +
        " var R=RG2,h='';\n" +
        " h+='<b>Rig</b><div class=\"grid2\">'+rgSeg('t','R15','R15')+rgSeg('t','R6','R6')+'</div>';\n" +
        " h+='<b>Body</b><div class=\"grid2\">'+rgSeg('fem',0,'Masculine')+rgSeg('fem',1,'Feminine')+'</div>';\n" +
        " h+='<div class=\"tabs\" style=\"margin:8px 0\"><button class=\"'+(R.tab==='pre'?'on':'')+'\" onclick=\"rigPanel2(\\'pre\\')\">Presets</button><button class=\"'+(R.tab==='out'?'on':'')+'\" onclick=\"rigPanel2(\\'out\\')\">My outfits</button></div>';\n" +
        " if(R.tab==='pre'){\n" +
        "  h+='<div class=\"grid3\">'+PR2.map(function(p,i){return '<button class=\"fc'+(R.pr===i?' sel':'')+'\" onclick=\"RG2.pr='+i+';rigPanel2()\">'+figHtml(p)+'<span class=\"small\">'+p.n+'</span></button>'}).join('')+'</div>'}\n" +
        " else{\n" +
        "  var O=outfits4();\n" +
        "  h+='<div class=\"row\" style=\"margin-bottom:8px\"><input id=\"rgON\" placeholder=\"Nama outfit...\"><button class=\"pri\" onclick=\"rgSaveOutfit()\">Simpan</button></div>';\n" +
        "  h+=O.length?O.map(function(o,i){return '<div class=\"kv\"><div class=\"row sp\"><div><b>'+esc(PR2[o.pr]?PR2[o.pr].n:'Avatar')+' \\u00b7 '+(o.t||'R15')+'</b>'+esc(o.name)+'</div><span class=\"row\"><button onclick=\"rgLoadOutfit('+i+')\">Pakai</button><button class=\"dng\" onclick=\"rgDelOutfit('+i+')\">Hapus</button></span></div></div>'}).join(''):'<div class=\"muted small\">Belum ada outfit tersimpan.</div>'}\n" +
        " h+='<label class=\"chk\"><input type=\"checkbox\" '+(R.anch?'checked':'')+' onchange=\"RG2.anch=this.checked?1:0\"> Anchored</label>';\n" +
        " h+='<label class=\"chk\"><input type=\"checkbox\" '+(R.cloth?'checked':'')+' onchange=\"RG2.cloth=this.checked?1:0\"> Clothing &amp; accessories</label>';\n" +
        " h+='<label class=\"chk\"><input type=\"checkbox\" '+(R.anim?'checked':'')+' onchange=\"RG2.anim=this.checked?1:0\"> Animate script</label>';\n" +
        " h+='<div class=\"lbl\" style=\"margin-top:6px\">Outfit skin colour</div><select onchange=\"RG2.skin=this.value\"><option value=\"\">(ikuti preset)</option>'+Object.keys(BC).map(function(k){return '<option value=\"'+k+'\"'+(R.skin===k?' selected':'')+'>'+k+'</option>'}).join('')+'</select>';\n" +
        " h+='<div class=\"lbl\" style=\"margin-top:10px\">Insert as</div><div class=\"grid2\">'+rgSeg('as','Rig','Rig in Workspace')+rgSeg('as','StarterCharacter','StarterCharacter')+'</div>';\n" +
        " h+='<button class=\"pri f\" onclick=\"rig2Build()\">Insert Rig</button>';\n" +
        " panel('Rig Builder',h)}\n" +
        "function rgSaveOutfit(){\n" +
        " var n=($('rgON').value||'').trim();if(!n){toast('Nama outfit wajib diisi');return}\n" +
        " var O=outfits4();O.unshift({name:n,pr:RG2.pr,t:RG2.t,fem:RG2.fem,skin:RG2.skin,cloth:RG2.cloth});\n" +
        " Android.save('outfits',JSON.stringify(O.slice(0,30)));toast('Outfit disimpan: '+n);rigPanel2('out')}\n" +
        "function rgLoadOutfit(i){var o=outfits4()[i];if(!o)return;RG2.pr=o.pr||0;RG2.t=o.t||'R15';RG2.fem=o.fem||0;RG2.skin=o.skin||'';RG2.cloth=o.cloth||0;toast('Outfit dipakai');rigPanel2('pre')}\n" +
        "function rgDelOutfit(i){var O=outfits4();O.splice(i,1);Android.save('outfits',JSON.stringify(O));rigPanel2('out')}\n" +
        "function rig2Parts(){\n" +
        " var R=RG2,P=PR2[R.pr]||PR2[0],sk=R.skin||P.skin,w=R.fem?.88:1,x0=Math.round(ED.tgt.x),z0=Math.round(ED.tgt.z),L=[];\n" +
        " function add(n,sz,pos,col,ex){var o={name:n,size:sz,pos:[pos[0]+x0,pos[1],pos[2]+z0],color:col,shape:'Block'};if(ex)for(var k in ex)o[k]=ex[k];L.push(o)}\n" +
        " var top,ty;\n" +
        " if(R.t==='R6'){\n" +
        "  add('Head',[2,1,1],[0,4.5,0],sk);add('Torso',[2*w,2,1],[0,3,0],P.torso);\n" +
        "  add('Left Arm',[1,2,1],[-1.5*w,3,0],sk);add('Right Arm',[1,2,1],[1.5*w,3,0],sk);\n" +
        "  add('Left Leg',[1,2,1],[-.5,1,0],P.legs);add('Right Leg',[1,2,1],[.5,1,0],P.legs);\n" +
        "  top=5;ty=3}\n" +
        " else{\n" +
        "  add('Head',[1.2,1.2,1.2],[0,5.6,0],sk);add('UpperTorso',[2*w,1.6,1],[0,4.5,0],P.torso);add('LowerTorso',[2*w,.4,1],[0,3.5,0],P.torso);\n" +
        "  add('LeftUpperArm',[1,1.2,1],[-1.5*w,4.8,0],sk);add('LeftLowerArm',[1,1.1,1],[-1.5*w,3.7,0],sk);add('LeftHand',[1,.3,1],[-1.5*w,3,0],sk);\n" +
        "  add('RightUpperArm',[1,1.2,1],[1.5*w,4.8,0],sk);add('RightLowerArm',[1,1.1,1],[1.5*w,3.7,0],sk);add('RightHand',[1,.3,1],[1.5*w,3,0],sk);\n" +
        "  add('LeftUpperLeg',[1,1.2,1],[-.5,2.6,0],P.legs);add('LeftLowerLeg',[1,1.1,1],[-.5,1.5,0],P.legs);add('LeftFoot',[1,.3,1],[-.5,.8,0],P.legs);\n" +
        "  add('RightUpperLeg',[1,1.2,1],[.5,2.6,0],P.legs);add('RightLowerLeg',[1,1.1,1],[.5,1.5,0],P.legs);add('RightFoot',[1,.3,1],[.5,.8,0],P.legs);\n" +
        "  top=6.2;ty=4.2}\n" +
        " add('HumanoidRootPart',[2,2,1],[0,3,0],'White',{hidden:true});\n" +
        " if(R.cloth){\n" +
        "  add('Shirt',[2*w+.1,2.1,1.1],[0,ty,0],P.cloth);\n" +
        "  add('Hat',[R.t==='R6'?2.2:1.5,.5,R.t==='R6'?1.2:1.5],[0,top+.25,0],P.hat)}\n" +
        " return L}\n" +
        "function rig2Build(){\n" +
        " var R=RG2,P=PR2[R.pr]||PR2[0],L=rig2Parts(),g=(R.as==='StarterCharacter')?'StarterCharacter':(P.n+' Rig');\n" +
        " pushUndo();\n" +
        " if(g==='StarterCharacter'){\n" +
        "  ED.parts.filter(function(p){return p.group==='StarterCharacter'}).forEach(function(p){var m=ED.meshes[p.id];if(m){ED.scene.remove(m);m.geometry.dispose();m.material.dispose();delete ED.meshes[p.id]}});\n" +
        "  ED.parts=ED.parts.filter(function(p){return p.group!=='StarterCharacter'})}\n" +
        " L.forEach(function(p){p.id=ED.nid++;p.cls='Part';p.rot=[0,0,0];p.material='Plastic';p.group=g;if(!R.anch)p.anchored=false;if(p.tr==null)p.tr=0;ED.parts.push(p);edMake(p)});\n" +
        " if(R.anim){\n" +
        "  ED.scripts=ED.scripts||[];\n" +
        "  if(!ED.scripts.some(function(s){return s.name==='Animate'&&s.parent==='StarterCharacterScripts'}))\n" +
        "   ED.scripts.push({id:Date.now(),name:'Animate',type:'LocalScript',parent:'StarterCharacterScripts',source:'local char = script.Parent\\nlocal humanoid = char:WaitForChild(\"Humanoid\")\\nprint(\"Animate aktif untuk\", char.Name)'})}\n" +
        " edTree();edProps();ED.dirty=true;closeSheet();toast('Rig '+R.t+' ditambahkan ('+L.length+' part)')}\n" +
        "rigPanel=rigPanel2;\n" +
        "\n" +
        "/* ---------- SCRIPTS / ASSETS / COLLAB / AVATAR ---------- */\n" +
        "function scriptsPanel(){\n" +
        " var L=ED.scripts||[];\n" +
        " var h='<div class=\"grid2\"><button class=\"pri\" onclick=\"closeSheet();edNewScript()\">+ Script</button><button onclick=\"addMenu(\\'ServerScriptService\\',0)\">Template</button></div>';\n" +
        " h+=L.length?L.map(function(s,i){return '<div class=\"kv\"><div class=\"row sp\"><div><b>'+esc(s.type)+' \\u00b7 '+esc(s.parent)+'</b>'+esc(s.name)+'</div><span class=\"row\"><button onclick=\"scrEdit('+i+')\">Edit</button><button class=\"dng\" onclick=\"scrDel('+i+')\">Hapus</button></span></div></div>'}).join(''):'<div class=\"muted small\" style=\"margin-top:8px\">Belum ada script.</div>';\n" +
        " panel('Scripts ('+L.length+')',h)}\n" +
        "function scrEdit(i){var s=(ED.scripts||[])[i];if(!s)return;closeSheet();openScriptEditor(s)}\n" +
        "function scrDel(i){var s=(ED.scripts||[])[i];if(!s)return;ask('Hapus script?',s.name,'Hapus',function(){ED.scripts.splice(i,1);ED.dirty=true;edTree();scriptsPanel()})}\n" +
        "function assetsPanel(){\n" +
        " var raw=[];try{raw=JSON.parse(Android.rawList()||'[]')}catch(e){}\n" +
        " var sc=[];try{sc=sceneIdx()}catch(e2){}\n" +
        " var h='<div class=\"grid2\"><button class=\"pri\" onclick=\"closeSheet();Android.pickFile()\">Import .rbxl / .rbxlx</button><button onclick=\"closeSheet();openFolder()\">Folder / ZIP</button></div>';\n" +
        " h+='<div class=\"grp\" style=\"margin:8px 2px\">FILE ASLI (.rbxl)</div>';\n" +
        " h+=raw.length?raw.map(function(r){return '<div class=\"kv\"><div class=\"row sp\"><div><b>'+Math.round((r.size||0)/1024)+' KB</b>'+esc(r.name)+'</div><span class=\"row\"><button onclick=\"Android.rawExport(\\''+r.key+'\\')\">Export</button><button class=\"dng\" onclick=\"Android.rawDelete(\\''+r.key+'\\');assetsPanel()\">Hapus</button></span></div></div>'}).join(''):'<div class=\"muted small\">Belum ada file asli.</div>';\n" +
        " h+='<div class=\"grp\" style=\"margin:8px 2px\">PROJECT TERSIMPAN</div>';\n" +
        " h+=sc.length?sc.map(function(x){return '<button class=\"li\" onclick=\"closeSheet();openSaved(\\''+x.slot+'\\')\">'+esc(x.name)+' \\u00b7 '+(x.n||0)+' part</button>'}).join(''):'<div class=\"muted small\">Belum ada project tersimpan.</div>';\n" +
        " panel('Assets',h)}\n" +
        "function collabPanel(){\n" +
        " panel('Collaborate','<div class=\"muted small\">Bagikan scene lewat teks JSON. Salin lalu kirim ke temanmu, atau tempel JSON dari mereka.</div><button class=\"pri f\" style=\"margin-top:10px\" onclick=\"Android.copy(JSON.stringify(sceneObj()));toast(\\'Scene JSON disalin\\')\">Salin scene (JSON)</button><div class=\"lbl\" style=\"margin-top:12px\">Tempel scene</div><textarea id=\"colIn\" placeholder=\"Tempel JSON scene di sini...\"></textarea><button class=\"f\" onclick=\"collabImport()\">Impor (ganti scene)</button>')}\n" +
        "function collabImport(){\n" +
        " var d;try{d=JSON.parse($('colIn').value.trim())}catch(e){toast('JSON tidak valid');return}\n" +
        " if(!d||!Array.isArray(d.parts)){toast('Format scene salah');return}\n" +
        " ask('Ganti scene?','Scene saat ini akan diganti dengan hasil impor.','Impor',function(){\n" +
        "  edOpen(ED.title||'Collab',d.parts);\n" +
        "  ED.scripts=d.scripts||[];ED.remotes=d.remotes||[];ED.guis=d.guis||[];ED.folders=d.folders||[];ED.lighting=d.lighting||{};\n" +
        "  var m=ED.nid;[ED.scripts,ED.remotes,ED.guis,ED.folders].forEach(function(l){l.forEach(function(x){if((x.id||0)>=m)m=x.id+1})});ED.nid=m;\n" +
        "  edTree();ED.dirty=true;closeSheet();toast('Scene diimpor')})}\n" +
        "function avatarSettings(){\n" +
        " var pr=parseInt(ld('av_pr')||'0',10)||0,sk=ld('av_skin')||'';\n" +
        " var h='<div class=\"muted small\">Warna avatar yang dipakai saat Play.</div><div class=\"grid3\" style=\"margin-top:8px\">'+PR2.map(function(p,i){return '<button class=\"fc'+(pr===i?' sel':'')+'\" onclick=\"avSet('+i+')\">'+figHtml(p)+'<span class=\"small\">'+p.n+'</span></button>'}).join('')+'</div>';\n" +
        " h+='<div class=\"lbl\">Skin colour</div><select onchange=\"Android.save(\\'av_skin\\',this.value);toast(\\'Skin disimpan\\')\"><option value=\"\">(ikuti preset)</option>'+Object.keys(BC).map(function(k){return '<option value=\"'+k+'\"'+(sk===k?' selected':'')+'>'+k+'</option>'}).join('')+'</select>';\n" +
        " panel('Avatar Settings',h)}\n" +
        "function avSet(i){Android.save('av_pr',String(i));toast('Avatar: '+PR2[i].n);avatarSettings()}\n" +
        "</script>\n";

    static final String H11 =
        "<script>\n" +
        "/* RoStudio patch C: play mode + gestur + game settings */\n" +
        "(function(){\n" +
        "var css=[\n" +
        "'#pl .escb{background:#1c2230;color:#fff;padding:16px;border-radius:18px;min-width:230px;display:flex;flex-direction:column;gap:8px;text-align:center}',\n" +
        "'#pl .escb button{position:static;padding:11px 14px;border-radius:12px;background:#2a3350;color:#fff;border:0}',\n" +
        "'#pl .escb button.pri{background:#3b7cff}#pl .escb button.dng{background:#e5484d}',\n" +
        "'#devsim{position:absolute;pointer-events:none;border:2px dashed #ffffffaa;border-radius:18px;box-shadow:0 0 0 9999px #0007;z-index:11;display:flex;align-items:flex-start;justify-content:center}',\n" +
        "'#devsim span{background:#101522;color:#fff;font:11px sans-serif;padding:3px 10px;border-radius:0 0 10px 10px}'\n" +
        "].join('\\n');\n" +
        "var st=document.createElement('style');st.textContent=css;document.head.appendChild(st);\n" +
        "})();\n" +
        "\n" +
        "/* ---------- LANGIT / WAKTU ---------- */\n" +
        "var SKY={day:{n:'Siang',bg:0x9fb8c9,h:.85,d:.8},sunset:{n:'Sore',bg:0xe39a63,h:.65,d:.9},night:{n:'Malam',bg:0x0b1020,h:.3,d:.15},dawn:{n:'Pagi',bg:0xbcd2e8,h:.75,d:.6}};\n" +
        "function applySky(k){\n" +
        " k=k||ld('sky')||'day';var s=SKY[k]||SKY.day;\n" +
        " if(!ED.scene||!window.THREE)return;\n" +
        " ED.scene.background=new THREE.Color(s.bg);\n" +
        " if(ED.scene.fog)ED.scene.fog.color.setHex(s.bg);\n" +
        " ED.scene.traverse(function(o){if(o.isHemisphereLight)o.intensity=s.h;if(o.isDirectionalLight)o.intensity=s.d})}\n" +
        "function setSky(k){Android.save('sky',k);applySky(k);toast('Waktu: '+SKY[k].n)}\n" +
        "var _eo4=edOpen;\n" +
        "edOpen=function(t,p){\n" +
        " _eo4(t,p);\n" +
        " var n=0,iv=setInterval(function(){if(ED.scene){applySky();clearInterval(iv)}else if(++n>40)clearInterval(iv)},300)};\n" +
        "\n" +
        "/* ---------- GAME SETTINGS / CONTROLLER ---------- */\n" +
        "function camD4(){return parseInt(ld('camd'),10)||24}\n" +
        "function gameSettings(){\n" +
        " var cd=camD4(),js=parseInt(ld('jsize'),10)||64,sk=ld('sky')||'day';\n" +
        " function b(on,label,fn){return '<button class=\"'+(on?'pri':'')+'\" onclick=\"'+fn+'\">'+label+'</button>'}\n" +
        " var h='<div class=\"grp\">WAKTU</div><div class=\"grid2\">'+Object.keys(SKY).map(function(k){return b(sk===k,SKY[k].n,\"setSky('\"+k+\"');gameSettings()\")}).join('')+'</div>';\n" +
        " h+='<div class=\"grp\">JARAK KAMERA (PLAY)</div><div class=\"grid3\">'+[[12,'Dekat'],[24,'Normal'],[40,'Jauh']].map(function(x){return b(cd===x[0],x[1],\"Android.save('camd','\"+x[0]+\"');gameSettings()\")}).join('')+'</div>';\n" +
        " h+='<div class=\"grp\">TOMBOL LOMPAT</div><div class=\"grid3\">'+[[52,'Kecil'],[64,'Sedang'],[80,'Besar']].map(function(x){return b(js===x[0],x[1],\"Android.save('jsize','\"+x[0]+\"');gameSettings()\")}).join('')+'</div>';\n" +
        " panel('Game Settings',h)}\n" +
        "function controllerPanel(){\n" +
        " function row(k,l){return '<div class=\"row sp\" style=\"margin:8px 0\"><span>'+l+'</span><button class=\"'+(CT(k)?'pri':'')+'\" style=\"min-width:56px\" onclick=\"ctlToggle(\\''+k+'\\');controllerPanel()\">'+(CT(k)?'On':'Off')+'</button></div>'}\n" +
        " panel('Controller',row('classic','Classic Thumbstick (off = D-pad)')+row('haptic','Haptic Feedback')+row('vkb','Virtual Keyboard saat Play')+row('mini','Minimap saat Play')+'<div class=\"muted small\" style=\"margin-top:8px\">Papan tombol: W A S D, Spasi (lompat), Shift, Ctrl, serta Q E R T F G untuk script Lua. Ukuran tombol lompat ada di Game Settings.</div>')}\n" +
        "\n" +
        "/* ---------- DEVICE SIMULATOR ---------- */\n" +
        "var DV={k:'off',land:true};\n" +
        "var DEVS={phone:['Phone',390,844],tablet:['Tablet',820,1180],desktop:['Desktop',1280,720]};\n" +
        "function deviceSim(){\n" +
        " var h='<div class=\"grid2\">'+Object.keys(DEVS).map(function(k){return '<button class=\"'+(DV.k===k?'pri':'')+'\" onclick=\"devSet(\\''+k+'\\')\">'+DEVS[k][0]+'</button>'}).join('')+'<button class=\"'+(DV.k==='off'?'pri':'')+'\" onclick=\"devSet(\\'off\\')\">Off</button></div>';\n" +
        " h+='<div class=\"row sp\" style=\"margin-top:8px\"><span>Landscape</span><button class=\"'+(DV.land?'pri':'')+'\" onclick=\"DV.land=!DV.land;devSet(DV.k);deviceSim()\">'+(DV.land?'On':'Off')+'</button></div>';\n" +
        " h+='<div class=\"muted small\" style=\"margin-top:8px\">Menampilkan bingkai rasio layar perangkat di viewport sebagai panduan penataan.</div>';\n" +
        " panel('Device Simulator',h)}\n" +
        "function devSet(k){\n" +
        " DV.k=k;var o=$('devsim');if(o)o.remove();\n" +
        " if(k==='off'||!DEVS[k]){return}\n" +
        " var vp=$('vp');if(!vp)return;\n" +
        " var w=DEVS[k][1],h=DEVS[k][2];\n" +
        " if(DV.land&&h>w){var t=w;w=h;h=t}\n" +
        " if(!DV.land&&w>h){var t2=w;w=h;h=t2}\n" +
        " var vw=vp.clientWidth*.94,vh=vp.clientHeight*.9,sc=Math.min(vw/w,vh/h),dw=Math.round(w*sc),dh=Math.round(h*sc);\n" +
        " o=document.createElement('div');o.id='devsim';\n" +
        " o.style.cssText='width:'+dw+'px;height:'+dh+'px;left:'+Math.round((vp.clientWidth-dw)/2)+'px;top:'+Math.round((vp.clientHeight-dh)/2)+'px';\n" +
        " o.innerHTML='<span>'+DEVS[k][0]+' '+w+'x'+h+'</span>';\n" +
        " vp.appendChild(o);closeSheet()}\n" +
        "\n" +
        "/* ---------- GESTUR VIEWPORT: double-tap focus + long-press menu ---------- */\n" +
        "function quickMenu(){\n" +
        " var p=ED.sel;if(!p)return;\n" +
        " panel('Quick: '+esc(p.name),'<div class=\"grid2\"><button onclick=\"closeSheet();edDup()\">Duplicate</button><button onclick=\"closeSheet();edDel()\">Delete</button><button onclick=\"closeSheet();edFocus()\">Focus</button><button onclick=\"closeSheet();grp()\">Group</button><button onclick=\"qRename()\">Rename</button><button onclick=\"closeSheet();toggleAnchor()\">Anchor</button><button onclick=\"closeSheet();lockSel()\">Lock</button><button onclick=\"colorPanel()\">Color</button><button onclick=\"xfPanel()\">Transform</button><button onclick=\"closeSheet();dockOn4()\">Properties</button></div>')}\n" +
        "function qRename(){var p=ED.sel;if(!p)return;closeSheet();var n=prompt('Nama baru:',p.name);if(n&&n.trim()){pushUndo();p.name=n.trim();edTree();edProps()}}\n" +
        "function dockOn4(){var e=$('ed');if(!e.classList.contains('dockon'))dockToggle();try{dtab('pr',$('dtabs').children[1])}catch(x){}}\n" +
        "(function(){\n" +
        "var vp=$('vp');if(!vp||vp.getAttribute('data-g4'))return;vp.setAttribute('data-g4','1');\n" +
        "var G={t:0,x:0,y:0,lx:0,ly:0,timer:0,moved:false,n:0};\n" +
        "function canv(e){return ED.renderer&&e.target===ED.renderer.domElement}\n" +
        "vp.addEventListener('pointerdown',function(e){\n" +
        " if(!canv(e)||(window.GZ&&GZ.d))return;\n" +
        " G.n++;\n" +
        " if(G.n>1){clearTimeout(G.timer);G.moved=true;return}\n" +
        " G.x=e.clientX;G.y=e.clientY;G.moved=false;\n" +
        " if(CT('lpress')){G.timer=setTimeout(function(){if(!G.moved&&G.n===1){edPick({clientX:G.x,clientY:G.y});if(ED.sel){hap();quickMenu()}}},550)}},true);\n" +
        "vp.addEventListener('pointermove',function(e){\n" +
        " if(!canv(e))return;\n" +
        " if(Math.hypot(e.clientX-G.x,e.clientY-G.y)>10){G.moved=true;clearTimeout(G.timer)}},true);\n" +
        "vp.addEventListener('pointerup',function(e){\n" +
        " if(!canv(e))return;\n" +
        " clearTimeout(G.timer);G.n=Math.max(0,G.n-1);\n" +
        " if(G.n===0&&!G.moved){\n" +
        "  var now=Date.now();\n" +
        "  if(CT('dtap')&&now-G.t<320&&Math.hypot(e.clientX-G.lx,e.clientY-G.ly)<30){setTimeout(function(){hap();edFocus()},40);G.t=0}\n" +
        "  else{G.t=now;G.lx=e.clientX;G.ly=e.clientY}}},true);\n" +
        "vp.addEventListener('pointercancel',function(){G.n=0;clearTimeout(G.timer)},true);\n" +
        "})();\n" +
        "\n" +
        "/* ---------- PLAY MODE ---------- */\n" +
        "function hookCam4(){\n" +
        " if(!ED.renderer||ED.renderer.__v4)return;\n" +
        " var R=ED.renderer,orig=R.render;\n" +
        " R.render=function(s,c){\n" +
        "  if(PL&&PL.dist!=null&&PL.me){\n" +
        "   var p=PL.me.position,sy=Math.sin(PL.yaw),cy=Math.cos(PL.yaw),pt=PL.pitch,cp=Math.cos(pt),d=PL.dist,cam=ED.cam;\n" +
        "   cam.position.set(p.x+sy*cp*d,p.y+2+Math.sin(pt)*d,p.z+cy*cp*d);\n" +
        "   cam.lookAt(p.x,p.y+2,p.z)}\n" +
        "  return orig.call(this,s,c)};\n" +
        " R.__v4=orig}\n" +
        "function setDist4(m,d){\n" +
        " if(!m||PL!==m)return;\n" +
        " d=Math.max(.4,Math.min(80,d));if(d<4)d=.4;\n" +
        " m.dist=d;m.me.visible=!(d<2)}\n" +
        "function respawn4(m){\n" +
        " var s=null;\n" +
        " ED.parts.forEach(function(p){if(!s&&(p.cls==='SpawnLocation'||/spawn/i.test(p.name)))s=p});\n" +
        " var h=s?[s.pos[0],s.pos[1]+8,s.pos[2]]:[0,30,0];\n" +
        " m.me.position.set(h[0],h[1],h[2]);m.vy=0}\n" +
        "function avatarApply4(m){\n" +
        " try{\n" +
        "  var pr=parseInt(ld('av_pr'),10)||0,P=PR2[pr]||PR2[0],sk=ld('av_skin')||P.skin,c=m.me.children;\n" +
        "  function col(o,k){var x=o&&(o.material?o:(o.children&&o.children[0]));if(x&&x.material&&x.material.color)x.material.color.set(BC[k]||'#888888')}\n" +
        "  col(c[0],P.torso);col(c[1],sk);col(c[2],P.legs);col(c[3],P.legs);col(c[4],sk);col(c[5],sk)\n" +
        " }catch(e){}}\n" +
        "var _lv4=leaveAsk;\n" +
        "leaveAsk=function(){\n" +
        " var ui=$('pl');if(!ui)return;\n" +
        " var o=$('escM');if(o){o.remove();return}\n" +
        " o=document.createElement('div');o.id='escM';\n" +
        " o.style.cssText='position:absolute;inset:0;background:#000a;z-index:40;display:flex;align-items:center;justify-content:center;pointer-events:auto';\n" +
        " o.innerHTML='<div class=\"escb\"><b>Menu</b><button class=\"pri\" id=\"eR\">Resume</button><button id=\"eS\">Respawn</button><button id=\"eC\">Reset kamera</button><button class=\"dng\" id=\"eL\">Leave</button></div>';\n" +
        " ui.appendChild(o);\n" +
        " var m=PL;\n" +
        " $('eR').onclick=function(){o.remove()};\n" +
        " $('eS').onclick=function(){if(PL===m)respawn4(m);o.remove()};\n" +
        " $('eC').onclick=function(){setDist4(m,camD4());o.remove()};\n" +
        " $('eL').onclick=function(){o.remove();_lv4()}};\n" +
        "var _pg4=playGame;\n" +
        "playGame=function(){\n" +
        " _pg4();\n" +
        " var ui=$('pl');if(!ui||!PL)return;\n" +
        " var me0=PL;\n" +
        " hookCam4();\n" +
        " me0.dist=camD4();\n" +
        " avatarApply4(me0);\n" +
        " /* ukuran tombol lompat */\n" +
        " var jp=$('pjp'),js=parseInt(ld('jsize'),10)||64;\n" +
        " if(jp){jp.style.width=js+'px';jp.style.height=js+'px'}\n" +
        " /* pinch zoom + roda mouse */\n" +
        " var pp={},pz=0;\n" +
        " ui.addEventListener('pointerdown',function(e){if(e.target!==ui)return;pp[e.pointerId]={x:e.clientX,y:e.clientY};pz=0},true);\n" +
        " ui.addEventListener('pointermove',function(e){\n" +
        "  var q=pp[e.pointerId];if(!q)return;q.x=e.clientX;q.y=e.clientY;\n" +
        "  var k=Object.keys(pp);\n" +
        "  if(k.length===2){var a=pp[k[0]],b=pp[k[1]],d=Math.hypot(a.x-b.x,a.y-b.y);if(pz>0&&d>0)setDist4(me0,me0.dist*pz/d);pz=d}},true);\n" +
        " function up(e){delete pp[e.pointerId];pz=0}\n" +
        " ui.addEventListener('pointerup',up,true);ui.addEventListener('pointercancel',up,true);\n" +
        " ui.addEventListener('wheel',function(e){e.preventDefault();setDist4(me0,me0.dist*(e.deltaY>0?1.1:.9))},{passive:false});\n" +
        " /* tombol kamera 1P/3P */\n" +
        " var cb=document.createElement('button');\n" +
        " cb.style.cssText='right:170px;top:52px;font-size:11px;padding:4px 9px;border-radius:10px';cb.textContent='1P/3P';\n" +
        " cb.onclick=function(){setDist4(me0,me0.dist>3?.4:camD4())};\n" +
        " ui.appendChild(cb);\n" +
        " /* chat lokal */\n" +
        " var chat=document.createElement('div');\n" +
        " chat.style.cssText='position:absolute;left:10px;top:52px;width:min(260px,60%);z-index:22;display:none;pointer-events:auto';\n" +
        " chat.innerHTML='<div class=\"clog\" style=\"max-height:110px;overflow:auto;font:12px sans-serif;color:#fff;background:#0009;border-radius:10px;padding:6px;margin-bottom:4px\"></div><div style=\"display:flex;gap:4px\"><input class=\"cin\" placeholder=\"Tap to chat...\" style=\"flex:1;background:#000a;color:#fff;border:1px solid #fff4;border-radius:8px;padding:6px\"><button class=\"cgo\" style=\"position:static;padding:6px 10px;border-radius:8px\">Kirim</button></div>';\n" +
        " ui.appendChild(chat);\n" +
        " var clog=chat.querySelector('.clog'),cin=chat.querySelector('.cin');\n" +
        " function say(t){var d=document.createElement('div');d.textContent=t;clog.appendChild(d);clog.scrollTop=1e6}\n" +
        " function send(){\n" +
        "  var t=cin.value.trim();cin.value='';if(!t)return;\n" +
        "  var m=t.match(/^\\/(\\w+)\\s*(\\w*)/);\n" +
        "  if(m){\n" +
        "   if(m[1]==='respawn'){respawn4(me0);say('[Sistem] Respawn')}\n" +
        "   else if(m[1]==='cam'){setDist4(me0,me0.dist>3?.4:camD4());say('[Sistem] Kamera diganti')}\n" +
        "   else if(m[1]==='sky'&&SKY[m[2]]){setSky(m[2]);say('[Sistem] Waktu: '+SKY[m[2]].n)}\n" +
        "   else if(m[1]==='tp'){var q=t.split(/\\s+/),tx=parseFloat(q[1]),ty=parseFloat(q[2]),tz=parseFloat(q[3]);if(isNaN(tx)||isNaN(ty)||isNaN(tz))say('[Sistem] Pakai: /tp x y z');else{me0.me.position.set(tx,ty,tz);me0.vy=0;say('[Sistem] Teleport ke '+tx+', '+ty+', '+tz)}}\n" +
        "   else say('[Sistem] Perintah: /respawn /cam /tp x y z /sky day|sunset|night|dawn');\n" +
        "   return}\n" +
        "  say((S.user||'Player')+': '+t)}\n" +
        " chat.querySelector('.cgo').onclick=send;\n" +
        " cin.onkeydown=function(e){if(e.keyCode===13)send()};\n" +
        " [].forEach.call(ui.querySelectorAll('span'),function(s){if(s.innerHTML.indexOf('M4 5h16v11H9l-5 4z')>-1){s.style.cursor='pointer';s.onclick=function(){chat.style.display=chat.style.display==='block'?'none':'block'}}});\n" +
        " /* minimap */\n" +
        " if(CT('mini')){\n" +
        "  var mm=document.createElement('canvas');mm.width=120;mm.height=132;\n" +
        "  mm.style.cssText='position:absolute;right:10px;top:88px;width:96px;height:106px;border-radius:14px;background:#000a;border:1px solid #ffffff33;z-index:18;pointer-events:none';\n" +
        "  ui.appendChild(mm);\n" +
        "  var mc=mm.getContext('2d'),RR=60;\n" +
        "  var mi=setInterval(function(){\n" +
        "   if(PL!==me0){clearInterval(mi);return}\n" +
        "   var p=me0.me.position,sc=60/RR;\n" +
        "   mc.clearRect(0,0,120,132);\n" +
        "   mc.fillStyle='#0b1220';mc.fillRect(0,0,120,120);\n" +
        "   ED.parts.slice(0,600).forEach(function(q){\n" +
        "    if(q.hidden)return;\n" +
        "    var w=Math.max(1.5,q.size[0]*sc),h=Math.max(1.5,q.size[2]*sc),x=(q.pos[0]-p.x)*sc+60,z=(q.pos[2]-p.z)*sc+60;\n" +
        "    if(x+w<0||z+h<0||x-w>120||z-h>120)return;\n" +
        "    mc.fillStyle=BC[q.color]||'#888888';mc.globalAlpha=.85;mc.fillRect(x-w/2,z-h/2,w,h)});\n" +
        "   mc.globalAlpha=1;\n" +
        "   var fx=-Math.sin(me0.yaw),fz=-Math.cos(me0.yaw);\n" +
        "   mc.fillStyle='#ffffff';mc.beginPath();mc.moveTo(60+fx*8,60+fz*8);mc.lineTo(60-fz*4-fx*4,60+fx*4-fz*4);mc.lineTo(60+fz*4-fx*4,60-fx*4-fz*4);mc.closePath();mc.fill();\n" +
        "   mc.fillStyle='#cfe0ff';mc.font='10px monospace';mc.fillText(Math.round(p.x)+', '+Math.round(p.y)+', '+Math.round(p.z),4,128)},120)}\n" +
        " /* D-pad bila Classic Thumbstick off */\n" +
        " if(!CT('classic')){\n" +
        "  var pj=$('pj');if(pj)pj.style.display='none';\n" +
        "  var dp=document.createElement('div');\n" +
        "  dp.style.cssText='position:absolute;left:20px;bottom:24px;width:132px;height:132px;z-index:21;pointer-events:auto';\n" +
        "  [['\\u25B2',44,0,0,-1],['\\u25BC',44,88,0,1],['\\u25C0',0,44,-1,0],['\\u25B6',88,44,1,0]].forEach(function(d){\n" +
        "   var b=document.createElement('button');\n" +
        "   b.textContent=d[0];\n" +
        "   b.style.cssText='position:absolute;left:'+d[1]+'px;top:'+d[2]+'px;width:44px;height:44px;border-radius:12px;background:#0007;color:#fff;border:1px solid #fff4;padding:0';\n" +
        "   b.onpointerdown=function(e){e.stopPropagation();if(PL===me0){me0.mx=d[3];me0.my=d[4]}};\n" +
        "   b.onpointerup=b.onpointercancel=b.onpointerleave=function(){if(PL===me0){me0.mx=0;me0.my=0}};\n" +
        "   dp.appendChild(b)});\n" +
        "  ui.appendChild(dp)}\n" +
        " /* papan tombol langsung tampil */\n" +
        " if(CT('vkb')&&$('kb')&&$('kb').style.display!=='block')kbToggle();\n" +
        " /* Virtual Mouse mengikuti pengaturan */\n" +
        " if(CT('vmouse')&&!VM.on)vmToggle()};\n" +
        "</script>\n";

    static final String H12 =
        "<script>\n" +
        "/* RoStudio patch D v5: tampilan modern, hero, command palette, preferensi */\n" +
        "(function(){\n" +
        "var css=[\n" +
        "':root{--glow:0 8px 28px rgba(79,140,255,.38)}',\n" +
        "'body::before{content:\"\";position:fixed;inset:0;pointer-events:none;z-index:0;background:radial-gradient(900px 480px at 8% -8%,rgba(79,140,255,.16),transparent 60%),radial-gradient(700px 420px at 100% 0,rgba(139,92,246,.13),transparent 55%)}',\n" +
        "'.top,.app,.bar{position:relative;z-index:1}',\n" +
        "'*::-webkit-scrollbar{width:6px;height:6px}*::-webkit-scrollbar-thumb{background:var(--ln);border-radius:6px}',\n" +
        "'button{border-radius:12px;transition:transform .12s,box-shadow .2s,background .2s,border-color .2s}',\n" +
        "'button.pri{box-shadow:var(--glow);letter-spacing:.2px}',\n" +
        "'button:not(:disabled):hover{border-color:var(--accent)}',\n" +
        "'.card{border-radius:18px;box-shadow:0 10px 30px rgba(0,0,0,.22)}',\n" +
        "'.win{border-radius:22px;background:linear-gradient(180deg,var(--pn),var(--pn2))}',\n" +
        "'.sh{font-size:15px;letter-spacing:.2px}',\n" +
        "'.toast{background:rgba(18,24,38,.92);border:1px solid var(--accent);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);box-shadow:var(--glow);color:#fff}',\n" +
        "'.tpl{border-radius:18px;transition:transform .15s,box-shadow .2s}.tpl:active{transform:scale(.96)}',\n" +
        "'.tpl .th{height:96px;position:relative;font-size:36px;border-radius:13px}',\n" +
        "'.tpl .th::after{content:\"\";position:absolute;inset:0;border-radius:13px;background:linear-gradient(180deg,rgba(255,255,255,.22),transparent 48%)}',\n" +
        "'.grid{grid-template-columns:repeat(auto-fill,minmax(132px,1fr));gap:12px}',\n" +
        "'#p-recent>.hd{display:none}',\n" +
        "'.hero{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:16px;border-radius:22px;background:linear-gradient(135deg,rgba(79,140,255,.26),rgba(139,92,246,.2));border:1px solid rgba(255,255,255,.09);box-shadow:0 14px 40px rgba(0,0,0,.28)}',\n" +
        "'.hero .hi{font-size:19px;font-weight:800}',\n" +
        "'.stats{display:flex;gap:8px}',\n" +
        "'.stats span{display:flex;flex-direction:column;align-items:center;background:rgba(0,0,0,.28);border-radius:14px;padding:8px 12px;font-size:10px;color:var(--mt)}',\n" +
        "'.stats b{font-size:18px;color:var(--tx)}',\n" +
        "'.tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(128px,1fr));gap:10px;margin:12px 0}',\n" +
        "'.tile{display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:13px;border-radius:18px;text-align:left;color:#fff;border:0;position:relative;overflow:hidden;min-height:78px;box-shadow:0 10px 24px rgba(0,0,0,.3)}',\n" +
        "'.tile::after{content:\"\";position:absolute;right:-18px;top:-18px;width:70px;height:70px;border-radius:50%;background:rgba(255,255,255,.16)}',\n" +
        "'.tile b{font-size:13.5px}.tile small{opacity:.88;font-size:10.5px}',\n" +
        "'.sec{display:flex;justify-content:space-between;align-items:center;margin:18px 0 4px}.sec h3{margin:0;font-size:15px}',\n" +
        "'.cpi{display:flex;justify-content:space-between;align-items:center;width:100%;text-align:left;padding:11px 12px;margin:4px 0;border-radius:13px}.cpi small{color:var(--mt)}',\n" +
        "'.swa{display:grid;grid-template-columns:repeat(8,1fr);gap:8px;margin:8px 0 12px}',\n" +
        "'.swa button{height:32px;border-radius:50%;padding:0;border:2px solid transparent}.swa button.on{border-color:#fff;box-shadow:0 0 0 2px var(--accent)}',\n" +
        "'.noglass *{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}',\n" +
        "'.noanim *{animation:none!important;transition:none!important}',\n" +
        "'#tbar .tb.on{box-shadow:0 4px 14px rgba(59,124,255,.55)}',\n" +
        "'#tbar .tb{transition:background .15s,transform .1s}#tbar .tb:active{transform:scale(.92)}',\n" +
        "'#rail button{transition:background .15s}#rail button:active{background:rgba(79,140,255,.35)}',\n" +
        "'@keyframes sheetUp{from{transform:translateY(40px);opacity:0}to{transform:none;opacity:1}}',\n" +
        "'@media(max-width:720px){',\n" +
        "'.sheet:not(.tr){align-items:flex-end;padding:0}',\n" +
        "'.sheet:not(.tr) .win{width:100%;max-width:none;border-radius:24px 24px 0 0;max-height:90%;animation:sheetUp .3s cubic-bezier(.2,.9,.2,1)}',\n" +
        "'.sheet:not(.tr) .win::before{content:\"\";display:block;width:42px;height:4px;border-radius:4px;background:var(--ln);margin:9px auto 0;flex:none}',\n" +
        "'}',\n" +
        "'#splash{position:fixed;inset:0;z-index:2000;background:#070a12;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;color:#fff;transition:opacity .45s}',\n" +
        "'#splash.out{opacity:0;pointer-events:none}',\n" +
        "'#splash .sl{width:78px;height:78px;border-radius:24px;background:linear-gradient(135deg,#4f8cff,#8b5cf6);display:flex;align-items:center;justify-content:center;font:800 38px system-ui;box-shadow:0 0 60px #4f8cff88;animation:spl 1.3s ease-in-out infinite}',\n" +
        "'#splash b{font-size:20px;letter-spacing:.5px}#splash small{color:#8791a5}',\n" +
        "'#splash i{width:130px;height:3px;border-radius:3px;background:linear-gradient(90deg,#4f8cff,#8b5cf6);animation:spb 1s ease-out forwards;transform-origin:left}',\n" +
        "'@keyframes spl{50%{transform:scale(1.08);box-shadow:0 0 90px #8b5cf6aa}}',\n" +
        "'@keyframes spb{from{transform:scaleX(0)}to{transform:scaleX(1)}}'\n" +
        "].join('\\n');\n" +
        "var st=document.createElement('style');st.textContent=css;document.head.appendChild(st);\n" +
        "var sp=document.createElement('div');sp.id='splash';\n" +
        "sp.innerHTML='<div class=\"sl\">R</div><b>rostudio</b><small>Bangun Roblox dari HP</small><i></i>';\n" +
        "document.body.appendChild(sp);\n" +
        "setTimeout(function(){sp.classList.add('out');setTimeout(function(){sp.remove()},500)},1000);\n" +
        "})();\n" +
        "\n" +
        "/* ---------- TEMPLATE BARU ---------- */\n" +
        "function genOpen(n){closeSheet();edOpen(n,GEN[n]());toast('Template: '+n)}\n" +
        "[['Obby Course','Gameplay','O','linear-gradient(135deg,#f59e0b,#ef4444)'],['Race Track','Gameplay','R','linear-gradient(135deg,#22c55e,#0ea5e9)'],['Village','Themed','V','linear-gradient(135deg,#f97316,#a855f7)'],['Island','Themed','I','linear-gradient(135deg,#06b6d4,#3b82f6)'],['Arena PvP','Gameplay','A','linear-gradient(135deg,#ef4444,#7c3aed)'],['Skyline','Themed','K','linear-gradient(135deg,#64748b,#0ea5e9)']].forEach(function(x){TPL.push({n:x[0],c:x[1],l:x[2],bg:x[3],soon:0})});\n" +
        "var _to5=tplOpen;\n" +
        "tplOpen=function(t){if(GEN[t.n]&&!t.soon){genOpen(t.n);return}_to5(t)};\n" +
        "renderTpl();\n" +
        "\n" +
        "/* ---------- HERO BERANDA ---------- */\n" +
        "(function(){\n" +
        "var p=$('p-recent');if(!p||$('hero5'))return;\n" +
        "var h=document.createElement('div');h.id='hero5';\n" +
        "h.innerHTML='<div class=\"hero\"><div><div class=\"hi\">Halo, <span id=\"heroName\">Builder</span></div><div class=\"muted small\">Siap membangun sesuatu hari ini?</div></div><div class=\"stats\"><span><b id=\"stP\">0</b>Project</span><span><b id=\"stT\">0</b>Template</span></div></div><div class=\"sec\"><h3>Mulai cepat</h3></div><div class=\"tiles\" id=\"tiles5\"></div><div class=\"sec\"><h3>Terakhir dibuka</h3></div>';\n" +
        "p.insertBefore(h,$('lRecent'));\n" +
        "var T=[['Obby Course','Lompat & checkpoint','linear-gradient(135deg,#f59e0b,#ef4444)'],['Race Track','Lintasan balap','linear-gradient(135deg,#22c55e,#0ea5e9)'],['Village','Desa lengkap','linear-gradient(135deg,#f97316,#a855f7)'],['Island','Pulau tropis','linear-gradient(135deg,#06b6d4,#3b82f6)'],['Maze','Labirin acak','linear-gradient(135deg,#64748b,#8b5cf6)'],['Arena PvP','Arena tembak','linear-gradient(135deg,#ef4444,#7c3aed)']];\n" +
        "var e=$('tiles5');\n" +
        "T.forEach(function(x){var b=document.createElement('button');b.className='tile';b.style.background=x[2];b.innerHTML='<b></b><small></small>';b.querySelector('b').textContent=x[0];b.querySelector('small').textContent=x[1];b.onclick=function(){genOpen(x[0])};e.appendChild(b)});\n" +
        "})();\n" +
        "function heroUpdate(){\n" +
        " var n=$('heroName'),a=$('stP'),b=$('stT');\n" +
        " if(n)n.textContent=S.user||'Builder';\n" +
        " if(a)try{a.textContent=sceneIdx().length}catch(e){}\n" +
        " if(b)b.textContent=TPL.length}\n" +
        "var _rl6=renderLists;\n" +
        "renderLists=function(){_rl6();heroUpdate()};\n" +
        "\n" +
        "/* ---------- COMMAND PALETTE ---------- */\n" +
        "var CP={items:[],view:[]};\n" +
        "function cmdItems(){\n" +
        " var L=[];\n" +
        " function A(l,f){L.push([l,f])}\n" +
        " LIB.forEach(function(c,ci){c.items.forEach(function(it,ii){A('Tambah: '+it.n,function(){libAdd(ci,ii)})})});\n" +
        " Object.keys(GEN).forEach(function(k){A('Template: '+k,function(){genOpen(k)})});\n" +
        " [['Library','libPanel()'],['Tools+','toolsPanel()'],['Scene Check','sceneCheck()'],['Panel multi-select','multiPanel()'],['Rig Builder','rigPanel2()'],['Scripts','scriptsPanel()'],['Assets','assetsPanel()'],['Terrain','terrainPanel()'],['Output','outPanel()'],['Performa','perfPanel()'],['Game Settings','gameSettings()'],['Controller','controllerPanel()'],['Device Simulator','deviceSim()'],['Avatar Settings','avatarSettings()'],['Preferensi','prefPanel()'],['Publish','openPublish()'],['Simpan project','edSave()'],['Export .rbxlx','exportRbxlx()'],['MCP Server',\"openSheet('mcp')\"],['Collaborate','collabPanel()'],['Snap panel','snapPanel()'],['Play','playGame()'],['Undo','edUndo()'],['Redo','edRedo()'],['Fokus kamera','edFocus()'],['Warna part','colorPanel()'],['Transform angka','xfPanel()'],['Multi-select on/off','tbMulti()'],['Kembali ke Home','edClose()']].forEach(function(x){A(x[0],new Function(x[1]))});\n" +
        " Object.keys(SKY).forEach(function(k){A('Waktu: '+SKY[k].n,function(){setSky(k)})});\n" +
        " Object.keys(TH).forEach(function(k){A('Tema: '+k,function(){setTheme(k)})});\n" +
        " return L}\n" +
        "function cmdPalette(){\n" +
        " panel('Command Palette','<input id=\"cpIn\" placeholder=\"Cari perintah, prefab, template...\" oninput=\"cmdFilter(this.value)\" onkeydown=\"if(event.keyCode===13)cmdRun(0)\"><div id=\"cpList\" style=\"margin-top:8px\"></div>');\n" +
        " cmdFilter('');\n" +
        " setTimeout(function(){var i=$('cpIn');if(i)i.focus()},150)}\n" +
        "function cmdFilter(q){\n" +
        " CP.items=cmdItems();\n" +
        " var s=String(q||'').toLowerCase().trim();\n" +
        " CP.view=CP.items.filter(function(x){return !s||x[0].toLowerCase().indexOf(s)>-1}).slice(0,40);\n" +
        " var e=$('cpList');if(!e)return;\n" +
        " e.innerHTML=CP.view.length?CP.view.map(function(x,i){var k=x[0].indexOf(':')>0?x[0].split(':')[0]:'Aksi';return '<button class=\"cpi\" onclick=\"cmdRun('+i+')\"><span>'+esc(x[0])+'</span><small>'+esc(k)+'</small></button>'}).join(''):'<div class=\"muted small\">Tidak ada hasil.</div>'}\n" +
        "function cmdRun(i){\n" +
        " var x=CP.view&&CP.view[i];if(!x)return;\n" +
        " closeSheet();\n" +
        " setTimeout(function(){try{x[1]()}catch(e){toast('Gagal: '+(e.message||e))}},30)}\n" +
        "\n" +
        "/* ---------- PREFERENSI ---------- */\n" +
        "var ACC=['#4f8cff','#8b5cf6','#22c55e','#f59e0b','#ef4444','#ec4899','#06b6d4','#f97316'];\n" +
        "function UI(k){var v=ld('ui_'+k);return v===''?true:v==='1'}\n" +
        "function uiApply(){document.body.classList.toggle('noglass',!UI('glass'));document.body.classList.toggle('noanim',!UI('anim'))}\n" +
        "function uiToggle(k){Android.save('ui_'+k,UI(k)?'0':'1');uiApply();hap();prefPanel()}\n" +
        "function ctTog(k){CS(k,!CT(k));hap();prefPanel()}\n" +
        "function setAccent(c){document.documentElement.style.setProperty('--accent',c);Android.save('accent',c);hap();prefPanel()}\n" +
        "function prefPanel(){\n" +
        " var cur=ld('accent')||'#4f8cff';\n" +
        " function row(l,on,fn){return '<div class=\"row sp\" style=\"margin:8px 0\"><span>'+l+'</span><button class=\"'+(on?'pri':'')+'\" style=\"min-width:56px\" onclick=\"'+fn+'\">'+(on?'On':'Off')+'</button></div>'}\n" +
        " var h='<div class=\"grp\">AKSEN WARNA</div><div class=\"swa\">'+ACC.map(function(c){return '<button class=\"'+(c===cur?'on':'')+'\" style=\"background:'+c+'\" onclick=\"setAccent(\\''+c+'\\')\"></button>'}).join('')+'</div>';\n" +
        " h+='<div class=\"grp\">EFEK</div>'+row('Efek kaca (blur)',UI('glass'),\"uiToggle('glass')\")+row('Animasi',UI('anim'),\"uiToggle('anim')\")+row('Haptic feedback',CT('haptic'),\"ctTog('haptic')\")+row('Tampilkan FPS',CT('fps'),\"ctTog('fps')\")+row('Minimap saat Play',CT('mini'),\"ctTog('mini')\");\n" +
        " h+='<div class=\"grp\">TEMA</div><div class=\"grid2\">'+Object.keys(TH).map(function(n){return '<button onclick=\"setTheme(\\''+n+'\\');prefPanel()\">'+n+'</button>'}).join('')+'</div>';\n" +
        " h+='<div class=\"grp\">PINTASAN</div><div class=\"grid2\"><button class=\"pri\" onclick=\"cmdPalette()\">Command Palette</button><button onclick=\"libPanel()\">Library</button><button onclick=\"gameSettings()\">Game Settings</button><button onclick=\"controllerPanel()\">Controller</button></div>';\n" +
        " h+='<div class=\"muted small\" style=\"margin-top:8px\">'+(S.user?('Login sebagai @'+esc(S.user)):'Belum login Roblox')+'</div><div class=\"row\" style=\"margin-top:8px\"><button onclick=\"closeSheet();account()\">Akun Roblox</button></div>';\n" +
        " panel('Preferensi',h)}\n" +
        "uiApply();\n" +
        "heroUpdate();\n" +
        "</script></body></html>\n";

    // H13 : RoStudio Mesh (dulu MeshPatch.java): auto smooth, material halus, quick bar, loading
    static final String H13 =
        "<script>\n" +
        "var CREASE=Math.cos(42*Math.PI/180);\n" +
        "function mGeo(p){\n" +
        " var v=p.mesh.v,S=p.size||[1,1,1],g=new THREE.BufferGeometry(),N=v.length/3,F=[],M={},n=new Float32Array(v.length),i,j;\n" +
        " g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(v),3));\n" +
        " for(i=0;i<v.length;i+=9){\n" +
        "  var ax=(v[i+3]-v[i])*S[0],ay=(v[i+4]-v[i+1])*S[1],az=(v[i+5]-v[i+2])*S[2],bx=(v[i+6]-v[i])*S[0],by=(v[i+7]-v[i+1])*S[1],bz=(v[i+8]-v[i+2])*S[2];\n" +
        "  var c=[ay*bz-az*by,az*bx-ax*bz,ax*by-ay*bx],l=Math.hypot(c[0],c[1],c[2])||1;\n" +
        "  F.push({a:c,u:[c[0]/l,c[1]/l,c[2]/l]});\n" +
        "  for(j=0;j<3;j++){var k=v.slice(i+j*3,i+j*3+3).join();(M[k]||(M[k]=[])).push(i/9)}}\n" +
        " for(i=0;i<N;i++){\n" +
        "  var f=F[Math.floor(i/3)],s=[0,0,0],list=p.mesh.smooth?M[v.slice(i*3,i*3+3).join()]:[Math.floor(i/3)];\n" +
        "  list.forEach(function(t){var o=F[t];if(o.u[0]*f.u[0]+o.u[1]*f.u[1]+o.u[2]*f.u[2]>=CREASE){s[0]+=o.a[0];s[1]+=o.a[1];s[2]+=o.a[2]}});\n" +
        "  var x=s[0]*S[0],y=s[1]*S[1],z=s[2]*S[2],d=Math.hypot(x,y,z)||1;n[i*3]=x/d;n[i*3+1]=y/d;n[i*3+2]=z/d}\n" +
        " g.setAttribute('normal',new THREE.BufferAttribute(n,3));return g}\n" +
        "var LOOK={Metal:[.45,.28],Glass:[.2,.05],Neon:[0,.4],Plastic:[.05,.45],Wood:[0,.75],Concrete:[0,.9],Grass:[0,.95],Ice:[.1,.12]};\n" +
        "function mRefresh(p){var m=ED.meshes[p.id];if(!m)return;m.geometry.dispose();m.geometry=mGeo(p);\n" +
        " var old=m.material;\n" +
        " if(!old.isMeshStandardMaterial){m.material=new THREE.MeshStandardMaterial({color:old.color.clone(),transparent:old.transparent,opacity:old.opacity});old.dispose()}\n" +
        " var l=LOOK[p.material]||LOOK.Plastic,t=m.material;t.metalness=l[0];t.roughness=l[1];t.side=THREE.DoubleSide;\n" +
        " if(p.material==='Neon'){t.emissive.copy(t.color);t.emissiveIntensity=.8}\n" +
        " t.needsUpdate=true;edBox()}\n" +
        "function mPanel(){}\n" +
        "var _mm=edMake;edMake=function(p){_mm(p);if(p.mesh)mRefresh(p)};\n" +
        "(function(){var st=document.createElement('style');st.textContent='#qb{position:absolute;left:50%;bottom:52px;transform:translateX(-50%);z-index:14;display:flex;gap:4px;background:#0c111be6;border:1px solid #ffffff22;border-radius:14px;padding:5px;max-width:78%;overflow-x:auto;white-space:nowrap}#qb button{border:0;background:none;color:#dbe4ff;font-size:11px}#ed.play #qb{display:none}#opn{position:fixed;inset:0;z-index:1100;background:#0b0d12;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;color:#fff}#opn i{width:180px;height:5px;border-radius:5px;background:linear-gradient(90deg,#3b7cff 40%,#222a3d 40%);background-size:200% 100%;animation:sk .8s linear infinite}';document.head.appendChild(st);\n" +
        " var q=document.createElement('div');q.id='qb';q.innerHTML=[['Part','edAdd(\\x22Block\\x22)'],['Sphere','edAdd(\\x22Ball\\x22)'],['Wedge','edAdd(\\x22Wedge\\x22)'],['Cylinder','edAdd(\\x22Cylinder\\x22)'],['Duplicate','edDup()'],['Delete','edDel()']].map(function(x){return '<button onclick=\\''+x[1]+'\\'>'+x[0]+'</button>'}).join('');$('vp').appendChild(q)})();\n" +
        "var _mo=edOpen;edOpen=function(t,p){_mo(t,p);var d=document.createElement('div');d.id='opn';d.innerHTML='<b></b><small>Membuka place...</small><i></i>';d.firstChild.textContent=t;document.body.appendChild(d);setTimeout(function(){d.remove()},800)};\n" +
        "</script>\n";

    static final String HTML = H1.concat(H2).concat(H3).concat(H4).concat(H5).concat(H6).concat(H7).concat(H8).concat(H9).concat(H10).concat(H11).concat(H12).concat(H13);

    // ===================== LIFECYCLE =====================
    @Override
    public void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        sp = getSharedPreferences("rostudio", MODE_PRIVATE);
        getWindow().setStatusBarColor(Color.rgb(20, 24, 33));
        getWindow().setNavigationBarColor(Color.rgb(11, 13, 18));
        vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);

        wv = new WebView(this);
        wv.setBackgroundColor(Color.rgb(11, 13, 18));
        WebSettings s = wv.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);

        wv.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                pageReady = true;
                for (String s : pendingEvents) {
                    final String jsCode = s;
                    runOnUiThread(new Runnable() {
                        @Override public void run() {
                            if (wv != null) wv.evaluateJavascript(jsCode, null);
                        }
                    });
                }
                pendingEvents.clear();
                if (pendingIntent != null && !intentHandled) {
                    handleIntent(pendingIntent);
                    pendingIntent = null;
                }
                log("onPageFinished — drained pending");
            }
        });
        wv.setWebChromeClient(new WebChromeClient());
        wv.addJavascriptInterface(new Bridge(), "Android");
        setContentView(wv);
        wv.loadDataWithBaseURL("https://app.local/", HTML, "text/html", "UTF-8", null);

        installCrashHandler();
        pendingIntent = getIntent();
        startBridge();
        log("onCreate OK");
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        pendingIntent = i;
        intentHandled = false;
        log("onNewIntent received: " + (i != null && i.getData() != null ? i.getData().toString() : "null"));
        if (pageReady) {
            handleIntent(i);
            pendingIntent = null;
        } else {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    if (wv != null) wv.evaluateJavascript(
                        "(function(){try{Android.ready()}catch(e){}})()", null);
                }
            });
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (wv != null) {
            wv.evaluateJavascript("(function(){try{if(window.ED&&ED.open&&ED.dirty)saveScene()}catch(e){}})()", null);
        }
    }

    @Override
    protected void onStop() {
        super.onStop();
        if (wv != null) {
            wv.evaluateJavascript("(function(){try{if(window.ED&&ED.open&&ED.dirty)saveScene()}catch(e){}})()", null);
        }
    }

    @Override
    public void onBackPressed() {
        if (wv == null) { super.onBackPressed(); return; }
        wv.evaluateJavascript("onBack()", new android.webkit.ValueCallback<String>() {
            @Override public void onReceiveValue(String v) {
                if (!"true".equals(v)) MainActivity.super.onBackPressed();
            }
        });
    }

    @Override
    public void onDestroy() {
        bridgeRun = false;
        if (wv != null) {
            wv.removeJavascriptInterface("Android");
            wv.destroy();
            wv = null;
        }
        super.onDestroy();
    }

    // ===================== CRASH HANDLER =====================
    void installCrashHandler() {
        final Thread.UncaughtExceptionHandler prev = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler(new Thread.UncaughtExceptionHandler() {
            @Override public void uncaughtException(Thread t, Throwable e) {
                try {
                    StringWriter sw = new StringWriter();
                    e.printStackTrace(new PrintWriter(sw));
                    final String trace = sw.toString();
                    new Thread(new Runnable() {
                        @Override public void run() {
                            try {
                                JSONObject o = new JSONObject();
                                o.put("trace", trace.substring(0, Math.min(trace.length(), 4000)));
                                o.put("ts", System.currentTimeMillis());
                                o.put("device", sp.getString("device", "?"));
                                request("POST", api() + "?r=/log/crash", o.toString(), null);
                            } catch (Exception ignore) { }
                        }
                    }).start();
                } catch (Exception ignore) { }
                if (prev != null) prev.uncaughtException(t, e);
            }
        });
    }

    // ===================== LOG =====================
    void log(String m) {
        String ts = new SimpleDateFormat("HH:mm:ss", Locale.US).format(new Date());
        String line = "[" + ts + "] " + m;
        logBuf.add(line);
        if (logBuf.size() > 200) logBuf.remove(0);
    }

    // ===================== OAUTH DEEP LINK =====================
    void handleIntent(Intent i) {
        if (intentHandled) return;
        Uri u = (i == null) ? null : i.getData();
        if (u == null) return;
        if (!"rostudio".equals(u.getScheme()) || !"oauth".equals(u.getHost())) return;
        if (u.getPath() != null && !"/callback".equals(u.getPath())) return;

        String session = u.getQueryParameter("session");
        String user = u.getQueryParameter("user");
        if (session == null || session.isEmpty()) {
            emit("err", false, q("Login Roblox gagal: session kosong."));
            return;
        }
        sp.edit().putString("appSession", session)
                 .putString("robloxUser", user == null ? "" : user).apply();
        intentHandled = true;
        log("handleIntent: session set, user=" + user);

        String ev = "onEv('oauth',true," + q(user == null || user.isEmpty() ? "Roblox" : user) + ");" +
                    "try{S.appSession='1';setUser(" + q(user == null ? "" : user) + ")}catch(e){}";
        if (pageReady) js(ev); else pendingEvents.add(ev);
    }

    // ===================== FILE PICKER =====================
    static final int REQ_FILE = 101, REQ_DIR = 102, REQ_ZIP = 103, REQ_EXPORT = 104;
    static final String[] OKEXT = {".lua", ".luau", ".rbxlx", ".json", ".txt", ".rbxl", ".rbxm"};

    boolean okExt(String n) {
        String l = n.toLowerCase(Locale.ROOT);
        for (String e : OKEXT) if (l.endsWith(e)) return true;
        return false;
    }

    boolean isBin(String n) {
        String l = n.toLowerCase(Locale.ROOT);
        return l.endsWith(".rbxl") || l.endsWith(".rbxm");
    }

    byte[] readBytes(InputStream in, int max) throws Exception {
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        byte[] b = new byte[8192];
        int n, t = 0;
        while ((n = in.read(b)) > 0) {
            t += n;
            if (t > max) return null;
            bo.write(b, 0, n);
        }
        return bo.toByteArray();
    }

    static final int RAW_MAX = 20971520;   // 20 MB: batas File Asli
    static final int EDITOR_MAX = RAW_MAX; // 20 MB: batas ukuran file binary yang dibaca editor

    JSONObject binEntry(String path, InputStream in) throws Exception { return binEntry(path, in, false); }

    JSONObject binEntry(String path, InputStream in, boolean saveRaw) throws Exception {
        JSONObject e = new JSONObject();
        e.put("path", path);
        if (saveRaw && path.toLowerCase(Locale.ROOT).endsWith(".rbxl")) {
            // .rbxl: salin langsung ke penyimpanan app (streaming), tanpa lewat JavaScript
            String key = "raw-" + Long.toString(System.currentTimeMillis(), 36);
            File f = rawFile(key);
            long total = 0;
            boolean over = false;
            FileOutputStream fo = new FileOutputStream(f);
            try {
                byte[] b = new byte[32768];
                int n;
                while ((n = in.read(b)) > 0) {
                    total += n;
                    if (total > RAW_MAX) { over = true; break; }
                    fo.write(b, 0, n);
                }
            } finally { fo.close(); }
            if (over) { f.delete(); e.put("big", true); return e; }
            rawAdd(key, path.substring(path.lastIndexOf('/') + 1), total);
            e.put("rawKey", key);
            e.put("size", total);
            if (total <= EDITOR_MAX) e.put("b64", Base64.encodeToString(readFileBytes(f), Base64.NO_WRAP));
            return e;
        }
        byte[] d = readBytes(in, EDITOR_MAX);
        if (d == null) e.put("big", true);
        else e.put("b64", Base64.encodeToString(d, Base64.NO_WRAP));
        return e;
    }

    String readAll(InputStream in, int max) throws Exception {
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        byte[] b = new byte[8192];
        int n, t = 0;
        while ((n = in.read(b)) > 0) {
            t += n;
            if (t > max) return null;
            bo.write(b, 0, n);
        }
        return bo.toString("UTF-8");
    }

    JSONObject entry(String path, String text, boolean bin) throws Exception {
        JSONObject e = new JSONObject();
        e.put("path", path);
        if (bin) e.put("bin", true);
        else if (text == null) e.put("big", true);
        else e.put("text", text);
        return e;
    }

    void walk(Uri tree, String docId, String path, int depth, JSONArray out) throws Exception {
        Uri ch = DocumentsContract.buildChildDocumentsUriUsingTree(tree, docId);
        Cursor c = getContentResolver().query(ch, new String[]{DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME, DocumentsContract.Document.COLUMN_MIME_TYPE}, null, null, null);
        if (c == null) return;
        try {
            while (c.moveToNext() && out.length() < 300) {
                String id = c.getString(0), nm = c.getString(1), mt = c.getString(2);
                if (DocumentsContract.Document.MIME_TYPE_DIR.equals(mt)) {
                    if (depth < 5 && !nm.startsWith(".") && !nm.equals("node_modules")) walk(tree, id, path + nm + "/", depth + 1, out);
                } else if (okExt(nm)) {
                    if (isBin(nm)) {
                        InputStream bi = getContentResolver().openInputStream(DocumentsContract.buildDocumentUriUsingTree(tree, id));
                        try { out.put(binEntry(path + nm, bi)); } finally { if (bi != null) bi.close(); }
                        continue;
                    }
                    InputStream in = getContentResolver().openInputStream(DocumentsContract.buildDocumentUriUsingTree(tree, id));
                    try { out.put(entry(path + nm, readAll(in, 1048576), false)); } finally { if (in != null) in.close(); }
                }
            }
        } finally { c.close(); }
    }

    void importUri(final int rc, final Uri u) {
        final String name = displayName(u, rc == REQ_DIR);
        new Thread(new Runnable() {
            @Override public void run() {
                String out;
                try {
                    JSONObject o = new JSONObject();
                    JSONArray arr = new JSONArray();
                    o.put("name", name);
                    o.put("src", rc == REQ_DIR ? "folder" : rc == REQ_ZIP ? "zip" : "file");
                    if (rc == REQ_DIR) {
                        walk(u, DocumentsContract.getTreeDocumentId(u), "", 0, arr);
                    } else if (rc == REQ_ZIP) {
                        ZipInputStream z = new ZipInputStream(getContentResolver().openInputStream(u));
                        try {
                            ZipEntry ze;
                            while ((ze = z.getNextEntry()) != null && arr.length() < 300) {
                                String en = ze.getName();
                                if (ze.isDirectory() || en.startsWith("__MACOSX") || !okExt(en)) continue;
                                if (isBin(en)) arr.put(binEntry(en, z));
                                else arr.put(entry(en, readAll(z, 1048576), false));
                            }
                        } finally { z.close(); }
                    } else if (!(isBin(name) || name.toLowerCase(Locale.ROOT).endsWith(".rbxlx"))) {
                        o.put("bad", true);
                    } else {
                        InputStream in = getContentResolver().openInputStream(u);
                        try {
                            if (isBin(name)) arr.put(binEntry(name, in, true));
                            else arr.put(entry(name, readAll(in, 12582912), false));
                        } finally { if (in != null) in.close(); }
                    }
                    o.put("entries", arr);
                    out = o.toString();
                } catch (final Exception e) {
                    final String m = String.valueOf(e.getMessage());
                    runOnUiThread(new Runnable() { @Override public void run() { emit("err", false, q(m)); } });
                    return;
                }
                final String res2 = out;
                runOnUiThread(new Runnable() { @Override public void run() { emit("imp", true, res2); } });
            }
        }).start();
    }


    String displayName(Uri u, boolean dir) {
        String n = null;
        if (!dir) {
            Cursor c = null;
            try {
                c = getContentResolver().query(u, null, null, null, null);
                if (c != null && c.moveToFirst()) {
                    int ix = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                    if (ix >= 0) n = c.getString(ix);
                }
            } catch (Exception ignore) {
            } finally { if (c != null) c.close(); }
        }
        if (n == null || n.isEmpty()) {
            n = u.getLastPathSegment();
            if (n == null) n = "item";
            int k = Math.max(n.lastIndexOf(':'), n.lastIndexOf('/'));
            if (k >= 0 && k < n.length() - 1) n = n.substring(k + 1);
        }
        return n;
    }

    @Override
    protected void onActivityResult(int rc, int res, Intent d) {
        super.onActivityResult(rc, res, d);
        if (rc == REQ_EXPORT) {
            final Uri exportUri = (res == RESULT_OK && d != null) ? d.getData() : null;
            if (exportUri == null) {
                pendingExportData = null;
                pendingRawExportFile = null;
                emit("export:saved", false, q("Export dibatalkan."));
                return;
            }
            async(new Runnable() { @Override public void run() {
                OutputStream out = null;
                try {
                    out = getContentResolver().openOutputStream(exportUri, "w");
                    if (out == null) throw new Exception("Tidak bisa membuka lokasi penyimpanan.");
                    File raw = pendingRawExportFile;
                    if (raw != null) {
                        if (!raw.exists() || raw.length() > RAW_MAX) throw new Exception("File asli tidak ditemukan atau melebihi 20 MB.");
                        FileInputStream in = new FileInputStream(raw);
                        try {
                            byte[] buf = new byte[65536]; int n; long copied = 0;
                            while ((n = in.read(buf)) > 0) { out.write(buf, 0, n); copied += n; }
                            out.flush();
                            emit("export:saved", true, q("File .rbxl berhasil diekspor (" + (copied / 1048576.0) + " MB)."));
                        } finally { in.close(); }
                    } else {
                        String data = pendingExportData;
                        if (data == null) throw new Exception("Data export kosong.");
                        byte[] bytes = data.getBytes("UTF-8");
                        if (bytes.length > RAW_MAX) throw new Exception("Export scene melebihi batas 20 MB.");
                        out.write(bytes); out.flush();
                        emit("export:saved", true, q("File .rbxlx berhasil disimpan (" + bytes.length + " bytes)."));
                    }
                } catch (Exception e) {
                    emit("export:saved", false, q("Gagal menyimpan export: " + e.getMessage()));
                } finally {
                    try { if (out != null) out.close(); } catch (Exception ignore) { }
                    pendingExportData = null; pendingRawExportFile = null;
                }
            }});
            return;
        }
        if ((rc != REQ_FILE && rc != REQ_DIR && rc != REQ_ZIP) || res != RESULT_OK || d == null || d.getData() == null) return;
        Uri u = d.getData();
        try {
            getContentResolver().takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } catch (Exception ignore) { }
        importUri(rc, u);
    }

    // ===================== HELPERS =====================
    String site() {
        String u = sp.getString("site", SITE).trim();
        while (u.endsWith("/")) u = u.substring(0, u.length() - 1);
        return u;
    }

    String api() { return site() + "/.netlify/functions/api"; }

    boolean isOn() { return "1".equals(sp.getString("on", "0")); }

    String q(String s) { return JSONObject.quote(s == null ? "" : s); }

    void js(final String s) {
        if (!pageReady) { pendingEvents.add(s); return; }
        runOnUiThread(new Runnable() {
            @Override public void run() { if (wv != null) wv.evaluateJavascript(s, null); }
        });
    }

    void emit(String type, boolean ok, String payload) {
        js("onEv(" + q(type) + "," + ok + "," + payload + ");");
    }

    void async(Runnable r) { new Thread(r).start(); }

    // ===================== FILE ASLI (.rbxl) =====================
    String rawKey(String k) { return k == null ? "" : k.replaceAll("[^A-Za-z0-9_-]", ""); }

    File rawFile(String k) { return new File(getFilesDir(), "raw_" + k + ".rbxl"); }

    JSONArray rawIndex() {
        try { return new JSONArray(sp.getString("rawIdx", "[]")); } catch (Exception e) { return new JSONArray(); }
    }

    void rawAdd(String k, String name, long size) throws Exception {
        JSONObject m = new JSONObject();
        m.put("key", k);
        m.put("name", name == null || name.isEmpty() ? "file.rbxl" : name);
        m.put("size", size);
        m.put("t", System.currentTimeMillis());
        JSONArray idx = rawIndex();
        JSONArray out = new JSONArray();
        out.put(m);
        for (int i = 0; i < idx.length(); i++) {
            JSONObject o = idx.getJSONObject(i);
            if (!k.equals(o.optString("key"))) out.put(o);
        }
        sp.edit().putString("rawIdx", out.toString()).apply();
    }

    byte[] readFileBytes(File f) throws Exception {
        FileInputStream in = new FileInputStream(f);
        try {
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            byte[] b = new byte[16384];
            int n;
            while ((n = in.read(b)) > 0) bo.write(b, 0, n);
            return bo.toByteArray();
        } finally { in.close(); }
    }

    // ===================== TOKEN UNIK PER DEVICE =====================
    String deviceUid() {
        String uid = sp.getString("localDeviceUid", "");
        if (uid.isEmpty()) {
            uid = java.util.UUID.randomUUID().toString().replace("-", "").substring(0, 12);
            sp.edit().putString("localDeviceUid", uid).apply();
        }
        return uid;
    }

    String tokenKey() { return "mcpToken_" + deviceUid(); }

    String getToken() { return sp.getString(tokenKey(), ""); }

    void setToken(String t) { sp.edit().putString(tokenKey(), t).apply(); }

    String ensureToken() throws Exception {
        String t = getToken();
        if (!t.isEmpty()) return t;
        JSONObject b = new JSONObject();
        b.put("deviceName", sp.getString("device", "RoStudio Android") + " #" + deviceUid());
        b.put("deviceUid", deviceUid());
        JSONObject r = new JSONObject(request("POST", api() + "?r=/auth/register", b.toString(), null));
        t = r.getString("token");
        setToken(t);
        sp.edit().putString("deviceId", r.optString("deviceId")).apply();
        return t;
    }

    void pushState(String note) {
        try {
            String token = getToken();
            JSONObject o = new JSONObject();
            o.put("on", isOn());
            o.put("token", token);
            o.put("localUid", deviceUid());
            if (!token.isEmpty()) {
                JSONObject i = new JSONObject(request("GET", api() + "?r=/bridge/info", null, token));
                o.put("deviceId", i.optString("deviceId"));
                o.put("pairToken", i.isNull("pairToken") ? "" : i.optString("pairToken"));
                o.put("connected", i.optBoolean("connected", false));
                o.put("lastSeen", i.optLong("lastSeen", 0));
                o.put("tunnel", i.optBoolean("tunnel", false));
            }
            emit("state", true, o.toString());
            if (note != null) emit("msg", true, q(note));
        } catch (Exception e) {
            emit("err", false, q(e.getMessage()));
        }
    }

    // ===================== STUDIO BRIDGE POLLER =====================
    volatile boolean bridgeRun = false;
    volatile String bridgeDev = "", bridgePair = "";

    void startBridge() {
        if (bridgeRun) return;
        bridgeRun = true;
        async(new Runnable() { @Override public void run() {
            while (bridgeRun) {
                try {
                    String t = getToken();
                    if (t.isEmpty() || !isOn()) { Thread.sleep(3000); continue; }
                    if (bridgeDev.isEmpty() || bridgePair.isEmpty()) {
                        JSONObject i = new JSONObject(request("GET", api() + "?r=/bridge/info", null, t));
                        bridgeDev = i.optString("deviceId", "");
                        bridgePair = i.isNull("pairToken") ? "" : i.optString("pairToken", "");
                        if (bridgeDev.isEmpty() || bridgePair.isEmpty()) { Thread.sleep(3000); continue; }
                    }
                    JSONObject r = new JSONObject(request("GET", api() + "?r=/bridge/poll&device="
                            + URLEncoder.encode(bridgeDev, "UTF-8") + "&pair="
                            + URLEncoder.encode(bridgePair, "UTF-8"), null, null));
                    JSONArray cmds = r.optJSONArray("commands");
                    if (cmds != null) {
                        for (int k = 0; k < cmds.length(); k++) {
                            js("bridgeCmd(" + cmds.getJSONObject(k).toString() + ");");
                        }
                    }
                    Thread.sleep(800);
                } catch (Exception e) {
                    bridgeDev = ""; bridgePair = "";
                    try { Thread.sleep(4000); } catch (Exception ignore) { }
                }
            }
        }});
    }

    String read(InputStream in) throws Exception {
        if (in == null) return "";
        BufferedReader r = new BufferedReader(new InputStreamReader(in, "UTF-8"));
        StringBuilder b = new StringBuilder();
        String l;
        while ((l = r.readLine()) != null) b.append(l).append('\n');
        r.close();
        return b.toString().trim();
    }

    String request(String method, String url, String body, String token) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setRequestMethod(method);
        c.setConnectTimeout(15000);
        c.setReadTimeout(45000);
        c.setRequestProperty("Accept", "application/json");
        if (token != null && !token.isEmpty()) c.setRequestProperty("Authorization", "Bearer " + token);
        if (body != null) {
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/json");
            OutputStream o = c.getOutputStream();
            o.write(body.getBytes("UTF-8"));
            o.close();
        }
        int code = c.getResponseCode();
        String out = read(code >= 400 ? c.getErrorStream() : c.getInputStream());
        c.disconnect();
        if (code >= 400) throw new Exception("HTTP " + code + ": " + out);
        return out;
    }

    // ===================== JS BRIDGE =====================
    class Bridge {

        @JavascriptInterface public String cfg() {
            return "{\"site\":" + q(site()) + ",\"redirect\":" + q(APP_REDIRECT) + "}";
        }

        @JavascriptInterface public void save(String k, String v) {
            if (k == null || k.startsWith("mcpToken") || k.equals("appSession") || k.equals("localDeviceUid") || k.equals("deviceId") || k.equals("on") || k.equals("rawIdx")) return;
            sp.edit().putString(k, v).apply();
        }

        @JavascriptInterface public String load(String k) {
            if (k == null || k.startsWith("mcpToken") || k.equals("appSession")) return "";
            return sp.getString(k, "");
        }

        @JavascriptInterface public void ready() {
            pageReady = true;
            for (String s : pendingEvents) {
                final String jsCode = s;
                runOnUiThread(new Runnable() {
                    @Override public void run() { if (wv != null) wv.evaluateJavascript(jsCode, null); }
                });
            }
            pendingEvents.clear();
            if (pendingIntent != null && !intentHandled) {
                handleIntent(pendingIntent);
                pendingIntent = null;
            }
        }

        @JavascriptInterface public void injectJS(final String s) {
            runOnUiThread(new Runnable() {
                @Override public void run() { if (wv != null) wv.evaluateJavascript(s, null); }
            });
        }

        @JavascriptInterface public void injectCSS(final String css) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    if (wv != null) wv.evaluateJavascript(
                        "(function(){var s=document.getElementById('_inj')||document.createElement('style');" +
                        "s.id='_inj';s.textContent=" + q(css) + ";document.head.appendChild(s)})()", null);
                }
            });
        }

        @JavascriptInterface public String getAppSession() {
            return sp.getString("appSession", "").isEmpty() ? "" : "1";
        }

        @JavascriptInterface public void vibrate(final int ms) {
            try {
                if (vibrator != null && vibrator.hasVibrator()) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        vibrator.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
                    } else {
                        vibrator.vibrate(ms);
                    }
                }
            } catch (Exception ignore) { }
        }

        @JavascriptInterface public void setOrientation(final String mode) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    if ("landscape".equals(mode)) setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE);
                    else if ("portrait".equals(mode)) setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
                    else setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
                }
            });
        }

        @JavascriptInterface public String getLogs() {
            StringBuilder b = new StringBuilder();
            for (String l : logBuf) b.append(l).append("\n");
            return b.toString();
        }

        @JavascriptInterface public void bridgeResult(final String id, final boolean ok, final String msg) {
            async(new Runnable() { @Override public void run() {
                try {
                    JSONObject b = new JSONObject();
                    b.put("deviceId", bridgeDev);
                    b.put("pairToken", bridgePair);
                    b.put("commandId", id);
                    b.put("ok", ok);
                    b.put("result", msg);
                    request("POST", api() + "?r=/bridge/result", b.toString(), null);
                } catch (Exception ignore) { }
            }});
        }

        @JavascriptInterface public void openUrl(final String u) {
            if (u == null || !u.startsWith("https://www.roblox.com/")) return;
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(u))); } catch (Exception ignore) { }
                }
            });
        }

        @JavascriptInterface public void copy(final String t) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                    cm.setPrimaryClip(ClipData.newPlainText("RoStudio", t));
                }
            });
        }

        @JavascriptInterface public void openFile() {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                        i.addCategory(Intent.CATEGORY_OPENABLE);
                        i.setType("*/*");
                        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
                        startActivityForResult(i, REQ_FILE);
                    } catch (Exception e) { emit("err", false, q(e.getMessage())); }
                }
            });
        }

        @JavascriptInterface public void pickFile() { pick(REQ_FILE, new String[]{"application/octet-stream", "application/xml", "text/xml", "text/plain"}); }

        @JavascriptInterface public void pickZip() { pick(REQ_ZIP, new String[]{"application/zip", "application/x-zip-compressed", "application/octet-stream"}); }

        void pick(final int code, final String[] mimes) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                        i.addCategory(Intent.CATEGORY_OPENABLE);
                        i.setType("*/*");
                        i.putExtra(Intent.EXTRA_MIME_TYPES, mimes);
                        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivityForResult(i, code);
                    } catch (Exception e) { emit("err", false, q(e.getMessage())); }
                }
            });
        }

        @JavascriptInterface public void openFolder() {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
                        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
                        startActivityForResult(i, REQ_DIR);
                    } catch (Exception e) { emit("err", false, q(e.getMessage())); }
                }
            });
        }

        @JavascriptInterface public void login() {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW,
                                Uri.parse(site() + "/.netlify/functions/oauth-start")));
                    } catch (Exception e) { emit("err", false, q(e.getMessage())); }
                }
            });
        }

        @JavascriptInterface public void logout() {
            sp.edit().remove("appSession").remove("robloxUser").apply();
        }

        @JavascriptInterface public void refresh() {
            async(new Runnable() { @Override public void run() { pushState(null); } });
        }

        @JavascriptInterface public void turnOn() {
            async(new Runnable() { @Override public void run() {
                try {
                    String t = ensureToken();
                    JSONObject init = new JSONObject();
                    init.put("jsonrpc", "2.0");
                    init.put("id", 1);
                    init.put("method", "initialize");
                    JSONObject r = new JSONObject(request("POST", api() + "?r=/mcp", init.toString(), t));
                    if (r.has("error")) throw new Exception(r.getJSONObject("error").optString("message"));
                    sp.edit().putString("on", "1").apply();
                    bridgeDev = ""; bridgePair = "";
                    pushState("MCP aktif. Tekan Start Tunnel untuk membuka link publik.");
                } catch (Exception e) { emit("err", false, q(e.getMessage())); }
            }});
        }

        @JavascriptInterface public void turnOff() {
            async(new Runnable() { @Override public void run() {
                try {
                    String t = getToken();
                    if (!t.isEmpty()) request("POST", api() + "?r=/auth/enable", "{\"enabled\":false}", t);
                    sp.edit().putString("on", "0").apply();
                    bridgeDev = ""; bridgePair = "";
                    pushState("MCP dimatikan.");
                } catch (Exception e) { emit("err", false, q(e.getMessage())); }
            }});
        }

        @JavascriptInterface public void setTunnel(final boolean on) {
            async(new Runnable() { @Override public void run() {
                try {
                    String t = getToken();
                    if (t.isEmpty()) throw new Exception("Tekan Turn On dulu.");
                    request("POST", api() + "?r=/auth/enable", "{\"enabled\":" + on + "}", t);
                    pushState(on ? "Tunnel aktif. Permanent URL siap dipakai."
                                 : "Tunnel dihentikan.");
                } catch (Exception e) { emit("err", false, q(e.getMessage())); }
            }});
        }

        @JavascriptInterface public void regenerate() {
            async(new Runnable() { @Override public void run() {
                try {
                    String t = getToken();
                    if (t.isEmpty()) throw new Exception("Tekan Turn On dulu.");
                    JSONObject r = new JSONObject(request("POST", api() + "?r=/auth/regenerate", "{}", t));
                    setToken(r.getString("token"));
                    bridgeDev = ""; bridgePair = "";
                    pushState("Connect Code baru dibuat.");
                } catch (Exception e) { emit("err", false, q(e.getMessage())); }
            }});
        }

        @JavascriptInterface public void newToken() {
            async(new Runnable() { @Override public void run() {
                try {
                    String old = getToken();
                    if (!old.isEmpty()) {
                        try { request("POST", api() + "?r=/auth/regenerate", "{}", old); } catch (Exception ignore) { }
                    }
                    sp.edit().remove("localDeviceUid").remove(tokenKey()).putString("on", "0").commit();
                    bridgeDev = ""; bridgePair = "";
                    ensureToken();
                    pushState("Token MCP baru (beda) dibuat untuk device ini. Tekan Turn On lagi.");
                } catch (Exception e) { emit("err", false, q(e.getMessage())); }
            }});
        }

        @JavascriptInterface public void callTool(final String name, final String args, final String cb) {
            async(new Runnable() { @Override public void run() {
                try {
                    String t = getToken();
                    if (t.isEmpty()) throw new Exception("Tekan Turn On dulu.");
                    JSONObject p = new JSONObject();
                    p.put("name", name);
                    JSONObject ar = new JSONObject(args);
                    if (ar.has("session")) ar.put("session", sp.getString("appSession", ""));
                    p.put("arguments", ar);
                    JSONObject b = new JSONObject();
                    b.put("jsonrpc", "2.0");
                    b.put("id", System.currentTimeMillis());
                    b.put("method", "tools/call");
                    b.put("params", p);
                    JSONObject r = new JSONObject(request("POST", api() + "?r=/mcp", b.toString(), t));
                    if (r.has("error")) throw new Exception(r.getJSONObject("error").optString("message"));
                    JSONObject res = r.getJSONObject("result");
                    JSONArray c = res.optJSONArray("content");
                    String text = (c != null && c.length() > 0)
                            ? c.getJSONObject(0).optString("text", res.toString()) : res.toString();
                    emit("tool:" + cb, !res.optBoolean("isError", false), q(text));
                } catch (Exception e) { emit("tool:" + cb, false, q(e.getMessage())); }
            }});
        }

        // ===================== [6] SAVED VERSIONS (5 METHOD BARU) =====================
        @JavascriptInterface public void savedList() {
            async(new Runnable() { @Override public void run() {
                try {
                    String t = getToken();
                    if (t.isEmpty()) { emit("saved:list", false, q("{\"items\":[]}")); return; }
                    JSONObject r = new JSONObject(request("GET", api() + "?r=/saved/list", null, t));
                    JSONArray items = r.optJSONArray("items");
                    JSONObject out = new JSONObject();
                    out.put("items", items != null ? items : new JSONArray());
                    // dikirim sebagai string JSON (q) karena handler JS melakukan JSON.parse(p)
                    emit("saved:list", true, q(out.toString()));
                } catch (Exception e) { emit("saved:list", false, q("{\"items\":[]}")); }
            }});
        }

        @JavascriptInterface public void savedSave(final String name, final String sceneJson) {
            async(new Runnable() { @Override public void run() {
                try {
                    String t = getToken();
                    if (t.isEmpty()) throw new Exception("Turn On MCP dulu");
                    JSONObject b = new JSONObject();
                    b.put("name", name);
                    b.put("scene", new JSONObject(sceneJson));
                    JSONObject r = new JSONObject(request("POST", api() + "?r=/saved/save", b.toString(), t));
                    emit("saved:saved", true, q(r.optString("name", name)));
                } catch (Exception e) { emit("saved:saved", false, q(e.getMessage())); }
            }});
        }

        @JavascriptInterface public void savedLoad(final String id) {
            async(new Runnable() { @Override public void run() {
                try {
                    String t = getToken();
                    if (t.isEmpty()) throw new Exception("Turn On MCP dulu");
                    JSONObject r = new JSONObject(request("GET", api() + "?r=/saved/get&id=" + URLEncoder.encode(id, "UTF-8"), null, t));
                    JSONObject scene = r.optJSONObject("scene");
                    JSONObject meta = r.optJSONObject("meta");
                    if (scene == null) throw new Exception("Data saved kosong / rusak");
                    String code = "(function(){try{var sc=" + scene.toString() + ";";
                    code += "var meta=" + (meta != null ? meta.toString() : "{}") + ";";
                    code += "edOpen((meta&&meta.name)||'Saved',sc.parts||[]);";
                    code += "ED.scripts=sc.scripts||[];ED.remotes=sc.remotes||[];ED.guis=sc.guis||[];ED.folders=sc.folders||[];ED.lighting=sc.lighting||{};";
                    code += "var m=ED.nid;[ED.scripts,ED.remotes,ED.guis,ED.folders].forEach(function(l){l.forEach(function(x){if((x.id||0)>=m)m=x.id+1})});ED.nid=m;";
                    code += "edTree();ED.dirty=false;updateSaved();closeSheet();";
                    code += "onEv('saved:loaded',true," + q(id) + ");";
                    code += "}catch(e){onEv('saved:loaded',false,String(e.message||e))}})()";
                    js(code);
                } catch (Exception e) { emit("saved:loaded", false, q(e.getMessage())); }
            }});
        }

        @JavascriptInterface public void savedDelete(final String id) {
            async(new Runnable() { @Override public void run() {
                try {
                    String t = getToken();
                    if (t.isEmpty()) throw new Exception("Turn On MCP dulu");
                    JSONObject b = new JSONObject();
                    b.put("id", id);
                    request("POST", api() + "?r=/saved/delete", b.toString(), t);
                    emit("saved:deleted", true, q(id));
                } catch (Exception e) { emit("saved:deleted", false, q(e.getMessage())); }
            }});
        }

        @JavascriptInterface public void savedPublish(final String id, final String session, final String uid, final String pid, final String versionType) {
            async(new Runnable() { @Override public void run() {
                try {
                    String t = getToken();
                    if (t.isEmpty()) throw new Exception("Turn On MCP dulu");
                    // JS hanya punya penanda "1"; session asli diambil dari SharedPreferences
                    String realSession = sp.getString("appSession", "");
                    if (realSession.isEmpty()) throw new Exception("Login Roblox dulu");
                    JSONObject b = new JSONObject();
                    b.put("id", id);
                    b.put("session", realSession);
                    b.put("universe_id", uid);
                    b.put("place_id", pid);
                    b.put("version_type", versionType == null ? "Published" : versionType);
                    JSONObject r = new JSONObject(request("POST", api() + "?r=/saved/publish", b.toString(), t));
                    emit("saved:published", true, q(r.toString()));
                } catch (Exception e) { emit("saved:published", false, q(e.getMessage())); }
            }});
        }

        // ===================== FILE ASLI (.rbxl): SIMPAN, DAFTAR, HAPUS, PUBLISH =====================
        @JavascriptInterface public void rawSave(final String key, final String name, final String b64) {
            async(new Runnable() { @Override public void run() {
                try {
                    String k = rawKey(key);
                    if (k.isEmpty()) throw new Exception("Key tidak valid");
                    byte[] d = Base64.decode(b64, Base64.DEFAULT);
                    FileOutputStream fo = new FileOutputStream(rawFile(k));
                    try { fo.write(d); } finally { fo.close(); }
                    rawAdd(k, name, d.length);
                    emit("msg", true, q("File asli tersimpan: " + name + " (" + (d.length / 1024) + " KB)"));
                } catch (Exception e) { emit("err", false, q("Gagal simpan file asli: " + e.getMessage())); }
            }});
        }

        @JavascriptInterface public String rawList() {
            try {
                JSONArray idx = rawIndex();
                JSONArray out = new JSONArray();
                for (int i = 0; i < idx.length(); i++) {
                    JSONObject o = idx.getJSONObject(i);
                    if (rawFile(o.optString("key")).exists()) out.put(o);
                }
                return out.toString();
            } catch (Exception e) { return "[]"; }
        }

        @JavascriptInterface public void rawDelete(final String key) {
            try {
                String k = rawKey(key);
                if (k.isEmpty()) return;
                rawFile(k).delete();
                JSONArray idx = rawIndex();
                JSONArray out = new JSONArray();
                for (int i = 0; i < idx.length(); i++) {
                    JSONObject o = idx.getJSONObject(i);
                    if (!k.equals(o.optString("key"))) out.put(o);
                }
                sp.edit().putString("rawIdx", out.toString()).apply();
            } catch (Exception ignore) { }
        }

        @JavascriptInterface public void saveExport(final String data, final String name) {
            if (data == null || data.isEmpty()) { emit("export:saved", false, q("Data export kosong.")); return; }
            runOnUiThread(new Runnable() { @Override public void run() {
                try {
                    pendingExportData = data;
                    pendingRawExportFile = null;
                    pendingExportName = (name == null || name.trim().isEmpty()) ? "RoStudio_Project.rbxlx" : name.replaceAll("[^A-Za-z0-9._-]", "_");
                    Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType("application/xml");
                    i.putExtra(Intent.EXTRA_TITLE, pendingExportName);
                    startActivityForResult(i, REQ_EXPORT);
                } catch (Exception e) { pendingExportData = null; emit("export:saved", false, q(e.getMessage())); }
            }});
        }

        @JavascriptInterface public void rawExport(final String key) {
            final String k = rawKey(key);
            if (k.isEmpty()) { emit("export:saved", false, q("File asli tidak valid.")); return; }
            final File f = rawFile(k);
            if (!f.exists()) { emit("export:saved", false, q("File asli tidak ditemukan.")); return; }
            if (f.length() > RAW_MAX) { emit("export:saved", false, q("File melebihi batas 20 MB.")); return; }
            runOnUiThread(new Runnable() { @Override public void run() {
                try {
                    pendingExportData = null;
                    pendingRawExportFile = f;
                    String title = "RoStudio_Place.rbxl";
                    JSONArray idx = rawIndex();
                    for (int n = 0; n < idx.length(); n++) {
                        JSONObject o = idx.optJSONObject(n);
                        if (o != null && k.equals(o.optString("key"))) { title = o.optString("name", title); break; }
                    }
                    pendingExportName = title;
                    Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType("application/octet-stream");
                    i.putExtra(Intent.EXTRA_TITLE, title);
                    startActivityForResult(i, REQ_EXPORT);
                } catch (Exception e) { pendingRawExportFile = null; emit("export:saved", false, q(e.getMessage())); }
            }});
        }

        @JavascriptInterface public void rawPublish(final String key, final String session, final String uid, final String pid, final String versionType) {
            async(new Runnable() { @Override public void run() {
                HttpURLConnection c = null;
                try {
                    String t = getToken();
                    if (t.isEmpty()) throw new Exception("Turn On MCP dulu");
                    if (sp.getString("appSession", "").isEmpty()) throw new Exception("Login Roblox dulu");
                    if (uid == null || pid == null || !uid.matches("\\d+") || !pid.matches("\\d+")) throw new Exception("Universe ID dan Place ID harus angka.");
                    String k = rawKey(key);
                    File f = k.isEmpty() ? null : rawFile(k);
                    if (f == null || !f.exists()) throw new Exception("File asli tidak ditemukan. Import ulang .rbxl-nya.");
                    if (f.length() > RAW_MAX) throw new Exception("File terlalu besar (" + (f.length() / 1024) + " KB). Batas 20 MB.");
                    emit("msg", true, q("Mengunggah " + (f.length() / 1024) + " KB ke Roblox..."));
                    JSONObject kr = new JSONObject(request("GET", api() + "?r=/apikey/reveal", null, t));
                    String apiKey = kr.optString("key", "");
                    if (apiKey.isEmpty()) throw new Exception("API Key Roblox belum di-set.");
                    String vt = "Saved".equals(versionType) ? "Saved" : "Published";
                    int status = 0;
                    String resp = "";
                    for (int attempt = 0; attempt < 2; attempt++) {
                        c = (HttpURLConnection) new URL("https://apis.roblox.com/universes/v1/" + uid + "/places/" + pid + "/versions?versionType=" + vt).openConnection();
                        c.setRequestMethod("POST");
                        c.setConnectTimeout(20000);
                        c.setReadTimeout(180000);
                        c.setDoOutput(true);
                        c.setFixedLengthStreamingMode(f.length());
                        c.setRequestProperty("x-api-key", apiKey);
                        c.setRequestProperty("Content-Type", "application/octet-stream");
                        c.setRequestProperty("Accept", "application/json");
                        OutputStream os = c.getOutputStream();
                        FileInputStream fi = new FileInputStream(f);
                        try {
                            byte[] b = new byte[65536];
                            int n;
                            long sent = 0;
                            while ((n = fi.read(b)) > 0) {
                                os.write(b, 0, n); sent += n;
                                if (sent == f.length() || sent % (5 * 1024 * 1024) < n) {
                                    emit("msg", true, q("Upload Roblox: " + Math.min(100, (sent * 100 / Math.max(1, f.length()))) + "% (" + (sent / 1048576) + "/" + Math.max(1, (f.length() / 1048576)) + " MB)"));
                                }
                            }
                        } finally { fi.close(); os.close(); }
                        status = c.getResponseCode();
                        resp = read(status >= 400 ? c.getErrorStream() : c.getInputStream());
                        c.disconnect();
                        c = null;
                        if (status < 500) break;
                    }
                    if (status >= 200 && status < 300) {
                        JSONObject out = new JSONObject();
                        out.put("ok", true);
                        out.put("versionType", vt);
                        try { out.put("versionNumber", new JSONObject(resp).opt("versionNumber")); } catch (Exception ignore) { }
                        out.put("place_id", pid);
                        out.put("universe_id", uid);
                        out.put("size", f.length());
                        out.put("url", "https://www.roblox.com/games/" + pid);
                        out.put("message", "Saved".equals(vt) ? "Tersimpan sebagai versi Saved (belum live)." : "Dipublikasikan dan sudah live.");
                        emit("tool:pub", true, q(out.toString()));
                    } else {
                        String hint = status == 401 ? "API key salah atau kedaluwarsa."
                                : status == 403 ? "API key belum punya izin universe-places (write) untuk experience ini."
                                : status == 404 ? "Place ID / Universe ID tidak ditemukan."
                                : status == 409 ? "Place ID ini bukan bagian dari Universe ID tersebut."
                                : status >= 500 ? "Server Roblox error. Coba lagi nanti." : "Request ditolak Roblox.";
                        String det = resp.replaceAll("\\s+", " ");
                        if (det.length() > 200) det = det.substring(0, 200);
                        throw new Exception("Publish gagal (" + status + "). " + hint + " | " + det);
                    }
                } catch (Exception e) {
                    emit("tool:pub", false, q(e.getMessage()));
                } finally { if (c != null) c.disconnect(); }
            }});
        }

        // ===================== [PATCH 5] API KEY ROBLOX (2 METHOD BARU) =====================
        @JavascriptInterface public void saveApiKey(final String key) {
            async(new Runnable() { @Override public void run() {
                try {
                    String t = getToken();
                    if (t.isEmpty()) throw new Exception("Tekan Turn On MCP dulu");
                    JSONObject b = new JSONObject();
                    b.put("api_key", key);
                    JSONObject r = new JSONObject(request("POST", api() + "?r=/apikey/set", b.toString(), t));
                    String masked = r.optString("masked", "****");
                    emit("apikey:set", true, q(masked));
                    js("onApiKeyStatus(true," + q(masked) + ");");
                } catch (Exception e) { emit("apikey:set", false, q(e.getMessage())); }
            }});
        }

        @JavascriptInterface public void apiKeyStatus() {
            async(new Runnable() { @Override public void run() {
                try {
                    String t = getToken();
                    if (t.isEmpty()) { emit("apikey:status", true, q("{\"has\":false}")); return; }
                    JSONObject r = new JSONObject(request("GET", api() + "?r=/apikey/status", null, t));
                    emit("apikey:status", true, q(r.toString()));
                } catch (Exception e) { emit("apikey:status", true, q("{\"has\":false}")); }
            }});
        }

        @JavascriptInterface public void myPlaces() {
            async(new Runnable() { @Override public void run() {
                try {
                    String user = sp.getString("robloxUser", "");
                    if (user.isEmpty()) throw new Exception("Login Roblox dulu.");
                    JSONObject ub = new JSONObject();
                    ub.put("usernames", new JSONArray().put(user));
                    ub.put("excludeBannedUsers", true);
                    JSONObject ur = new JSONObject(request("POST",
                            "https://users.roblox.com/v1/usernames/users", ub.toString(), null));
                    JSONArray ud = ur.optJSONArray("data");
                    if (ud == null || ud.length() == 0) throw new Exception("Akun Roblox tidak ditemukan: " + user);
                    String uid = String.valueOf(ud.getJSONObject(0).getLong("id"));
                    JSONArray out = new JSONArray();
                    String cursor = "";
                    for (int page = 0; page < 6; page++) {
                        String url = "https://games.roblox.com/v2/users/" + uid
                                + "/games?accessFilter=2&limit=50&sortOrder=Desc"
                                + (cursor.isEmpty() ? "" : "&cursor=" + URLEncoder.encode(cursor, "UTF-8"));
                        JSONObject g = new JSONObject(request("GET", url, null, null));
                        JSONArray d = g.optJSONArray("data");
                        if (d != null) {
                            for (int i = 0; i < d.length(); i++) {
                                JSONObject it = d.getJSONObject(i);
                                JSONObject rp = it.optJSONObject("rootPlace");
                                if (rp == null) continue;
                                JSONObject o = new JSONObject();
                                o.put("name", it.optString("name", "Experience"));
                                o.put("universeId", String.valueOf(it.optLong("id")));
                                o.put("placeId", String.valueOf(rp.optLong("id")));
                                out.put(o);
                            }
                        }
                        cursor = g.isNull("nextPageCursor") ? "" : g.optString("nextPageCursor", "");
                        if (cursor.isEmpty()) break;
                    }
                    emit("places", true, out.toString());
                } catch (Exception e) { emit("places", false, q(e.getMessage())); }
            }});
        }

        @JavascriptInterface public void resolvePlace(final String input) {
            async(new Runnable() { @Override public void run() {
                try {
                    Matcher m = Pattern.compile("(\\d{4,})").matcher(input == null ? "" : input);
                    if (!m.find()) throw new Exception("Place ID tidak ditemukan.");
                    String pid = m.group(1);
                    JSONObject u = new JSONObject(request("GET",
                            "https://apis.roblox.com/universes/v1/places/" + pid + "/universe", null, null));
                    if (u.isNull("universeId")) throw new Exception("Universe tidak ditemukan.");
                    String uid = String.valueOf(u.getLong("universeId"));
                    String name = "Place " + pid;
                    try {
                        JSONObject g = new JSONObject(request("GET",
                                "https://games.roblox.com/v1/games?universeIds=" + uid, null, null));
                        JSONArray d = g.optJSONArray("data");
                        if (d != null && d.length() > 0) name = d.getJSONObject(0).optString("name", name);
                    } catch (Exception ignore) { }
                    JSONObject o = new JSONObject();
                    o.put("placeId", pid);
                    o.put("universeId", uid);
                    o.put("name", name);
                    emit("place", true, o.toString());
                } catch (Exception e) { emit("err", false, q(e.getMessage())); }
            }});
        }
    }
}
