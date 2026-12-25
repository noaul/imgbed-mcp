import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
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

test("OAuth 2.1 DCR (public & confidential, HTTPS & loopback), session-aware consent, free permission editing & revocation", async (t) => {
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
  const postForm = (path, data, headers = {}) =>
    call(path, {
      method: "POST",
      body: new URLSearchParams(data),
      headers: { origin: root, ...headers },
    });
  const postJson = (path, data, headers = {}) =>
    call(path, {
      method: "POST",
      body: JSON.stringify(data),
      headers: { origin: root, "content-type": "application/json", ...headers },
    });
  const reg = (uri, extra = {}) =>
    call("/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ redirect_uris: [uri], ...extra }),
    });

  assert.equal((await call("/mcp")).status, 401);
  assert.equal((await call("/mcp", { headers: { Authorization: "Bearer " } })).status, 401);

  // Reject non-HTTPS non-loopback, wildcards, and fragments; allow Claude/Gemini HTTPS and CLI loopback
  assert.equal((await reg("http://evil.example/callback")).status, 400);
  assert.equal((await reg("https://*.evil.example/callback")).status, 400);
  assert.equal((await reg("https://claude.ai/api/mcp/auth_callback#frag")).status, 400);
  assert.equal((await reg("https://claude.ai/api/mcp/auth_callback")).status, 201);
  assert.equal((await reg("http://127.0.0.1:53124/oauth/callback")).status, 201);

  // Confidential DCR client registration
  const confReg = await (
    await reg(redirect_uri, {
      client_name: "ChatGPT Connector",
      token_endpoint_auth_method: "client_secret_post",
    })
  ).json();
  assert.ok(confReg.client_id && confReg.client_secret);

  // Public PKCE DCR registration
  const { client_id } = await (
    await reg(redirect_uri, { client_name: "ChatGPT", token_endpoint_auth_method: "none" })
  ).json();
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
  const start = (extra, headers = {}) =>
    call("/authorize?" + new URLSearchParams({ ...data, ...extra }), { headers });
  for (const bad of [
    { redirect_uri: redirect_uri + "/mismatch" },
    { code_challenge_method: "plain" },
    { resource: root },
    { scope: "move" },
  ])
    assert.equal((await start(bad)).status, 400);

  // Deny consent redirects with error=access_denied without needing password
  const denyTicket = (await (await start({})).text()).match(/name="ticket" value="([^"]+)"/)[1];
  const denied = await postForm("/authorize", { ticket: denyTicket, decision: "deny" });
  assert.equal(denied.status, 303);
  assert.equal(new URL(denied.headers.get("location")).searchParams.get("error"), "access_denied");

  // Approve consent with password (also sets admin session cookie!)
  const ticket = (await (await start({})).text()).match(/name="ticket" value="([^"]+)"/)[1];
  assert.equal(
    (await postForm("/authorize", { ticket, password }, { origin: "https://other.example" }))
      .status,
    403,
  );
  assert.equal((await postForm("/authorize", { ticket, password: "wrong" })).status, 403);
  const authRes = await postForm("/authorize", { ticket, password });
  const adminCookie = authRes.headers.get("set-cookie").split(";")[0];
  const dest = new URL(authRes.headers.get("location"));
  assert.equal(dest.searchParams.get("state"), "s");
  assert.equal(dest.searchParams.get("iss"), root);
  assert.equal(
    (await (await call("/.well-known/oauth-authorization-server")).json())
      .authorization_response_iss_parameter_supported,
    true,
  );
  assert.equal((await postForm("/authorize", { ticket, password })).status, 400);

  const exchange = {
    client_id,
    redirect_uri,
    grant_type: "authorization_code",
    code: dest.searchParams.get("code"),
    code_verifier: verifier,
  };
  assert.equal(
    (await postForm("/token", { ...exchange, code_verifier: "x".repeat(43) })).status,
    400,
  );
  const first = await (await postForm("/token", exchange)).json();
  assert.equal((await postForm("/token", exchange)).status, 400);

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

  // Session-aware consent: already logged in with adminCookie requires NO password re-entry!
  const sessConsentHtml = await (await start({}, { cookie: adminCookie })).text();
  assert.doesNotMatch(sessConsentHtml, /name="password"/);
  const sessTicket = sessConsentHtml.match(/name="ticket" value="([^"]+)"/)[1];
  const sessUrl = new URL(
    (
      await postForm(
        "/authorize",
        { ticket: sessTicket, decision: "approve", upload: "on" },
        { cookie: adminCookie },
      )
    ).headers.get("location"),
  );
  const sessTokens = await (
    await postForm("/token", { ...exchange, code: sessUrl.searchParams.get("code") })
  ).json();
  assert.equal((await (await list(sessTokens.access_token)).json()).result.tools.length, 5);

  // Admin Console SPA JSON API: freely expand or narrow OAuth client permissions (Mail Hub MCP style!)
  const stateRes = await call("/admin/api/state", { headers: { cookie: adminCookie } });
  assert.equal(stateRes.status, 200);
  const state = await stateRes.json();
  assert.equal(state.clients.length, 2);
  const firstClient = state.clients.find((c) => c.permissions.length === 1);
  assert.ok(firstClient);

  const expandRes = await postJson(
    "/admin/api/clients/update",
    {
      id: firstClient.id,
      kind: "oauth",
      name: "ChatGPT 网页端",
      permissions: ["read", "upload", "tags", "move"],
      subPrefix: "blog",
      enabled: true,
    },
    { cookie: adminCookie, "x-csrf-token": state.csrf },
  );
  assert.equal(expandRes.status, 200);
  assert.equal((await (await list(first.access_token)).json()).result.tools.length, 7);

  // Global allowMove lock disables imgbed_move even when granted to client
  await postJson(
    "/admin/api/settings",
    { enabled: true, allowMove: false, defaultScopes: ["read"], defaultPrefix: "" },
    { cookie: adminCookie, "x-csrf-token": state.csrf },
  );
  assert.equal((await (await list(first.access_token)).json()).result.tools.length, 6);

  // Persistence across restarts + refresh token rotation
  login.close();
  login = new BrowserLogin(cfg);
  const renewed = await (
    await postForm("/token", {
      client_id,
      grant_type: "refresh_token",
      refresh_token: first.refresh_token,
    })
  ).json();
  assert.equal((await (await list(renewed.access_token)).json()).result.tools.length, 6);
  assert.equal((await list(first.access_token)).status, 401);

  // Re-login to admin API and revoke
  const loginApi = await postJson("/admin/api/login", { password });
  const freshCookie = loginApi.headers.get("set-cookie").split(";")[0];
  const freshState = await (
    await call("/admin/api/state", { headers: { cookie: freshCookie } })
  ).json();

  assert.equal(
    (await postJson("/admin/api/revoke", { id: firstClient.id, kind: "oauth" })).status,
    401,
  );
  assert.equal(
    (
      await postJson(
        "/admin/api/revoke",
        { id: firstClient.id, kind: "oauth" },
        { cookie: freshCookie },
      )
    ).status,
    403,
  );
  const revRes = await postJson(
    "/admin/api/revoke",
    { id: firstClient.id, kind: "oauth" },
    { cookie: freshCookie, "x-csrf-token": freshState.csrf },
  );
  assert.equal(revRes.status, 200);
  assert.equal((await list(renewed.access_token)).status, 401);
});

