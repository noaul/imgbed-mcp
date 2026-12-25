import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import {
  ALL_SCOPES,
  InputError,
  joinPrefix,
  pathOf,
  validateCallbackUri,
  type Scope,
  type Settings,
} from "./config.js";
import { ImgBed } from "./client.js";
import { consoleAssetResponse, consoleResponse, consentResponse } from "./console.js";
import type { AuthGrant } from "./web.js";

const nonce = () => randomBytes(32).toString("base64url");
const hash = (s: string) => createHash("sha256").update(s).digest();
const digest = (s: string) => hash(s).toString("base64url");

const NO_STORE = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type, MCP-Protocol-Version",
};
const json = (data: unknown, status = 200, extraHeaders: Record<string, string> = {}) =>
  Response.json(data, { status, headers: { ...NO_STORE, ...extraHeaders } });
const error = (err = "invalid_request", status = 400, extraHeaders: Record<string, string> = {}) =>
  json({ error: err }, status, extraHeaders);

const COOKIE_NAME = "__Host-imgadmin";
const SESSION_TTL_SEC = 8 * 3600;
const SESSION_TTL_MS = SESSION_TTL_SEC * 1000;
const GRANT_LIFETIME_MS = 30 * 86400000;
const DEVICE_LIFETIME_MS = 180 * 86400000;

const CONSOLE_PATHS = new Set(["/admin", "/admin/clients", "/admin/access"]);

function redirect(location: string, cookieValue?: string) {
  return new Response(null, {
    status: 303,
    headers: {
      ...NO_STORE,
      Location: location,
      ...(cookieValue === undefined
        ? {}
        : {
            "Set-Cookie": `${COOKIE_NAME}=${cookieValue}; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=${cookieValue ? SESSION_TTL_SEC : 0}`,
          }),
    },
  });
}

type RequestData = {
  client: string;
  clientName: string;
  callback: string;
  challenge: string;
  scopes: Scope[];
  subPrefix: string;
  state: string;
  expires: number;
};

interface RuntimeSettings {
  enabled: boolean;
  allowMove: boolean;
  defaultScopes: Scope[];
  defaultPrefix: string;
}

async function readBody(req: Request, maxBytes = 32768): Promise<string> {
  const reader = req.body?.getReader();
  if (!reader) return "";
  const parts: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) {
      await reader.cancel();
      throw new RangeError();
    }
    parts.push(value);
  }
  return Buffer.concat(parts).toString("utf8");
}

function parseBasicClient(header: string | null): { id: string; secret: string } | undefined {
  if (!header || !/^Basic\s+/i.test(header)) return undefined;
  try {
    const decoded = Buffer.from(header.slice(6).trim(), "base64").toString("utf8");
    const sep = decoded.indexOf(":");
    if (sep < 0) return undefined;
    return {
      id: decodeURIComponent(decoded.slice(0, sep).replace(/\+/g, " ")),
      secret: decodeURIComponent(decoded.slice(sep + 1).replace(/\+/g, " ")),
    };
  } catch {
    return undefined;
  }
}

export class BrowserLogin {
  public db: DatabaseSync;
  private issuer: string;
  private resource: string;
  private csrfSecret: Buffer;
  private tickets = new Map<string, RequestData>();
  private codes = new Map<string, RequestData>();
  private admins = new Map<string, number>();
  private failures: number[] = [];
  private registrations: number[] = [];

  constructor(
    private cfg: Settings,
    private request: typeof fetch = fetch,
  ) {
    if (!cfg.publicUrl || !cfg.adminPassword) throw new Error("OAuth configuration missing");
    this.issuer = cfg.publicUrl;
    this.resource = this.issuer + "/mcp";
    this.csrfSecret = createHash("sha256")
      .update("csrf:" + cfg.adminPassword + ":" + this.resource)
      .digest();

    const dir = cfg.dataDir || ".imgbed-mcp";
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    this.db = new DatabaseSync(join(dir, "login.sqlite"));
    this.initSchema();
    this.migrateLegacyBindings();
  }

