import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, writeFile, rm, mkdir, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { config } from "../dist/config.js";
import { httpServer } from "../dist/http.js";
import { createMcp } from "../dist/server.js";
import { localImage } from "../dist/local-image.js";

const env = {
  IMGBED_URL: "https://album.invalid",
  IMGBED_TOKEN: "test-backend-token",
  IMGBED_PREFIX: "photo",
};
const all = { ...env, IMGBED_SCOPES: "read,upload,tags,move", IMGBED_CHANNEL: "cfr2" };
const mockPng =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZqcAAAAASUVORK5CYII=";
const client = () => new Client({ name: "test-client", version: "0.1" });
async function connect(t, settings, mock) {
  const [a, b] = InMemoryTransport.createLinkedPair();
  const server = createMcp(config(settings), mock, localImage);
  const c = client();
  await server.connect(b);
  await c.connect(a);
  t.after(async () => {
    await c.close();
    await server.close();
  });
  return (name, args = {}) => c.callTool({ name, arguments: args });
}

test("real stdio transport defaults to four read tools, no write or delete", async (t) => {
  const c = client();
  await c.connect(new StdioClientTransport({ command: process.execPath, args: ["dist/index.js"], env }));
  t.after(() => c.close());
  assert.deepEqual((await c.listTools()).tools.map((x) => x.name).sort(), [
    "imgbed_check",
    "imgbed_download",
    "imgbed_link",
    "imgbed_list",
  ]);
  const r = await c.callTool({ name: "imgbed_link", arguments: { id: "图/1 (2).png", alt: "A[B]" } });
  assert.equal(
    r.structuredContent.markdown,
    "![A\\[B\\]](https://album.invalid/file/photo/%E5%9B%BE/1%20%282%29.png)",
  );
  assert.ok(
    (await c.callTool({ name: "imgbed_move", arguments: { id: "a", dir: "b", confirm: true } })).isError,
  );
});

test("search passes filters, strips private metadata and paginates in directory", async (t) => {
  let request;
  const call = await connect(t, env, async (url, opts) => {
    request = { url, opts };
    return Response.json({
      files: [
        {
          name: "photo/图/1.png",
          metadata: {
            FileName: "一.png",
            Tags: ["风景"],
            FileSizeBytes: 123,
            S3Secret: "private",
            UploadIP: "private",
          },
        },
      ],
      directories: ["photo/图/子目录"],
      totalCount: 99,
      directFileCount: 2,
    });
  });
  const r = await call("imgbed_list", { dir: "图", search: "一", count: 1, tags: ["风景", "A"] });
  assert.equal(request.url.pathname, "/api/manage/list");
  assert.deepEqual(Object.fromEntries(request.url.searchParams), {
    dir: "photo/图",
    start: "0",
    count: "1",
    includeTags: "风景,A",
    search: "一",
    recursive: "false",
  });
  assert.equal(request.opts.headers.get("Authorization"), "Bearer " + env.IMGBED_TOKEN);
  assert.equal(request.opts.redirect, "manual");
  assert.equal(r.structuredContent.files[0].id, "图/1.png");
  assert.deepEqual(r.structuredContent.directories, ["图/子目录"]);
  assert.equal(r.structuredContent.nextStart, 1);
  assert.ok(!JSON.stringify(r).includes("private"));
});

test("directory scope, unsafe paths and upstream errors fail closed", async (t) => {
  let hits = 0;
  const call = await connect(t, all, async () => {
    hits++;
    if (hits === 1) return Response.json({ files: [{ name: "photo2/leaked.png" }], totalCount: 1 });
    if (hits === 2) return new Response("sensitive backend message", { status: 401 });
    return new Response("", { status: 302, headers: { Location: "https://evil.invalid/" } });
  });
  for (const bad of ["../x", "a/%252e%252e/b", "/absolute", "a\\b", "a,b", "a?b", "manage@settings"]) {
    assert.ok((await call("imgbed_move", { id: bad, dir: "test", confirm: true })).isError);
  }
  assert.equal(hits, 0);
  for (let i = 0; i < 3; i++) {
    const r = await call("imgbed_list");
    assert.ok(r.isError);
    assert.doesNotMatch(JSON.stringify(r), /leaked|sensitive|test-backend-token|evil/);
  }
});

