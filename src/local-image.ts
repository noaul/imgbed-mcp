import { open, realpath, stat } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep, basename } from 'node:path';
import { InputError, MAX_IMAGE } from './config.js';
import { imageFile } from './images.js';

export async function localImage(root: string, file: string) {
  if (isAbsolute(file) || /[:\x00]/.test(file) || file.split(/[\\/]/).includes("..")) {
    throw new InputError("只允许上传共享目录中的相对路径。");
  }
  const dir = await realpath(root);
  const target = await realpath(resolve(dir, file));
  const rel = relative(dir, target);
  if (
    !rel ||
    rel === ".." ||
    rel.startsWith(".." + sep) ||
    isAbsolute(rel) ||
    !(await stat(target)).isFile()
  ) {
    throw new InputError("目标必须是共享目录内的普通文件。");
  }
  const handle = await open(target, "r");
  try {
    const info = await handle.stat();
    if (!info.isFile() || info.size > MAX_IMAGE) throw new InputError("图片最大 8 MiB。");
    const data = Buffer.alloc(info.size);
    let offset = 0;
    while (offset < data.length) {
      const { bytesRead } = await handle.read(data, offset, data.length - offset, offset);
      if (!bytesRead) throw new InputError("文件正在变化，请稍后重试。");
      offset += bytesRead;
    }
    return imageFile(basename(target), data);
  } finally {
    await handle.close();
  }
}

