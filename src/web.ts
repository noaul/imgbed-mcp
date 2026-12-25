import { createHash, timingSafeEqual } from "node:crypto";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createMcp } from "./server.js";
import type { Scope, Settings } from "./config.js";

export const MAX_REQUEST_BYTES = 12 * 1024 * 1024;
const NO_STORE = { "Cache-Control": "no-store" };

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

async function readJsonBody(req: Request): Promise<unknown> {
  const declared = req.headers.get("content-length");
  if (declared !== null) {
    const length = Number(declared);
    if (Number.isFinite(length) && length > MAX_REQUEST_BYTES) {
      throw new RangeError("Request body too large");
    }
  }
  if (!req.body) {
    throw new SyntaxError("Empty body");
  }
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_REQUEST_BYTES) {
        await reader.cancel();
        throw new RangeError("Request body too large");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const text = new TextDecoder("utf-8", { fatal: true }).decode(combined);
  return JSON.parse(text);
}

export function healthResponse(method: string): Response {
  if (method !== "GET" && method !== "HEAD") {
    return new Response(null, {
      status: 405,
      headers: { Allow: "GET, HEAD", ...NO_STORE },
    });
  }
  return new Response(method === "HEAD" ? null : JSON.stringify({ status: "ok" }), {
    status: 200,
    headers: { "Content-Type": "application/json", ...NO_STORE },
  });
}

export interface AuthGrant {
  permissions: Set<Scope>;
  prefix: string;
  clientName: string;
}

export interface Login {
  route(req: Request): Promise<Response>;
  permissions(header: string): Set<Scope> | undefined;
  authenticate?(header: string): AuthGrant | undefined;
  recordCall?(clientName: string, tool: string, ok: boolean): void;
  isEnabled?(): boolean;
}

function extractCalledTool(body: unknown): string | undefined {
  if (!body || typeof body !== "object") return undefined;
  const msg = body as Record<string, unknown>;
  if (msg.method !== "tools/call") return undefined;
  const params = msg.params;
  if (!params || typeof params !== "object") return undefined;
  const name = (params as Record<string, unknown>).name;
  return typeof name === "string" && name ? name : undefined;
}

export function createFetchHandler(cfg: Settings, request: typeof fetch = fetch, login?: Login) {
  if (cfg.mode !== "http" || (!cfg.key && !login)) throw new Error("HTTP key required");
  const expected = digest("Bearer " + cfg.key);

  return async function handleRequest(req: Request): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === "/healthz" && !url.search) {
      return healthResponse(req.method);
    }
    if (login && url.pathname !== "/mcp") return login.route(req);
    if (url.pathname !== "/mcp" || url.search) {
      return new Response(null, { status: 404, headers: NO_STORE });
    }
    if (req.headers.has("origin")) {
      return new Response(null, { status: 403, headers: NO_STORE });
    }
    if (login?.isEnabled && !login.isEnabled()) {
      return Response.json(
        { error: "service_disabled", message: "MCP 服务已在系统设置中暂停" },
        { status: 403, headers: NO_STORE },
      );
    }
    const auth = req.headers.get("authorization") ?? "";
    const staticKey = Boolean(cfg.key && timingSafeEqual(digest(auth), expected));
    let grant: AuthGrant | undefined;
    if (staticKey) {
      grant = { permissions: cfg.permissions, prefix: cfg.prefix, clientName: "静态密钥" };
    } else if (login?.authenticate) {
      grant = login.authenticate(auth);
    } else if (login) {
      const perms = login.permissions(auth);
      if (perms?.size) grant = { permissions: perms, prefix: cfg.prefix, clientName: "客户端" };
    }

    if (!grant?.permissions.size) {
      return new Response(null, {
        status: 401,
        headers: {
          "WWW-Authenticate": login
            ? 'Bearer realm="mcp", resource_metadata="' +
              cfg.publicUrl +
              '/.well-known/oauth-protected-resource/mcp"'
            : "Bearer",
          ...NO_STORE,
        },
      });
    }
    if (req.method !== "POST") {
      return new Response(null, {
        status: 405,
        headers: { Allow: "POST", ...NO_STORE },
      });
    }
    const contentType = req.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    if (contentType !== "application/json") {
      return new Response(null, { status: 415, headers: NO_STORE });
    }

    let body: unknown;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      const status = err instanceof RangeError ? 413 : 400;
      return new Response(null, { status, headers: NO_STORE });
    }

    const calledTool = extractCalledTool(body);
    const server = createMcp(
      { ...cfg, permissions: grant.permissions, prefix: grant.prefix },
      request,
    );
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
      maxRequestBodySize: MAX_REQUEST_BYTES,
    });
    try {
      await server.connect(transport);
      const response = await transport.handleRequest(req, { parsedBody: body });
      if (calledTool && login?.recordCall) {
        let ok = response.status >= 200 && response.status < 400;
        if (ok) {
          try {
            const cloned = (await response.clone().json()) as Record<string, unknown>;
            const resObj = cloned?.result as Record<string, unknown> | undefined;
            if (cloned?.error || resObj?.isError) ok = false;
          } catch {
            // Non-JSON or streaming payload; rely on HTTP status.
          }
        }
        login.recordCall(grant.clientName, calledTool, ok);
      }
      const headers = new Headers(response.headers);
      headers.set("Cache-Control", "no-store");
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    } catch {
      if (calledTool && login?.recordCall) {
        login.recordCall(grant.clientName, calledTool, false);
      }
      return new Response(null, { status: 500, headers: NO_STORE });
    } finally {
      await server.close().catch(() => {});
    }
  };
}
