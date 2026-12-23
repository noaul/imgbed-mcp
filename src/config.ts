import { z } from "zod";
import { isAbsolute } from "node:path";
import { Buffer } from "node:buffer";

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
  const token = env.IMGBED_TOKEN?.trim();
  if (!token || !/^[!-~]+$/.test(token)) throw new InputError("请设置图床 IMGBED_TOKEN。");
  const mode = z.enum(["stdio", "http"]).parse(env.MCP_TRANSPORT || "stdio");
  const key = env.MCP_API_KEY || "";
  if (mode === "http" && (!/^[!-~]{32,256}$/.test(key) || key === token)) {
    throw new InputError("HTTP 需要单独配置至少 32 位的 MCP_API_KEY。");
  }
  const permissions = new Set(
    z
      .array(z.enum(["read", "upload", "tags", "move"]))
      .parse((env.IMGBED_SCOPES || "read").split(",").map((x) => x.trim())),
  );
  if (mode === "http" && env.IMGBED_LOCAL_DIR) throw new InputError("HTTP 模式不支持读取本地文件。");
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
