import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { BrowserLogin } from "../dist/oauth.js";
import { config } from "../dist/config.js";
import { createFetchHandler } from "../dist/web.js";
import { ImgBed } from "../dist/client.js";

const root = "https://mcp.example.org",
  redirect_uri = "https://chatgpt.com/connector_platform_oauth_redirect";
const password = randomBytes(32).toString("hex");
const env = {
  MCP_PUBLIC_URL: root,
  MCP_ADMIN_PASSWORD: password,
  IMGBED_URL: "https://images.example.org",
  MCP_TRANSPORT: "http",
  IMGBED_PUBLIC_READ: "1",
};

test("anonymous upstream is opt-in, has no authorization header and can only list", async () => {
  assert.throws(() => config({ ...env, IMGBED_PUBLIC_READ: "" }));
  assert.throws(() => config({ ...env, IMGBED_TOKEN: "token" }));
  assert.throws(() => config({ ...env, IMGBED_SCOPES: "read,move" }));
  assert.throws(() => config({ ...env, MCP_PUBLIC_URL: "http://bad.example" }));
  assert.throws(() => config({ ...env, MCP_ADMIN_PASSWORD: "" }));
  assert.throws(() => createFetchHandler(config(env)));
  const api = new ImgBed(config(env), async (url, options) => {
    assert.equal(url.pathname, "/api/manage/list");
    assert.equal(options.headers.has("Authorization"), false);
    return Response.json({ files: [], totalCount: 0 });
  });
  await api.list({ dir: "", tags: [], recursive: false, count: 1, start: 0, search: "" });
});
test("browser authorization, PKCE, readonly tools, rotation, persistence and revocation", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "img-oauth-"));
  const cfg = config({
    ...env,
    IMGBED_DATA_DIR: dir,
    IMGBED_TOKEN: "test",
    IMGBED_PUBLIC_READ: "",
    IMGBED_SCOPES: "read,move,tags,upload",
    IMGBED_CHANNEL: "cfr2",
  });
  let login = new BrowserLogin(cfg);
  t.after(() => {
    login.close();
    rmSync(dir, { force: true, recursive: true });
  });
  const call = (path, opts) =>
    createFetchHandler(
      cfg,
      () => {
        throw Error("unexpected outbound");
      },
      login,
    )(new Request(root + path, opts));
  const post = (path, data, headers = {}) =>
    call(path, {
      method: "POST",
      body: new URLSearchParams(data),
      headers: { origin: root, ...headers },
    });
  const reg = (uri) =>
    call("/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ redirect_uris: [uri] }),
    });
  assert.equal((await call("/mcp")).status, 401);
  assert.equal((await call("/mcp", { headers: { Authorization: "Bearer " } })).status, 401);
  assert.equal((await reg("https://chatgpt.com.evil.example/callback")).status, 400);
  const { client_id } = await (await reg(redirect_uri)).json();
  assert.ok(client_id);
  const verifier = randomBytes(32).toString("base64url");
  const data = {
    redirect_uri,
    client_id,
    code_challenge_method: "S256",
    response_type: "code",
    state: "s",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
  };
  const start = (extra) => call("/authorize?" + new URLSearchParams({ ...data, ...extra }));
  for (const bad of [
    { redirect_uri: redirect_uri + "/" },
    { code_challenge_method: "plain" },
    { resource: root },
    { scope: "move" },
  ])
    assert.equal((await start(bad)).status, 400);
  const ticket = (await (await start({})).text()).match(/name="ticket" value="([^"]+)"/)[1];
  assert.equal(
    (await post("/authorize", { ticket, password }, { origin: "https://other.example" })).status,
    403,
  );
  assert.equal((await post("/authorize", { ticket, password: "wrong" })).status, 403);
  const dest = new URL((await post("/authorize", { ticket, password })).headers.get("location"));
  assert.equal(dest.searchParams.get("state"), "s");
  assert.equal(dest.searchParams.get("iss"), root);
  assert.equal(
    (await (await call("/.well-known/oauth-authorization-server")).json())
      .authorization_response_iss_parameter_supported,
    true,
  );
  assert.equal((await post("/authorize", { ticket, password })).status, 400);
  const exchange = {
    client_id,
    redirect_uri,
    grant_type: "authorization_code",
    code: dest.searchParams.get("code"),
    code_verifier: verifier,
  };
  assert.equal((await post("/token", { ...exchange, code_verifier: "x".repeat(43) })).status, 400);
  const first = await (await post("/token", exchange)).json();
  assert.equal((await post("/token", exchange)).status, 400);
  const list = (key) =>
    call("/mcp", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
  const { result } = await (await list(first.access_token)).json();
  assert.deepEqual(result.tools.map((t) => t.name).sort(), [
    "imgbed_check",
    "imgbed_download",
    "imgbed_link",
    "imgbed_list",
  ]);
  const authorizeWrites = async (scope, additions) => {
    const page = await (await start({ scope })).text();
    const ticket = page.match(/name="ticket" value="([^"]+)"/)[1];
    const url = new URL(
      (await post("/authorize", { ticket, password, ...additions })).headers.get("location"),
    );
    return (await post("/token", { ...exchange, code: url.searchParams.get("code") })).json();
  };
  const restricted = await authorizeWrites("read", { move: "on", upload: "on" });
  assert.equal(restricted.scope, "read");
  const writable = await authorizeWrites("read upload tags move", {
    upload: "on",
    tags: "on",
    move: "on",
  });
  assert.equal((await (await list(writable.access_token)).json()).result.tools.length, 7);
  login.close();
  login = new BrowserLogin(cfg);
  const renewal = { client_id, grant_type: "refresh_token", refresh_token: writable.refresh_token };
  const renewed = await (await post("/token", renewal)).json();
  assert.equal((await (await list(renewed.access_token)).json()).result.tools.length, 7);
  const refresh = { client_id, grant_type: "refresh_token", refresh_token: first.refresh_token };
  const next = await (await post("/token", refresh)).json();
  assert.equal((await post("/token", refresh)).status, 400);
  assert.equal((await list(first.access_token)).status, 401);
  assert.equal((await list(next.access_token)).status, 200);
  const cookie = (await post("/admin", { password })).headers.get("set-cookie").split(";")[0];
  const home = await call("/admin", { headers: { cookie } });
  assert.match(home.headers.get("content-security-policy"), /script-src 'nonce-/);
  assert.match(await home.text(), /href="\/admin\/clients"/);
  const page = await (await call("/admin/clients", { headers: { cookie } })).text();
  assert.match(page, /<h1>客户端授权<\/h1>/);
  assert.match(page, /href="\/admin\/clients" aria-current="page"/);
  assert.match(await (await call("/admin/access", { headers: { cookie } })).text(), /imgbed_check/);
  assert.doesNotMatch(await (await call("/admin/clients")).text(), /撤销授权/);
  const rows = page.split('<div class="credential">').slice(1);
  const getId = (row) => row.match(/name="id" value="([^"]+)"/)[1];
  const writeId = getId(rows.find((row) => row.includes("保存权限")));
  assert.equal(
    (await post("/admin/permissions", { id: writeId, upload: "on" }, { cookie })).status,
    303,
  );
  assert.equal((await (await list(renewed.access_token)).json()).result.tools.length, 5);
  assert.equal(
    (await post("/admin/permissions", { id: writeId, move: "on" }, { cookie })).status,
    400,
  );
  assert.equal(
    (await post("/token", { ...refresh, scope: "read upload", refresh_token: next.refresh_token }))
      .status,
    400,
  );
  const id = getId(rows.at(-1));
  assert.equal((await post("/admin/revoke", { id })).status, 403);
  const revoked = await post("/admin/revoke", { id }, { cookie });
  assert.equal(revoked.status, 303);
  assert.equal(revoked.headers.get("location"), "/admin/clients");
  assert.match(await (await call("/admin/clients", { headers: { cookie } })).text(), /已撤销授权/);
  assert.equal((await list(next.access_token)).status, 401);
  assert.equal(
    (await post("/token", { ...refresh, refresh_token: next.refresh_token })).status,
    400,
  );
});