test("multipart upload binds folder and storage, validates type before sending", async (t) => {
  const uploads = [];
  const call = await connect(t, all, async (url, opts) => {
    uploads.push([url, opts]);
    return Response.json({ src: "/file/photo/pics/1_图.png" });
  });
  const args = { filename: "图.png", dir: "pics", base64: mockPng };
  for (const change of [
    { filename: "../x.png" },
    { base64: "AAAA" },
    { filename: "a.jpg" },
    { dir: "../pics" },
    { base64: "bad" },
  ]) {
    assert.ok((await call("imgbed_upload", { ...args, ...change })).isError);
  }
  const r = await call("imgbed_upload", args);
  assert.equal(uploads.length, 1);
  const [[url, opts]] = uploads;
  assert.equal(url.pathname, "/upload");
  assert.equal(url.searchParams.get("uploadFolder"), "photo/pics");
  assert.equal(url.searchParams.get("uploadChannel"), "cfr2");
  assert.equal(url.searchParams.get("autoRetry"), "false");
  assert.equal(opts.method, "POST");
  const file = opts.body.get("file");
  assert.equal(file.type, "image/png");
  assert.equal(file.name, "图.png");
  assert.equal(Buffer.from(await file.arrayBuffer()).toString("base64"), mockPng);
  assert.equal(r.structuredContent.id, "pics/1_图.png");
});

test("local uploads reject traversal and directory links outside the shared root", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "imgbed-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dir = join(root, "shared");
  await mkdir(dir);
  await mkdir(join(root, "outside"));
  for (const folder of [dir, join(root, "outside")])
    await writeFile(join(folder, "pic.png"), Buffer.from(mockPng, "base64"));
  await symlink(join(root, "outside"), join(dir, "link"), "junction");
  let sent = 0;
  const call = await connect(t, { ...all, IMGBED_LOCAL_DIR: dir }, async () => {
    sent++;
    return Response.json([{ src: "/file/photo/12_pic.png" }]);
  });
  for (const path of ["../outside/pic.png", "link/pic.png", join(dir, "pic.png")]) {
    assert.ok((await call("imgbed_upload_local", { path })).isError);
  }
  assert.equal(
    (await call("imgbed_upload_local", { path: "pic.png" })).structuredContent.id,
    "12_pic.png",
  );
  assert.equal(sent, 1);
});

test("anonymous checks never attach credentials or follow redirects", async (t) => {
  const requests = [];
  const call = await connect(t, env, async (url, opts) => {
    requests.push([url, opts]);
    if (url.endsWith("redirect")) return Response.redirect("https://elsewhere.invalid/");
    return new Response("data", {
      status: 206,
      headers: { "Content-Type": url.endsWith("png") ? "image/png" : "text/html" },
    });
  });
  const r = await call("imgbed_check", { ids: ["1.png", "redirect", "html"] });
  assert.deepEqual(
    r.structuredContent.results.map((x) => x.imageResponse),
    [true, false, false],
  );
  for (const [url, opts] of requests) {
    assert.ok(url.startsWith("https://album.invalid/file/photo/"));
    assert.equal(opts.redirect, "manual");
    assert.equal(new Headers(opts.headers).has("authorization"), false);
  }
});

test("tag edits and confirmed moves handle duplicate destinations", async (t) => {
  const requests = [];
  const call = await connect(t, all, async (url, opts) => {
    requests.push([url, opts]);
    if (url.pathname.includes("tags")) return Response.json({ success: true, tags: ["doc"] });
    if (url.searchParams.get("dist") === "photo/other") return new Response("", { status: 409 });
    return Response.json({ success: true, newFileId: "photo/doc/a.png" });
  });
  const id = "tmp/a.png";
  assert.ok((await call("imgbed_move", { id, dir: "doc" })).isError);
  assert.ok((await call("imgbed_move", { id, dir: "tmp", confirm: true })).isError);
  assert.equal(requests.length, 0);
  assert.deepEqual(
    (await call("imgbed_tags", { id, action: "add", tags: ["doc"] })).structuredContent.tags,
    ["doc"],
  );
  assert.equal(requests[0][0].pathname, "/api/manage/tags/photo/tmp/a.png");
  assert.deepEqual(JSON.parse(requests[0][1].body), { action: "add", tags: ["doc"] });
  assert.equal(
    (await call("imgbed_move", { id, dir: "doc", confirm: true })).structuredContent.id,
    "doc/a.png",
  );
  assert.equal(requests[1][0].pathname, "/api/manage/move/photo/tmp/a.png");
  assert.equal(requests[1][0].searchParams.get("dist"), "photo/doc");
  assert.match((await call("imgbed_move", { id, dir: "other", confirm: true })).content[0].text, /409/);
});

