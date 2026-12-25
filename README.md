# ImgBed MCP

为 [CloudFlare-ImgBed](https://github.com/MarSeventh/CloudFlare-ImgBed) 提供独立的远程 MCP 网关。支持图床 API Token 和公开列表只读模式，无需修改图床代码。最初按 [4169d7d 的接口](https://github.com/noaul/CloudFlare-ImgBed/tree/4169d7d69a63025656780a4852f656abc7031b85/functions) 实现。

管理控制台与授权体系完全对齐 **Mail Hub MCP**（统一 DaMail 毛玻璃悬浮侧栏、8 色主题与毛玻璃开关、OAuth 2.1 免填密钥直接登录、统一「客户端授权」弹窗管理 OAuth 与 Bearer 设备令牌）。

支持三种运行与部署方式，共用同一套图床客户端、权限策略、`/mcp` 鉴权和 12 MiB 请求体限制：

| 部署方式 | 传输协议 | 适用场景 | 本地文件上传 (`imgbed_upload_local`) |
| --- | --- | --- | --- |
| **自部署（Node.js / Docker Compose）** | Streamable HTTP (`/mcp`) + Web 管理台 (`/admin`) | 自有 VPS + HTTPS 反代，内置 OAuth 2.1 与按设备 Bearer 令牌管理 | 不支持 |
| **Cloudflare Workers** | Streamable HTTP (`/mcp`) | 免服务器公网访问，使用独立 Bearer Key | 不支持（无本地磁盘） |
| **本机客户端直连** | stdio | 桌面端 AI 客户端直接启动 | 支持（需设置 `IMGBED_LOCAL_DIR`） |

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/console-dark.png">
  <img alt="ImgBed MCP 管理台仪表盘，示例数据" src="docs/screenshots/console-light.png">
</picture>

## OAuth 2.1 网页免密直连与客户端授权

选择 **Node.js 或 Docker** 部署，按第 1 节验证上游后，在 `.env` 增加以下配置（域名请替换为自己的网关 HTTPS 域名，须与原图床域名区分）：

```dotenv
MCP_TRANSPORT=http
MCP_PUBLIC_URL=https://imgmcp.example.org
MCP_ADMIN_PASSWORD=<独立生成的高强度随机密码，至少 10 位>
IMGBED_SCOPES=read,upload,tags,move
IMGBED_CHANNEL=cfr2
```

1. **OAuth 2.1 免填密钥直连（ChatGPT 网页版 / Claude / Gemini 网页版 / Codex CLI）**：
   - 内置 RFC 9728（`/.well-known/oauth-protected-resource` 与 `/mcp` 子路径）、RFC 8414（`/.well-known/oauth-authorization-server`）、RFC 7591 动态客户端注册（DCR，同时兼容 `none` 公共客户端与 `client_secret_post` / `client_secret_basic`）与 PKCE S256。
   - 在客户端直接添加 `https://imgmcp.example.org/mcp` 并选择 OAuth，**无需填写 Client ID 或 Client Secret**。
   - 默认支持任意精确的 HTTPS 回调地址与本机回环回调（`http://127.0.0.1` / `http://localhost`，供 `codex mcp login` 等本地 CLI 使用）；如需限定固定白名单，可通过 `MCP_REDIRECT_URIS` 逗号分隔配置。
   - 若浏览器已登录 `/admin` 管理台（8 小时会话），授权页将直接复用当前会话，勾选权限后一键确认即可；未登录时输入管理员密码即可同时完成登录与授权。
2. **统一「客户端授权」与手机 Bearer 令牌**：
   - 在 `/admin` → **「客户端授权」** 中统一管理所有 OAuth 2.1 客户端与按设备签发的 Bearer 令牌（如小米手机、RikkaHub、Cursor、LobeHub）。
   - 点击右上角 **「新建客户端令牌」**，输入设备名称、勾选功能权限（检索与下载 `read`、上传图片 `upload`、修改标签 `tags`、移动文件 `move`）及可选的子目录隔离范围，生成仅展示一次的 `imb_` 令牌（有效期 180 天，服务端仅存 SHA-256 摘要）。
   - **随时自由增减权限**：无论是已连接的 OAuth 客户端还是设备令牌，均可点击「编辑权限」随时增减读写能力、修改子目录范围、停用/启用、重置令牌或一键吊销，立即生效无需重新走 OAuth 绑定。
3. **系统安全开关与审计日志**：
   - 「接入说明」提供一键接口连通性测试与 OAuth / Bearer 配置复制；「调用日志」脱敏记录最近 300 条工具调用与管理操作；「系统设置」提供 MCP 服务总开关、移动文件全局安全锁及新客户端默认授权偏好。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/clients-dark.png">
  <img alt="统一客户端授权（OAuth 2.1 与 Bearer 令牌），示例数据" src="docs/screenshots/clients-light.png">
</picture>

## 1. 先验证只读连接

使用 Node.js 22.18 或更高版本。在本目录的 PowerShell 中运行：

```powershell
npm ci
npm run test:all
if (!(Test-Path -LiteralPath .env)) { Copy-Item -LiteralPath .env.example -Destination .env }
```

1. 在图床管理界面新建仅有 `list` 权限的 API Token。
2. 编辑 `.env`，填写 `IMGBED_URL`（图床 HTTPS 根地址）和 `IMGBED_TOKEN`（令牌本身，不含 `Bearer ` 前缀）。不要把密钥提交到 Git。
3. 可选设置 `IMGBED_PREFIX=相册/资料`，工具输入和返回的文件 ID 都将相对此目录。留空允许访问整个图床。若上游允许公开列出文件，Node.js 部署可显式设置 `IMGBED_PUBLIC_READ=1`，留空 `IMGBED_TOKEN`，且只启用 `read`。
4. 运行 `npm run check:connection`，仅请求一次列表并打印数量，不上传文件。

`npm run test:all` 会同时运行 Node.js 测试（stdio + HTTP + OAuth 2.1 + 管理台 API）和 Cloudflare Workers 集成测试（`cf build` + Miniflare/`workerd`），全部使用模拟图床，无需真实凭据。

## 2. 自部署（Docker Compose / Node.js，推荐）

### 2.1 Docker Compose

1. 准备 `.env`：填写 `IMGBED_URL`、`IMGBED_TOKEN`、`MCP_PUBLIC_URL`、`MCP_ADMIN_PASSWORD`（以及可选的静态 `MCP_API_KEY`）与所需的 `IMGBED_PREFIX`、`IMGBED_SCOPES`、`IMGBED_CHANNEL`。不要在 HTTP/容器部署中设置 `IMGBED_LOCAL_DIR`。
2. 启动容器：

```bash
docker compose up -d --build
```

默认仅监听宿主机 `127.0.0.1:3789`（可通过 `.env` 中的 `PORT` 调整宿主机端口），授权数据库持久化在 Docker `oauth` 卷（`/app/oauth/login.sqlite`），容器以非 root 用户和只读根文件系统运行，并内置 `GET /healthz` 健康检查。对外访问时请配合 OpenResty / Nginx / Caddy 提供 HTTPS 反代。

### 2.2 直接使用 Node.js 运行 HTTP 模式

```powershell
npm run build
npm start
```

## 3. 部署到 Cloudflare Workers

Worker 入口为 `src/worker.ts`，配置文件为 `cloudflare.config.ts`，适合无状态的单密钥 Bearer 接入：

1. 复制 `.cf-secrets.example.json` 为 `.cf-secrets.json`，填写 `IMGBED_URL`、`IMGBED_TOKEN`、`MCP_API_KEY`（至少 32 位可见 ASCII 字符，且不能与 `IMGBED_TOKEN` 相同）。
2. 按需在 `cloudflare.config.ts` 中调整 `IMGBED_PREFIX`、`IMGBED_SCOPES`、`IMGBED_CHANNEL` 与自定义域名 `domains`。
3. 构建、测试与部署：

```powershell
npm run build:cf
npm run test:cf
npm run deploy:cf
```

## 4. 本地 stdio 客户端接入

```json
{
  "mcpServers": {
    "imgbed": {
      "command": "node",
      "args": ["--env-file=D:/imgbed-mcp/.env", "D:/imgbed-mcp/dist/index.js"]
    }
  }
}
```

## 5. 工具和权限

`IMGBED_SCOPES` 默认仅为 `read`，多个值用英文逗号分隔。未开启的工具不会注册，且不提供删除或覆盖文件的工具。

| 工具 | MCP 权限 | 图床令牌权限 | 用法 |
| --- | --- | --- | --- |
| `imgbed_list` | read | list | 按目录、关键词、标签筛选，返回子目录、文件信息和链接。每页最多 50 项，用 `nextStart` 翻页 |
| `imgbed_link` | read | 无额外请求 | 将相对文件 ID 转成直链和 Markdown，可传 `alt` |
| `imgbed_download` | read | 匿名请求 | 通过文件 ID 返回 MCP 图片与直链，支持 8 MiB 内的 PNG、JPEG、GIF、WebP |
| `imgbed_check` | read | 匿名请求 | 检查最多 10 个文件的 HTTP 状态和响应类型，不跟随重定向 |
| `imgbed_upload` | upload | upload | 上传 Base64 图片（支持 Workers / HTTP / stdio），参数为 `filename`、`base64`、`dir` 和可选 `alt` |
| `imgbed_upload_local` | upload | upload | 仅限 stdio，需设置 `IMGBED_LOCAL_DIR`，传相对路径 `path` |
| `imgbed_tags` | tags | manage | 对单个文件用 `add` 或 `remove` 增减标签，保留其他标签 |
| `imgbed_move` | move | manage | 单文件移动，须传 `confirm=true` 且全局移动开关已开启，重名时报错。原外链可能失效 |

## 相关项目

本项目是 **[MCP Suite](https://github.com/noaul/mcp-suite)** 自托管远程 MCP 网关合集的一部分（统一 DaMail 风格控制台与 OAuth 2.1 免填密钥直连）：

- **[cloud-mail-mcp](https://github.com/noaul/cloud-mail-mcp)**（**Mail Hub MCP**）— Cloudflare Workers 自建邮箱 + 国内外第三方邮箱（双 DaMail）统一 MCP 与 REST API 网关
- **[weknora-mcp](https://github.com/noaul/weknora-mcp)** — 腾讯 WeKnora 知识库远程 OAuth 2.1 与细粒度权限网关
- **[wps-mcp](https://github.com/noaul/wps-mcp)** — 个人 WPS / 金山文档云盘远程 OAuth 2.1 与独立读写目录网关
- **[imgbed-mcp](https://github.com/noaul/imgbed-mcp)**（本仓库）— CloudFlare-ImgBed 图床远程 OAuth 2.1（自托管 / Cloudflare Workers）网关

## License

[MIT](LICENSE)
