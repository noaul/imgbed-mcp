import { Buffer } from 'node:buffer';
import { extname } from 'node:path';
import { InputError, MAX_IMAGE } from "./config.js";

export function decodeImage(data: string) {
  if (!data || data.length > Math.ceil(MAX_IMAGE / 3) * 4 || /[^A-Za-z0-9+/=]/.test(data)) {
    throw new InputError("需要标准 Base64 图片，最大 8 MiB。");
  }
  const bytes = Buffer.from(data, "base64");
  if (bytes.toString("base64") !== data) throw new InputError("Base64 格式错误。");
  return bytes;
}

export function imageFile(name: string, bytes: Buffer) {
  if (!bytes.length || bytes.length > MAX_IMAGE)
    throw new InputError("图片大小应大于零且不超过 8 MiB。");
  if (!/^[\p{L}\p{N}_. -]{1,160}$/u.test(name) || name.startsWith(".") || name.includes("..")) {
    throw new InputError("文件名只支持文字、数字、空格、点、下划线和短横线。");
  }
  const ext = extname(name).toLowerCase();
  const header = bytes.subarray(0, 12).toString("latin1");
  const type =
    ext === ".png" && header.startsWith("\x89PNG\r\n\x1a\n")
      ? "image/png"
      : [".jpg", ".jpeg"].includes(ext) && header.startsWith("\xff\xd8\xff")
        ? "image/jpeg"
        : ext === ".gif" && /^GIF8[79]a/.test(header)
          ? "image/gif"
          : ext === ".webp" && header.startsWith("RIFF") && header.endsWith("WEBP")
            ? "image/webp"
            : null;
  if (!type) throw new InputError("文件头与图片扩展名不匹配，仅支持 PNG、JPEG、GIF、WebP。");
  return new File([new Uint8Array(bytes)], name, { type });
}