test("connection probe API is admin-only, CSRF-protected, readonly and never leaks upstream filenames", async (t) => {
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
  const call = (path, opts) => login.route(new Request(root + path, opts));
  const loginRes = await call("/admin/api/login", {
    method: "POST",
    headers: { origin: root, "content-type": "application/json" },
    body: JSON.stringify({ password }),
  });
  const cookie = loginRes.headers.get("set-cookie").split(";")[0];
  const { csrf } = await (await call("/admin/api/state", { headers: { cookie } })).json();

  assert.equal(
    (
      await call("/admin/api/test", {
        method: "POST",
        headers: { origin: root, "content-type": "application/json" },
        body: "{}",
      })
    ).status,
    401,
  );
  assert.equal(
    (
      await call("/admin/api/test", {
        method: "POST",
        headers: { cookie, origin: "https://other.example", "content-type": "application/json" },
        body: "{}",
      })
    ).status,
    403,
  );
  assert.equal(calls, 0);

  const okProbe = await (
    await call("/admin/api/test", {
      method: "POST",
      headers: {
        cookie,
        origin: root,
        "x-csrf-token": csrf,
        "content-type": "application/json",
      },
      body: "{}",
    })
  ).json();
  assert.equal(okProbe.ok, true);
  assert.doesNotMatch(JSON.stringify(okProbe), /private/);

  const failProbe = await (
    await call("/admin/api/test", {
      method: "POST",
      headers: {
        cookie,
        origin: root,
        "x-csrf-token": csrf,
        "content-type": "application/json",
      },
      body: "{}",
    })
  ).json();
  assert.equal(failProbe.ok, false);
  assert.doesNotMatch(JSON.stringify(failProbe), /private/);
  assert.equal(calls, 2);
});

