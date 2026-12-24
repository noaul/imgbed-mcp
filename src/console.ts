export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");

const styles = `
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
@media(max-width:760px){.wrap{display:block}aside{display:flex;flex-direction:row;align-items:center;justify-content:space-between;padding:10px;margin-bottom:8px}aside form{margin:0}aside .brand{padding:0}nav{display:none}header,section{padding:16px}.stats{gap:6px}.stats article{padding:10px}.stats b{font-size:15px}.row{gap:8px}article{padding:16px}}
`;
const brand = `<div class="brand"><svg viewBox="0 0 36 36" aria-hidden="true"><rect width="36" height="36" rx="10" fill="#1677ff"/><path d="M7 24l7-8 5 5 4-4 6 7v3H7Z" fill="white"/><circle cx="23" cy="11" r="3" fill="#b4f1ff"/></svg>ImgBed MCP</div>`;

function page(content: string, callback?: string) {
  return new Response(
    `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ImgBed MCP</title><style>${styles}</style></head><body>${content}</body></html>`,
    {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Referrer-Policy": "same-origin",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy":
          "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" +
          (callback ? " " + new URL(callback).origin : ""),
      },
    },
  );
}

export function promptLogin(prefix: string, grant?: { callback: string; ticket: string }) {
  return page(
    `<div class="center"><main class="login">${brand}
    <h1>${grant ? "授权 " + esc(new URL(grant.callback).hostname) : "登录管理台"}</h1>
    ${grant ? `<p>允许查看 <b>${esc(prefix || "全部目录")}</b> 的图片列表、生成链接和检查链接状态。</p><code>${esc(grant.callback)}</code>` : ""}
    <form method="post" action="${grant ? "/authorize" : "/admin"}">
    ${grant ? `<input type="hidden" name="ticket" value="${esc(grant.ticket)}">` : ""}
    <label>网关密码<input required type="password" name="password" autocomplete="current-password" maxlength="256"></label>
    <button>${grant ? "登录并授权只读访问" : "登录"}</button></form>
    </main></div>`,
    grant?.callback,
  );
}

export type Grant = { id: string; callback: string; expires: number };
export function dashboard(resource: string, prefix: string, grants: Grant[]) {
  return page(`<div class="wrap"><aside>${brand}
    <nav><a href="/admin" aria-current="page">概览</a><a href="#clients">客户端授权</a><a href="#access">访问范围</a></nav>
    <form method="post" action="/admin/logout"><button>退出登录</button></form></aside>
    <main><header><h1>概览</h1><span class="badge">OAuth 已启用</span></header>
    <section><article><h2>连接地址</h2><code>${esc(resource)}</code></article>
    <div class="stats"><article><small>有效授权</small><b>${grants.length}</b></article><article><small>授权范围</small><b>只读</b></article><article><small>可用工具</small><b>3</b></article></div>
    <article id="clients"><h2>客户端授权</h2>
    ${
      grants
        .map(
          (
            g,
          ) => `<div class="row"><div><b>${esc(new URL(g.callback).hostname)}</b><p>有效期至 ${new Date(g.expires).toISOString().slice(0, 10)} UTC</p></div>
    <form method="post" action="/admin/revoke"><input type="hidden" name="id" value="${esc(g.id)}"><button class="danger">撤销授权</button></form></div>`,
        )
        .join("") || "<p>暂无授权。连接客户端并登录后，可在这里撤销授权。</p>"
    }</article>
    <article id="access"><h2>访问范围</h2><div class="row">图片目录<b>${esc(prefix || "全部目录")}</b></div><div class="row">检索图片、生成链接、检查链接<span class="badge">允许</span></div><div class="row">上传、修改标签、移动文件<small>未开放</small></div></article>
    </section></main></div>`);
}
