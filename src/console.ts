import { randomBytes } from "node:crypto";
import type { Scope } from "./config.js";
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");

const labels: Record<Scope, string> = {
  read: "读取和下载",
  upload: "上传",
  tags: "修改标签",
  move: "移动文件",
};
const choices = (scopes: Scope[], selected: string[] = []) =>
  scopes
    .filter((s) => s !== "read")
    .map(
      (s) =>
        `<label class="option"><input type="checkbox" name="${s}" ${selected.includes(s) ? "checked" : ""}>${labels[s]}${s === "move" ? "（旧链接可能失效）" : ""}</label>`,
    )
    .join("");
const styles = `
details{margin-top:12px}summary{color:var(--blue);cursor:pointer}.actions{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}
.device-name{margin-top:8px}.credential{border-top:1px solid var(--line);padding:14px 0}.credential:first-of-type{border:0}
label.option,.login label.option{display:flex;align-items:center;gap:8px;margin:10px 0}
.option input[type=checkbox]{width:17px;height:17px;margin:0}
a{color:var(--blue);text-decoration:none}a:focus-visible,button:focus-visible{outline:3px solid var(--blue);outline-offset:3px}
.endpoint{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.endpoint input{flex:1 1 210px;min-width:0;font:14px/1.6 ui-monospace,monospace}
.stats a{border-radius:16px;display:block;min-width:0;margin-bottom:18px;border:1px solid var(--line);padding:20px;background:var(--surface);color:inherit}
.stats a:hover{border-color:var(--blue);background:var(--tint)}
.stats a small:after{content:" ↗";color:var(--blue)}
button.primary{background:#1668dc;color:white;border-color:transparent}
.notice{padding:12px 16px;background:var(--pale);color:var(--ok);border-radius:12px;margin-bottom:16px}
.notice.danger{background:var(--bg)}
.row>div{min-width:0}.row a{overflow-wrap:anywhere}
.sub{margin-top:12px}
@media(max-width:760px){.stats a{padding:10px}aside .brand{font-size:15px}.brand svg{width:30px;height:30px}.stats small{font-size:12px}.endpoint button{flex:1}}

*{box-sizing:border-box}
:root{color-scheme:light dark;--surface:white;--bg:#f2f6fb;--text:#192434;--muted:#59677b;--line:#e3e9f2;--blue:#1465d8;--tint:#eaf3ff;--ok:#0b7659;--pale:#dcf8ed}
@media(prefers-color-scheme:dark){:root{--surface:#181d26;--bg:#0e131a;--text:#e6ebf4;--muted:#a2afc3;--line:#303947;--blue:#82b4ff;--tint:#1d3452;--ok:#58dab2;--pale:#16362f}}
body{margin:0;color:var(--text);font:14px/1.6 system-ui,"Microsoft YaHei",sans-serif;background:radial-gradient(ellipse at 0 0,#1677ff33,transparent 50%),radial-gradient(ellipse at 100% 100%,#9167ff24,transparent 55%),radial-gradient(ellipse at 95% 0,#26beb122,transparent 42%),var(--bg);background-attachment:fixed}
main,aside,article{border:1px solid var(--line);background:var(--surface);border-radius:20px;box-shadow:0 3px 14px #2438580c}
.wrap{display:grid;grid-template-columns:240px 1fr;padding:8px;gap:8px;min-height:100dvh}
aside{display:flex;flex-direction:column;padding:20px 14px;background:color-mix(in srgb,var(--surface) 65%,transparent);backdrop-filter:blur(25px)}
.brand,.row,header,nav a{display:flex;align-items:center;gap:12px}
.brand{font-size:17px;font-weight:650;padding:4px 10px 20px}
svg{flex:none;width:36px;height:36px}
nav a{padding:11px 15px;border-radius:11px;color:inherit;text-decoration:none;margin:3px 0}
nav a[aria-current],nav a:hover{background:var(--surface);color:var(--blue);box-shadow:0 2px 9px #13244a12}
aside form{margin-top:auto}header,.row{justify-content:space-between}
header{padding:21px 30px;border-bottom:1px solid var(--line)}
main{min-width:0}section{max-width:1060px;padding:24px 30px;margin:auto}
article{border-radius:16px;padding:20px;margin-bottom:18px;min-width:0}
.row{padding:15px 0;border-top:1px solid var(--line);flex-wrap:wrap}
.row:last-child{padding-bottom:0}
h1,h2,p{margin:0}h1{font-size:21px}h2{font-size:16px;margin-bottom:15px}p,small{color:var(--muted);font-size:13px}
p,b,code{overflow-wrap:anywhere}.badge{border-radius:20px;padding:4px 12px;font-size:13px;color:var(--ok);background:var(--pale)}
code,input{display:block;padding:11px 13px;border-radius:10px;background:var(--bg);width:100%;border:1px solid var(--line);color:inherit}
button{font:inherit;cursor:pointer;padding:8px 16px;border:1px solid var(--line);border-radius:10px;background:var(--surface);color:inherit}
button:hover{border-color:var(--blue)}.danger{color:light-dark(#b52434,#ff95a0)}
.stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:15px}.stats b{display:block;margin-top:6px;font-size:20px}
.center{display:grid;min-height:100dvh;place-items:center;padding:16px}.login{width:min(100%,420px);padding:28px}.login .brand{padding-left:0}
.login p{margin:10px 0}.login label{display:block;margin:20px 0 10px}.login input{margin-top:6px}
.login button{background:#1668dc;color:white;border:none;width:100%;margin-top:10px;padding:11px}
@media(max-width:760px){.wrap{display:block}aside{display:flex;flex-direction:row;align-items:center;justify-content:space-between;padding:10px;margin-bottom:8px}aside form{margin:0}aside .brand{padding:0}aside{flex-wrap:wrap;gap:10px}nav{order:3;display:flex;width:100%;gap:4px}nav a{flex:1;justify-content:center;padding:9px 2px;font-size:13px}header,section{padding:16px}.stats{gap:6px}.stats b{font-size:15px}.row{gap:8px}article{padding:16px}}
`;
const brand = `<div class="brand"><svg viewBox="0 0 36 36" aria-hidden="true"><rect width="36" height="36" rx="10" fill="#1677ff"/><path d="M7 24l7-8 5 5 4-4 6 7v3H7Z" fill="white"/><circle cx="23" cy="11" r="3" fill="#b4f1ff"/></svg>ImgBed MCP</div>`;