  private initSchema() {
    this.db.exec(`
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS clients (
        id TEXT PRIMARY KEY,
        callbacks TEXT NOT NULL,
        expires INTEGER NOT NULL,
        name TEXT NOT NULL DEFAULT '',
        secret TEXT NOT NULL DEFAULT ''
      );
      CREATE TABLE IF NOT EXISTS grants (
        id TEXT PRIMARY KEY,
        client TEXT NOT NULL,
        callback TEXT NOT NULL,
        access TEXT UNIQUE NOT NULL,
        refresh TEXT UNIQUE NOT NULL,
        until INTEGER NOT NULL,
        expires INTEGER NOT NULL,
        binding TEXT NOT NULL,
        name TEXT NOT NULL DEFAULT '',
        enabled INTEGER NOT NULL DEFAULT 1,
        created INTEGER NOT NULL DEFAULT 0,
        prefix TEXT NOT NULL DEFAULT ''
      );
      CREATE TABLE IF NOT EXISTS devices (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        access TEXT UNIQUE NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1,
        scope TEXT NOT NULL,
        expires INTEGER NOT NULL,
        binding TEXT NOT NULL,
        created INTEGER NOT NULL DEFAULT 0,
        prefix TEXT NOT NULL DEFAULT ''
      );
      CREATE TABLE IF NOT EXISTS grant_scopes (
        id TEXT PRIMARY KEY REFERENCES grants(id) ON DELETE CASCADE,
        scope TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        created INTEGER NOT NULL,
        client TEXT NOT NULL,
        tool TEXT NOT NULL,
        ok INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `);

    const ensureCol = (table: string, col: string, ddl: string) => {
      const cols = this.db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
      if (!cols.some((c) => c.name === col)) {
        this.db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${ddl}`);
      }
    };
    ensureCol("clients", "name", "TEXT NOT NULL DEFAULT ''");
    ensureCol("clients", "secret", "TEXT NOT NULL DEFAULT ''");
    ensureCol("grants", "name", "TEXT NOT NULL DEFAULT ''");
    ensureCol("grants", "enabled", "INTEGER NOT NULL DEFAULT 1");
    ensureCol("grants", "created", "INTEGER NOT NULL DEFAULT 0");
    ensureCol("grants", "prefix", "TEXT NOT NULL DEFAULT ''");
    ensureCol("devices", "created", "INTEGER NOT NULL DEFAULT 0");
    ensureCol("devices", "prefix", "TEXT NOT NULL DEFAULT ''");
  }

  private binding() {
    return digest(JSON.stringify([this.cfg.origin, this.resource, this.cfg.prefix]));
  }

  /**
   * Preserves existing device API keys (e.g. Xiaomi phone) and OAuth grants created
   * when binding included the legacy default callback array.
   */
  private migrateLegacyBindings() {
    const current = this.binding();
    const legacyDefault = digest(
      JSON.stringify([
        this.cfg.origin,
        this.resource,
        this.cfg.prefix,
        ["https://chatgpt.com/connector_platform_oauth_redirect"],
      ]),
    );
    const legacyCallbacks = digest(
      JSON.stringify([this.cfg.origin, this.resource, this.cfg.prefix, this.cfg.callbacks]),
    );
    for (const table of ["grants", "devices"] as const) {
      this.db
        .prepare(`UPDATE ${table} SET binding=? WHERE binding IN (?,?)`)
        .run(current, legacyDefault, legacyCallbacks);
    }
  }

  close() {
    this.db.close();
  }

  private getSettings(): RuntimeSettings {
    const row = this.db.prepare("SELECT value FROM settings WHERE key='runtime'").get() as
      | { value: string }
      | undefined;
    const base: RuntimeSettings = {
      enabled: true,
      allowMove: true,
      defaultScopes: ["read"],
      defaultPrefix: "",
    };
    if (!row) return base;
    try {
      const parsed = JSON.parse(row.value) as Partial<RuntimeSettings>;
      const defaultScopes = this.selected((parsed.defaultScopes || ["read"]).join(" "));
      if (!defaultScopes.includes("read")) defaultScopes.unshift("read");
      let defaultPrefix = "";
      try {
        defaultPrefix = pathOf(String(parsed.defaultPrefix || "").trim().replace(/^\/+|\/+$/g, ""), true);
      } catch {
        defaultPrefix = "";
      }
      return {
        enabled: parsed.enabled !== false,
        allowMove: parsed.allowMove !== false,
        defaultScopes,
        defaultPrefix,
      };
    } catch {
      return base;
    }
  }

  private saveSettings(next: Partial<RuntimeSettings>): RuntimeSettings {
    const current = this.getSettings();
    const cleanScopes = this.selected((next.defaultScopes || current.defaultScopes).join(" "));
    if (!cleanScopes.includes("read")) cleanScopes.unshift("read");
    const rawPfx =
      next.defaultPrefix !== undefined
        ? String(next.defaultPrefix).trim().replace(/^\/+|\/+$/g, "")
        : current.defaultPrefix;
    const cleanPrefix = pathOf(rawPfx, true);
    const updated: RuntimeSettings = {
      enabled: next.enabled !== undefined ? Boolean(next.enabled) : current.enabled,
      allowMove: next.allowMove !== undefined ? Boolean(next.allowMove) : current.allowMove,
      defaultScopes: cleanScopes,
      defaultPrefix: cleanPrefix,
    };
    this.db
      .prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('runtime', ?)")
      .run(JSON.stringify(updated));
    return updated;
  }

  isEnabled(): boolean {
    return this.getSettings().enabled;
  }

  recordCall(clientName: string, tool: string, ok: boolean): void {
    try {
      this.db
        .prepare("INSERT INTO logs (created, client, tool, ok) VALUES (?, ?, ?, ?)")
        .run(Date.now(), clientName.slice(0, 120), tool.slice(0, 120), ok ? 1 : 0);
      this.db.exec(
        "DELETE FROM logs WHERE id NOT IN (SELECT id FROM logs ORDER BY id DESC LIMIT 300)",
      );
    } catch {
      // Never fail MCP calls due to audit persistence.
    }
  }

  private selected(scopeStr: string): Scope[] {
    const wanted = new Set(scopeStr.split(/\s+/).filter(Boolean));
    return [...this.cfg.permissions].filter((s) => wanted.has(s));
  }

  authenticate(header: string): AuthGrant | undefined {
    const settings = this.getSettings();
    if (!settings.enabled) return undefined;
    const key = header.replace(/^Bearer\s+/i, "");
    const applyMoveLock = (scopes: Scope[]) =>
      new Set(scopes.filter((s) => s !== "move" || settings.allowMove));

    if (/^imb_[\w-]{43}$/.test(key)) {
      const device = this.db
        .prepare(
          "SELECT name, scope, prefix FROM devices WHERE enabled=1 AND access=? AND expires>? AND binding=?",
        )
        .get(digest(key), Date.now(), this.binding()) as
        | { name: string; scope: string; prefix: string }
        | undefined;
      if (!device) return undefined;
      const scopes = applyMoveLock(this.selected(String(device.scope)));
      if (!scopes.size) return undefined;
      return {
        permissions: scopes,
        prefix: joinPrefix(this.cfg.prefix, String(device.prefix || "")),
        clientName: String(device.name || "Bearer 令牌"),
      };
    }

    if (!/^Bearer\s+[\w-]{43}$/i.test(header)) return undefined;
    const row = this.db
      .prepare(
        "SELECT g.name, g.callback, g.prefix, COALESCE(gs.scope, 'read') AS scope FROM grants g LEFT JOIN grant_scopes gs USING(id) WHERE g.enabled=1 AND g.access=? AND g.until>? AND g.binding=?",
      )
      .get(digest(key), Date.now(), this.binding()) as
      | { name: string; callback: string; prefix: string; scope: string }
      | undefined;
    if (!row) return undefined;
    const scopes = applyMoveLock(this.selected(String(row.scope || "read")));
    if (!scopes.size) return undefined;
    const label = row.name || new URL(row.callback).hostname;
    return {
      permissions: scopes,
      prefix: joinPrefix(this.cfg.prefix, String(row.prefix || "")),
      clientName: label,
    };
  }

  permissions(header: string): Set<Scope> | undefined {
    return this.authenticate(header)?.permissions;
  }

  private callbackAllowed(rawUri: string): { uri: string; host: string; isLoopback: boolean } | undefined {
    try {
      const parsed = validateCallbackUri(rawUri);
      if (this.cfg.callbacks.length > 0 && !this.cfg.callbacks.includes(rawUri)) {
        return undefined;
      }
      return parsed;
    } catch {
      return undefined;
    }
  }

  private register(data: unknown) {
    if (!data || typeof data !== "object" || !("redirect_uris" in data))
      return error("invalid_client_metadata", 400, CORS_HEADERS);
    const rec = data as Record<string, unknown>;
    const uris = rec.redirect_uris;
    if (!Array.isArray(uris) || !uris.length || uris.length > 8)
      return error("invalid_redirect_uri", 400, CORS_HEADERS);
    for (const u of uris) {
      if (typeof u !== "string" || !this.callbackAllowed(u)) {
        return error("invalid_redirect_uri", 400, CORS_HEADERS);
      }
    }

    const methodRaw = rec.token_endpoint_auth_method;
    const authMethod =
      methodRaw === undefined ? "none" : typeof methodRaw === "string" ? methodRaw : "";
    if (!["none", "client_secret_post", "client_secret_basic"].includes(authMethod)) {
      return error("invalid_client_metadata", 400, CORS_HEADERS);
    }
    if (this.registrations.length >= 60) return error("slow_down", 429, CORS_HEADERS);
    this.registrations.push(Date.now());

    const id = nonce();
    const clientName =
      typeof rec.client_name === "string" ? rec.client_name.trim().slice(0, 80) : "";
    const issuedSecret = authMethod === "none" ? "" : nonce();

    this.db
      .prepare("INSERT INTO clients (id, callbacks, expires, name, secret) VALUES (?,?,?,?,?)")
      .run(
        id,
        JSON.stringify(uris),
        Date.now() + GRANT_LIFETIME_MS,
        clientName,
        issuedSecret ? digest(issuedSecret) : "",
      );

    return json(
      {
        client_id: id,
        ...(issuedSecret
          ? { client_secret: issuedSecret, client_secret_expires_at: 0 }
          : {}),
        ...(clientName ? { client_name: clientName } : {}),
        redirect_uris: uris,
        token_endpoint_auth_method: authMethod,
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        scope: [...this.cfg.permissions].join(" "),
      },
      201,
      CORS_HEADERS,
    );
  }

  private authorizeGet(p: URLSearchParams, actionPath: string, loggedIn: boolean) {
    const client = p.get("client_id") || "";
    const callback = p.get("redirect_uri") || "";
    const challenge = p.get("code_challenge") || "";
    const cbInfo = this.callbackAllowed(callback);
    const row = this.db
      .prepare("SELECT callbacks, name FROM clients WHERE id=? AND expires>?")
      .get(client, Date.now()) as { callbacks: string; name: string } | undefined;

    if (!row || !cbInfo || !JSON.parse(String(row.callbacks)).includes(callback))
      return error("invalid_client");
    if (
      p.get("response_type") !== "code" ||
      p.get("code_challenge_method") !== "S256" ||
      !/^[\w-]{43,128}$/.test(challenge)
    )
      return error();
    if (this.tickets.size >= 256) return error("slow_down", 429);

    const requestedScopes = p.get("scope")
      ? this.selected(p.get("scope")!)
      : [...this.cfg.permissions];
    const runtime = this.getSettings();
    const defaultScopes = runtime.defaultScopes.filter((s) => requestedScopes.includes(s));
    if (!defaultScopes.includes("read")) defaultScopes.unshift("read");

    const ticket = nonce();
    const displayName = row.name ? `${row.name} · ${cbInfo.host}` : cbInfo.host;
    this.tickets.set(ticket, {
      scopes: requestedScopes,
      subPrefix: runtime.defaultPrefix,
      client,
      clientName: displayName.slice(0, 120),
      callback,
      challenge,
      state: p.get("state") || "",
      expires: Date.now() + 300000,
    });

    return consentResponse({
      action: actionPath,
      ticket,
      clientName: row.name || cbInfo.host,
      callback,
      redirectHost: cbInfo.host,
      isLoopback: cbInfo.isLoopback,
      serverPrefix: this.cfg.prefix,
      availableScopes: requestedScopes,
      defaultScopes,
      defaultPrefix: runtime.defaultPrefix,
      loggedIn,
    });
  }

  private verifyClientAuth(clientId: string, p: URLSearchParams, req: Request): boolean {
    const row = this.db
      .prepare("SELECT secret FROM clients WHERE id=? AND expires>?")
      .get(clientId, Date.now()) as { secret: string } | undefined;
    if (!row) return false;
    if (!row.secret) return true; // Public PKCE client
    const basic = parseBasicClient(req.headers.get("authorization"));
    if (basic && basic.id !== clientId) return false;
    const secret = basic?.secret ?? p.get("client_secret") ?? "";
    if (!secret) return false;
    return timingSafeEqual(Buffer.from(row.secret), Buffer.from(digest(secret)));
  }

  private token(p: URLSearchParams, req: Request) {
    const basic = parseBasicClient(req.headers.get("authorization"));
    const client = p.get("client_id") || basic?.id || "";
    if (!client || !this.verifyClientAuth(client, p, req)) {
      return error("invalid_client", 401, CORS_HEADERS);
    }

    const now = Date.now();
    const access = nonce();
    const refresh = nonce();
    let expires = now + GRANT_LIFETIME_MS;
    let scope = "read";

    const matches = (allowed: Scope[]) => {
      const requested = p.get("scope")?.split(/\s+/).filter(Boolean);
      return (
        !requested ||
        (requested.length === allowed.length && allowed.every((s) => requested.includes(s)))
      );
    };

    const grant = p.get("grant_type");
    if (grant === "authorization_code") {
      const key = digest(p.get("code") || "");
      const rec = this.codes.get(key);
      const verifier = p.get("code_verifier") || "";
      if (
        !rec ||
        rec.expires <= now ||
        client !== rec.client ||
        rec.callback !== p.get("redirect_uri") ||
        !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier) ||
        digest(verifier) !== rec.challenge
      )
        return error("invalid_grant", 400, CORS_HEADERS);
      if (!matches(rec.scopes)) return error("invalid_scope", 400, CORS_HEADERS);
      scope = rec.scopes.join(" ");
      this.codes.delete(key);
      const id = nonce();
      this.db
        .prepare(
          "INSERT INTO grants (id,client,callback,access,refresh,until,expires,binding,name,enabled,created,prefix) VALUES(?,?,?,?,?,?,?,?,?,1,?,?)",
        )
        .run(
          id,
          client,
          rec.callback,
          digest(access),
          digest(refresh),
          now + 3600000,
          expires,
          this.binding(),
          rec.clientName,
          now,
          rec.subPrefix,
        );
      this.db.prepare("INSERT INTO grant_scopes VALUES (?,?)").run(id, scope);
      this.db.prepare("UPDATE clients SET expires=? WHERE id=?").run(expires, client);
      this.recordCall("管理台", "oauth.authorize", true);
    } else if (grant === "refresh_token") {
      const old = this.db
        .prepare(
          "SELECT g.enabled, COALESCE(gs.scope,'read') AS scope FROM grants g LEFT JOIN grant_scopes gs USING(id) WHERE g.client=? AND g.refresh=? AND g.expires>? AND g.binding=?",
        )
        .get(client, digest(p.get("refresh_token") || ""), now, this.binding()) as
        | { enabled: number; scope: string }
        | undefined;
      if (!old || !old.enabled) return error("invalid_grant", 400, CORS_HEADERS);
      const granted = this.selected(String(old.scope || "read"));
      if (!matches(granted)) return error("invalid_scope", 400, CORS_HEADERS);
      scope = granted.join(" ");
      const row = this.db
        .prepare(
          `UPDATE grants SET access=?,refresh=?,until=min(expires,?)
           WHERE client=? AND enabled=1 AND refresh=? AND expires>? AND binding=? RETURNING expires`,
        )
        .get(
          digest(access),
          digest(refresh),
          now + 3600000,
          client,
          digest(p.get("refresh_token") || ""),
          now,
          this.binding(),
        ) as { expires: number } | undefined;
      if (!row) return error("invalid_grant", 400, CORS_HEADERS);
      expires = Number(row.expires);
    } else return error("unsupported_grant_type", 400, CORS_HEADERS);

    return json(
      {
        access_token: access,
        refresh_token: refresh,
        token_type: "Bearer",
        scope,
        expires_in: Math.min(3600, Math.floor((expires - now) / 1000)),
      },
      200,
      CORS_HEADERS,
    );
  }

  private revokeToken(p: URLSearchParams, req: Request) {
    const basic = parseBasicClient(req.headers.get("authorization"));
    const client = p.get("client_id") || basic?.id || "";
    if (!client || !this.verifyClientAuth(client, p, req)) {
      return error("invalid_client", 401, CORS_HEADERS);
    }
    const raw = p.get("token") || "";
    if (raw) {
      const d = digest(raw);
      this.db
        .prepare("DELETE FROM grants WHERE client=? AND (refresh=? OR access=?)")
        .run(client, d, d);
    }
    return new Response(null, { status: 200, headers: { ...NO_STORE, ...CORS_HEADERS } });
  }

  private clean() {
    const now = Date.now();
    for (const map of [this.tickets, this.codes])
      for (const [k, v] of map) if (v.expires <= now) map.delete(k);
    for (const [k, v] of this.admins) if (v <= now) this.admins.delete(k);
    this.failures = this.failures.filter((x) => now - x < 60000);
    this.registrations = this.registrations.filter((x) => now - x < 60000);
  }

  private csrfFor(adminDigest: string): string {
    return createHmac("sha256", this.csrfSecret).update(adminDigest).digest("base64url");
  }

  private checkPassword(candidate: string): boolean {
    if (!candidate) return false;
    return timingSafeEqual(hash(this.cfg.adminPassword), hash(candidate));
  }

  private buildStatePayload(adminDigest: string) {
    const now = Date.now();
    const bind = this.binding();
    const grants = this.db
      .prepare(
        "SELECT g.id, g.name, g.callback, g.enabled, g.created, g.expires, g.prefix, COALESCE(gs.scope,'read') AS scope FROM grants g LEFT JOIN grant_scopes gs USING(id) WHERE g.expires>? AND g.binding=? ORDER BY g.created DESC, g.expires DESC",
      )
      .all(now, bind) as Array<{
      id: string;
      name: string;
      callback: string;
      enabled: number;
      created: number;
      expires: number;
      prefix: string;
      scope: string;
    }>;

    const devices = this.db
      .prepare(
        "SELECT id, name, enabled, scope, created, expires, prefix FROM devices WHERE expires>? AND binding=? ORDER BY created DESC, expires DESC",
      )
      .all(now, bind) as Array<{
      id: string;
      name: string;
      enabled: number;
      scope: string;
      created: number;
      expires: number;
      prefix: string;
    }>;

    const clients = [
      ...devices.map((d) => ({
        id: d.id,
        kind: "token" as const,
        name: d.name,
        enabled: Boolean(d.enabled),
        permissions: this.selected(d.scope),
        subPrefix: d.prefix || "",
        effectivePrefix: joinPrefix(this.cfg.prefix, d.prefix || ""),
        created: d.created || d.expires - DEVICE_LIFETIME_MS,
        expires: d.expires,
        callbackHost: "",
      })),
      ...grants.map((g) => {
        const host = new URL(g.callback).host;
        return {
          id: g.id,
          kind: "oauth" as const,
          name: g.name || host,
          enabled: Boolean(g.enabled),
          permissions: this.selected(g.scope),
          subPrefix: g.prefix || "",
          effectivePrefix: joinPrefix(this.cfg.prefix, g.prefix || ""),
          created: g.created || g.expires - GRANT_LIFETIME_MS,
          expires: g.expires,
          callbackHost: host,
        };
      }),
    ].sort((a, b) => b.created - a.created);

    const logs = this.db
      .prepare("SELECT created, client, tool, ok FROM logs ORDER BY id DESC LIMIT 200")
      .all() as Array<{ created: number; client: string; tool: string; ok: number }>;

    const dayStart = new Date();
    dayStart.setUTCHours(0, 0, 0, 0);
    const callsTodayRow = this.db
      .prepare("SELECT COUNT(*) AS cnt FROM logs WHERE created >= ?")
      .get(dayStart.getTime()) as { cnt: number };

    return {
      endpoint: this.resource,
      origin: this.cfg.origin,
      upstreamHost: new URL(this.cfg.origin).host,
      serverPrefix: this.cfg.prefix,
      serverScopes: ALL_SCOPES.filter((s) => this.cfg.permissions.has(s)),
      channel: this.cfg.channel || "",
      hasStaticKey: Boolean(this.cfg.key),
      settings: this.getSettings(),
      stats: { callsToday: Number(callsTodayRow?.cnt || 0) },
      clients,
      logs: logs.map((l) => ({
        created: l.created,
        client: l.client,
        tool: l.tool,
        ok: Boolean(l.ok),
      })),
      csrf: this.csrfFor(adminDigest),
    };
  }

  private async handleAdminJsonApi(
    subPath: string,
    req: Request,
    adminDigest: string,
  ): Promise<Response> {
    const loggedIn = this.admins.has(adminDigest);
    if (req.method === "GET" && subPath === "state") {
      if (!loggedIn) return json({ error: "unauthorized", message: "请先登录" }, 401);
      return json(this.buildStatePayload(adminDigest));
    }
    if (req.method !== "POST") return error("method_not_allowed", 405);
    if (req.headers.get("origin") !== this.issuer) return error("access_denied", 403);
    const ct = req.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    if (ct !== "application/json") return error("unsupported_media_type", 415);

    let body: Record<string, unknown> = {};
    try {
      const raw = await readBody(req);
      body = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    } catch {
      return error("invalid_json", 400);
    }

    if (subPath === "login") {
      if (this.failures.length >= 10)
        return json({ error: "slow_down", message: "登录尝试过多，请稍后再试" }, 429);
      if (!this.checkPassword(String(body.password || ""))) {
        this.failures.push(Date.now());
        this.recordCall("管理台", "admin.login", false);
        return json({ error: "access_denied", message: "管理员密码错误" }, 401);
      }
      const key = nonce();
      this.admins.delete(adminDigest);
      this.admins.set(digest(key), Date.now() + SESSION_TTL_MS);
      this.recordCall("管理台", "admin.login", true);
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          ...NO_STORE,
          "Set-Cookie": `${COOKIE_NAME}=${key}; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_TTL_SEC}`,
        },
      });
    }

    if (!loggedIn) return json({ error: "unauthorized", message: "会话已过期，请重新登录" }, 401);

    if (subPath === "logout") {
      this.admins.delete(adminDigest);
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          ...NO_STORE,
          "Set-Cookie": `${COOKIE_NAME}=; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`,
        },
      });
    }

    const presentedCsrf = req.headers.get("x-csrf-token") || "";
    const expectedCsrf = this.csrfFor(adminDigest);
    if (
      presentedCsrf.length !== expectedCsrf.length ||
      !timingSafeEqual(Buffer.from(presentedCsrf), Buffer.from(expectedCsrf))
    ) {
      return json({ error: "csrf_failed", message: "安全令牌已失效，请刷新页面" }, 403);
    }

    const bind = this.binding();
    const now = Date.now();

    try {
      if (subPath === "test") {
        const start = performance.now();
        try {
          await new ImgBed(this.cfg, this.request).list({
            dir: "",
            search: "",
            tags: [],
            recursive: false,
            start: 0,
            count: 1,
          });
          const durationMs = Math.max(1, Math.round(performance.now() - start));
          this.recordCall("管理台", "admin.probe", true);
          return json({
            ok: true,
            durationMs,
            endpoint: this.resource,
            upstreamHost: new URL(this.cfg.origin).host,
            rootPrefix: this.cfg.prefix || "/",
            enabledScopes: [...this.cfg.permissions],
          });
        } catch {
          const durationMs = Math.max(1, Math.round(performance.now() - start));
          this.recordCall("管理台", "admin.probe", false);
          return json({
            ok: false,
            durationMs,
            message: "图床连接失败，请检查 IMGBED_URL 与读取权限",
          });
        }
      }

      if (subPath === "clients") {
        const name = String(body.name || "").trim();
        if (!name || name.length > 48 || /[\x00-\x1f]/.test(name)) {
          throw new InputError("请输入 1–48 位有效的客户端名称");
        }
        const permsRaw = Array.isArray(body.permissions) ? body.permissions.map(String) : ["read"];
        const scopes = this.selected(permsRaw.join(" "));
        if (!scopes.includes("read")) scopes.unshift("read");
        const subPrefix = pathOf(
          String(body.subPrefix || "")
            .trim()
            .replace(/^\/+|\/+$/g, ""),
          true,
        );
        const token = "imb_" + nonce();
        const id = nonce();
        const expires = now + DEVICE_LIFETIME_MS;
        this.db.prepare("DELETE FROM devices WHERE expires<=?").run(now);
        this.db
          .prepare(
            "INSERT INTO devices (id,name,access,enabled,scope,expires,binding,created,prefix) VALUES (?,?,?,1,?,?,?,?,?)",
          )
          .run(id, name, digest(token), scopes.join(" "), expires, bind, now, subPrefix);
        this.recordCall("管理台", "client.create", true);
        return json({ ok: true, id, token });
      }

      if (subPath === "clients/update") {
        const id = String(body.id || "");
        const kind = body.kind === "oauth" ? "oauth" : "token";
        const name = String(body.name || "").trim();
        if (!name || name.length > 80 || /[\x00-\x1f]/.test(name)) {
          throw new InputError("请输入有效的客户端名称");
        }
        const permsRaw = Array.isArray(body.permissions) ? body.permissions.map(String) : ["read"];
        if (permsRaw.some((p) => !this.cfg.permissions.has(p as Scope))) {
          throw new InputError("所选权限超出服务端开放范围");
        }
        const scopes = this.selected(permsRaw.join(" "));
        if (!scopes.includes("read")) scopes.unshift("read");
        const subPrefix = pathOf(
          String(body.subPrefix || "")
            .trim()
            .replace(/^\/+|\/+$/g, ""),
          true,
        );
        const enabled = body.enabled !== false ? 1 : 0;

        if (kind === "oauth") {
          const updated = this.db
            .prepare(
              "UPDATE grants SET name=?, enabled=?, prefix=? WHERE id=? AND binding=? AND expires>?",
            )
            .run(name, enabled, subPrefix, id, bind, now);
          if (!updated.changes) throw new InputError("该 OAuth 授权不存在或已过期");
          this.db
            .prepare("INSERT OR REPLACE INTO grant_scopes (id, scope) VALUES (?, ?)")
            .run(id, scopes.join(" "));
        } else {
          const updated = this.db
            .prepare(
              "UPDATE devices SET name=?, enabled=?, scope=?, prefix=? WHERE id=? AND binding=? AND expires>?",
            )
            .run(name, enabled, scopes.join(" "), subPrefix, id, bind, now);
          if (!updated.changes) throw new InputError("该客户端令牌不存在或已过期");
        }
        this.recordCall("管理台", "client.update", true);
        return json({ ok: true });
      }

      if (subPath === "clients/rotate") {
        const id = String(body.id || "");
        const token = "imb_" + nonce();
        const expires = now + DEVICE_LIFETIME_MS;
        const row = this.db
          .prepare(
            "UPDATE devices SET access=?, expires=? WHERE id=? AND binding=? AND expires>? RETURNING name",
          )
          .get(digest(token), expires, id, bind, now) as { name: string } | undefined;
        if (!row) throw new InputError("该客户端令牌不存在或已过期");
        this.recordCall("管理台", "client.rotate", true);
        return json({ ok: true, id, name: row.name, token });
      }

      if (subPath === "revoke") {
        const id = String(body.id || "");
        const kind = body.kind === "oauth" ? "oauth" : "token";
        const stmt =
          kind === "oauth"
            ? "DELETE FROM grants WHERE id=? AND binding=? AND expires>?"
            : "DELETE FROM devices WHERE id=? AND binding=? AND expires>?";
        const res = this.db.prepare(stmt).run(id, bind, now);
        if (!res.changes) throw new InputError("该授权记录不存在或已失效");
        this.recordCall("管理台", "client.revoke", true);
        return json({ ok: true });
      }

      if (subPath === "settings") {
        const saved = this.saveSettings({
          enabled: body.enabled !== undefined ? Boolean(body.enabled) : undefined,
          allowMove: body.allowMove !== undefined ? Boolean(body.allowMove) : undefined,
          defaultScopes: Array.isArray(body.defaultScopes)
            ? (body.defaultScopes.map(String) as Scope[])
            : undefined,
          defaultPrefix: body.defaultPrefix !== undefined ? String(body.defaultPrefix) : undefined,
        });
        this.recordCall("管理台", "settings.update", true);
        return json({ ok: true, settings: saved });
      }
    } catch (err) {
      if (err instanceof InputError) {
        return json({ error: "bad_request", message: err.message }, 400);
      }
      throw err;
    }

    return error("not_found", 404);
  }

  private handleFormPost(
    path: string,
    p: URLSearchParams,
    adminDigest: string,
    req: Request,
  ): Response {
    if (path === "/token" || path === "/oauth/token") return this.token(p, req);
    if (path === "/revoke" || path === "/oauth/revoke") return this.revokeToken(p, req);
    if (path === "/admin/logout") {
      this.admins.delete(adminDigest);
      return redirect("/admin", "");
    }

    if (path === "/admin") {
      if (this.failures.length >= 10) return error("slow_down", 429);
      if (!this.checkPassword(p.get("password") || "")) {
        this.failures.push(Date.now());
        return error("access_denied", 403);
      }
      const key = nonce();
      this.admins.delete(adminDigest);
      this.admins.set(digest(key), Date.now() + SESSION_TTL_MS);
      const screen = p.get("screen") || "/admin";
      return redirect(CONSOLE_PATHS.has(screen) ? screen : "/admin", key);
    }

    if (path === "/authorize" || path === "/oauth/authorize") {
      const t = p.get("ticket") || "";
      const rec = this.tickets.get(t);
      if (!rec || rec.expires <= Date.now()) return error();

      if (p.get("decision") === "deny") {
        this.tickets.delete(t);
        const dest = new URL(rec.callback);
        dest.searchParams.set("error", "access_denied");
        dest.searchParams.set("iss", this.issuer);
        if (rec.state) dest.searchParams.set("state", rec.state);
        return redirect(dest.href);
      }

      const loggedIn = this.admins.has(adminDigest);
      let newSessionKey: string | undefined;
      if (!loggedIn) {
        if (this.failures.length >= 10) return error("slow_down", 429);
        if (!this.checkPassword(p.get("password") || "")) {
          this.failures.push(Date.now());
          return error("access_denied", 403);
        }
        newSessionKey = nonce();
        this.admins.set(digest(newSessionKey), Date.now() + SESSION_TTL_MS);
      }

      let subPrefix = "";
      try {
        subPrefix = pathOf(
          String(p.get("sub_prefix") || "")
            .trim()
            .replace(/^\/+|\/+$/g, ""),
          true,
        );
      } catch {
        return error("invalid_request", 400);
      }

      this.tickets.delete(t);
      const code = nonce();
      const dest = new URL(rec.callback);
      const scopes = rec.scopes.filter((s) => s === "read" || p.get(s) === "on");
      this.codes.set(digest(code), {
        ...rec,
        scopes,
        subPrefix,
        expires: Date.now() + 60000,
      });
      dest.searchParams.set("code", code);
      dest.searchParams.set("iss", this.issuer);
      if (rec.state) dest.searchParams.set("state", rec.state);
      return redirect(dest.href, newSessionKey);
    }

    return error("not_found", 404);
  }

  async route(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const path = url.pathname;
    const root = this.issuer;
    const adminDigest = digest(
      req.headers.get("cookie")?.match(/(?:^|;\s*)__Host-imgadmin=([\w-]{43})(?:;|$)/)?.[1] || "",
    );
    this.clean();

    if (req.method === "OPTIONS") {
      if (
        path.startsWith("/.well-known/") ||
        ["/register", "/oauth/register", "/token", "/oauth/token", "/revoke", "/oauth/revoke"].includes(path)
      ) {
        return new Response(null, { status: 204, headers: CORS_HEADERS });
      }
    }

    if (path.startsWith("/admin/api/")) {
      return this.handleAdminJsonApi(path.slice("/admin/api/".length), req, adminDigest);
    }

    if (req.method === "GET") {
      if (
        path === "/.well-known/oauth-protected-resource" ||
        path === "/.well-known/oauth-protected-resource/mcp"
      ) {
        return json(
          {
            resource: this.resource,
            authorization_servers: [root],
            scopes_supported: [...this.cfg.permissions],
            bearer_methods_supported: ["header"],
          },
          200,
          CORS_HEADERS,
        );
      }
      if (
        path === "/.well-known/oauth-authorization-server" ||
        path === "/.well-known/openid-configuration"
      ) {
        return json(
          {
            issuer: root,
            authorization_response_iss_parameter_supported: true,
            authorization_endpoint: root + "/authorize",
            registration_endpoint: root + "/register",
            token_endpoint: root + "/token",
            revocation_endpoint: root + "/revoke",
            token_endpoint_auth_methods_supported: [
              "none",
              "client_secret_post",
              "client_secret_basic",
            ],
            revocation_endpoint_auth_methods_supported: [
              "none",
              "client_secret_post",
              "client_secret_basic",
            ],
            scopes_supported: [...this.cfg.permissions],
            response_types_supported: ["code"],
            grant_types_supported: ["authorization_code", "refresh_token"],
            code_challenge_methods_supported: ["S256"],
          },
          200,
          CORS_HEADERS,
        );
      }
      if (path === "/") return redirect("/admin");
      if (path.startsWith("/admin/assets/")) {
        const asset = consoleAssetResponse(
          path.slice("/admin/assets/".length),
          url.searchParams.has("v"),
        );
        return asset ?? error("not_found", 404);
      }
      if (CONSOLE_PATHS.has(path)) {
        return consoleResponse();
      }
      if (path !== "/authorize" && path !== "/oauth/authorize") {
        return error("not_found", 404);
      }
    } else if (req.method !== "POST") {
      return error("method_not_allowed", 405);
    }

    const isPublicOAuthPost = [
      "/register",
      "/oauth/register",
      "/token",
      "/oauth/token",
      "/revoke",
      "/oauth/revoke",
    ].includes(path);
    if (req.method === "POST" && !isPublicOAuthPost && req.headers.get("origin") !== root) {
      return error("access_denied", 403);
    }

    const type = req.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    let p = url.searchParams;
    if (req.method === "POST") {
      let raw = "";
      try {
        raw = await readBody(req);
      } catch {
        return error("invalid_request", 413);
      }
      this.clean();
      if ((path === "/register" || path === "/oauth/register") && type === "application/json") {
        let data: unknown;
        try {
          data = JSON.parse(raw);
        } catch {
          return error("invalid_request", 400, CORS_HEADERS);
        }
        this.db.prepare("DELETE FROM clients WHERE expires<=?").run(Date.now());
        this.db.prepare("DELETE FROM grants WHERE expires<=?").run(Date.now());
        return this.register(data);
      }
      if (type !== "application/x-www-form-urlencoded")
        return error("invalid_request", 415, isPublicOAuthPost ? CORS_HEADERS : {});
      p = new URLSearchParams(raw);
    }
    if (new Set(p.keys()).size !== Array.from(p.keys()).length) return error();

    if (["/token", "/oauth/token", "/authorize", "/oauth/authorize"].includes(path)) {
      if (p.has("resource") && p.get("resource") !== this.resource)
        return error("invalid_target", 400, isPublicOAuthPost ? CORS_HEADERS : {});
      const requested = p.get("scope")?.split(/\s+/).filter(Boolean);
      if (
        requested &&
        (!requested.includes("read") ||
          requested.some((s) => !this.cfg.permissions.has(s as Scope)))
      ) {
        return error("invalid_scope", 400, isPublicOAuthPost ? CORS_HEADERS : {});
      }
    }

    return req.method === "GET"
      ? this.authorizeGet(p, path, this.admins.has(adminDigest))
      : this.handleFormPost(path, p, adminDigest, req);
  }
}
