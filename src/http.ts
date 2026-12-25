import { BrowserLogin } from "./oauth.js";
import { createServer } from "node:http";
import { getRequestListener } from "@hono/node-server";
import type { Settings } from "./config.js";
import { createFetchHandler } from "./web.js";

export function httpServer(cfg: Settings, request: typeof fetch = fetch) {
  const login = cfg.adminPassword ? new BrowserLogin(cfg, request) : undefined;
  const handle = createFetchHandler(cfg, request, login);
  const server = createServer(
    { requestTimeout: 30000 },
    getRequestListener(handle, {
      errorHandler: () =>
        new Response(null, { status: 500, headers: { "Cache-Control": "no-store" } }),
    }),
  );
  server.once("close", () => login?.close());
  return server;
}