test("connection test is admin-only, same-origin, readonly and never displays upstream data", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "img-check-"));
  const cfg = config({ ...env, IMGBED_DATA_DIR: dir });
  let calls = 0;
  const login = new BrowserLogin(cfg, async (url, opts) => {
    assert.equal(url.pathname, "/api/manage/list");
    assert.equal(opts.method, "GET");
    assert.equal(url.searchParams.get("count"), "1");
    if (++calls === 1) return Response.json({ files: [{ name: "private.png" }], totalCount: 1 });
    throw new Error("private failure");
  });
  t.after(() => {
    login.close();
    rmSync(dir, { force: true, recursive: true });
  });
  const post = (path, data, headers = {}) =>
    login.route(
      new Request(root + path, {
        method: "POST",
        headers: { origin: root, ...headers },
        body: new URLSearchParams(data),
      }),
    );
  const cookie = (await post("/admin", { password })).headers.get("set-cookie").split(";")[0];
  for (const [screen, expected] of [
    ["/admin/access", "/admin/access"],
    ["https://other.example", "/admin"],
  ]) {
    const response = await post("/admin", { password, screen });
    assert.equal(response.headers.get("location"), expected);
  }
  assert.equal((await post("/admin/check", {})).status, 403);
  assert.equal(
    (await post("/admin/check", {}, { cookie, origin: "https://other.example" })).status,
    403,
  );
  assert.equal(calls, 0);
  const view = async () =>
    (await login.route(new Request(root + "/admin", { headers: { cookie } }))).text();
  for (const expected of [/连接正常/, /连接失败/]) {
    assert.equal((await post("/admin/check", {}, { cookie })).status, 303);
    const html = await view();
    assert.match(html, expected);
    assert.doesNotMatch(html, /private/);
    assert.doesNotMatch(await view(), expected);
  }
  assert.equal(calls, 2);
  await post("/admin/logout", {}, { cookie });
  assert.match(await view(), /登录管理台/);
});

