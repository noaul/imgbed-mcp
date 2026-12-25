import { z } from "zod";
import { isAbsolute } from "node:path";
import { Buffer } from "node:buffer";

export const ALL_SCOPES = ["read", "upload", "tags", "move"] as const;
export type Scope = (typeof ALL_SCOPES)[number];

const scopeEnum = z.enum(ALL_SCOPES);
const channel = z.enum(["telegram", "cfr2", "s3", "discord", "huggingface", "webdav"]);
export type Channel = z.infer<typeof channel>;
export const MAX_IMAGE = 8 * 1024 * 1024;

export class InputError extends Error {}

export function pathOf(value: string, directory = false) {
  if (directory && value === "") return "";
  if (
    value.startsWith("manage@") ||
    Buffer.byteLength(value) > 512 ||
    value
      .split("/")
      .some(
        (p) =>
          !p ||
          p === "." ||
          p.includes("..") ||
          /[%\\,?#\u0000-\u001f\u007f]/u.test(p) ||
          (directory && !/^[\p{L}\p{N}._-]+$/u.test(p)),
      )
  ) {
    throw new InputError("路径不合法。目录只支持文字、数字、点、下划线和短横线，使用 / 分隔。");
  }
  return value;
}

export function joinPrefix(rootPrefix: string, subPrefix: string): string {
  const cleanRoot = pathOf(rootPrefix.trim(), true);
  const cleanSub = pathOf(subPrefix.trim().replace(/^\/+|\/+$/g, ""), true);
  if (!cleanRoot) return cleanSub;
  if (!cleanSub) return cleanRoot;
  return pathOf(`${cleanRoot}/${cleanSub}`, true);
}

export function validateCallbackUri(raw: string): {
  uri: string;
  host: string;
  isLoopback: boolean;
} {
  if (!raw || raw.length > 2048 || raw.includes("*") || raw.includes("#") || !URL.canParse(raw)) {
    throw new InputError("请配置准确的 HTTPS 或本机回环回调地址。");
  }
  const url = new URL(raw);
  const isLoopback =
    url.protocol === "http:" &&
    (url.hostname === "127.0.0.1" || url.hostname === "localhost" || url.hostname === "[::1]");
  if ((url.protocol !== "https:" && !isLoopback) || url.username || url.password || url.hash) {
    throw new InputError("请配置准确的 HTTPS 或本机回环回调地址。");
  }
  return { uri: url.toString(), host: url.host, isLoopback };
}

function parsePublicOrigin(raw?: string): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) return undefined;
  if (!URL.canParse(trimmed)) {
    throw new InputError("MCP_PUBLIC_URL 必须是合法的 HTTP 或 HTTPS 根地址。");
  }
  const parsed = new URL(trimmed);
  if (
    (parsed.protocol !== "https:" && parsed.protocol !== "http:") ||
    parsed.pathname !== "/" ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash
  ) {
    throw new InputError("MCP_PUBLIC_URL 必须是合法的 HTTP 或 HTTPS 根地址。");
  }
  return parsed.origin;
}

export function config(env: Record<string, string | undefined>) {
  if (!env.IMGBED_URL || !URL.canParse(env.IMGBED_URL)) throw new InputError("请配置 IMGBED_URL。");
  const base = new URL(env.IMGBED_URL);
  if (
    base.protocol !== "https:" ||
    base.pathname !== "/" ||
    base.username ||
    base.password ||
    base.search ||
    base.hash
  ) {
    throw new InputError("IMGBED_URL 必须是图床 HTTPS 根地址。");
  }
  const publicRead = env.IMGBED_PUBLIC_READ === "1";
  const token = env.IMGBED_TOKEN?.trim() || "";
  if (publicRead && token) throw new InputError("公开模式不能同时配置 IMGBED_TOKEN。");
  if (!publicRead && !/^[!-~]+$/.test(token)) throw new InputError("请设置图床 IMGBED_TOKEN。");
  const mode = z.enum(["stdio", "http"]).parse(env.MCP_TRANSPORT || "stdio");

  const key = env.MCP_API_KEY || "";
  const adminPassword = env.MCP_ADMIN_PASSWORD || "";
  if (mode === "http") {
    if (key && (!/^[!-~]{32,256}$/.test(key) || key === token)) {
      throw new InputError("HTTP 需要单独配置至少 32 位的 MCP_API_KEY。");
    }
    if (
      adminPassword &&
      (adminPassword.length < 10 ||
        adminPassword.length > 256 ||
        /[\u0000-\u001f\u007f]/.test(adminPassword) ||
        adminPassword.trim().length < 10 ||
        adminPassword === key ||
        adminPassword === token)
    ) {
      throw new InputError("MCP_ADMIN_PASSWORD 至少需要 10 位有效字符，且不能与其他凭据相同。");
    }
    if (!key && !adminPassword) {
      throw new InputError("HTTP 需要独立的 MCP_API_KEY 或网页授权密码。");
    }
  }

  const publicUrl = parsePublicOrigin(env.MCP_PUBLIC_URL);
  const permissions = new Set(
    z.array(scopeEnum).parse((env.IMGBED_SCOPES || "read").split(",").map((x) => x.trim())),
  );
  const rawCallbacks = env.MCP_REDIRECT_URIS?.trim() || "";
  const callbacks = rawCallbacks
    ? rawCallbacks
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean)
    : [];
  if (publicRead && (permissions.size !== 1 || !permissions.has("read"))) {
    throw new InputError("公开图床模式仅支持 read。");
  }
  if (mode === "http" && adminPassword) {
    if (!publicUrl?.startsWith("https://") || !permissions.has("read")) {
      throw new InputError("网页授权需要 HTTPS 的 MCP_PUBLIC_URL 和 read 权限。");
    }
    for (const uri of callbacks) {
      const parsed = validateCallbackUri(uri);
      if (parsed.uri !== uri || new URL(uri).search) {
        throw new InputError("请配置准确的 HTTPS 回调地址。");
      }
    }
  }
  if (mode === "http" && env.IMGBED_LOCAL_DIR)
    throw new InputError("HTTP 模式不支持读取本地文件。");
  if (env.IMGBED_LOCAL_DIR && !isAbsolute(env.IMGBED_LOCAL_DIR))
    throw new InputError("IMGBED_LOCAL_DIR 需要绝对路径。");
  if (permissions.has("upload") && !channel.safeParse(env.IMGBED_CHANNEL).success) {
    throw new InputError("请配置 IMGBED_CHANNEL 指定上传渠道。");
  }
  return {
    origin: base.origin,
    host: z.enum(["127.0.0.1", "0.0.0.0"]).parse(env.MCP_HOST || "127.0.0.1"),
    token,
    mode,
    key,
    adminPassword,
    publicUrl,
    callbacks,
    dataDir: env.IMGBED_DATA_DIR?.trim() || undefined,
    permissions,
    prefix: pathOf(env.IMGBED_PREFIX ?? "", true),
    localDir: env.IMGBED_LOCAL_DIR,
    channel: permissions.has("upload") ? channel.parse(env.IMGBED_CHANNEL) : undefined,
    port: z.coerce
      .number()
      .int()
      .min(1)
      .max(65535)
      .parse(env.PORT || 3789),
  };
}
export type Settings = ReturnType<typeof config>;