function page(content: string, callback?: string, title = "ImgBed MCP", interactive = false) {
  const nonce = randomBytes(18).toString("base64");
  const script = interactive
    ? `<script nonce="${nonce}">
    for(const button of document.querySelectorAll("#copy,[data-copy]"))button.onclick=async()=>{
      const url=document.getElementById(button.dataset.copy || "endpoint");
      try {
        await navigator.clipboard.writeText(url.value);
        button.textContent="已复制";
      } catch {
        url.focus();url.select();button.textContent="已选中，请手动复制";
      }
    };
    for(const form of document.querySelectorAll("form[data-confirm]")){
      form.onsubmit=()=>window.confirm(form.dataset.confirm || "撤销后该客户端将无法继续访问，确认撤销？");
    }
    const check=document.querySelector("#check");
    if(check)check.onsubmit=()=>{check.querySelector("button").textContent="检测中…"};
  </script>`
    : "";
  return new Response(
    `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${styles}</style></head><body>${content}${script}</body></html>`,
    {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Referrer-Policy": "same-origin",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy":
          (interactive ? "script-src 'nonce-" + nonce + "'; " : "") +
          "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" +
          (callback ? " " + new URL(callback).origin : ""),
      },
    },
  );
}

export function promptLogin(
  prefix: string,
  grant?: { callback: string; ticket: string; scopes: Scope[] },
  screen: Screen = "/admin",
) {
  return page(
    `<div class="center"><main class="login">${brand}
    <h1>${grant ? "授权 " + esc(new URL(grant.callback).hostname) : "登录管理台"}</h1>
    ${grant ? `<p>允许查看 <b>${esc(prefix || "全部目录")}</b> 的图片列表、下载图片、生成和检查链接。</p><code>${esc(grant.callback)}</code>` : ""}
    <form method="post" action="${grant ? "/authorize" : "/admin"}">
    ${grant ? `<input type="hidden" name="ticket" value="${esc(grant.ticket)}">` : `<input type="hidden" name="screen" value="${esc(screen)}">`}
    ${grant && grant.scopes.length > 1 ? `<h2 style="margin-top:16px">额外授权</h2>${choices(grant.scopes)}` : ""}
    <label>网关密码<input required type="password" name="password" autocomplete="current-password" maxlength="256"></label>
    <button>${grant ? "登录并确认授权" : "登录"}</button></form>
    </main></div>`,
    grant?.callback,
  );
}