test("phone API keys are scoped, hashed, editable, persistent, rotatable and revocable", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "img-key-"));
  const cfg = config({
    ...env,
    IMGBED_DATA_DIR: dir,
    IMGBED_TOKEN: "test",
    IMGBED_PUBLIC_READ: "",
    IMGBED_SCOPES: "read,upload,tags,move",
    IMGBED_CHANNEL: "cfr2",
  });
  let login = new BrowserLogin(cfg);
  t.after(() => {
    login.close();
    rmSync(dir, { force: true, recursive: true });
  });
  const call = (path, opts) =>
    createFetchHandler(cfg, fetch, login)(new Request(root + path, opts));
  let cookie = "";
  const post = (data, origin = root, path = "/admin/device") =>
    call(path, { method: "POST", headers: { cookie, origin }, body: new URLSearchParams(data) });
  const auth = async () => {
    cookie = (await post({ password }, root, "/admin")).headers.get("set-cookie").split(";")[0];
  };
  const clients = async () => (await call("/admin/clients", { headers: { cookie } })).text();
  const issue = async (data) => {
    const response = await post(data);
    assert.equal(response.headers.get("cache-control"), "no-store");
    return (await response.text()).match(/value="(imb_[\w-]{43})"/)[1];
  };
  const opts = { name: "小米手机", upload: "on" };
  assert.equal((await post(opts)).status, 403);
  await auth();
  assert.equal((await post(opts, "https://another.invalid")).status, 403);
  const token = await issue(opts);
  const page = await clients();
  assert.ok(!page.includes(token));
  assert.ok(!login.db.prepare("SELECT access FROM devices").get().access.includes(token));
  const id = page.match(/name="id" value="([^"]+)"/)[1];
  const scopes = (k) => [...(login.permissions(k) || [])];
  assert.deepEqual(scopes(token), ["read", "upload"]);
  assert.deepEqual(scopes("Bearer " + token), ["read", "upload"]);
  assert.deepEqual(scopes("Basic " + token), []);
  login.close();
  login = new BrowserLogin(cfg);
  await auth();
  assert.deepEqual(scopes(token), ["read", "upload"]);
  await post({ ...opts, id, action: "edit", tags: "on", move: "on" });
  assert.deepEqual(scopes(token), ["read", "upload", "tags", "move"]);
  await post({ id, action: "toggle" });
  assert.deepEqual(scopes(token), []);
  await post({ id, action: "toggle" });
  const fresh = await issue({ id, action: "rotate" });
  assert.deepEqual(scopes(token), []);
  assert.equal(scopes(fresh).length, 4);
  await post({ id, kind: "device" }, root, "/admin/revoke");
  assert.deepEqual(scopes(fresh), []);
});
