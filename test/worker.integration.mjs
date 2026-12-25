import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Miniflare, Response as MfResponse } from "miniflare";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const BUNDLE_DIR = resolve(".cloudflare/output/v1/workers/default");
const WORKER_CONFIG = JSON.parse(await readFile(resolve(BUNDLE_DIR, "worker.config.json"), "utf8"));
const WORKER_CODE = await readFile(resolve(BUNDLE_DIR, "bundle/worker.js"), "utf8");

const API_KEY = "w".repeat(40);
const MOCK_PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZqcAAAAASUVORK5CYII=";

function textEnv(vars) {
  return Object.fromEntries(
    Object.entries(vars).map(([k, v]) => [k, { type: "text", value: String(v) }]),
  );
}

async function startWorker(t, envVars, outboundHandler) {
  const mf = new Miniflare({
    workers: [
      {
        config: {
          name: WORKER_CONFIG.name,
          compatibilityDate: WORKER_CONFIG.compatibilityDate,
          compatibilityFlags: WORKER_CONFIG.compatibilityFlags,
          env: textEnv(envVars),
          manifest: {
            mainModule: "worker.js",
            modulesRoot: resolve(BUNDLE_DIR, "bundle"),
            modules: {
              "worker.js": { type: "esm", contents: WORKER_CODE },
            },
          },
        },
        dev: outboundHandler
          ? {
              outboundService: {
                type: "fetcher",
                handler: outboundHandler,
              },
            }
          : undefined,
      },
    ],
  });
  const baseUrl = await mf.ready;
  t.after(() => mf.dispose());
  return { mf, baseUrl };
}

test("Cloudflare Worker bundle runs in workerd with auth, limits, and full MCP tools", async (t) => {
  const outbound = [];
  const { baseUrl } = await startWorker(
    t,
    {
      IMGBED_URL: "https://album.invalid",
      IMGBED_TOKEN: "worker-backend-token",
      IMGBED_PREFIX: "photo",
      IMGBED_SCOPES: "read,upload,tags,move",
      IMGBED_CHANNEL: "cfr2",
      MCP_API_KEY: API_KEY,
    },
    async (req) => {
      const url = new URL(req.url);
      outbound.push({
        method: req.method,
        url: req.url,
        auth: req.headers.get("authorization"),
      });
      if (url.pathname === "/api/manage/list") {
        return MfResponse.json({
          files: [
            {
              name: "photo/demo/a.png",
              metadata: { FileName: "a.png", FileType: "image/png", FileSizeBytes: 68, Tags: ["cf"] },
            },
          ],
          directories: ["photo/demo/sub"],
          totalCount: 1,
          directFileCount: 1,
        });
      }
      if (url.pathname === "/upload") {
        const form = await req.formData();
        const file = form.get("file");
        assert.equal(file.name, "shot.png");
        assert.equal(file.type, "image/png");
        return MfResponse.json({ src: "/file/photo/pics/shot.png" });
      }
      if (url.pathname.startsWith("/file/photo/")) {
        return new MfResponse("data", {
          status: 206,
          headers: { "Content-Type": "image/png" },
        });
      }
      if (url.pathname.startsWith("/api/manage/tags/")) {
        return MfResponse.json({ success: true, tags: ["cf", "new"] });
      }
      if (url.pathname.startsWith("/api/manage/move/")) {
        return MfResponse.json({ success: true, newFileId: "photo/archive/a.png" });
      }
      return new MfResponse("not found", { status: 404 });
    },
  );

  const health = await fetch(new URL("/healthz", baseUrl));
  assert.equal(health.status, 200);
  assert.equal(health.headers.get("cache-control"), "no-store");
  assert.deepEqual(await health.json(), { status: "ok" });
  assert.equal((await fetch(new URL("/healthz", baseUrl), { method: "POST" })).status, 405);

  const mcpUrl = new URL("/mcp", baseUrl);
  const authHeaders = { Authorization: "Bearer " + API_KEY };
  assert.equal((await fetch(new URL("/unknown", baseUrl))).status, 404);
  assert.equal((await fetch(new URL("/mcp?extra=1", baseUrl), { method: "POST", headers: authHeaders })).status, 404);
  assert.equal((await fetch(mcpUrl, { method: "POST" })).status, 401);
  assert.equal(
    (await fetch(mcpUrl, { method: "POST", headers: { ...authHeaders, Origin: "https://evil.invalid" } })).status,
    403,
  );
  assert.equal((await fetch(mcpUrl, { method: "GET", headers: authHeaders })).status, 405);
  assert.equal(
    (await fetch(mcpUrl, { method: "POST", headers: { ...authHeaders, "Content-Type": "text/plain" }, body: "{}" }))
      .status,
    415,
  );
  assert.equal(
    (await fetch(mcpUrl, { method: "POST", headers: { ...authHeaders, "Content-Type": "application/json" }, body: "{" }))
      .status,
    400,
  );
  assert.equal(
    (
      await fetch(mcpUrl, {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: "x".repeat(12 * 1024 * 1024 + 16),
      })
    ).status,
    413,
  );

  const c = new Client({ name: "worker-test-client", version: "0.1" });
  await c.connect(new StreamableHTTPClientTransport(mcpUrl, { requestInit: { headers: authHeaders } }));
  t.after(() => c.close());

  const toolNames = (await c.listTools()).tools.map((x) => x.name).sort();
  assert.deepEqual(toolNames, [
    "imgbed_check",
    "imgbed_download",
    "imgbed_link",
    "imgbed_list",
    "imgbed_move",
    "imgbed_tags",
    "imgbed_upload",
  ]);

  const listed = await c.callTool({ name: "imgbed_list", arguments: { dir: "demo" } });
  assert.equal(listed.structuredContent.files[0].id, "demo/a.png");
  assert.deepEqual(listed.structuredContent.directories, ["demo/sub"]);

  const uploaded = await c.callTool({
    name: "imgbed_upload",
    arguments: { filename: "shot.png", dir: "pics", base64: MOCK_PNG },
  });
  assert.equal(uploaded.structuredContent.id, "pics/shot.png");

  const checked = await c.callTool({ name: "imgbed_check", arguments: { ids: ["demo/a.png"] } });
  assert.equal(checked.structuredContent.results[0].imageResponse, true);
  const checkCall = outbound.find((r) => r.url.includes("/file/photo/demo/a.png"));
  assert.equal(checkCall.auth, null);

  const tagged = await c.callTool({
    name: "imgbed_tags",
    arguments: { id: "demo/a.png", action: "add", tags: ["new"] },
  });
  assert.deepEqual(tagged.structuredContent.tags, ["cf", "new"]);

  const moved = await c.callTool({
    name: "imgbed_move",
    arguments: { id: "demo/a.png", dir: "archive", confirm: true },
  });
  assert.equal(moved.structuredContent.id, "archive/a.png");
});

test("Cloudflare Worker fails closed on invalid or incomplete configuration", async (t) => {
  const { baseUrl } = await startWorker(t, {
    IMGBED_URL: "",
    IMGBED_TOKEN: "",
    MCP_API_KEY: "",
    IMGBED_SCOPES: "read",
  });

  assert.equal((await fetch(new URL("/healthz", baseUrl))).status, 200);
  const res = await fetch(new URL("/mcp", baseUrl), { method: "POST" });
  assert.equal(res.status, 500);
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.equal(await res.text(), "");
});
