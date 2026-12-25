import { z } from "zod";
import { Buffer } from "node:buffer";
import { imageFile } from "./images.js";
import { InputError, MAX_IMAGE, pathOf, type Settings } from "./config.js";

const tags = z.array(z.string());
const listResponse = z.object({
  files: z.array(
    z.object({
      name: z.string(),
      metadata: z
        .object({
          FileName: z.string().nullish(),
          FileType: z.string().nullish(),
          FileSizeBytes: z.coerce.number().nullish(),
          TimeStamp: z.coerce.number().nullish(),
          Tags: tags.nullish(),
        })
        .nullish(),
    }),
  ),
  directories: z.array(z.string()).default([]),
  totalCount: z.number().int().nonnegative(),
  directFileCount: z.number().int().nonnegative().optional(),
});

function encodePath(id: string) {
  return id
    .split("/")
    .map((p) => encodeURIComponent(p).replace(/\(/g, "%28").replace(/\)/g, "%29"))
    .join("/");
}
export function links(origin: string, id: string, alt?: string) {
  const label = (alt || id.split("/").at(-1)!)
    .replace(/[\\[\]<>]/g, "\\$&")
    .replace(/[\r\n]/g, " ");
  const url = origin + "/file/" + encodePath(pathOf(id));
  return { id, url, markdown: "![" + label + "](" + url + ")" };
}

export class ImgBed {
  constructor(
    private cfg: Settings,
    private request: typeof fetch = fetch,
  ) {}

  // All tool inputs and outputs are relative to the configured directory.
  private absolute(value: string, directory = false) {
    return pathOf([this.cfg.prefix, pathOf(value, directory)].filter(Boolean).join("/"), directory);
  }
  private relative(id: string) {
    const root = this.cfg.prefix ? this.cfg.prefix + "/" : "";
    if (!id.startsWith(root)) throw new InputError("图床返回了授权范围外的路径。");
    return pathOf(id.slice(root.length));
  }
  link(id: string, alt?: string) {
    return { ...links(this.cfg.origin, this.absolute(id), alt), id };
  }

  private async json(path: string, query: Record<string, string>, body?: FormData | object) {
    if (!this.cfg.token && (body || path !== "/api/manage/list"))
      throw new InputError("仅支持公开列表。");
    const url = new URL(path, this.cfg.origin);
    url.search = new URLSearchParams(query).toString();
    const headers = new Headers(
      this.cfg.token ? { authorization: "Bearer " + this.cfg.token } : {},
    );
    const form = body instanceof FormData;
    if (body && !form) headers.set("Content-Type", "application/json");
    const fetchFn = this.request;
    const result = await fetchFn(url, {
      method: body ? "POST" : "GET",
      headers,
      body: form ? body : JSON.stringify(body),
      redirect: "manual",
      signal: AbortSignal.timeout(body ? 60000 : 15000),
    });
    if (!result.ok) {
      await result.body?.cancel();
      const hint = [401, 403].includes(result.status)
        ? "，请检查图床令牌与权限"
        : result.status >= 300 && result.status < 400
          ? "，图床返回了重定向，请检查 IMGBED_URL"
          : result.status === 409
            ? "，目标已存在，未覆盖"
            : "";
      throw new InputError("图床返回 HTTP " + result.status + hint);
    }
    return (await result.json()) as unknown;
  }

  async list(args: {
    dir: string;
    search: string;
    recursive: boolean;
    start: number;
    count: number;
    tags: string[];
  }) {
    const dir = this.absolute(args.dir, true);
    const result = listResponse.parse(
      await this.json("/api/manage/list", {
        dir,
        search: args.search,
        recursive: String(args.recursive),
        start: String(args.start),
        count: String(args.count),
        includeTags: args.tags.join(","),
      }),
    );
    const files = result.files.map(({ name, metadata: m }) => ({
      ...this.link(this.relative(name), m?.FileName ?? undefined),
      filename: m?.FileName,
      type: m?.FileType,
      bytes: m?.FileSizeBytes,
      uploadedAtMs: m?.TimeStamp,
      tags: m?.Tags ?? [],
    }));
    const total = args.recursive
      ? result.totalCount
      : (result.directFileCount ?? result.totalCount);
    const next = args.start + files.length;
    return {
      files,
      total,
      nextStart: files.length && next < total ? next : null,
      directories: result.directories.slice(0, 100).map((d) => this.relative(d.replace(/\/$/, ""))),
      directoryCount: result.directories.length,
    };
  }

  async upload(file: File, dir: string, alt?: string) {
    if (!this.cfg.channel) throw new InputError("上传未启用。");
    const folder = this.absolute(dir, true);
    const data = new FormData();
    data.set("file", file, file.name);
    const json = await this.json(
      "/upload",
      {
        uploadChannel: this.cfg.channel,
        uploadNameType: "default",
        uploadFolder: folder,
        autoRetry: "false",
        responseFormat: "object",
        returnFormat: "default",
      },
      data,
    );
    const { src } = z
      .object({ src: z.string().startsWith("/file/") })
      .parse(Array.isArray(json) ? json[0] : json);
    const id = decodeURIComponent(src.slice("/file/".length));
    if (id.split("/").slice(0, -1).join("/") !== folder)
      throw new InputError("上传结果目录异常，请在图床核对。");
    return this.link(this.relative(id), alt || file.name);
  }

  async download(id: string) {
    const { url } = this.link(id);
    const fetchFn = this.request;
    const response = await fetchFn(url, { redirect: "manual", signal: AbortSignal.timeout(30000) });
    const type = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() || "";
    if (
      response.status !== 200 ||
      !response.body ||
      !["image/png", "image/jpeg", "image/gif", "image/webp"].includes(type) ||
      Number(response.headers.get("content-length")) > MAX_IMAGE
    ) {
      await response.body?.cancel();
      throw new InputError("未获取到完整图片，请使用 imgbed_link 获取直链。");
    }
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_IMAGE) {
        await reader.cancel();
        throw new InputError("图片超过 8 MiB，请使用 imgbed_link 获取直链。");
      }
      chunks.push(value);
    }
    const bytes = Buffer.concat(chunks);
    imageFile("download." + type.slice(6), bytes);
    return { url, mimeType: type, data: bytes.toString("base64") };
  }

  async check(id: string) {
    const { url } = this.link(id);
    // Link checks represent a public reader. Never send the admin token or follow a redirect.
    const fetchFn = this.request;
    const res = await fetchFn(url, {
      headers: { Range: "bytes=0-31" },
      redirect: "manual",
      signal: AbortSignal.timeout(10000),
    });
    await res.body?.cancel();
    const type = res.headers.get("content-type")?.split(";")[0] ?? "";
    return { id, status: res.status, type, imageResponse: res.ok && type.startsWith("image/") };
  }

  async tag(id: string, action: "add" | "remove", values: string[]) {
    const response = await this.json(
      "/api/manage/tags/" + encodePath(this.absolute(id)),
      {},
      { action, tags: values },
    );
    const result = z.object({ success: z.literal(true), tags }).parse(response);
    return { id, tags: result.tags };
  }

  async move(id: string, dir: string) {
    const source = this.absolute(id);
    const dist = this.absolute(dir, true);
    const expected = [dist, source.split("/").at(-1)].filter(Boolean).join("/");
    if (source === expected) throw new InputError("文件已经在目标目录中。");
    const result = z
      .object({ success: z.literal(true), newFileId: z.literal(expected) })
      .parse(await this.json("/api/manage/move/" + encodePath(source), { dist }, {}));
    return { previousId: id, ...this.link(this.relative(result.newFileId)) };
  }
}