export function deviceCreated(name: string, token: string, resource: string) {
  const config = { type: "http", url: resource, headers: { Authorization: "Bearer " + token } };
  const field = (id: string, label: string, value: string) =>
    `<p>${label}</p><input id="${id}" aria-label="${label}" readonly autocomplete="off" value="${esc(value)}"><button data-copy="${id}" aria-live="polite">复制${label}</button>`;
  return page(
    `<div class="center"><main class="login">${brand}<h1>${esc(name)} · API Key</h1>
    <p>仅显示一次，有效期 180 天。小米手机选择 HTTP，填入下方地址和 Token。</p>
    ${field("endpoint", "Token", token)}
    ${field("resource", "MCP 地址", resource)}
    <details><summary>其他客户端配置</summary>
    ${field("auth", "Authorization", config.headers.Authorization)}
    ${field("http", "HTTP JSON", JSON.stringify(config))}
    ${field("servers", "mcpServers", JSON.stringify({ mcpServers: { imgbed: config } }))}</details>
    <p><a href="/admin/clients">我已保存，返回客户端授权</a></p></main></div>`,
    undefined,
    "设备授权 · ImgBed MCP",
    true,
  );
}
export type Grant = {
  id: string;
  name?: string;
  enabled?: number;
  callback?: string;
  expires: number;
  scope?: string;
};
export const screens = {
  "/admin": "概览",
  "/admin/clients": "客户端授权",
  "/admin/access": "访问范围",
} as const;
export type Screen = keyof typeof screens;
export type Notice = "success" | "failed" | "revoked" | "missing" | "updated";

