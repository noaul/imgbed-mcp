import { config, InputError } from "./config.js";
import { ImgBed } from "./client.js";

try {
  const settings = config(process.env);
  if (!settings.permissions.has("read")) throw new InputError("连接检查需要 read 和图床 list 权限。");
  const result = await new ImgBed(settings).list({
    dir: "",
    recursive: false,
    search: "",
    start: 0,
    count: 1,
    tags: [],
  });
  console.log("图床连接成功。当前目录可见文件数", result.total, "，子目录数", result.directoryCount);
} catch (e) {
  console.error(e instanceof InputError ? e.message : "图床连接失败，请核对配置和接口返回格式。");
  process.exitCode = 1;
}
