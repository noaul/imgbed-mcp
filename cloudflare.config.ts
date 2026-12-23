import { bindings, defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "imgbed-mcp",
    compatibilityDate: "2026-12-01",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint: "./src/worker.ts",
    // 绑定自定义域名时可取消注释，并将 workersDev 改为 false。
    // domains: ["imgmcp.example.com"],
    workersDev: true,
    env: {
      // 敏感凭据与图床地址通过 .cf-secrets.json 或 Cloudflare 后台注入。
      IMGBED_URL: bindings.secret(),
      IMGBED_TOKEN: bindings.secret(),
      MCP_API_KEY: bindings.secret(),
      // 非敏感默认配置，可按需修改。
      IMGBED_PREFIX: bindings.text(""),
      IMGBED_SCOPES: bindings.text("read"),
      IMGBED_CHANNEL: bindings.text(""),
    },
  },
});
