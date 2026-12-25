import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { Scope, Settings } from "./config.js";
import { ImgBed } from "./client.js";
import {
  dashboard,
  deviceCreated,
  promptLogin,
  screens,
  type Grant,
  type Screen,
  type Notice,
} from "./console.js";

const nonce = () => randomBytes(32).toString("base64url");
const hash = (s: string) => createHash("sha256").update(s).digest();
const digest = (s: string) => hash(s).toString("base64url");
const secure = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: secure });
const error = (error = "invalid_request", status = 400) => json({ error }, status);
const cookie = "__Host-imgadmin";
const redirect = (location: string, value?: string) =>
  new Response(null, {
    status: 303,
    headers: {
      ...secure,
      Location: location,
      ...(value === undefined
        ? {}
        : {
            "Set-Cookie":
              cookie +
              "=" +
              value +
              "; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=" +
              (value ? 1800 : 0),
          }),
    },
  });
type RequestData = {
  client: string;
  callback: string;
  challenge: string;
  scopes: Scope[];
  state: string;
  expires: number;
};
const lifetime = 30 * 86400000;

async function read(req: Request) {
  const reader = req.body?.getReader();
  if (!reader) return "";
  const parts: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 16384) {
      await reader.cancel();
      throw new RangeError();
    }
    parts.push(value);
  }
  return Buffer.concat(parts).toString();
}

export class BrowserLogin {
  private db: DatabaseSync;
  private issuer: string;
  private resource: string;
  private tickets = new Map<string, RequestData>();
  private codes = new Map<string, RequestData>();
  private admins = new Map<string, number>();
  private notices = new Map<string, Notice>();
  private failures: number[] = [];
  private registrations: number[] = [];

  constructor(
    private cfg: Settings,
    private request: typeof fetch = fetch,
  ) {
    if (!cfg.publicUrl || !cfg.adminPassword) throw new Error("OAuth configuration missing");
    this.issuer = cfg.publicUrl;
    this.resource = this.issuer + "/mcp";
    const dir = cfg.dataDir || ".imgbed-mcp";
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    this.db = new DatabaseSync(join(dir, "login.sqlite"));
    this.db.exec(`
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS clients (id TEXT PRIMARY KEY, callbacks TEXT NOT NULL, expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS grants (id TEXT PRIMARY KEY, client TEXT NOT NULL, callback TEXT NOT NULL,
        access TEXT UNIQUE NOT NULL, refresh TEXT UNIQUE NOT NULL, until INTEGER NOT NULL, expires INTEGER NOT NULL, binding TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS devices (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, access TEXT UNIQUE NOT NULL, enabled INTEGER NOT NULL DEFAULT 1,
        scope TEXT NOT NULL, expires INTEGER NOT NULL, binding TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS grant_scopes (
        id TEXT PRIMARY KEY REFERENCES grants(id) ON DELETE CASCADE, scope TEXT NOT NULL
      );
    `);
  }
  close() {
    this.db.close();
  }

  // A change to the upstream, resource or root directory requires new consent.
  private binding() {
    return digest(
      JSON.stringify([this.cfg.origin, this.resource, this.cfg.prefix, this.cfg.callbacks]),
    );
  }
  // Grants created before write support have no scope record and remain read-only.
  private selected(scope: string) {
    const wanted = new Set(scope.split(" "));
    return [...this.cfg.permissions].filter((s) => wanted.has(s));
  }
  permissions(header: string): Set<Scope> | undefined {
    const key = header.replace(/^Bearer /i, "");
    if (/^imb_[\w-]{43}$/.test(key)) {
      const device = this.db
        .prepare(
          "SELECT scope FROM devices WHERE enabled=1 AND access=? AND expires>? AND binding=?",
        )
        .get(digest(key), Date.now(), this.binding());
      if (device) return new Set(this.selected(String(device.scope)));
      return;
    }
    if (!/^Bearer [\w-]{43}$/i.test(header)) return;
    const row = this.db
      .prepare(
        "SELECT scope FROM grants LEFT JOIN grant_scopes USING(id) WHERE access=? AND until>? AND binding=?",
      )
      .get(digest(header.slice(7)), Date.now(), this.binding());
    if (row) return new Set(this.selected(String(row.scope ?? "read")));
  }