test("HTTP bearer transport authenticates, enforces limits, exposes healthz, and excludes local uploads", async (t) => {
  const settings = { ...all, MCP_TRANSPORT: "http", MCP_API_KEY: "k".repeat(40) };
  assert.throws(() => config({ ...settings, MCP_API_KEY: "" }));
  assert.throws(() => config({ ...settings, IMGBED_LOCAL_DIR: "." }));
  assert.throws(() => config({ ...settings, IMGBED_URL: "http://example.com" }));
  assert.throws(() => config({ ...settings, MCP_HOST: "192.168.1.10" }));
  assert.equal(config(settings).host, "127.0.0.1");
  assert.equal(config({ ...settings, MCP_HOST: "0.0.0.0" }).host, "0.0.0.0");
  const service = httpServer(config(settings));
  service.listen(0, "127.0.0.1");
  await once(service, "listening");
  const c = client();
  t.after(async () => {
    await c.close();
    service.close();
    service.closeAllConnections();
  });
  const base = "http://127.0.0.1:" + service.address().port;
  const health = await fetch(new URL("/healthz", base));
  assert.equal(health.status, 200);
  assert.equal(health.headers.get("cache-control"), "no-store");
  assert.deepEqual(await health.json(), { status: "ok" });
  assert.equal((await fetch(new URL("/healthz", base), { method: "HEAD" })).status, 200);
  assert.equal((await fetch(new URL("/healthz", base), { method: "POST" })).status, 405);

  const url = new URL("/mcp", base);
  const headers = { Authorization: "Bearer " + settings.MCP_API_KEY };
  assert.equal((await fetch(new URL("/mcp?foo=1", base), { method: "POST", headers })).status, 404);
  assert.equal((await fetch(url, { method: "POST" })).status, 401);
  assert.equal(
    (await fetch(url, { method: "POST", headers: { ...headers, Origin: "https://external.invalid" } }))
      .status,
    403,
  );
  assert.equal((await fetch(url, { method: "GET", headers })).status, 405);
  assert.equal(
    (await fetch(url, { method: "POST", headers: { ...headers, "Content-Type": "text/plain" }, body: "{}" }))
      .status,
    415,
  );
  assert.equal(
    (await fetch(url, { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: "{" }))
      .status,
    400,
  );
  assert.equal(
    (
      await fetch(url, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: "x".repeat(12 * 1024 * 1024 + 16),
      })
    ).status,
    413,
  );
  await c.connect(new StreamableHTTPClientTransport(url, { requestInit: { headers } }));
  assert.equal((await c.listTools()).tools.length, 7);
  const result = await c.callTool({ name: "imgbed_link", arguments: { id: "pic.jpg" } });
  assert.equal(result.structuredContent.url, "https://album.invalid/file/photo/pic.jpg");
});

test("downloads return PNG content and scoped URL, reject redirects, invalid and oversized bodies", async t=>{
  const call=await connect(t,env,async(url,opts)=>{
    assert.equal(opts.redirect,"manual");
    assert.equal(opts.headers,undefined);
    assert.ok(url.startsWith("https://album.invalid/file/photo/"));
    if(url.endsWith("redirect")) return Response.redirect("https://elsewhere.invalid");
    const bytes=url.endsWith("big") ? new Uint8Array(8388609) : url.endsWith("fake") ? "text" : Buffer.from(mockPng,"base64");
    return new Response(bytes,{headers:{"content-type":"image/png"}});
  });
  const out=await call("imgbed_download",{id:"a.png"});
  assert.deepEqual(out.content,[{type:"image",mimeType:"image/png",data:mockPng},{type:"text",text:"https://album.invalid/file/photo/a.png"}]);
  for (const id of ["../escape","redirect","fake","big"]) assert.ok((await call("imgbed_download",{id})).isError);
});
