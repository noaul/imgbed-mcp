# ImgBed MCP

为 [CloudFlare-ImgBed](https://github.com/MarSeventh/CloudFlare-ImgBed) 提供独立的 MCP 服务。使用图床 API Token，无需修改图床代码。首版按 [4169d7d 的接口](https://github.com/noaul/CloudFlare-ImgBed/tree/4169d7d69a63025656780a4852f656abc7031b85/functions) 实现。

支持三种运行与部署方式，共用同一套图床客户端、权限策略、`/mcp` 鉴权和 12 MiB 请求体限制：

| 部署方式 | 传输协议 | 适用场景 | 本地文件上传 (`imgbed_upload_local`) |
| --- | --- | --- | --- |
| **Cloudflare Workers** | Streamable HTTP (`/mcp`) | 免服务器公网访问，可绑自定义域名 | 不支持（无本地磁盘） |
| **自部署（Node.js / Docker Compose）** | Streamable HTTP (`/mcp`) | 自己的 VPS / 内网服务器 + 反代 HTTPS | 不支持 |
| **本机客户端直连** | stdio | 桌面端 AI 客户端直接启动 | 支持（需设置 `IMGBED_LOCAL_DIR`） |

## 1. 先验证只读连接

使用 Node.js 22.18 或更高版本。在本目录的 PowerShell 中运行：

```powershell
npm ci
npm run test:all
if (!(Test-Path -LiteralPath .env)) { Copy-Item -LiteralPath .env.example -Destination .env }
```

1. 在图床管理界面新建仅有 `list` 权限的 API Token。
2. 编辑 `.env`，填写 `IMGBED_URL`（图床 HTTPS 根地址）和 `IMGBED_TOKEN`（令牌本身，不含 `Bearer ` 前缀）。不要把密钥提交到 Git。
3. 可选设置 `IMGBED_PREFIX=相册/资料`，工具输入和返回的文件 ID 都将相对此目录。留空允许访问整个图床。
4. 运行 `npm run check:connection`。它仅请求一次列表并打印数量，不上传文件。

`npm run test:all` 会同时运行 Node.js 测试（stdio + HTTP）和 Cloudflare Workers 集成测试（`cf build` + Miniflare/`workerd`），全部使用模拟图床，无需真实凭据。

## 2. 部署到 Cloudflare Workers

Worker 入口为 `src/worker.ts`，配置文件为 `cloudflare.config.ts`。

1. 复制密钥模板并填写真实值（`.cf-secrets.json` 已被 `.gitignore` 忽略）：

```powershell
Copy-Item -LiteralPath .cf-secrets.example.json -Destination .cf-secrets.json
```

`.cf-secrets.json` 包含三项必需密钥：
- `IMGBED_URL`：图床 HTTPS 根地址
- `IMGBED_TOKEN`：图床 API Token
- `MCP_API_KEY`：访问本 MCP 的独立随机密钥（至少 32 位可见 ASCII 字符，且不能与 `IMGBED_TOKEN` 相同）

2. 按需在 `cloudflare.config.ts` 中调整非敏感参数：
- `IMGBED_PREFIX`：相对根目录前缀，默认空
- `IMGBED_SCOPES`：权限列表，默认 `read`
- `IMGBED_CHANNEL`：开启 `upload` 时必填，如 `cfr2`
- `domains`：如需绑定自定义域名（如 `imgmcp.example.com`），取消注释并将 `workersDev` 改为 `false`

3. 本地构建、验证与部署：

```powershell
npm run build:cf      # 构建 Worker 产物
npm run test:cf       # 在本地 workerd 中运行端到端集成测试
npm run dev:cf        # 本地启动 Worker 开发服务
npx cf auth login     # 首次部署前登录 Cloudflare
npm run deploy:cf     # 部署 Worker 并上传 .cf-secrets.json 中的密钥
```

部署完成后，MCP 端点为 `https://<你的域名>/mcp`，健康检查为 `GET https://<你的域名>/healthz`。客户端请求头需携带：

```text
Authorization: Bearer <MCP_API_KEY>
```

## 3. 自部署（Node.js / Docker Compose）

### 3.1 Docker Compose（推荐用于 VPS）

1. 准备 `.env`：填写 `IMGBED_URL`、`IMGBED_TOKEN`、`MCP_API_KEY`（至少 32 位随机可见 ASCII 字符）以及所需的 `IMGBED_PREFIX`、`IMGBED_SCOPES`、`IMGBED_CHANNEL`。不要在 HTTP/容器部署中设置 `IMGBED_LOCAL_DIR`。
2. 启动容器：

```bash
docker compose up -d --build
```

默认仅监听宿主机 `127.0.0.1:3789`（可通过 `.env` 中的 `PORT` 调整宿主机端口），容器以非 root 用户和只读根文件系统运行，并内置 `GET /healthz` 健康检查。对外访问时请配合 Nginx / Caddy / OpenResty 提供 HTTPS 反代。

### 3.2 直接使用 Node.js 运行 HTTP 模式

在 `.env` 中设置：

```dotenv
MCP_TRANSPORT=http
MCP_API_KEY=<至少32位随机密钥>
MCP_HOST=127.0.0.1
PORT=3789
```

构建并启动：

```powershell
npm run build
npm start
```

客户端连接 `http://localhost:3789/mcp`，请求头为 `Authorization: Bearer <MCP_API_KEY>`。如需跨机器或容器监听，可将 `MCP_HOST` 设为 `0.0.0.0` 并置于 HTTPS 反代之后。

### HTTP / Worker 安全约定

- 仅接受 `POST /mcp` 且 `Content-Type: application/json`，请求体上限 12 MiB。
- 拒绝带 `Origin` 请求头的浏览器跨域请求，所有响应附带 `Cache-Control: no-store`。
- 当前版本使用静态 Bearer Key 鉴权，不提供 OAuth；配置变更后需重启服务或重新部署 Worker。

## 4. 本地 stdio 客户端接入

桌面端本地客户端优先使用 stdio。把路径换成本机绝对路径（Windows 可使用正斜线）：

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
| `imgbed_check` | read | 匿名请求 | 检查最多 10 个文件的 HTTP 状态和响应类型，不跟随重定向 |
| `imgbed_upload` | upload | upload | 上传 Base64 图片（支持 Workers / HTTP / stdio），参数为 `filename`、`base64`、`dir` 和可选 `alt` |
| `imgbed_upload_local` | upload | upload | 仅限 stdio，需设置 `IMGBED_LOCAL_DIR`，传相对路径 `path` |
| `imgbed_tags` | tags | manage | 对单个文件用 `add` 或 `remove` 增减标签，保留其他标签 |
| `imgbed_move` | move | manage | 单文件移动，须传 `confirm=true`，重名时报错。原外链可能失效 |

### 开启上传

先在图床端授予 `upload` 权限，再配置：

```dotenv
IMGBED_SCOPES=read,upload
IMGBED_CHANNEL=cfr2
# 仅本地 stdio 需要：
# IMGBED_LOCAL_DIR=D:/ImgBed-Inbox
```

`IMGBED_CHANNEL` 可选值：`cfr2`、`telegram`、`s3`、`discord`、`huggingface`、`webdav`。仅接受不超过 8 MiB 的 PNG、JPEG、GIF、WebP，并校验扩展名与文件头。

## 6. 停用

停止进程 / `docker compose down` / 删除 Worker，并移除客户端配置。若不再使用，可在图床后台撤销为此服务创建的专用 API Token。停用不会修改图床或删除已上传文件。