  private register(data: unknown) {
    if (!data || typeof data !== "object" || !("redirect_uris" in data))
      return error("invalid_client_metadata");
    const uris = data.redirect_uris;
    if (
      !Array.isArray(uris) ||
      !uris.length ||
      uris.length > 8 ||
      !uris.every((u) => this.cfg.callbacks.includes(u))
    )
      return error("invalid_redirect_uri");
    if ("token_endpoint_auth_method" in data && data.token_endpoint_auth_method !== "none")
      return error("invalid_client_metadata");
    if (this.registrations.length >= 60) return error("slow_down", 429);
    this.registrations.push(Date.now());
    const id = nonce();
    this.db
      .prepare("INSERT INTO clients VALUES (?,?,?)")
      .run(id, JSON.stringify(uris), Date.now() + lifetime);
    return json(
      {
        client_id: id,
        redirect_uris: uris,
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        scope: [...this.cfg.permissions].join(" "),
      },
      201,
    );
  }
  private authorize(p: URLSearchParams) {
    const client = p.get("client_id") || "",
      callback = p.get("redirect_uri") || "",
      challenge = p.get("code_challenge") || "";
    const row = this.db
      .prepare("SELECT callbacks FROM clients WHERE id=? AND expires>?")
      .get(client, Date.now());
    if (
      !row ||
      !this.cfg.callbacks.includes(callback) ||
      !JSON.parse(String(row.callbacks)).includes(callback)
    )
      return error("invalid_client");
    if (
      p.get("response_type") !== "code" ||
      p.get("code_challenge_method") !== "S256" ||
      !/^[\w-]{43}$/.test(challenge)
    )
      return error();
    if (this.tickets.size >= 256) return error("slow_down", 429);
    const ticket = nonce();
    const scopes = p.get("scope") ? this.selected(p.get("scope")!) : [...this.cfg.permissions];
    this.tickets.set(ticket, {
      scopes,
      client,
      callback,
      challenge,
      state: p.get("state") || "",
      expires: Date.now() + 300000,
    });
    return promptLogin(this.cfg.prefix, { callback, ticket, scopes });
  }
  private token(p: URLSearchParams) {
    const client = p.get("client_id") || "",
      now = Date.now();
    const access = nonce(),
      refresh = nonce();
    let expires = now + lifetime;
    let scope = "read";
    const matches = (allowed: Scope[]) => {
      const requested = p.get("scope")?.split(" ");
      return (
        !requested ||
        (requested.length === allowed.length && allowed.every((s) => requested.includes(s)))
      );
    };
    const grant = p.get("grant_type");
    if (grant === "authorization_code") {
      const key = digest(p.get("code") || ""),
        rec = this.codes.get(key);
      const verifier = p.get("code_verifier") || "";
      if (
        !rec ||
        rec.expires <= now ||
        client !== rec.client ||
        rec.callback !== p.get("redirect_uri") ||
        !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier) ||
        digest(verifier) !== rec.challenge
      )
        return error("invalid_grant");
      if (!matches(rec.scopes)) return error("invalid_scope");
      scope = rec.scopes.join(" ");
      this.codes.delete(key);
      const id = nonce();
      this.db
        .prepare("INSERT INTO grants VALUES(?,?,?,?,?,?,?,?)")
        .run(
          id,
          client,
          rec.callback,
          digest(access),
          digest(refresh),
          now + 3600000,
          expires,
          this.binding(),
        );
      this.db.prepare("INSERT INTO grant_scopes VALUES (?,?)").run(id, scope);
      this.db.prepare("UPDATE clients SET expires=? WHERE id=?").run(expires, client);
    } else if (grant === "refresh_token") {
      const old = this.db
        .prepare(
          "SELECT scope FROM grants LEFT JOIN grant_scopes USING(id) WHERE client=? AND refresh=? AND expires>? AND binding=?",
        )
        .get(client, digest(p.get("refresh_token") || ""), now, this.binding());
      if (!old) return error("invalid_grant");
      const granted = this.selected(String(old.scope ?? "read"));
      if (!matches(granted)) return error("invalid_scope");
      scope = granted.join(" ");
      const row = this.db
        .prepare(
          `UPDATE grants SET access=?,refresh=?,until=min(expires,?)
        WHERE client=? AND refresh=? AND expires>? AND binding=? RETURNING expires`,
        )
        .get(
          digest(access),
          digest(refresh),
          now + 3600000,
          client,
          digest(p.get("refresh_token") || ""),
          now,
          this.binding(),
        );
      if (!row) return error("invalid_grant");
      expires = Number(row.expires);
    } else return error("unsupported_grant_type");
    return json({
      access_token: access,
      refresh_token: refresh,
      token_type: "Bearer",
      scope,
      expires_in: Math.min(3600, Math.floor((expires - now) / 1000)),
    });
  }

  private clean() {
    const now = Date.now();
    for (const map of [this.tickets, this.codes])
      for (const [k, v] of map) if (v.expires <= now) map.delete(k);
    for (const [k, v] of this.admins)
      if (v <= now) {
        this.admins.delete(k);
        this.notices.delete(k);
      }
    this.failures = this.failures.filter((x) => now - x < 60000);
    this.registrations = this.registrations.filter((x) => now - x < 60000);
  }
  private async form(path: string, p: URLSearchParams, admin: string) {
    if (path === "/token") return this.token(p);
    if (path === "/admin/logout") {
      this.admins.delete(admin);
      this.notices.delete(admin);
      return redirect("/admin", "");
    }
    if (path === "/admin/device" || path === "/admin/permissions") {
      if (!this.admins.has(admin)) return error("access_denied", 403);
      const name = p.get("name")?.trim();
      const scopes = [...this.cfg.permissions].filter((s) => s === "read" || p.get(s) === "on");
      const scope = scopes.join(" ");
      const id = p.get("id") || "";
      const args = [id, this.binding(), Date.now()] as const;
      const result = (changed: number | bigint) => {
        this.notices.set(admin, changed ? "updated" : "missing");
        return redirect("/admin/clients");
      };
      if (path === "/admin/permissions") {
        // OAuth grants can only be narrowed. Additional scopes require new consent.
        const grant = this.db
          .prepare(
            "SELECT COALESCE(scope,'read') AS scope FROM grants LEFT JOIN grant_scopes USING(id) WHERE id=? AND binding=? AND expires>?",
          )
          .get(...args);
        if (!grant) return result(0);
        const current = this.selected(String(grant.scope));
        if (scopes.some((s) => !current.includes(s))) return error("invalid_scope");
        return result(
          this.db.prepare("INSERT OR REPLACE INTO grant_scopes VALUES (?,?)").run(id, scope)
            .changes,
        );
      }
      const action = p.get("action") || "create";
      if (action === "toggle")
        return result(
          this.db
            .prepare("UPDATE devices SET enabled=1-enabled WHERE id=? AND binding=? AND expires>?")
            .run(...args).changes,
        );
      const token = "imb_" + nonce();
      const expires = Date.now() + 180 * 86400000;
      if (action === "rotate") {
        const row = this.db
          .prepare(
            "UPDATE devices SET access=?,expires=? WHERE id=? AND binding=? AND expires>? RETURNING name",
          )
          .get(digest(token), expires, ...args);
        return row ? deviceCreated(String(row.name), token, this.resource) : result(0);
      }
      if (!name || name.length > 48 || /[\x00-\x1f]/.test(name)) return error();
      if (action === "edit")
        return result(
          this.db
            .prepare("UPDATE devices SET name=?,scope=? WHERE id=? AND binding=? AND expires>?")
            .run(name, scope, ...args).changes,
        );
      if (action !== "create") return error();
      this.db.prepare("DELETE FROM devices WHERE expires<=?").run(Date.now());
      this.db
        .prepare("INSERT INTO devices (id,name,access,scope,expires,binding) VALUES (?,?,?,?,?,?)")
        .run(nonce(), name, digest(token), scope, expires, this.binding());
      return deviceCreated(name, token, this.resource);
    }
    if (path === "/admin/revoke" || path === "/admin/check") {
      if (!this.admins.has(admin)) return error("access_denied", 403);
      if (path === "/admin/revoke") {
        const result = this.db
          .prepare(
            p.get("kind") === "device"
              ? "DELETE FROM devices WHERE id=? AND binding=? AND expires>?"
              : "DELETE FROM grants WHERE id=? AND binding=? AND expires>?",
          )
          .run(p.get("id") || "", this.binding(), Date.now());
        this.notices.set(admin, result.changes ? "revoked" : "missing");
        return redirect("/admin/clients");
      }
      try {
        await new ImgBed(this.cfg, this.request).list({
          dir: "",
          search: "",
          tags: [],
          recursive: false,
          start: 0,
          count: 1,
        });
        this.notices.set(admin, "success");
      } catch {
        this.notices.set(admin, "failed");
      }
      return redirect("/admin");
    }
    if (path !== "/authorize" && path !== "/admin") return error("not_found", 404);
    if (this.failures.length >= 10) return error("slow_down", 429);
    if (!timingSafeEqual(hash(this.cfg.adminPassword), hash(p.get("password") || ""))) {
      this.failures.push(Date.now());
      return error("access_denied", 403);
    }
    if (path === "/admin") {
      const key = nonce();
      this.admins.delete(admin);
      this.notices.delete(admin);
      this.admins.set(digest(key), Date.now() + 1800000);
      const screen = p.get("screen") || "/admin";
      return redirect(Object.hasOwn(screens, screen) ? screen : "/admin", key);
    }
    const t = p.get("ticket") || "",
      rec = this.tickets.get(t);
    if (!rec || rec.expires <= Date.now()) return error();
    this.tickets.delete(t);
    const code = nonce(),
      dest = new URL(rec.callback);
    const scopes = rec.scopes.filter((s) => s === "read" || p.get(s) === "on");
    this.codes.set(digest(code), { ...rec, scopes, expires: Date.now() + 60000 });
    dest.searchParams.set("code", code);
    dest.searchParams.set("iss", this.issuer);
    if (rec.state) dest.searchParams.set("state", rec.state);
    return redirect(dest.href);
  }
  async route(req: Request): Promise<Response> {
    const { pathname: path, searchParams } = new URL(req.url);
    const root = this.issuer;
    const admin = digest(
      req.headers.get("cookie")?.match(/(?:^|;\s*)__Host-imgadmin=([\w-]{43})(?:;|$)/)?.[1] || "",
    );
    this.clean();
    if (req.method === "GET") {
      if (
        path === "/.well-known/oauth-protected-resource" ||
        path === "/.well-known/oauth-protected-resource/mcp"
      )
        return json({
          resource: this.resource,
          authorization_servers: [root],
          scopes_supported: [...this.cfg.permissions],
          bearer_methods_supported: ["header"],
        });
      if (path === "/.well-known/oauth-authorization-server")
        return json({
          issuer: root,
          authorization_response_iss_parameter_supported: true,
          authorization_endpoint: root + "/authorize",
          registration_endpoint: root + "/register",
          token_endpoint: root + "/token",
          token_endpoint_auth_methods_supported: ["none"],
          scopes_supported: [...this.cfg.permissions],
          response_types_supported: ["code"],
          grant_types_supported: ["authorization_code", "refresh_token"],
          code_challenge_methods_supported: ["S256"],
        });
      if (path === "/") return redirect("/admin");
      if (Object.hasOwn(screens, path)) {
        if (!this.admins.has(admin)) return promptLogin(this.cfg.prefix, undefined, path as Screen);
        const notice = this.notices.get(admin);
        this.notices.delete(admin);
        const grants = this.db
          .prepare(
            "SELECT id,callback,expires,COALESCE(scope,'read') AS scope FROM grants LEFT JOIN grant_scopes USING(id) WHERE expires>? AND binding=? ORDER BY expires DESC",
          )
          .all(Date.now(), this.binding()) as unknown as Grant[];
        const devices = this.db
          .prepare(
            "SELECT id,name,expires,scope,enabled FROM devices WHERE expires>? AND binding=? ORDER BY expires DESC",
          )
          .all(Date.now(), this.binding()) as unknown as Grant[];
        return dashboard(
          this.resource,
          this.cfg.prefix,
          [...grants, ...devices],
          path as Screen,
          notice,
          this.cfg.origin,
          this.cfg.permissions,
        );
      }
      if (path !== "/authorize") return error("not_found", 404);
    } else if (req.method !== "POST") return error("method_not_allowed", 405);

    if (
      req.method === "POST" &&
      !["/register", "/token"].includes(path) &&
      req.headers.get("origin") !== root
    )
      return error("access_denied", 403);
    const type = req.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    let p = searchParams;
    if (req.method === "POST") {
      let raw = "";
      try {
        raw = await read(req);
      } catch {
        return error("invalid_request", 413);
      }
      this.clean();
      if (path === "/register" && type === "application/json") {
        let data: unknown;
        try {
          data = JSON.parse(raw);
        } catch {
          return error();
        }
        this.db.prepare("DELETE FROM clients WHERE expires<=?").run(Date.now());
        this.db.prepare("DELETE FROM grants WHERE expires<=?").run(Date.now());
        return this.register(data);
      }
      if (type !== "application/x-www-form-urlencoded") return error("invalid_request", 415);
      p = new URLSearchParams(raw);
    }
    if (new Set(p.keys()).size !== Array.from(p.keys()).length) return error();
    if (path === "/token" || path === "/authorize") {
      if (p.has("resource") && p.get("resource") !== this.resource) return error("invalid_target");
      const requested = p.get("scope")?.split(" ");
      if (
        requested &&
        (!requested.includes("read") ||
          requested.some((s) => !this.cfg.permissions.has(s as Scope)))
      )
        return error("invalid_scope");
    }
    return req.method === "GET" ? this.authorize(p) : this.form(path, p, admin);
  }
}
