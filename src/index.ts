import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { config, InputError } from "./config.js";
import { createMcp } from "./server.js";
import { httpServer } from "./http.js";
import { localImage } from "./local-image.js";

try {
  const cfg = config(process.env);
  if (cfg.mode === "http") {
    const server = httpServer(cfg);
    server.listen(cfg.port, cfg.host, () => {
      const host = cfg.host === "127.0.0.1" ? "localhost" : cfg.host;
      console.error(`ImgBed MCP http://${host}:${cfg.port}/mcp`);
    });
    const shutdown = () => {
      server.close(() => process.exit(0));
      server.closeIdleConnections();
      setTimeout(() => process.exit(0), 5000).unref();
    };
    process.once("SIGINT", shutdown);
    process.once("SIGTERM", shutdown);
  } else {
    await createMcp(cfg, fetch, localImage).connect(new StdioServerTransport());
  }
} catch (err) {
  console.error(err instanceof InputError ? err.message : "无法启动 ImgBed MCP，请检查 .env 中的配置。");
  process.exitCode = 1;
}