test("Bearer client tokens & legacy binding migration preserve existing Xiaomi phone tokens", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "img-key-"));
  const cfg = config({
    ...env,
    IMGBED_DATA_DIR: dir,
    IMGBED_TOKEN: "test",
    IMGBED_PUBLIC_READ: "",
    IMGBED_SCOPES: "read,upload,tags,move",
    IMGBED_CHANNEL: "cfr2",
  });

  // Seed a legacy SQLite database matching pre-Mail-Hub production schema & binding
  const legacyDb = new DatabaseSync(join(dir, "login.sqlite"));
  legacyDb.exec(`
    CREATE TABLE devices (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, access TEXT UNIQUE NOT NULL, enabled INTEGER NOT NULL DEFAULT 1,
      scope TEXT NOT NULL, expires INTEGER NOT NULL, binding TEXT NOT NULL
    );
  `);
  const legacyToken = "imb_" + randomBytes(32).toString("base64url");
  const digest = (s) => createHash("sha256").update(s).digest("base64url");
  const legacyBinding = digest(
    JSON.stringify([
      cfg.origin,
      cfg.publicUrl + "/mcp",
      cfg.prefix,
      ["https://chatgpt.com/connector_platform_oauth_redirect"],
    ]),
  );
  legacyDb
    .prepare("INSERT INTO devices VALUES (?,?,?,1,?,?,?)")
    .run(
      "xiaomi-legacy-id",
      "小米手机",
      digest(legacyToken),
      "read upload",
      Date.now() + 86400000,
      legacyBinding,
    );
  legacyDb.close();

  let login = new BrowserLogin(cfg);
  t.after(() => {
    login.close();
    rmSync(dir, { force: true, recursive: true });
  });

  // Existing Xiaomi token MUST still authenticate seamlessly after upgrade!
  assert.deepEqual([...(login.permissions("Bearer " + legacyToken) || [])], ["read", "upload"]);

  const call = (path, opts) =>
    createFetchHandler(cfg, fetch, login)(new Request(root + path, opts));
  const loginRes = await call("/admin/api/login", {
    method: "POST",
    headers: { origin: root, "content-type": "application/json" },
    body: JSON.stringify({ password }),
  });
  const cookie = loginRes.headers.get("set-cookie").split(";")[0];
  const { csrf } = await (await call("/admin/api/state", { headers: { cookie } })).json();
  const apiPost = (sub, body) =>
    call("/admin/api/" + sub, {
      method: "POST",
      headers: {
        cookie,
        origin: root,
        "x-csrf-token": csrf,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    });

  // Create a new Bearer token via unified API
  const created = await (
    await apiPost("clients", {
      name: "平板客户端",
      permissions: ["read", "upload"],
      subPrefix: "tablet",
    })
  ).json();
  assert.match(created.token, /^imb_[\w-]{43}$/);
  const stateAfter = await (await call("/admin/api/state", { headers: { cookie } })).json();
  assert.ok(!JSON.stringify(stateAfter).includes(created.token));
  assert.deepEqual([...(login.permissions(created.token) || [])], ["read", "upload"]);
  assert.equal(login.authenticate("Bearer " + created.token).prefix, "tablet");

  // Edit permissions, disable, re-enable, rotate, and revoke
  await apiPost("clients/update", {
    id: created.id,
    kind: "token",
    name: "平板客户端",
    permissions: ["read", "upload", "tags", "move"],
    subPrefix: "tablet",
    enabled: false,
  });
  assert.equal(login.permissions(created.token), undefined);

  await apiPost("clients/update", {
    id: created.id,
    kind: "token",
    name: "平板客户端",
    permissions: ["read", "upload", "tags", "move"],
    subPrefix: "tablet",
    enabled: true,
  });
  assert.equal(login.permissions(created.token).size, 4);

  const rotated = await (await apiPost("clients/rotate", { id: created.id })).json();
  assert.equal(login.permissions(created.token), undefined);
  assert.equal(login.permissions(rotated.token).size, 4);

  await apiPost("revoke", { id: created.id, kind: "token" });
  assert.equal(login.permissions(rotated.token), undefined);
});
