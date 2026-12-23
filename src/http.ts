import { createServer } from "node:http";
import { getRequestListener } from "@hono/node-server";
import type { Settings } from "./config.js";
import { createFetchHandler } from "./web.js";

export function httpServer(cfg: Settings, request: typeof fetch = fetch) {
  const handle = createFetchHandler(cfg, request);
  return createServer(
    { requestTimeout: 30000 },
    getRequestListener(handle, {
      errorHandler: () =>
        new Response(null, { status: 500, headers: { "Cache-Control": "no-store" } }),
    }),
  );
}