export function dashboard(
  resource: string,
  prefix: string,
  grants: Grant[],
  screen: Screen = "/admin",
  notice?: Notice,
  origin?: string,
  permissions: Set<Scope> = new Set(["read"]),
) {
  const tools: [Scope, string, string][] = [
    ["read", "imgbed_list", "检索图片"],
    ["read", "imgbed_download", "下载图片"],
    ["read", "imgbed_link", "生成直链和 Markdown"],
    ["read", "imgbed_check", "检查链接"],
    ["upload", "imgbed_upload", "上传图片"],
    ["tags", "imgbed_tags", "修改标签"],
    ["move", "imgbed_move", "移动文件（需确认）"],
  ];
  const enabled = tools.filter(([scope]) => permissions.has(scope));
  const nav = Object.entries(screens)
    .map(
      ([path, label]) =>
        `<a href="${path}"${path === screen ? ' aria-current="page"' : ""}>${label}</a>`,
    )
    .join("");
  const endpoint = `<article><h2>连接地址</h2><div class="endpoint">
    <input id="endpoint" aria-label="MCP 连接地址" readonly value="${esc(resource)}">
    <button id="copy" class="primary" aria-live="polite">复制地址</button></div>
    <p class="sub">支持 OAuth 登录。手机需要 Token 时，请在「客户端授权」中生成。</p></article>`;
  const connection = `<article><h2>图床连接</h2><div class="row">
    <div>${origin ? `<a href="${esc(origin)}" target="_blank" rel="noopener noreferrer">${esc(new URL(origin).hostname)} ↗</a>` : "图床"}
    <p>检测当前目录的读取权限</p></div>
    <form id="check" method="post" action="/admin/check"><button>检测连接</button></form></div></article>`;
  const renderGrant = (g: Grant) => {
    const active = [...permissions].filter((s) => (g.scope || "read").split(" ").includes(s));
    const id = `<input type="hidden" name="id" value="${esc(g.id)}">`;
    return `<div class="credential"><b>${g.name ? esc(g.name) + (g.enabled ? "" : " · 已停用") : esc(new URL(g.callback!).hostname)}</b>
    <p>${active.map((s) => labels[s]).join(" · ")}</p>
    <p>编号 ${esc(g.id.slice(0, 8))} · 有效期至 ${new Date(g.expires).toISOString().slice(0, 10)} UTC</p>
    ${
      g.name || active.length > 1
        ? `<details><summary>调整权限</summary>
    <form method="post" action="${g.name ? "/admin/device" : "/admin/permissions"}">${id}
      ${g.name ? `<input type="hidden" name="action" value="edit"><input class="device-name" aria-label="设备名称" name="name" maxlength="48" required value="${esc(g.name)}">` : "<p>增加权限需重新连接并授权。</p>"}
      ${choices(g.name ? [...permissions] : active, active)}
      <button>保存权限</button></form></details>`
        : ""
    }
    <div class="actions">
    ${
      g.name
        ? `<form method="post" action="/admin/device">${id}<button name="action" value="toggle">${g.enabled ? "停用" : "启用"}</button></form>
    <form method="post" action="/admin/device" data-confirm="旧 Token 将立即失效，确认重置？">${id}<button name="action" value="rotate">重置 Token</button></form>`
        : ""
    }
    <form method="post" action="/admin/revoke" data-confirm><input type="hidden" name="kind" value="${g.name ? "device" : "oauth"}">${id}<button class="danger">撤销授权</button></form></div></div>`;
  };
  const oauth = grants.filter((g) => !g.name),
    devices = grants.filter((g) => g.name);
  const clients = `<article><h2>OAuth 授权 · ${oauth.length}</h2>${oauth.map(renderGrant).join("") || "<p>暂无授权。请从支持 OAuth 的客户端发起连接。</p>"}</article>`;
  const device = `<article><h2>API Key · ${devices.length}</h2>${devices.map(renderGrant).join("")}<details ${devices.length ? "" : "open"}><summary>新增 API Key</summary>
    <form method="post" action="/admin/device">
    <label>设备名称<input name="name" required maxlength="48" placeholder="例如 小米手机"></label>
    <p class="sub">默认允许读取和下载，按需勾选写入权限。有效期 180 天。</p>
    ${choices([...permissions])}
    <button class="primary">生成 Token</button></form></details></article>`;
  const access = `<article><h2>可授权范围</h2>
    <div class="row">图片目录<b>${esc(prefix || "全部目录")}</b></div>
    ${Object.entries(labels)
      .map(
        ([s, title]) =>
          `<div class="row">${title}${permissions.has(s as Scope) ? '<span class="badge">已开放</span>' : "<small>未开放</small>"}</div>`,
      )
      .join("")}
    <p class="sub">每个客户端的实际权限见「客户端授权」。</p></article>
    <article><h2>可用工具</h2>${enabled
      .map(([, name, description]) => `<div class="row"><b>${name}</b><p>${description}</p></div>`)
      .join("")}</article>`;
  const overview = `<div class="stats">
    <a href="/admin/clients"><small>有效授权</small><b>${grants.filter((g) => !g.name || g.enabled).length}</b></a>
    <a href="/admin/access"><small>访问范围</small><b>${permissions.size > 1 ? "可读写" : "只读"}</b></a>
    <a href="/admin/access"><small>可用工具</small><b>${enabled.length}</b></a></div>${endpoint}${connection}`;
  const messages = {
    updated: "已更新客户端授权。",
    success: "连接正常，图床列表可读取。",
    failed: "连接失败，请检查图床地址与读取权限。",
    revoked: "已撤销授权。",
    missing: "授权已失效，请检查最新列表。",
  };
  const feedback = notice
    ? `<div role="status" class="notice ${notice === "failed" || notice === "missing" ? "danger" : ""}">${messages[notice]}</div>`
    : "";
  return page(
    `<div class="wrap"><aside>${brand}<nav aria-label="管理导航">${nav}</nav>
    <form method="post" action="/admin/logout"><button>退出登录</button></form></aside>
    <main><header><h1>${screens[screen]}</h1><span class="badge">OAuth 已启用</span></header>
    <section>${feedback}${screen === "/admin/clients" ? device + clients + endpoint : screen === "/admin/access" ? access : overview}</section></main></div>`,
    undefined,
    screens[screen] + " · ImgBed MCP",
    true,
  );
}
