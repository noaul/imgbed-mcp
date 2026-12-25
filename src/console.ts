import { createHash, randomBytes } from "node:crypto";
import type { Scope } from "./config.js";

export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");

export const SCOPE_META: Record<
  Scope,
  { label: string; desc: string; danger?: boolean }
> = {
  read: {
    label: "检索与下载",
    desc: "检索目录与标签、下载图片、生成直链/Markdown 及检查外链状态",
  },
  upload: {
    label: "上传图片",
    desc: "将 PNG、JPEG、GIF、WebP 图片上传到图床指定目录并返回外链",
  },
  tags: {
    label: "修改标签",
    desc: "对指定图片添加或移除分类标签，保留其余已有标签",
  },
  move: {
    label: "移动文件",
    desc: "移动单张图片到目标目录（需全局开关允许且调用时显式确认，原外链可能失效）",
    danger: true,
  },
};

export const CONSOLE_CSS = `/* Mail Hub MCP / DaMail Unified Visual Design System for ImgBed MCP */
:root,
[data-theme='light'] {
  color-scheme: light;
  --mh-accent: #1677ff;
  --bg-canvas: #f0f4fa;
  --bg-surface: #ffffff;
  --bg-subtle: #f7f8fa;
  --bg-muted: #eff2f6;
  --bg-hover: rgba(17, 24, 39, 0.045);
  --bg-active: color-mix(in srgb, var(--mh-accent) 10%, #ffffff);

  --border-subtle: rgba(5, 5, 5, 0.06);
  --border-default: #d9dee7;
  --border-strong: #b9c1cf;

  --text-primary: #141414;
  --text-secondary: rgba(17, 24, 39, 0.68);
  --text-muted: rgba(17, 24, 39, 0.46);
  --text-inverse: #ffffff;

  --accent: var(--mh-accent);
  --accent-hover: color-mix(in srgb, var(--mh-accent) 84%, #ffffff);
  --accent-soft: color-mix(in srgb, var(--mh-accent) 10%, #ffffff);
  --accent-border: color-mix(in srgb, var(--mh-accent) 32%, #ffffff);

  --success: #389e0d;
  --success-soft: #f6ffed;
  --success-border: #b7eb8f;

  --warning: #d46b08;
  --warning-soft: #fffbe6;
  --warning-border: #ffe58f;

  --danger: #cf1322;
  --danger-hover: #a8071a;
  --danger-soft: #fff2f0;
  --danger-border: #ffccc7;

  --info: var(--mh-accent);
  --info-soft: color-mix(in srgb, var(--mh-accent) 9%, #ffffff);
  --info-border: color-mix(in srgb, var(--mh-accent) 26%, #ffffff);

  --mh-glass-bg: rgba(255, 255, 255, 0.48);
  --mh-glass-border: rgba(255, 255, 255, 0.78);
  --mh-glass-edge: rgba(17, 24, 39, 0.06);
  --mh-glass-shadow: 0 10px 30px rgba(17, 24, 39, 0.07), 0 2px 6px rgba(17, 24, 39, 0.035);
  --mh-glass-sheen: rgba(255, 255, 255, 0.75);
  --mh-glass-hover: rgba(17, 24, 39, 0.055);
  --mh-glass-active: rgba(255, 255, 255, 0.92);
  --mh-glass-active-shadow: 0 1px 4px rgba(17, 24, 39, 0.08), 0 0 0 1px rgba(17, 24, 39, 0.04);

  --mh-nav-text: rgba(17, 24, 39, 0.74);
  --mh-nav-text-strong: #111827;
  --mh-nav-icon: rgba(17, 24, 39, 0.5);
  --mh-seg-track: rgba(17, 24, 39, 0.055);
  --mh-seg-thumb: #ffffff;
  --mh-seg-shadow: 0 1px 2px rgba(17, 24, 39, 0.08), 0 0 0 1px rgba(17, 24, 39, 0.04);

  --mh-scroll-thumb: rgba(5, 5, 5, 0.1);
  --mh-scroll-hover: rgba(5, 5, 5, 0.2);
  --mh-scroll-active: rgba(5, 5, 5, 0.3);

  --shadow-xs: 0 1px 2px rgba(17, 24, 39, 0.04);
  --shadow-sm: 0 2px 6px rgba(17, 24, 39, 0.06);
  --shadow-md: 0 10px 28px rgba(17, 24, 39, 0.1), 0 2px 6px rgba(17, 24, 39, 0.04);
  --shadow-lg: 0 20px 48px rgba(17, 24, 39, 0.15), 0 4px 12px rgba(17, 24, 39, 0.06);

  --backdrop: rgba(15, 23, 42, 0.38);
  --code-bg: #f6f8fb;
}

[data-theme='dark'] {
  color-scheme: dark;
  --bg-canvas: #0b0b0e;
  --bg-surface: #141519;
  --bg-subtle: #1b1d23;
  --bg-muted: #23262f;
  --bg-hover: rgba(255, 255, 255, 0.06);
  --bg-active: color-mix(in srgb, var(--mh-accent) 18%, #141519);

  --border-subtle: rgba(255, 255, 255, 0.08);
  --border-default: rgba(255, 255, 255, 0.14);
  --border-strong: rgba(255, 255, 255, 0.24);

  --text-primary: rgba(255, 255, 255, 0.92);
  --text-secondary: rgba(255, 255, 255, 0.66);
  --text-muted: rgba(255, 255, 255, 0.45);
  --text-inverse: #ffffff;

  --accent: var(--mh-accent);
  --accent-hover: color-mix(in srgb, var(--mh-accent) 80%, #ffffff);
  --accent-soft: color-mix(in srgb, var(--mh-accent) 18%, transparent);
  --accent-border: color-mix(in srgb, var(--mh-accent) 42%, transparent);

  --success: #73d13d;
  --success-soft: rgba(82, 196, 26, 0.15);
  --success-border: rgba(115, 209, 61, 0.3);

  --warning: #ffc53d;
  --warning-soft: rgba(250, 173, 20, 0.16);
  --warning-border: rgba(255, 197, 61, 0.3);

  --danger: #ff7875;
  --danger-hover: #ff4d4f;
  --danger-soft: rgba(255, 77, 79, 0.16);
  --danger-border: rgba(255, 120, 117, 0.32);

  --info: color-mix(in srgb, var(--mh-accent) 68%, #ffffff);
  --info-soft: color-mix(in srgb, var(--mh-accent) 18%, transparent);
  --info-border: color-mix(in srgb, var(--mh-accent) 38%, transparent);

  --mh-glass-bg: rgba(34, 35, 42, 0.56);
  --mh-glass-border: rgba(255, 255, 255, 0.1);
  --mh-glass-edge: rgba(0, 0, 0, 0.42);
  --mh-glass-shadow: 0 12px 32px rgba(0, 0, 0, 0.46);
  --mh-glass-sheen: rgba(255, 255, 255, 0.08);
  --mh-glass-hover: rgba(255, 255, 255, 0.08);
  --mh-glass-active: rgba(255, 255, 255, 0.14);
  --mh-glass-active-shadow: 0 1px 4px rgba(0, 0, 0, 0.32), 0 0 0 1px rgba(255, 255, 255, 0.06);

  --mh-nav-text: rgba(255, 255, 255, 0.7);
  --mh-nav-text-strong: rgba(255, 255, 255, 0.95);
  --mh-nav-icon: rgba(255, 255, 255, 0.48);
  --mh-seg-track: rgba(255, 255, 255, 0.075);
  --mh-seg-thumb: rgba(255, 255, 255, 0.14);
  --mh-seg-shadow: 0 1px 3px rgba(0, 0, 0, 0.28), 0 0 0 1px rgba(255, 255, 255, 0.06);

  --mh-scroll-thumb: rgba(255, 255, 255, 0.14);
  --mh-scroll-hover: rgba(255, 255, 255, 0.24);
  --mh-scroll-active: rgba(255, 255, 255, 0.34);

  --shadow-xs: 0 1px 2px rgba(0, 0, 0, 0.3);
  --shadow-sm: 0 2px 6px rgba(0, 0, 0, 0.36);
  --shadow-md: 0 12px 32px rgba(0, 0, 0, 0.5);
  --shadow-lg: 0 24px 56px rgba(0, 0, 0, 0.65);

  --backdrop: rgba(3, 5, 10, 0.65);
  --code-bg: #0f1116;
}

/* 8 DaMail Accent Presets (CSP-clean, zero inline style) */
:root[data-accent='blue'] { --mh-accent: #1677ff; }
:root[data-accent='indigo'] { --mh-accent: #4f46e5; }
:root[data-accent='purple'] { --mh-accent: #7c3aed; }
:root[data-accent='pink'] { --mh-accent: #db2777; }
:root[data-accent='orange'] { --mh-accent: #ea580c; }
:root[data-accent='green'] { --mh-accent: #16a34a; }
:root[data-accent='cyan'] { --mh-accent: #0891b2; }
:root[data-accent='slate'] { --mh-accent: #475569; }

.swatch-blue { background: #1677ff; --swatch: #1677ff; }
.swatch-indigo { background: #4f46e5; --swatch: #4f46e5; }
.swatch-purple { background: #7c3aed; --swatch: #7c3aed; }
.swatch-pink { background: #db2777; --swatch: #db2777; }
.swatch-orange { background: #ea580c; --swatch: #ea580c; }
.swatch-green { background: #16a34a; --swatch: #16a34a; }
.swatch-cyan { background: #0891b2; --swatch: #0891b2; }
.swatch-slate { background: #475569; --swatch: #475569; }

:root[data-glass='off'] {
  --mh-glass-bg: #f7f8fa;
  --mh-glass-border: rgba(17, 24, 39, 0.07);
  --mh-glass-edge: transparent;
  --mh-glass-shadow: 0 1px 3px rgba(17, 24, 39, 0.04);
  --mh-glass-sheen: transparent;
  --mh-glass-active: #ffffff;
}
:root[data-glass='off'][data-theme='dark'] {
  --mh-glass-bg: #17181c;
  --mh-glass-border: rgba(255, 255, 255, 0.07);
  --mh-glass-shadow: none;
  --mh-glass-active: rgba(255, 255, 255, 0.1);
}

@media (forced-colors: none) {
  ::-webkit-scrollbar { width: 12px; height: 12px; }
  ::-webkit-scrollbar-track, ::-webkit-scrollbar-corner { background: transparent; }
  ::-webkit-scrollbar-thumb { border: 3px solid transparent; border-radius: 99px; background: var(--mh-scroll-thumb) padding-box; }
  ::-webkit-scrollbar-thumb:hover { background-color: var(--mh-scroll-hover); }
  ::-webkit-scrollbar-thumb:active { background-color: var(--mh-scroll-active); }
}

*, *::before, *::after { box-sizing: border-box; }
[hidden] { display: none !important; }

html, body {
  margin: 0;
  padding: 0;
  min-height: 100%;
  background: var(--bg-canvas);
  color: var(--text-primary);
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei UI', 'Microsoft YaHei', system-ui, sans-serif;
  font-size: 14px;
  line-height: 1.55;
  -webkit-font-smoothing: antialiased;
}
button, input, select, textarea { font: inherit; color: inherit; }
a { color: var(--accent); text-decoration: none; }
a:hover { text-decoration: underline; }
.mono { font-family: 'JetBrains Mono', 'Cascadia Code', 'SFMono-Regular', ui-monospace, Consolas, monospace; font-size: 0.9em; }
.num { font-variant-numeric: tabular-nums; }
.truncate { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

/* Brand Mark */
.app-logo-mark {
  width: 32px;
  height: 32px;
  border-radius: 9px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  color: #ffffff;
  background: linear-gradient(135deg, color-mix(in srgb, var(--mh-accent) 76%, #ffffff) 0%, var(--mh-accent) 100%);
  box-shadow: 0 2px 5px color-mix(in srgb, var(--mh-accent) 32%, transparent), inset 0 1px 0 rgba(255, 255, 255, 0.28);
}
.app-logo-mark.lg { width: 40px; height: 40px; border-radius: 11px; }
.app-logo-mark svg { width: 19px; height: 19px; }
.app-logo-mark.lg svg { width: 23px; height: 23px; }

/* DaMail Aurora Shell */
.app-shell {
  display: flex;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
  background:
    radial-gradient(45vmax 40vmax at -6% 2%, color-mix(in srgb, var(--mh-accent) 34%, transparent), transparent 70%),
    radial-gradient(40vmax 36vmax at 6% 100%, color-mix(in srgb, #a78bfa 32%, transparent), transparent 70%),
    radial-gradient(36vmax 32vmax at 100% -4%, color-mix(in srgb, #5eead4 25%, transparent), transparent 70%),
    radial-gradient(36vmax 32vmax at 100% 104%, color-mix(in srgb, #fda4af 20%, transparent), transparent 70%),
    linear-gradient(160deg, #eef1f7, #e9ecf3);
}
[data-theme='dark'] .app-shell {
  background:
    radial-gradient(45vmax 40vmax at -6% 2%, color-mix(in srgb, var(--mh-accent) 28%, transparent), transparent 70%),
    radial-gradient(40vmax 36vmax at 6% 100%, color-mix(in srgb, #7c3aed 24%, transparent), transparent 70%),
    radial-gradient(36vmax 32vmax at 100% -4%, color-mix(in srgb, #0d9488 18%, transparent), transparent 70%),
    #0b0b0e;
}
:root[data-glass='off'] .app-shell { background: #eceef2; }
:root[data-glass='off'][data-theme='dark'] .app-shell { background: #0b0b0c; }

/* Floating Glass Sidebar */
.sidebar {
  width: 236px;
  flex-shrink: 0;
  margin: 8px 0 8px 8px;
  border-radius: 20px;
  background: linear-gradient(180deg, color-mix(in srgb, var(--mh-glass-sheen) 38%, transparent), transparent 42%), var(--mh-glass-bg);
  -webkit-backdrop-filter: blur(24px) saturate(180%);
  backdrop-filter: blur(24px) saturate(180%);
  border: 1px solid var(--mh-glass-border);
  box-shadow: var(--mh-glass-shadow), inset 0 -1px 0 var(--mh-glass-edge);
  display: flex;
  flex-direction: column;
  z-index: 30;
  overflow: hidden;
}
:root[data-glass='off'] .sidebar { -webkit-backdrop-filter: none; backdrop-filter: none; }

.sidebar-brand {
  padding: 16px 14px 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.brand-identity {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  cursor: pointer;
}
.brand-title { font-size: 15px; font-weight: 600; letter-spacing: -0.01em; color: var(--mh-nav-text-strong); line-height: 1.2; }
.brand-sub { font-size: 11.5px; color: var(--text-muted); margin-top: 2px; }

.sidebar-status {
  margin: 0 12px 6px;
  padding: 7px 10px;
  border-radius: 10px;
  background: var(--mh-glass-hover);
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--mh-nav-text);
}
.status-dot { width: 7px; height: 7px; border-radius: 50%; display: inline-block; flex-shrink: 0; }
.status-dot.on { background: var(--success); box-shadow: 0 0 0 3px color-mix(in srgb, var(--success) 22%, transparent); }
.status-dot.off { background: var(--text-muted); }

.sidebar-nav {
  flex: 1;
  padding: 6px 10px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.nav-group { display: flex; flex-direction: column; gap: 2px; }
.nav-group-title { padding: 6px 10px 3px; font-size: 11.5px; font-weight: 500; color: var(--mh-nav-icon); letter-spacing: 0.02em; user-select: none; }
.nav-item {
  width: 100%;
  min-height: 34px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 10px;
  border: none;
  border-radius: 10px;
  background: transparent;
  color: var(--mh-nav-text);
  cursor: pointer;
  text-align: left;
  font-size: 13.5px;
  font-weight: 450;
  transition: background-color 0.14s ease, color 0.14s ease;
}
.nav-item svg { width: 16px; height: 16px; color: var(--mh-nav-icon); flex-shrink: 0; transition: color 0.14s ease; }
.nav-item:hover:not(.active) { background: var(--mh-glass-hover); color: var(--mh-nav-text-strong); }
.nav-item:hover:not(.active) svg { color: var(--mh-nav-text-strong); }
.nav-item.active {
  background: var(--mh-glass-active);
  box-shadow: var(--mh-glass-active-shadow);
  color: var(--mh-nav-text-strong);
  font-weight: 550;
}
.nav-item.active svg { color: var(--accent); }
.nav-item-label { flex: 1; min-width: 0; }
.nav-badge {
  font-size: 11.5px;
  font-weight: 600;
  line-height: 18px;
  min-width: 20px;
  text-align: center;
  padding: 0 6px;
  border-radius: 9px;
  background: var(--accent-soft);
  color: var(--accent);
  font-variant-numeric: tabular-nums;
}

.sidebar-footer {
  padding: 8px 10px 12px;
  border-top: 1px solid var(--border-subtle);
  display: flex;
  flex-direction: column;
  gap: 2px;
  position: relative;
}
.footer-row { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; }
.footer-half { padding-inline: 9px; }
.accent-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; background: var(--mh-accent); }
.logout-btn:hover, .logout-btn:hover svg { color: var(--danger) !important; }

.appearance-popover {
  margin: 0 10px 6px;
  padding: 12px;
  border-radius: 14px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  box-shadow: var(--shadow-md);
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.appearance-pop-head { display: flex; align-items: center; justify-content: space-between; font-size: 13px; font-weight: 600; color: var(--text-primary); }
.appearance-section { display: flex; flex-direction: column; gap: 8px; }
.appearance-label { font-size: 12px; color: var(--text-muted); }
.swatch-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; justify-items: center; }
.accent-swatch {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  border: none;
  padding: 0;
  color: #ffffff;
  display: grid;
  place-items: center;
  cursor: pointer;
  transition: transform 0.14s ease;
}
.accent-swatch svg { width: 12px; height: 12px; }
.accent-swatch:hover { transform: scale(1.1); }
.accent-swatch.on { box-shadow: 0 0 0 2px var(--bg-surface), 0 0 0 4px var(--swatch); }
.appearance-row-switch { display: flex; align-items: center; justify-content: space-between; font-size: 12.5px; color: var(--text-secondary); }

/* Main Canvas */
.main-column {
  flex: 1;
  min-width: 0;
  margin: 8px;
  border-radius: 20px;
  background: var(--bg-surface);
  border: 1px solid var(--mh-glass-border);
  box-shadow: var(--mh-glass-shadow), 0 0 0 1px var(--mh-glass-edge);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.topbar {
  flex-shrink: 0;
  height: 56px;
  padding: 0 24px;
  background: var(--bg-surface);
  border-bottom: 1px solid var(--border-subtle);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.topbar-left { display: flex; align-items: center; gap: 10px; min-width: 0; }
.topbar-title { margin: 0; font-size: 17px; font-weight: 600; letter-spacing: -0.01em; color: var(--text-primary); }
.topbar-right { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
.sync-time { font-size: 12px; color: var(--text-muted); }
.btn.mobile-menu-btn { display: none; }

.content-scroll { flex: 1; min-height: 0; overflow-y: auto; }
.content-container {
  width: 100%;
  max-width: 1220px;
  margin: 0 auto;
  padding: 22px 24px 36px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.view-stack {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* Cards & KPI */
.card { background: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: 12px; }
.card-header {
  padding: 14px 18px;
  border-bottom: 1px solid var(--border-subtle);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.card-title { margin: 0; font-size: 14.5px; font-weight: 600; color: var(--text-primary); display: flex; align-items: center; gap: 8px; }
.card-title svg { width: 16px; height: 16px; color: var(--accent); }
.card-subtitle { margin: 2px 0 0; font-size: 12.5px; color: var(--text-muted); }
.card-body { padding: 16px 18px; }

.status-strip { padding: 15px 18px; display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap; }
.status-strip-left { display: flex; flex-direction: column; gap: 9px; min-width: 0; }
.status-badges { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.endpoint-inline { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 13px; }
.endpoint-label { color: var(--text-muted); font-size: 12.5px; }
.endpoint-value { color: var(--text-primary); background: var(--bg-subtle); border: 1px solid var(--border-subtle); padding: 2px 8px; border-radius: 6px; word-break: break-all; }
.status-strip-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }

.kpi-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
.kpi-card {
  background: var(--bg-subtle);
  border: 1px solid var(--border-subtle);
  border-radius: 12px;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  transition: border-color 0.15s ease;
}
.kpi-card.clickable { cursor: pointer; }
.kpi-card:hover { border-color: var(--accent-border); }
.kpi-head { display: flex; align-items: center; justify-content: space-between; color: var(--text-secondary); font-size: 12.5px; font-weight: 500; }
.kpi-head svg { width: 16px; height: 16px; color: var(--text-muted); }
.kpi-value { font-size: 24px; font-weight: 650; letter-spacing: -0.02em; line-height: 1.2; color: var(--text-primary); font-variant-numeric: tabular-nums; }
.kpi-meta { font-size: 12px; color: var(--text-muted); }
.grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }

.list-rows { display: flex; flex-direction: column; }
.list-row {
  width: 100%;
  border: none;
  border-bottom: 1px solid var(--border-subtle);
  background: transparent;
  padding: 12px 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  text-align: left;
}
.list-row:last-child { border-bottom: none; }
.list-row-main { min-width: 0; flex: 1; }
.list-row-title { font-size: 13.5px; font-weight: 500; color: var(--text-primary); }
.list-row-meta { font-size: 12px; color: var(--text-muted); margin-top: 2px; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.list-row-right { display: flex; flex-direction: column; align-items: flex-end; gap: 4px; flex-shrink: 0; }
.row-time { font-size: 11.5px; color: var(--text-muted); }

.policy-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); }
.policy-item { padding: 15px 18px; border-right: 1px solid var(--border-subtle); display: flex; flex-direction: column; gap: 4px; }
.policy-item:last-child { border-right: none; }
.policy-label { font-size: 12px; color: var(--text-muted); }
.policy-val { font-size: 14.5px; font-weight: 600; color: var(--text-primary); word-break: break-all; }

/* Buttons & Badges */
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 34px;
  padding: 0 13px;
  border-radius: 8px;
  border: 1px solid var(--border-default);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}
.btn svg { width: 14px; height: 14px; flex-shrink: 0; }
.btn:hover:not(:disabled) { color: var(--accent); border-color: color-mix(in srgb, var(--accent) 55%, var(--border-default)); }
.btn:disabled { opacity: 0.45; cursor: not-allowed; }
.btn-primary {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--text-inverse);
  box-shadow: 0 2px 5px color-mix(in srgb, var(--accent) 26%, transparent), inset 0 1px 0 rgba(255, 255, 255, 0.16);
}
.btn-primary:hover:not(:disabled) { background: var(--accent-hover); border-color: var(--accent-hover); color: var(--text-inverse); }
.btn-danger { background: var(--danger); border-color: var(--danger); color: var(--text-inverse); }
.btn-danger:hover:not(:disabled) { background: var(--danger-hover); border-color: var(--danger-hover); color: var(--text-inverse); }
.btn-danger-ghost { background: transparent; border-color: var(--danger-border); color: var(--danger); }
.btn-danger-ghost:hover:not(:disabled) { background: var(--danger-soft); border-color: var(--danger); color: var(--danger); }
.btn-ghost { background: transparent; border-color: transparent; color: var(--text-secondary); }
.btn-ghost:hover:not(:disabled) { background: var(--bg-hover); border-color: transparent; color: var(--text-primary); }
.btn-sm { height: 28px; padding: 0 10px; font-size: 12.5px; border-radius: 7px; }
.btn-icon { width: 34px; padding: 0; }
.btn-icon.btn-sm { width: 28px; }
.btn-lg { height: 42px; padding: 0 18px; font-size: 14px; border-radius: 10px; }

.badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.45;
  background: var(--bg-muted);
  color: var(--text-secondary);
  white-space: nowrap;
}
.badge svg { width: 12px; height: 12px; }
.badge-accent { background: var(--accent-soft); color: var(--accent); }
[data-theme='dark'] .badge-accent { color: color-mix(in srgb, var(--accent) 62%, #ffffff); }
.badge-success { background: var(--success-soft); color: var(--success); }
.badge-warning { background: var(--warning-soft); color: var(--warning); }
.badge-danger { background: var(--danger-soft); color: var(--danger); }
.badge-info { background: var(--info-soft); color: var(--info); }

.callout {
  padding: 10px 13px;
  border-radius: 10px;
  border: 1px solid transparent;
  background: var(--bg-subtle);
  color: var(--text-secondary);
  font-size: 13px;
  display: flex;
  align-items: flex-start;
  gap: 10px;
  line-height: 1.55;
}
.callout svg { width: 17px; height: 17px; flex-shrink: 0; margin-top: 2px; }
.callout-info { background: var(--info-soft); border-color: var(--info-border); color: var(--info); }
.callout-warning { background: var(--warning-soft); border-color: var(--warning-border); color: var(--warning); }
.callout-danger { background: var(--danger-soft); border-color: var(--danger-border); color: var(--danger); }

/* Forms & Switches */
.field { display: flex; flex-direction: column; gap: 6px; }
.field-label { font-size: 13px; font-weight: 500; color: var(--text-primary); }
.field-hint { font-size: 12px; color: var(--text-muted); line-height: 1.5; }
.input, .select {
  width: 100%;
  height: 35px;
  border-radius: 8px;
  border: 1px solid var(--border-default);
  background: var(--bg-surface);
  color: var(--text-primary);
  padding: 6px 11px;
  font-size: 13.5px;
}
.input:focus, .select:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft); }

.switch {
  position: relative;
  width: 40px;
  height: 22px;
  border-radius: 999px;
  border: none;
  background: var(--border-default);
  cursor: pointer;
  padding: 0;
  flex-shrink: 0;
  transition: background-color 0.18s ease;
}
.switch::after {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.22);
  transition: transform 0.18s cubic-bezier(0.2, 0, 0, 1);
}
.switch[aria-checked='true'] { background: var(--accent); }
.switch[aria-checked='true']::after { transform: translateX(18px); }
.switch.danger[aria-checked='true'] { background: var(--danger); }

/* Toolbar, Segmented & Tables */
.toolbar { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.toolbar-group { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.search-box { position: relative; min-width: 220px; flex: 1; max-width: 320px; }
.search-box svg { width: 15px; height: 15px; position: absolute; left: 10px; top: 50%; transform: translateY(-50%); color: var(--text-muted); pointer-events: none; }
.search-box .input { padding-left: 33px; }

.segmented { display: inline-flex; align-items: center; padding: 3px; border-radius: 9px; background: var(--mh-seg-track); gap: 2px; flex-wrap: wrap; }
.segmented-btn {
  border: none;
  background: transparent;
  color: var(--mh-nav-text);
  font-size: 12.5px;
  font-weight: 450;
  padding: 5px 10px;
  border-radius: 7px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.segmented-btn.active { background: var(--mh-seg-thumb); color: var(--mh-nav-text-strong); font-weight: 550; box-shadow: var(--mh-seg-shadow); }
.segmented-count { font-size: 11px; color: var(--text-muted); font-variant-numeric: tabular-nums; }

.table-wrap { width: 100%; overflow-x: auto; }
.data-table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
.data-table th { text-align: left; font-size: 12.5px; font-weight: 600; color: var(--text-secondary); padding: 11px 16px; border-bottom: 1px solid var(--border-subtle); background: var(--bg-subtle); white-space: nowrap; }
.data-table td { padding: 12px 16px; border-bottom: 1px solid var(--border-subtle); vertical-align: middle; }
.data-table tbody tr:last-child td { border-bottom: none; }
.data-table tbody tr:hover { background: var(--bg-hover); }

/* Clients View (Mail Hub MCP ClientsView 1:1) */
.client-list { display: flex; flex-direction: column; }
.client-row {
  padding: 16px 18px;
  border-bottom: 1px solid var(--border-subtle);
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
.client-row:last-child { border-bottom: none; }
.client-row.disabled { opacity: 0.68; }
.client-main { display: flex; flex-direction: column; gap: 8px; min-width: 0; flex: 1; }
.client-title-line { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.client-name { font-size: 14.5px; font-weight: 600; color: var(--text-primary); }
.client-perms { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.client-meta { font-size: 12px; color: var(--text-muted); display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.client-actions { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; flex-shrink: 0; }

.perm-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.perm-option {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  cursor: pointer;
}
.perm-option:hover { border-color: var(--accent-border); }
.perm-option.checked { border-color: var(--accent-border); background: var(--accent-soft); }
.perm-option.danger.checked { border-color: var(--danger-border); background: var(--danger-soft); }
.perm-option input[type='checkbox'] { margin-top: 2px; accent-color: var(--accent); width: 15px; height: 15px; flex-shrink: 0; }
.perm-option-body { display: flex; flex-direction: column; gap: 2px; }
.perm-option-title { font-size: 13px; font-weight: 600; color: var(--text-primary); }
.perm-option-desc { font-size: 12px; color: var(--text-muted); line-height: 1.45; }

/* Guide & Settings */
.endpoint-box {
  padding: 12px 14px;
  border-radius: 10px;
  background: var(--bg-subtle);
  border: 1px solid var(--border-subtle);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.endpoint-tag { font-size: 11.5px; font-weight: 600; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.04em; }
.endpoint-url { flex: 1; min-width: 180px; font-size: 13.5px; font-weight: 600; color: var(--text-primary); word-break: break-all; }
.code-block { border-radius: 10px; border: 1px solid var(--border-subtle); background: var(--code-bg); overflow: hidden; }
.code-block-header { padding: 7px 12px; border-bottom: 1px solid var(--border-subtle); background: var(--bg-subtle); display: flex; align-items: center; justify-content: space-between; font-size: 12px; color: var(--text-muted); }
.code-block pre { margin: 0; padding: 12px 14px; overflow-x: auto; font-family: 'JetBrains Mono', 'Cascadia Code', ui-monospace, Consolas, monospace; font-size: 12.5px; line-height: 1.6; }
.steps-list { margin: 0; padding-left: 19px; display: flex; flex-direction: column; gap: 7px; color: var(--text-secondary); font-size: 13.5px; line-height: 1.6; }
.inline-link { border: none; background: transparent; padding: 0; color: var(--accent); font-weight: 500; cursor: pointer; }
.inline-link:hover { text-decoration: underline; }

.switch-rows { display: flex; flex-direction: column; }
.switch-row { padding: 16px 18px; border-bottom: 1px solid var(--border-subtle); display: flex; align-items: center; justify-content: space-between; gap: 18px; }
.switch-row:last-child { border-bottom: none; }
.switch-info { display: flex; flex-direction: column; gap: 4px; max-width: 680px; }
.switch-title-line { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.switch-title { font-size: 14px; font-weight: 600; color: var(--text-primary); }
.switch-desc { font-size: 12.5px; color: var(--text-muted); line-height: 1.55; }
.save-bar { padding: 14px 18px; display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }

.empty-state { padding: 40px 20px; text-align: center; color: var(--text-muted); display: flex; flex-direction: column; align-items: center; gap: 8px; }
.empty-state-icon { width: 42px; height: 42px; border-radius: 12px; background: var(--accent-soft); display: flex; align-items: center; justify-content: center; color: var(--accent); margin-bottom: 4px; }
.empty-state-icon svg { width: 19px; height: 19px; }
.empty-state-title { font-size: 14px; font-weight: 600; color: var(--text-primary); }
.empty-state-desc { font-size: 12.5px; max-width: 380px; }

/* Modals & Toast */
.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 60;
  background: var(--backdrop);
  -webkit-backdrop-filter: blur(4px);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}
.modal-panel {
  width: 100%;
  max-width: 620px;
  max-height: min(88vh, 760px);
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: 16px;
  box-shadow: var(--shadow-lg);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.modal-panel.modal-sm { max-width: 440px; }
.modal-header { padding: 18px 22px 12px; display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.modal-title { margin: 0; font-size: 16px; font-weight: 600; }
.modal-subtitle { margin: 3px 0 0; font-size: 12.5px; color: var(--text-muted); }
.modal-body { padding: 8px 22px 18px; overflow-y: auto; display: flex; flex-direction: column; gap: 14px; }
.modal-footer { padding: 12px 22px 16px; border-top: 1px solid var(--border-subtle); display: flex; align-items: center; justify-content: flex-end; gap: 8px; }

.toast-stack { position: fixed; top: 16px; left: 50%; transform: translateX(-50%); z-index: 90; display: flex; flex-direction: column; gap: 8px; pointer-events: none; }
.toast-item {
  pointer-events: auto;
  padding: 9px 15px;
  border-radius: 999px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  box-shadow: var(--shadow-md);
  font-size: 13px;
  font-weight: 500;
  color: var(--text-primary);
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.toast-item.error { border-color: var(--danger-border); color: var(--danger); }
.toast-item.success { border-color: var(--success-border); color: var(--success); }

/* Login Page (Mail Hub MCP LoginView 1:1) */
.login-page {
  min-height: 100vh;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 24px 16px;
  position: relative;
  background:
    radial-gradient(45vmax 40vmax at -6% 2%, color-mix(in srgb, var(--mh-accent) 32%, transparent), transparent 70%),
    radial-gradient(40vmax 36vmax at 6% 100%, color-mix(in srgb, #a78bfa 28%, transparent), transparent 70%),
    radial-gradient(36vmax 32vmax at 100% -4%, color-mix(in srgb, #5eead4 22%, transparent), transparent 70%),
    var(--bg-canvas);
}
.theme-corner { position: fixed; top: 16px; right: 16px; }
.login-card {
  width: 100%;
  max-width: 420px;
  padding: 30px 28px 26px;
  border-radius: 20px;
  background: var(--bg-surface);
  border: 1px solid var(--mh-glass-border);
  box-shadow: var(--mh-glass-shadow), 0 0 0 1px var(--mh-glass-edge);
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.login-head { display: flex; align-items: center; gap: 13px; }
.login-title { margin: 0; font-size: 20px; font-weight: 650; letter-spacing: -0.02em; }
.login-domain { margin: 2px 0 0; font-size: 12.5px; color: var(--text-muted); }
.login-cta { width: 100%; height: 42px; box-shadow: 0 8px 20px -8px color-mix(in srgb, var(--accent) 60%, transparent); }
.login-footnote { margin: 18px 0 0; font-size: 12px; color: var(--text-muted); }

/* Mobile Drawer */
.sidebar-backdrop { display: none; }
@media (max-width: 1080px) {
  .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .grid-2 { grid-template-columns: 1fr; }
}
@media (max-width: 860px) {
  .policy-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .app-shell { height: auto; min-height: 100dvh; overflow: visible; background: var(--bg-surface); }
  .sidebar {
    position: fixed; left: 8px; top: 8px; bottom: 8px; margin: 0;
    width: min(256px, calc(100vw - 48px));
    transform: translateX(calc(-100% - 20px));
    transition: transform 0.24s cubic-bezier(0.2, 0, 0, 1);
    box-shadow: var(--shadow-lg);
    background: color-mix(in srgb, var(--bg-surface) 90%, transparent);
  }
  .sidebar.open { transform: translateX(0); }
  .sidebar-backdrop.open { display: block; position: fixed; inset: 0; background: var(--backdrop); backdrop-filter: blur(3px); z-index: 25; }
  .main-column { margin: 0; border-radius: 0; border: none; box-shadow: none; overflow: visible; }
  .topbar { position: sticky; top: 0; z-index: 20; padding: 0 14px; }
  .content-scroll { overflow: visible; }
  .btn.mobile-menu-btn { display: inline-flex; }
  .content-container { padding: 16px 14px 32px; }
  .perm-grid { grid-template-columns: 1fr; }
}
@media (max-width: 540px) {
  .kpi-grid { grid-template-columns: 1fr; }
  .search-box { max-width: none; min-width: 0; width: 100%; }
  .sync-time { display: none; }
}
`;

export const CONSOLE_JS = `// Mail Hub MCP Unified Admin Console for ImgBed MCP
const THEME_KEY = 'imgbed-mcp-theme';
const ACCENT_KEY = 'imgbed-mcp.accent';
const GLASS_KEY = 'imgbed-mcp.glass';

const ACCENT_PRESETS = [
  { key: 'blue', label: '拂晓蓝' },
  { key: 'indigo', label: '靛蓝' },
  { key: 'purple', label: '酱紫' },
  { key: 'pink', label: '品红' },
  { key: 'orange', label: '日暮橙' },
  { key: 'green', label: '极光绿' },
  { key: 'cyan', label: '明青' },
  { key: 'slate', label: '石板灰' }
];

const PERM_META = {
  read: { label: '检索与下载', desc: '检索目录与标签、下载图片、生成直链/Markdown 及检查外链状态', danger: false },
  upload: { label: '上传图片', desc: '将 PNG、JPEG、GIF、WebP 图片上传到图床指定目录并返回外链', danger: false },
  tags: { label: '修改标签', desc: '对指定图片添加或移除标签，保留其余已有标签', danger: false },
  move: { label: '移动文件', desc: '移动单张图片到目标目录（受全局开关保护，旧外链可能失效）', danger: true }
};

const TOOL_CATALOG = [
  { scope: 'read', name: 'imgbed_list', desc: '按目录、文件名关键词和标签分页检索图床' },
  { scope: 'read', name: 'imgbed_download', desc: '下载 8 MiB 以内图片内容与直链（适合手机与桌面保存）' },
  { scope: 'read', name: 'imgbed_link', desc: '将相对文件 ID 转为直链和 Markdown 图片语法' },
  { scope: 'read', name: 'imgbed_check', desc: '匿名检查最多 10 个外链的 HTTP 状态与响应类型' },
  { scope: 'upload', name: 'imgbed_upload', desc: '上传 Base64 编码的 PNG / JPEG / GIF / WebP 图片' },
  { scope: 'tags', name: 'imgbed_tags', desc: '为单张图片增量添加或移除分类标签' },
  { scope: 'move', name: 'imgbed_move', desc: '移动单张图片到目标目录（需 confirm=true）' }
];

const SVG = {
  brand: '<path fill="currentColor" d="M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2m0 12 4.5-5.5 3.5 4 2.5-3L19 16zm10.5-8a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3"/>',
  dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>',
  book: '<path d="M2 4h6a4 4 0 0 1 4 4v12a3 3 0 0 0-3-3H2zm20 0h-6a4 4 0 0 0-4 4v12a3 3 0 0 1 3-3h7z"/>',
  logs: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  palette: '<circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c3.31 0 6-2.69 6-6 0-4.96-4.49-9-10-9z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
  trash: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  close: '<path d="M18 6 6 18M6 6l12 12"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  flask: '<path d="M10 2v7.31l-4.79 8.38A2 2 0 0 0 6.94 21h10.12a2 2 0 0 0 1.73-3.31L14 9.31V2M8.5 2h7M7 16h10"/>',
  arrow: '<path d="M7 17 17 7M7 7h10v10"/>'
};

const NAV_GROUPS = [
  { items: [{ id: 'dashboard', label: '仪表盘', icon: 'dashboard' }] },
  { title: '图床资源', items: [{ id: 'resources', label: '目录与工具', icon: 'folder' }] },
  { title: '授权与接入', items: [
    { id: 'clients', label: '客户端授权', icon: 'key' },
    { id: 'guide', label: '接入说明', icon: 'book' }
  ]},
  { title: '系统', items: [
    { id: 'logs', label: '调用日志', icon: 'logs' },
    { id: 'settings', label: '系统设置', icon: 'settings' }
  ]}
];
const ALL_TABS = NAV_GROUPS.flatMap(g => g.items);

const app = {
  theme: 'light',
  accent: 'blue',
  glass: true,
  boot: 'loading', // loading | login | ready
  state: null,
  tab: 'dashboard',
  sidebarOpen: false,
  appearanceOpen: false,
  clientFilter: 'all',
  guideTab: 'oauth',
  logQuery: '',
  logStatus: 'all',
  testResult: null,
  testing: false,
  settingsDraft: null,
  modal: null, // { type: 'client'|'token'|'revoke', ... }
  lastSync: null
};

function initAppearance() {
  try {
    const t = localStorage.getItem(THEME_KEY);
    app.theme = (t === 'light' || t === 'dark') ? t : (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    const a = localStorage.getItem(ACCENT_KEY);
    if (a && ACCENT_PRESETS.some(p => p.key === a)) app.accent = a;
    app.glass = localStorage.getItem(GLASS_KEY) !== 'off';
  } catch {}
  syncRootAttrs();
}

function syncRootAttrs() {
  const root = document.documentElement;
  root.setAttribute('data-theme', app.theme);
  root.setAttribute('data-accent', app.accent);
  root.setAttribute('data-glass', app.glass ? 'on' : 'off');
}

function readInitialTab() {
  const hash = location.hash.replace(/^#\\/?/, '').trim();
  if (ALL_TABS.some(t => t.id === hash)) return hash;
  if (location.pathname === '/admin/clients') return 'clients';
  if (location.pathname === '/admin/access') return 'resources';
  return 'dashboard';
}

function svgEl(name, fillNone = true) {
  const wrap = document.createElement('span');
  wrap.innerHTML = '<svg viewBox="0 0 24 24" ' + (fillNone && name !== 'brand' ? 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"' : 'fill="none"') + ' aria-hidden="true">' + (SVG[name] || '') + '</svg>';
  return wrap.firstElementChild;
}

function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v === true) node.setAttribute(k, '');
    else node.setAttribute(k, String(v));
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function toast(msg, kind = '') {
  let stack = document.querySelector('.toast-stack');
  if (!stack) {
    stack = h('div', { class: 'toast-stack', 'aria-live': 'polite' });
    document.body.append(stack);
  }
  const item = h('div', { class: 'toast-item ' + kind }, msg);
  stack.append(item);
  setTimeout(() => item.remove(), 2800);
}

async function copyText(text, label = '内容') {
  try {
    await navigator.clipboard.writeText(text);
    toast('已复制' + label, 'success');
    return true;
  } catch {
    const input = h('textarea', { readonly: true }, text);
    document.body.append(input);
    input.select();
    document.execCommand?.('copy');
    input.remove();
    toast('请手动复制' + label);
    return false;
  }
}

function fmtTime(ms) {
  if (!ms) return '—';
  return new Intl.DateTimeFormat('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(ms));
}

async function api(path, body) {
  const opts = {
    method: body !== undefined ? 'POST' : 'GET',
    credentials: 'same-origin',
    headers: {}
  };
  if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    if (app.state?.csrf) opts.headers['x-csrf-token'] = app.state.csrf;
    opts.body = JSON.stringify(body);
  }
  const res = await fetch('/admin/api/' + path, opts);
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== 'login') {
    app.state = null;
    app.boot = 'login';
    render();
    throw new Error('会话已过期，请重新登录');
  }
  if (!res.ok) throw new Error(data.message || data.error || ('请求失败 (' + res.status + ')'));
  return data;
}

async function loadState(silent = false) {
  if (!silent && app.boot !== 'ready') {
    app.boot = 'loading';
    render();
  }
  try {
    const data = await api('state');
    app.state = data;
    app.lastSync = Date.now();
    app.settingsDraft = {
      enabled: Boolean(data.settings.enabled),
      allowMove: Boolean(data.settings.allowMove),
      defaultScopes: [...(data.settings.defaultScopes || ['read'])],
      defaultPrefix: data.settings.defaultPrefix || ''
    };
    app.boot = 'ready';
  } catch (err) {
    if (app.boot !== 'login') {
      toast(err.message || '加载失败', 'error');
    }
  }
  render();
}

function navigate(tab) {
  app.tab = tab;
  app.sidebarOpen = false;
  app.appearanceOpen = false;
  const targetPath = tab === 'clients' ? '/admin/clients' : tab === 'resources' ? '/admin/access' : '/admin';
  history.replaceState(null, '', targetPath + '#/' + tab);
  render();
}

function toggleTheme() {
  app.theme = app.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem(THEME_KEY, app.theme); } catch {}
  syncRootAttrs();
  render();
}

function setAccent(key) {
  app.accent = key;
  try { localStorage.setItem(ACCENT_KEY, key); } catch {}
  syncRootAttrs();
  render();
}

function setGlass(on) {
  app.glass = on;
  try { if (on) localStorage.removeItem(GLASS_KEY); else localStorage.setItem(GLASS_KEY, 'off'); } catch {}
  syncRootAttrs();
  render();
}

function renderLogin() {
  const host = location.host || 'imgmcp.uov.me';
  const pwInput = h('input', { class: 'input', type: 'password', name: 'password', required: true, autofocus: true, autocomplete: 'current-password', placeholder: '输入 ImgBed MCP 网关管理员密码...' });
  const errBox = h('div', { class: 'callout callout-danger', hidden: true });
  const submitBtn = h('button', { class: 'btn btn-primary btn-lg login-cta', type: 'submit' }, '登录管理控制台');

  const form = h('form', {
    class: 'login-card',
    onSubmit: async (e) => {
      e.preventDefault();
      errBox.hidden = true;
      submitBtn.disabled = true;
      submitBtn.textContent = '正在验证...';
      try {
        await api('login', { password: pwInput.value });
        const ret = new URLSearchParams(location.search).get('return');
        if (ret && (ret.startsWith('/authorize?') || ret.startsWith('/oauth/authorize?'))) {
          location.assign(ret);
          return;
        }
        toast('登录成功', 'success');
        await loadState(false);
      } catch (err) {
        errBox.textContent = err.message || '密码错误';
        errBox.hidden = false;
        submitBtn.disabled = false;
        submitBtn.textContent = '登录管理控制台';
      }
    }
  },
    h('div', { class: 'login-head' },
      h('span', { class: 'app-logo-mark lg' }, svgEl('brand', false)),
      h('div', {},
        h('h1', { class: 'login-title' }, 'ImgBed MCP'),
        h('p', { class: 'login-domain mono' }, host)
      )
    ),
    h('div', { class: 'callout callout-info' },
      svgEl('shield'),
      h('div', {}, '统一管理图床 OAuth 2.1 网页授权、手机与桌面 Bearer 令牌、目录隔离及调用日志。')
    ),
    h('div', { class: 'field' },
      h('label', { class: 'field-label' }, '管理员密码'),
      pwInput
    ),
    errBox,
    submitBtn
  );

  return h('div', { class: 'login-page' },
    h('button', {
      type: 'button',
      class: 'btn btn-ghost btn-icon theme-corner',
      'aria-label': app.theme === 'dark' ? '切换浅色主题' : '切换深色主题',
      onClick: toggleTheme
    }, svgEl(app.theme === 'dark' ? 'sun' : 'moon')),
    form,
    h('p', { class: 'login-footnote' }, '统一图床 MCP 网关 · 仅限授权管理员')
  );
}

async function runProbe() {
  app.testing = true;
  render();
  try {
    const res = await api('test', {});
    app.testResult = res;
    if (res.ok) toast('连接正常，图床列表可读取', 'success');
    else toast(res.message || '连接失败，请检查图床地址与令牌', 'error');
    await loadState(true);
  } catch (err) {
    app.testResult = { ok: false, message: err.message };
    toast(err.message, 'error');
  } finally {
    app.testing = false;
    render();
  }
}

function renderDashboard() {
  const s = app.state;
  const activeClients = s.clients.filter(c => c.enabled);
  const enabledTools = TOOL_CATALOG.filter(t => s.serverScopes.includes(t.scope));
  const recentLogs = (s.logs || []).slice(0, 6);

  return h('div', { class: 'view-stack' },
    h('section', { class: 'card status-strip' },
      h('div', { class: 'status-strip-left' },
        h('div', { class: 'status-badges' },
          h('span', { class: 'badge ' + (s.settings.enabled ? 'badge-success' : 'badge-warning') },
            h('span', { class: 'status-dot ' + (s.settings.enabled ? 'on' : 'off') }),
            s.settings.enabled ? 'MCP 服务已启用' : 'MCP 服务已暂停'
          ),
          h('span', { class: 'badge badge-accent' }, 'OAuth 2.1 免密直连已启用'),
          h('span', { class: 'badge ' + (s.settings.allowMove ? 'badge-warning' : 'badge-info') },
            s.settings.allowMove ? '全局移动文件：已允许' : '全局移动文件：已锁定'
          )
        ),
        h('div', { class: 'endpoint-inline' },
          h('span', { class: 'endpoint-label' }, '服务地址'),
          h('code', { id: 'endpoint-code', class: 'mono endpoint-value' }, s.endpoint),
          h('button', { id: 'copy-endpoint', type: 'button', class: 'btn btn-ghost btn-sm', onClick: () => copyText(s.endpoint, ' MCP 地址') },
            svgEl('copy'), h('span', {}, '复制地址')
          )
        )
      ),
      h('div', { class: 'status-strip-actions' },
        h('button', { type: 'button', class: 'btn btn-sm', disabled: app.testing, onClick: runProbe },
          svgEl('flask'), h('span', {}, app.testing ? '检测中...' : '检测图床连接')
        ),
        h('button', { type: 'button', class: 'btn btn-sm', onClick: () => navigate('guide') },
          h('span', {}, '接入说明'), svgEl('arrow')
        ),
        h('button', { type: 'button', class: 'btn btn-primary btn-sm', onClick: () => { navigate('clients'); openCreateModal(); } },
          svgEl('plus'), h('span', {}, '新建客户端令牌')
        )
      )
    ),

    h('section', { class: 'kpi-grid' },
      h('div', { class: 'kpi-card clickable', onClick: () => navigate('logs') },
        h('div', { class: 'kpi-head' }, h('span', {}, '今日工具调用'), svgEl('activity')),
        h('div', { class: 'kpi-value' }, String(s.stats.callsToday)),
        h('div', { class: 'kpi-meta' }, '累计记录 ' + s.logs.length + ' 条审计日志')
      ),
      h('div', { class: 'kpi-card clickable', onClick: () => navigate('clients') },
        h('div', { class: 'kpi-head' }, h('span', {}, '有效客户端授权'), svgEl('key')),
        h('div', { class: 'kpi-value' }, activeClients.length + ' / ' + s.clients.length),
        h('div', { class: 'kpi-meta' }, 'OAuth ' + s.clients.filter(c => c.kind === 'oauth').length + ' · Bearer 令牌 ' + s.clients.filter(c => c.kind === 'token').length)
      ),
      h('div', { class: 'kpi-card clickable', onClick: () => navigate('resources') },
        h('div', { class: 'kpi-head' }, h('span', {}, '服务端权限模式'), svgEl('shield')),
        h('div', { class: 'kpi-value' }, s.serverScopes.length > 1 ? '可读写' : '只读'),
        h('div', { class: 'kpi-meta' }, '根目录：' + (s.serverPrefix || '全部目录'))
      ),
      h('div', { class: 'kpi-card clickable', onClick: () => navigate('resources') },
        h('div', { class: 'kpi-head' }, h('span', {}, '已开放 MCP 工具'), svgEl('folder')),
        h('div', { class: 'kpi-value' }, String(enabledTools.length)),
        h('div', { class: 'kpi-meta' }, s.channel ? ('上传渠道：' + s.channel) : '未配置上传渠道')
      )
    ),

    h('section', { class: 'grid-2' },
      h('div', { class: 'card' },
        h('div', { class: 'card-header' },
          h('div', {},
            h('h2', { class: 'card-title' }, svgEl('key'), h('span', {}, '最近授权客户端')),
            h('p', { class: 'card-subtitle' }, '统一管理 OAuth 2.1 网页登录与手机/桌面 Bearer 令牌')
          ),
          h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onClick: () => navigate('clients') }, h('span', {}, '管理全部'), svgEl('arrow'))
        ),
        s.clients.length === 0
          ? h('div', { class: 'empty-state' },
              h('div', { class: 'empty-state-icon' }, svgEl('key')),
              h('div', { class: 'empty-state-title' }, '暂无已授权客户端'),
              h('div', { class: 'empty-state-desc' }, '可在 ChatGPT / Claude / Gemini 中通过 OAuth 直接登录，或新建设备令牌。')
            )
          : h('div', { class: 'list-rows' },
              s.clients.slice(0, 5).map(c => h('div', { class: 'list-row' },
                h('div', { class: 'list-row-main' },
                  h('div', { class: 'list-row-title truncate' }, c.name),
                  h('div', { class: 'list-row-meta' },
                    h('span', {}, c.kind === 'oauth' ? 'OAuth 2.1' : 'Bearer 令牌'),
                    h('span', {}, '·'),
                    h('span', {}, c.permissions.map(p => PERM_META[p]?.label || p).join('、'))
                  )
                ),
                h('div', { class: 'list-row-right' },
                  h('span', { class: 'badge ' + (c.enabled ? 'badge-success' : 'badge-warning') }, c.enabled ? '已启用' : '已停用'),
                  h('span', { class: 'row-time num' }, '有效至 ' + new Date(c.expires).toISOString().slice(0, 10))
                )
              ))
            )
      ),
      h('div', { class: 'card' },
        h('div', { class: 'card-header' },
          h('div', {},
            h('h2', { class: 'card-title' }, svgEl('logs'), h('span', {}, '最近调用日志')),
            h('p', { class: 'card-subtitle' }, '最近的工具调用与管理操作（不含密钥和图片数据）')
          ),
          h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onClick: () => navigate('logs') }, h('span', {}, '查看全部'), svgEl('arrow'))
        ),
        recentLogs.length === 0
          ? h('div', { class: 'empty-state' },
              h('div', { class: 'empty-state-icon' }, svgEl('activity')),
              h('div', { class: 'empty-state-title' }, '暂无调用记录'),
              h('div', { class: 'empty-state-desc' }, '客户端发起 MCP 工具调用或执行管理操作后将自动记录。')
            )
          : h('div', { class: 'list-rows' },
              recentLogs.map(l => h('div', { class: 'list-row' },
                h('div', { class: 'list-row-main' },
                  h('div', { class: 'list-row-title mono truncate' }, l.tool),
                  h('div', { class: 'list-row-meta truncate' }, '客户端：' + (l.client || '—'))
                ),
                h('div', { class: 'list-row-right' },
                  h('span', { class: 'badge ' + (l.ok ? 'badge-success' : 'badge-danger') }, l.ok ? '成功' : '失败'),
                  h('span', { class: 'row-time num' }, fmtTime(l.created))
                )
              ))
            )
      )
    ),

    h('section', { class: 'card' },
      h('div', { class: 'card-header' },
        h('h2', { class: 'card-title' }, '当前运行参数概览'),
        s.origin ? h('a', { class: 'badge badge-info', href: s.origin, target: '_blank', rel: 'noopener noreferrer' }, '上游图床 ' + s.upstreamHost + ' ↗') : null
      ),
      h('div', { class: 'policy-grid' },
        h('div', { class: 'policy-item' }, h('span', { class: 'policy-label' }, '上游图床站点'), h('span', { class: 'policy-val mono' }, s.upstreamHost || '—')),
        h('div', { class: 'policy-item' }, h('span', { class: 'policy-label' }, '根目录前缀'), h('span', { class: 'policy-val mono' }, s.serverPrefix || '全部目录')),
        h('div', { class: 'policy-item' }, h('span', { class: 'policy-label' }, '上传存储渠道'), h('span', { class: 'policy-val mono' }, s.channel || '未启用')),
        h('div', { class: 'policy-item' }, h('span', { class: 'policy-label' }, '静态根密钥'), h('span', { class: 'policy-val' }, s.hasStaticKey ? '已配置 (.env)' : '未配置'))
      )
    )
  );
}

function renderResources() {
  const s = app.state;
  return h('div', { class: 'content-stack' },
    h('section', { class: 'card' },
      h('div', { class: 'card-header' },
        h('div', {},
          h('h2', { class: 'card-title' }, svgEl('folder'), h('span', {}, '上游图床与可授权范围')),
          h('p', { class: 'card-subtitle' }, '服务端环境变量决定了所有客户端可被授予的最大权限上限')
        ),
        h('button', { type: 'button', class: 'btn btn-primary btn-sm', disabled: app.testing, onClick: runProbe },
          svgEl('flask'), h('span', {}, app.testing ? '正在检测...' : '立即检测图床连接')
        )
      ),
      h('div', { class: 'list-rows' },
        h('div', { class: 'list-row' },
          h('div', { class: 'list-row-main' }, h('div', { class: 'list-row-title' }, '上游图床地址'), h('div', { class: 'list-row-meta' }, 'CloudFlare-ImgBed 实例地址')),
          s.origin ? h('a', { class: 'mono', href: s.origin, target: '_blank', rel: 'noopener noreferrer' }, s.origin + ' ↗') : h('span', {}, '—')
        ),
        h('div', { class: 'list-row' },
          h('div', { class: 'list-row-main' }, h('div', { class: 'list-row-title' }, '服务端根目录范围'), h('div', { class: 'list-row-meta' }, '每个客户端还可在其下进一步限定子目录')),
          h('span', { class: 'badge badge-accent mono' }, s.serverPrefix || '全部目录（根）')
        ),
        ...Object.entries(PERM_META).map(([key, meta]) => h('div', { class: 'list-row' },
          h('div', { class: 'list-row-main' },
            h('div', { class: 'list-row-title' }, meta.label + ' (' + key + ')'),
            h('div', { class: 'list-row-meta' }, meta.desc)
          ),
          s.serverScopes.includes(key)
            ? h('span', { class: 'badge badge-success' }, '已开放')
            : h('span', { class: 'badge' }, '服务端未开放')
        ))
      )
    ),
    h('section', { class: 'card' },
      h('div', { class: 'card-header' },
        h('div', {},
          h('h2', { class: 'card-title' }, 'MCP 工具目录'),
          h('p', { class: 'card-subtitle' }, '客户端只会看到其被授予权限所对应的工具')
        )
      ),
      h('div', { class: 'table-wrap' },
        h('table', { class: 'data-table' },
          h('thead', {}, h('tr', {}, h('th', {}, '工具名称'), h('th', {}, '所需权限'), h('th', {}, '服务端状态'), h('th', {}, '功能说明'))),
          h('tbody', {}, TOOL_CATALOG.map(t => {
            const on = s.serverScopes.includes(t.scope);
            return h('tr', {},
              h('td', {}, h('code', { class: 'mono' }, t.name)),
              h('td', {}, h('span', { class: 'badge badge-accent mono' }, t.scope)),
              h('td', {}, h('span', { class: 'badge ' + (on ? 'badge-success' : '') }, on ? '可用' : '未启用')),
              h('td', {}, t.desc)
            );
          }))
        )
      )
    )
  );
}

function openCreateModal() {
  app.modal = {
    type: 'client',
    editing: null,
    name: '',
    kind: 'token',
    permissions: [...(app.state.settings.defaultScopes || ['read'])],
    subPrefix: app.state.settings.defaultPrefix || '',
    enabled: true,
    submitting: false
  };
  render();
}

function openEditModal(client) {
  app.modal = {
    type: 'client',
    editing: client,
    name: client.name,
    kind: client.kind,
    permissions: [...client.permissions],
    subPrefix: client.subPrefix || '',
    enabled: Boolean(client.enabled),
    submitting: false
  };
  render();
}

function renderClients() {
  const s = app.state;
  const list = s.clients.filter(c => app.clientFilter === 'all' || c.kind === app.clientFilter);
  const counts = {
    all: s.clients.length,
    oauth: s.clients.filter(c => c.kind === 'oauth').length,
    token: s.clients.filter(c => c.kind === 'token').length
  };

  return h('div', { class: 'view-stack' },
    h('div', { class: 'toolbar' },
      h('div', { class: 'toolbar-group' },
        h('div', { class: 'segmented', role: 'tablist', 'aria-label': '客户端类型筛选' },
          [['all', '全部', counts.all], ['oauth', 'OAuth 授权', counts.oauth], ['token', 'Bearer 令牌', counts.token]].map(([id, label, cnt]) =>
            h('button', {
              type: 'button',
              class: 'segmented-btn' + (app.clientFilter === id ? ' active' : ''),
              onClick: () => { app.clientFilter = id; render(); }
            }, h('span', {}, label), h('span', { class: 'segmented-count' }, String(cnt)))
          )
        ),
        h('span', { class: 'badge ' + (s.settings.allowMove ? 'badge-warning' : 'badge-info') },
          s.settings.allowMove ? '全局移动文件：已开启' : '全局移动文件：默认锁定'
        )
      ),
      h('button', { type: 'button', class: 'btn btn-primary', onClick: openCreateModal },
        svgEl('plus'), h('span', {}, '新建客户端令牌')
      )
    ),

    h('div', { class: 'card' },
      list.length === 0
        ? h('div', { class: 'empty-state' },
            h('div', { class: 'empty-state-icon' }, svgEl('key')),
            h('div', { class: 'empty-state-title' }, '暂无匹配的客户端授权'),
            h('div', { class: 'empty-state-desc' }, '支持在 ChatGPT / Claude / Gemini 中直接通过 OAuth 2.1 免填密钥登录，或点击右上角为手机与桌面客户端签发独立 Bearer 令牌。')
          )
        : h('div', { class: 'client-list' },
            list.map(c => h('div', { class: 'client-row' + (c.enabled ? '' : ' disabled') },
              h('div', { class: 'client-main' },
                h('div', { class: 'client-title-line' },
                  h('span', { class: 'client-name' }, c.name),
                  h('span', { class: 'badge ' + (c.kind === 'oauth' ? 'badge-info' : 'badge-accent') }, c.kind === 'oauth' ? 'OAuth 2.1' : 'Bearer 令牌'),
                  h('span', { class: 'badge ' + (c.enabled ? 'badge-success' : 'badge-warning') }, c.enabled ? '已启用' : '已停用'),
                  h('span', { class: 'badge mono' }, '目录：' + (c.effectivePrefix || '全部目录'))
                ),
                h('div', { class: 'client-perms' },
                  c.permissions.map(p => h('span', {
                    class: 'badge ' + (p === 'move' ? (s.settings.allowMove ? 'badge-danger' : 'badge-warning') : '')
                  }, h('span', { class: 'mono' }, p), h('span', {}, PERM_META[p]?.label || p)))
                ),
                h('div', { class: 'client-meta' },
                  c.callbackHost ? h('span', {}, '回调主机：' + c.callbackHost + ' · ') : null,
                  h('span', { class: 'num' }, '有效期至 ' + new Date(c.expires).toISOString().slice(0, 10)),
                  h('span', {}, '·'),
                  h('span', { class: 'mono' }, 'ID: ' + c.id.slice(0, 12))
                )
              ),
              h('div', { class: 'client-actions' },
                h('button', { type: 'button', class: 'btn btn-sm', onClick: () => openEditModal(c) }, svgEl('edit'), h('span', {}, '编辑权限')),
                h('button', {
                  type: 'button',
                  class: 'btn btn-sm',
                  onClick: async () => {
                    try {
                      await api('clients/update', {
                        id: c.id,
                        kind: c.kind,
                        name: c.name,
                        permissions: c.permissions,
                        subPrefix: c.subPrefix || '',
                        enabled: !c.enabled
                      });
                      toast(c.enabled ? '已停用客户端' : '已启用客户端', 'success');
                      await loadState(true);
                    } catch (err) { toast(err.message, 'error'); }
                  }
                }, h('span', {}, c.enabled ? '停用' : '启用')),
                c.kind === 'token' ? h('button', {
                  type: 'button',
                  class: 'btn btn-sm',
                  onClick: async () => {
                    if (!confirm('旧令牌将立即失效，确认重置「' + c.name + '」的令牌？')) return;
                    try {
                      const res = await api('clients/rotate', { id: c.id });
                      app.modal = { type: 'token', name: c.name, token: res.token };
                      toast('已生成新令牌', 'success');
                      await loadState(true);
                    } catch (err) { toast(err.message, 'error'); }
                  }
                }, svgEl('refresh'), h('span', {}, '重置令牌')) : null,
                h('button', {
                  type: 'button',
                  class: 'btn btn-danger-ghost btn-sm',
                  onClick: () => { app.modal = { type: 'revoke', client: c, submitting: false }; render(); }
                }, svgEl('trash'), h('span', {}, '吊销'))
              )
            ))
          )
    )
  );
}

function renderGuide() {
  const s = app.state;
  const bearerJson = JSON.stringify({ mcpServers: { imgbed: { url: s.endpoint, headers: { Authorization: 'Bearer <在此替换为客户端令牌>' } } } }, null, 2);
  const oauthJson = JSON.stringify({ mcpServers: { imgbed: { url: s.endpoint } } }, null, 2);
  const curlCmd = [
    'curl -X POST "' + s.endpoint + '" \\\\',
    '  -H "Accept: application/json, text/event-stream" -H "Content-Type: application/json" \\\\',
    '  -H "Authorization: Bearer <在此替换为客户端令牌>" \\\\',
    '  -d \\'{"jsonrpc":"2.0","id":1,"method":"tools/list"}\\''
  ].join('\\n');

  return h('div', { class: 'view-stack' },
    h('section', { class: 'card' },
      h('div', { class: 'card-header' },
        h('div', {},
          h('h2', { class: 'card-title' }, svgEl('flask'), h('span', {}, 'MCP 服务端点与连通性测试')),
          h('p', { class: 'card-subtitle' }, '支持 Streamable HTTP MCP 客户端，同时提供 OAuth 2.1 免填密钥直连与 Bearer 令牌接入')
        ),
        h('button', { type: 'button', class: 'btn btn-primary', disabled: app.testing, onClick: runProbe },
          svgEl('flask'), h('span', {}, app.testing ? '正在测试...' : '测试接口连通性')
        )
      ),
      h('div', { class: 'card-body view-stack' },
        h('div', { class: 'endpoint-box' },
          h('span', { class: 'endpoint-tag' }, 'MCP Endpoint'),
          h('code', { class: 'mono endpoint-url' }, s.endpoint),
          h('button', { type: 'button', class: 'btn btn-sm', onClick: () => copyText(s.endpoint, ' MCP 端点地址') }, svgEl('copy'), h('span', {}, '复制地址'))
        ),
        app.testResult ? h('div', { class: 'code-block' },
          h('div', { class: 'code-block-header' },
            h('span', { class: 'badge ' + (app.testResult.ok ? 'badge-success' : 'badge-danger') }, app.testResult.ok ? '测试成功' : '测试失败'),
            h('span', { class: 'mono' }, 'POST /admin/api/test · ' + (app.testResult.durationMs || 0) + ' ms')
          ),
          h('pre', {}, JSON.stringify(app.testResult, null, 2))
        ) : null
      )
    ),

    h('section', { class: 'card' },
      h('div', { class: 'card-header' },
        h('div', {},
          h('h2', { class: 'card-title' }, h('span', {}, '客户端接入配置')),
          h('p', { class: 'card-subtitle' }, '网页端 AI 优先使用 OAuth 2.1 免填密钥直接登录；手机与脚本使用独立 Bearer 令牌')
        ),
        h('div', { class: 'segmented' },
          h('button', { type: 'button', class: 'segmented-btn' + (app.guideTab === 'oauth' ? ' active' : ''), onClick: () => { app.guideTab = 'oauth'; render(); } }, 'OAuth 2.1（免密钥推荐）'),
          h('button', { type: 'button', class: 'segmented-btn' + (app.guideTab === 'bearer' ? ' active' : ''), onClick: () => { app.guideTab = 'bearer'; render(); } }, 'Bearer Token')
        )
      ),
      app.guideTab === 'oauth'
        ? h('div', { class: 'card-body' },
            h('ol', { class: 'steps-list' },
              h('li', {}, '在 ChatGPT 网页版、Claude、Gemini 网页版或 Codex CLI 中，直接填写远程 MCP 地址 ', h('code', { class: 'mono' }, s.endpoint), '，无需填写 Client ID 或 Client Secret。'),
              h('li', {}, '客户端会自动通过 RFC 9728 / RFC 8414 发现端点并完成动态注册（DCR + PKCE S256），随后弹出本网关授权确认页。'),
              h('li', {}, '勾选需要授予的权限（如检索下载、上传图片）并确认后，即可在 ', h('button', { type: 'button', class: 'inline-link', onClick: () => navigate('clients') }, '「客户端授权」'), ' 中随时增减权限、限定子目录或一键吊销。')
            ),
            h('div', { class: 'code-block' },
              h('div', { class: 'code-block-header' },
                h('span', {}, '支持 OAuth 自动发现的 MCP 配置'),
                h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onClick: () => copyText(oauthJson, ' OAuth 配置') }, svgEl('copy'), h('span', {}, '复制'))
              ),
              h('pre', {}, oauthJson)
            )
          )
        : h('div', { class: 'card-body' },
            h('ol', { class: 'steps-list' },
              h('li', {}, '前往 ', h('button', { type: 'button', class: 'inline-link', onClick: () => navigate('clients') }, '「客户端授权」'), ' 点击「新建客户端令牌」，按设备命名（如小米手机）并勾选所需权限与子目录。'),
              h('li', {}, '复制仅显示一次的令牌，填入客户端的 ', h('code', { class: 'mono' }, 'Authorization: Bearer <TOKEN>'), ' 请求头。')
            ),
            h('div', { class: 'code-block' },
              h('div', { class: 'code-block-header' },
                h('span', {}, 'MCP 客户端 JSON 配置示例'),
                h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onClick: () => copyText(bearerJson, ' JSON 配置') }, svgEl('copy'), h('span', {}, '复制'))
              ),
              h('pre', {}, bearerJson)
            ),
            h('div', { class: 'code-block' },
              h('div', { class: 'code-block-header' },
                h('span', {}, 'cURL 验证示例'),
                h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onClick: () => copyText(curlCmd, ' cURL 命令') }, svgEl('copy'), h('span', {}, '复制'))
              ),
              h('pre', {}, curlCmd)
            )
          )
    ),

    h('section', { class: 'card' },
      h('div', { class: 'card-header' }, h('h2', { class: 'card-title' }, '在常用客户端中连接')),
      h('div', { class: 'card-body' },
        h('ol', { class: 'steps-list' },
          h('li', {}, h('strong', {}, 'ChatGPT 网页版'), '：设置 → 应用/连接器 → 开发者模式 → 新建连接器，URL 填 ', h('code', { class: 'mono' }, s.endpoint), '，认证选 OAuth（Client ID / Secret 留空），在弹窗确认授权。'),
          h('li', {}, h('strong', {}, 'Claude / Gemini 网页版'), '：在 Connectors 或 Connected Apps → Custom apps 中填写上方 MCP 地址，直接走 OAuth 网页确认。'),
          h('li', {}, h('strong', {}, 'Codex CLI'), '：运行 ', h('code', { class: 'mono' }, 'codex mcp add imgbed --url ' + s.endpoint), '，再运行 ', h('code', { class: 'mono' }, 'codex mcp login imgbed'), ' 完成浏览器授权。'),
          h('li', {}, h('strong', {}, '小米手机 / RikkaHub / LobeHub'), '：在「客户端授权」新建独立设备令牌，传输方式选 Streamable HTTP，填写服务地址与 ', h('code', { class: 'mono' }, 'Authorization: Bearer imb_...'), '。')
        )
      )
    )
  );
}

function renderLogs() {
  const logs = app.state.logs || [];
  const okCount = logs.filter(l => l.ok).length;
  const failCount = logs.length - okCount;
  const q = app.logQuery.trim().toLowerCase();
  const filtered = logs.filter(l => {
    if (app.logStatus === 'ok' && !l.ok) return false;
    if (app.logStatus === 'fail' && l.ok) return false;
    if (!q) return true;
    return (l.tool || '').toLowerCase().includes(q) || (l.client || '').toLowerCase().includes(q);
  });

  return h('div', { class: 'view-stack' },
    h('div', { class: 'toolbar' },
      h('div', { class: 'toolbar-group' },
        h('div', { class: 'search-box' },
          svgEl('search'),
          h('input', {
            type: 'search',
            class: 'input',
            placeholder: '搜索工具名称或客户端...',
            value: app.logQuery,
            onInput: (e) => { app.logQuery = e.target.value; render(); }
          })
        ),
        h('div', { class: 'segmented' },
          [['all', '全部', logs.length], ['ok', '成功', okCount], ['fail', '失败', failCount]].map(([id, label, cnt]) =>
            h('button', {
              type: 'button',
              class: 'segmented-btn' + (app.logStatus === id ? ' active' : ''),
              onClick: () => { app.logStatus = id; render(); }
            }, h('span', {}, label), h('span', { class: 'segmented-count' }, String(cnt)))
          )
        )
      ),
      h('span', { class: 'badge num' }, '共 ' + filtered.length + ' 条')
    ),
    h('div', { class: 'card' },
      filtered.length === 0
        ? h('div', { class: 'empty-state' },
            h('div', { class: 'empty-state-icon' }, svgEl('logs')),
            h('div', { class: 'empty-state-title' }, logs.length === 0 ? '暂无调用日志' : '没有符合条件的日志'),
            h('div', { class: 'empty-state-desc' }, '所有 MCP 工具调用与管理变更均自动脱敏记录在此。')
          )
        : h('div', { class: 'table-wrap' },
            h('table', { class: 'data-table' },
              h('thead', {}, h('tr', {}, h('th', {}, '时间'), h('th', {}, '状态'), h('th', {}, '客户端'), h('th', {}, '调用工具 / 操作'))),
              h('tbody', {}, filtered.map(l => h('tr', {},
                h('td', { class: 'num' }, fmtTime(l.created)),
                h('td', {}, h('span', { class: 'badge ' + (l.ok ? 'badge-success' : 'badge-danger') }, l.ok ? '成功' : '失败')),
                h('td', {}, l.client || '—'),
                h('td', {}, h('code', { class: 'mono' }, l.tool))
              )))
            )
          )
    )
  );
}

function renderSettings() {
  const s = app.state;
  const d = app.settingsDraft;
  const dirty =
    d.enabled !== Boolean(s.settings.enabled) ||
    d.allowMove !== Boolean(s.settings.allowMove) ||
    d.defaultPrefix !== (s.settings.defaultPrefix || '') ||
    d.defaultScopes.slice().sort().join(',') !== (s.settings.defaultScopes || ['read']).slice().sort().join(',');

  return h('form', {
    class: 'view-stack',
    onSubmit: async (e) => {
      e.preventDefault();
      try {
        await api('settings', d);
        toast('设置已保存并立即生效', 'success');
        await loadState(true);
      } catch (err) { toast(err.message, 'error'); }
    }
  },
    h('section', { class: 'card' },
      h('div', { class: 'card-header' },
        h('div', {},
          h('h2', { class: 'card-title' }, '服务与安全开关'),
          h('p', { class: 'card-subtitle' }, '控制 MCP 接口总开关及移动文件（可能改变直链）的全局安全锁')
        )
      ),
      h('div', { class: 'switch-rows' },
        h('div', { class: 'switch-row' },
          h('div', { class: 'switch-info' },
            h('div', { class: 'switch-title' }, '启用 MCP 服务'),
            h('div', { class: 'switch-desc' }, '关闭后暂停所有外部 OAuth 与 Bearer 客户端对 /mcp 的调用，管理员仍可访问管理台。')
          ),
          h('button', { type: 'button', role: 'switch', class: 'switch', 'aria-checked': String(d.enabled), onClick: () => { d.enabled = !d.enabled; render(); } })
        ),
        h('div', { class: 'switch-row' },
          h('div', { class: 'switch-info' },
            h('div', { class: 'switch-title-line' },
              h('span', { class: 'switch-title' }, '允许移动图床文件（全局开关）'),
              h('span', { class: 'badge ' + (d.allowMove ? 'badge-warning' : 'badge-success') }, d.allowMove ? '已开启' : '已锁定')
            ),
            h('div', { class: 'switch-desc' }, '双重保护：仅当此全局开关开启，且客户端被单独授予 move 权限时才允许调用 imgbed_move。')
          ),
          h('button', { type: 'button', role: 'switch', class: 'switch danger', 'aria-checked': String(d.allowMove), onClick: () => { d.allowMove = !d.allowMove; render(); } })
        )
      )
    ),
    h('section', { class: 'card' },
      h('div', { class: 'card-header' },
        h('div', {},
          h('h2', { class: 'card-title' }, '新客户端默认授权偏好'),
          h('p', { class: 'card-subtitle' }, 'OAuth 授权确认页与新建客户端令牌弹窗的默认勾选值（默认最小只读权限）')
        )
      ),
      h('div', { class: 'card-body' },
        h('div', { class: 'field' },
          h('label', { class: 'field-label' }, '默认勾选权限'),
          h('div', { class: 'perm-grid' },
            s.serverScopes.map(sc => {
              const checked = d.defaultScopes.includes(sc);
              const meta = PERM_META[sc];
              return h('label', { class: 'perm-option' + (checked ? ' checked' : '') + (meta.danger ? ' danger' : '') },
                h('input', {
                  type: 'checkbox',
                  checked,
                  disabled: sc === 'read',
                  onChange: (e) => {
                    if (e.target.checked) d.defaultScopes = [...new Set([...d.defaultScopes, sc])];
                    else d.defaultScopes = d.defaultScopes.filter(x => x !== sc);
                    render();
                  }
                }),
                h('div', { class: 'perm-option-body' },
                  h('span', { class: 'perm-option-title' }, meta.label + ' (' + sc + ')'),
                  h('span', { class: 'perm-option-desc' }, meta.desc)
                )
              );
            })
          )
        ),
        h('div', { class: 'field' },
          h('label', { class: 'field-label' }, '默认子目录范围（可选）'),
          h('input', {
            type: 'text',
            class: 'input mono',
            placeholder: '留空表示允许访问 ' + (s.serverPrefix || '全部目录') + '，例如：blog/2026',
            value: d.defaultPrefix,
            onInput: (e) => { d.defaultPrefix = e.target.value; render(); }
          })
        )
      )
    ),
    h('div', { class: 'card save-bar' },
      dirty ? h('span', { class: 'badge badge-warning' }, '有未保存的修改') : h('span', { class: 'field-hint' }, '当前配置与服务端一致'),
      h('div', { class: 'toolbar-group' },
        h('button', {
          type: 'button',
          class: 'btn',
          disabled: !dirty,
          onClick: () => {
            app.settingsDraft = {
              enabled: Boolean(s.settings.enabled),
              allowMove: Boolean(s.settings.allowMove),
              defaultScopes: [...(s.settings.defaultScopes || ['read'])],
              defaultPrefix: s.settings.defaultPrefix || ''
            };
            render();
          }
        }, '还原'),
        h('button', { type: 'submit', class: 'btn btn-primary', disabled: !dirty }, '保存设置')
      )
    )
  );
}

function renderModal() {
  const m = app.modal;
  if (!m) return null;
  const s = app.state;

  if (m.type === 'token') {
    const headerVal = 'Authorization: Bearer ' + m.token;
    return h('div', { class: 'modal-backdrop', onClick: (e) => { if (e.target === e.currentTarget) { app.modal = null; render(); } } },
      h('div', { class: 'modal-panel modal-sm', role: 'dialog', 'aria-modal': 'true' },
        h('div', { class: 'modal-header' },
          h('div', {},
            h('h3', { class: 'modal-title' }, '请保存客户端令牌'),
            h('p', { class: 'modal-subtitle' }, '「' + m.name + '」的令牌仅在此次展示一次，服务端仅保存哈希摘要')
          )
        ),
        h('div', { class: 'modal-body' },
          h('div', { class: 'field' },
            h('label', { class: 'field-label' }, 'Bearer 访问令牌'),
            h('div', { class: 'endpoint-box' },
              h('code', { class: 'mono endpoint-url' }, m.token),
              h('button', { type: 'button', class: 'btn btn-primary btn-sm', onClick: () => copyText(m.token, '令牌') }, svgEl('copy'), h('span', {}, '复制令牌'))
            )
          ),
          h('div', { class: 'field' },
            h('label', { class: 'field-label' }, 'HTTP 请求头（手机 RikkaHub / Cursor 等）'),
            h('div', { class: 'endpoint-box' },
              h('code', { class: 'mono endpoint-url' }, headerVal),
              h('button', { type: 'button', class: 'btn btn-sm', onClick: () => copyText(headerVal, '请求头') }, svgEl('copy'), h('span', {}, '复制请求头'))
            )
          )
        ),
        h('div', { class: 'modal-footer' },
          h('button', { type: 'button', class: 'btn btn-primary', onClick: () => { app.modal = null; render(); } }, '我已妥善保存')
        )
      )
    );
  }

  if (m.type === 'revoke') {
    return h('div', { class: 'modal-backdrop', onClick: (e) => { if (e.target === e.currentTarget) { app.modal = null; render(); } } },
      h('div', { class: 'modal-panel modal-sm', role: 'dialog', 'aria-modal': 'true' },
        h('div', { class: 'modal-header' },
          h('div', {},
            h('h3', { class: 'modal-title' }, '吊销客户端授权'),
            h('p', { class: 'modal-subtitle' }, '吊销后「' + m.client.name + '」的访问令牌与刷新令牌将立即永久失效。')
          )
        ),
        h('div', { class: 'modal-footer' },
          h('button', { type: 'button', class: 'btn', onClick: () => { app.modal = null; render(); } }, '取消'),
          h('button', {
            type: 'button',
            class: 'btn btn-danger',
            disabled: m.submitting,
            onClick: async () => {
              m.submitting = true;
              render();
              try {
                await api('revoke', { id: m.client.id, kind: m.client.kind });
                app.modal = null;
                toast('已吊销客户端「' + m.client.name + '」', 'success');
                await loadState(true);
              } catch (err) {
                m.submitting = false;
                toast(err.message, 'error');
                render();
              }
            }
          }, m.submitting ? '正在吊销...' : '确认吊销')
        )
      )
    );
  }

  // Create or Edit Client Modal
  const isEdit = Boolean(m.editing);
  return h('div', { class: 'modal-backdrop', onClick: (e) => { if (e.target === e.currentTarget && !m.submitting) { app.modal = null; render(); } } },
    h('div', { class: 'modal-panel', role: 'dialog', 'aria-modal': 'true' },
      h('div', { class: 'modal-header' },
        h('div', {},
          h('h3', { class: 'modal-title' }, isEdit ? '客户端授权设置' : '新建客户端令牌'),
          h('p', { class: 'modal-subtitle' }, isEdit ? (m.editing.name + '（' + (m.kind === 'oauth' ? 'OAuth 2.1' : 'Bearer 令牌') + '）') : '为手机、桌面端或脚本签发独立 Bearer 令牌，仅展示一次')
        ),
        h('button', { type: 'button', class: 'btn btn-ghost btn-icon btn-sm', 'aria-label': '关闭窗口', onClick: () => { app.modal = null; render(); } }, svgEl('close'))
      ),
      h('form', {
        onSubmit: async (e) => {
          e.preventDefault();
          if (!m.name.trim()) { toast('请输入客户端名称', 'error'); return; }
          m.submitting = true;
          render();
          try {
            if (isEdit) {
              await api('clients/update', {
                id: m.editing.id,
                kind: m.kind,
                name: m.name.trim(),
                permissions: m.permissions,
                subPrefix: m.subPrefix.trim(),
                enabled: m.enabled
              });
              app.modal = null;
              toast('客户端授权已保存', 'success');
              await loadState(true);
            } else {
              const res = await api('clients', {
                name: m.name.trim(),
                permissions: m.permissions,
                subPrefix: m.subPrefix.trim()
              });
              const createdName = m.name.trim();
              app.modal = { type: 'token', name: createdName, token: res.token };
              toast('已创建客户端「' + createdName + '」', 'success');
              await loadState(true);
            }
          } catch (err) {
            m.submitting = false;
            toast(err.message, 'error');
            render();
          }
        }
      },
        h('div', { class: 'modal-body' },
          h('div', { class: 'field' },
            h('label', { class: 'field-label' }, '客户端名称'),
            h('input', {
              type: 'text',
              class: 'input',
              required: true,
              maxlength: '48',
              placeholder: '例如：小米手机、Codex、LobeHub',
              value: m.name,
              onInput: (e) => { m.name = e.target.value; }
            })
          ),
          h('div', { class: 'field' },
            h('label', { class: 'field-label' }, '功能权限（可随时自由增减）'),
            h('div', { class: 'perm-grid' },
              s.serverScopes.map(sc => {
                const checked = m.permissions.includes(sc);
                const meta = PERM_META[sc];
                return h('label', { class: 'perm-option' + (checked ? ' checked' : '') + (meta.danger ? ' danger' : '') },
                  h('input', {
                    type: 'checkbox',
                    checked,
                    disabled: sc === 'read',
                    onChange: (e) => {
                      if (e.target.checked) m.permissions = [...new Set([...m.permissions, sc])];
                      else m.permissions = m.permissions.filter(x => x !== sc);
                      render();
                    }
                  }),
                  h('div', { class: 'perm-option-body' },
                    h('span', { class: 'perm-option-title' }, meta.label + ' (' + sc + ')'),
                    h('span', { class: 'perm-option-desc' }, meta.desc)
                  )
                );
              })
            )
          ),
          h('div', { class: 'field' },
            h('label', { class: 'field-label' }, '子目录隔离范围（可选）'),
            h('input', {
              type: 'text',
              class: 'input mono',
              placeholder: '留空允许访问 ' + (s.serverPrefix || '全部目录') + '，或填相对子目录如 mobile/uploads',
              value: m.subPrefix,
              onInput: (e) => { m.subPrefix = e.target.value; }
            }),
            h('span', { class: 'field-hint' }, '填写后，该客户端的检索、下载、上传与移动都将限制在此子目录内。')
          )
        ),
        h('div', { class: 'modal-footer' },
          h('button', { type: 'button', class: 'btn', onClick: () => { app.modal = null; render(); } }, '取消'),
          h('button', { type: 'submit', class: 'btn btn-primary', disabled: m.submitting }, m.submitting ? '保存中...' : (isEdit ? '保存授权' : '生成令牌'))
        )
      )
    )
  );
}

function renderShell() {
  const s = app.state;
  const currentNav = ALL_TABS.find(t => t.id === app.tab) || ALL_TABS[0];
  const host = new URL(s.endpoint).host;

  let viewNode;
  if (app.tab === 'resources') viewNode = renderResources();
  else if (app.tab === 'clients') viewNode = renderClients();
  else if (app.tab === 'guide') viewNode = renderGuide();
  else if (app.tab === 'logs') viewNode = renderLogs();
  else if (app.tab === 'settings') viewNode = renderSettings();
  else viewNode = renderDashboard();

  return h('div', { class: 'app-shell' },
    h('div', { class: 'sidebar-backdrop' + (app.sidebarOpen ? ' open' : ''), onClick: () => { app.sidebarOpen = false; render(); } }),
    h('aside', { class: 'sidebar' + (app.sidebarOpen ? ' open' : '') },
      h('div', { class: 'sidebar-brand' },
        h('div', { class: 'brand-identity', role: 'button', tabindex: '0', onClick: () => navigate('dashboard') },
          h('span', { class: 'app-logo-mark' }, svgEl('brand', false)),
          h('div', { class: 'truncate' },
            h('div', { class: 'brand-title' }, 'ImgBed MCP'),
            h('div', { class: 'brand-sub mono truncate' }, host)
          )
        ),
        h('button', { type: 'button', class: 'btn btn-ghost btn-icon btn-sm mobile-menu-btn', 'aria-label': '关闭侧栏', onClick: () => { app.sidebarOpen = false; render(); } }, svgEl('close'))
      ),
      h('div', { class: 'sidebar-status' },
        h('span', { class: 'status-dot ' + (s.settings.enabled ? 'on' : 'off') }),
        h('span', {}, s.settings.enabled ? '网关运行中' : '网关已暂停')
      ),
      h('nav', { class: 'sidebar-nav', 'aria-label': '后台导航' },
        NAV_GROUPS.map(g => h('div', { class: 'nav-group' },
          g.title ? h('div', { class: 'nav-group-title' }, g.title) : null,
          g.items.map(item => h('button', {
            type: 'button',
            class: 'nav-item' + (app.tab === item.id ? ' active' : ''),
            'aria-current': app.tab === item.id ? 'page' : null,
            onClick: () => navigate(item.id)
          },
            svgEl(item.icon),
            h('span', { class: 'nav-item-label truncate' }, item.label),
            item.id === 'clients' && s.clients.length > 0 ? h('span', { class: 'nav-badge' }, String(s.clients.filter(c => c.enabled).length)) : null
          ))
        ))
      ),
      app.appearanceOpen ? h('div', { class: 'appearance-popover' },
        h('div', { class: 'appearance-pop-head' },
          h('span', {}, '外观设置'),
          h('button', { type: 'button', class: 'btn btn-ghost btn-icon btn-sm', 'aria-label': '关闭外观设置', onClick: () => { app.appearanceOpen = false; render(); } }, svgEl('close'))
        ),
        h('div', { class: 'appearance-section' },
          h('span', { class: 'appearance-label' }, '主题色'),
          h('div', { class: 'swatch-row' },
            ACCENT_PRESETS.map(p => h('button', {
              type: 'button',
              class: 'accent-swatch swatch-' + p.key + (app.accent === p.key ? ' on' : ''),
              title: p.label,
              'aria-label': p.label,
              onClick: () => setAccent(p.key)
            }, app.accent === p.key ? svgEl('check') : null))
          )
        ),
        h('div', { class: 'appearance-row-switch' },
          h('span', {}, '毛玻璃效果'),
          h('button', { type: 'button', role: 'switch', class: 'switch', 'aria-checked': String(app.glass), 'aria-label': '毛玻璃效果', onClick: () => setGlass(!app.glass) })
        )
      ) : null,
      h('div', { class: 'sidebar-footer' },
        h('div', { class: 'footer-row' },
          h('button', { type: 'button', class: 'nav-item footer-half', onClick: toggleTheme },
            svgEl(app.theme === 'dark' ? 'sun' : 'moon'),
            h('span', { class: 'nav-item-label truncate' }, app.theme === 'dark' ? '浅色' : '深色')
          ),
          h('button', { type: 'button', class: 'nav-item footer-half' + (app.appearanceOpen ? ' active' : ''), onClick: () => { app.appearanceOpen = !app.appearanceOpen; render(); } },
            svgEl('palette'),
            h('span', { class: 'nav-item-label truncate' }, '外观'),
            h('span', { class: 'accent-dot' })
          )
        ),
        h('button', {
          type: 'button',
          class: 'nav-item logout-btn',
          onClick: async () => {
            await api('logout', {}).catch(() => {});
            app.state = null;
            app.boot = 'login';
            toast('已退出管理员会话', 'success');
            render();
          }
        }, svgEl('logout'), h('span', { class: 'nav-item-label' }, '退出登录'))
      )
    ),
    h('div', { class: 'main-column' },
      h('header', { class: 'topbar' },
        h('div', { class: 'topbar-left' },
          h('button', { type: 'button', class: 'btn btn-ghost btn-icon btn-sm mobile-menu-btn', 'aria-label': '打开导航菜单', onClick: () => { app.sidebarOpen = true; render(); } }, svgEl('menu')),
          h('h1', { class: 'topbar-title truncate' }, currentNav.label)
        ),
        h('div', { class: 'topbar-right' },
          app.lastSync ? h('span', { class: 'sync-time num' }, fmtTime(app.lastSync)) : null,
          h('button', { type: 'button', class: 'btn btn-sm', onClick: () => loadState(true) }, svgEl('refresh'), h('span', {}, '刷新'))
        )
      ),
      h('div', { class: 'content-scroll' },
        h('main', { class: 'content-container' }, viewNode)
      )
    ),
    renderModal()
  );
}

function render() {
  const mount = document.getElementById('app');
  if (!mount) return;
  mount.replaceChildren(
    app.boot === 'login'
      ? renderLogin()
      : app.boot === 'ready' && app.state
        ? renderShell()
        : h('div', { class: 'login-page' }, h('div', { class: 'app-logo-mark lg' }, svgEl('brand', false)))
  );
}

initAppearance();
app.tab = readInitialTab();
window.addEventListener('hashchange', () => {
  const next = readInitialTab();
  if (next !== app.tab) { app.tab = next; render(); }
});
loadState(false);
`;

const ASSET_TAG = createHash("sha256")
  .update(CONSOLE_CSS)
  .update(CONSOLE_JS)
  .digest("hex")
  .slice(0, 12);

const CONSOLE_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "Referrer-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy":
    "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
};

export function consoleResponse(): Response {
  const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><title>ImgBed MCP 管理台</title><link rel="stylesheet" href="/admin/assets/app.css?v=${ASSET_TAG}"><script type="module" src="/admin/assets/app.js?v=${ASSET_TAG}"></script></head><body><div id="app"></div></body></html>`;
  return new Response(html, { headers: CONSOLE_HEADERS });
}

export function consoleAssetResponse(name: string, versioned: boolean): Response | undefined {
  const cache = versioned ? "public, max-age=31536000, immutable" : "no-cache";
  if (name === "app.css") {
    return new Response(CONSOLE_CSS, {
      headers: { "Content-Type": "text/css; charset=utf-8", "Cache-Control": cache },
    });
  }
  if (name === "app.js") {
    return new Response(CONSOLE_JS, {
      headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": cache },
    });
  }
  return undefined;
}

export function consentResponse(opts: {
  action: string;
  ticket: string;
  clientName: string;
  callback: string;
  redirectHost: string;
  isLoopback: boolean;
  serverPrefix: string;
  availableScopes: Scope[];
  defaultScopes: Scope[];
  defaultPrefix: string;
  loggedIn: boolean;
  error?: string;
}): Response {
  const nonce = randomBytes(18).toString("base64");
  const checks = opts.availableScopes
    .map((sc) => {
      const checked = sc === "read" || opts.defaultScopes.includes(sc);
      const disabled = sc === "read" ? " disabled" : "";
      const hiddenRead = sc === "read" ? `<input type="hidden" name="read" value="on">` : "";
      return `${hiddenRead}<label class="grant-row"><input type="checkbox" name="${sc}" value="on"${checked ? " checked" : ""}${disabled}><span><b>${esc(SCOPE_META[sc].label)}</b><small>${esc(SCOPE_META[sc].desc)}</small></span></label>`;
    })
    .join("");

  const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><title>授权 ImgBed MCP</title>
  <style nonce="${nonce}">
  :root{--accent:#1677ff;--bg:#f0f4fa;--surface:#ffffff;--subtle:#f7f8fa;--border:rgba(5,5,5,.08);--glass-border:rgba(255,255,255,.78);--text:#141414;--sec:rgba(17,24,39,.68);--muted:rgba(17,24,39,.46);--shadow:0 12px 32px rgba(17,24,39,.08),0 2px 6px rgba(17,24,39,.04);--warn-bg:#fffbe6;--warn-border:#ffe58f;--warn-text:#d46b08;--err-bg:#fff2f0;--err-border:#ffccc7;--err-text:#cf1322}
  @media(prefers-color-scheme:dark){:root{--bg:#0b0b0e;--surface:#141519;--subtle:#1b1d23;--border:rgba(255,255,255,.1);--glass-border:rgba(255,255,255,.1);--text:rgba(255,255,255,.92);--sec:rgba(255,255,255,.66);--muted:rgba(255,255,255,.46);--shadow:0 16px 40px rgba(0,0,0,.5);--warn-bg:rgba(250,173,20,.15);--warn-border:rgba(255,197,61,.3);--warn-text:#ffc53d;--err-bg:rgba(255,77,79,.16);--err-border:rgba(255,120,117,.32);--err-text:#ff7875}}
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px 16px;font:14px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei UI",system-ui,sans-serif;color:var(--text);background:radial-gradient(45vmax 40vmax at -6% 2%,rgba(22,119,255,.22),transparent 70%),radial-gradient(40vmax 36vmax at 6% 100%,rgba(167,139,250,.2),transparent 70%),radial-gradient(36vmax 32vmax at 100% -4%,rgba(94,234,212,.16),transparent 70%),var(--bg);overflow-wrap:anywhere;-webkit-font-smoothing:antialiased}
  .card{width:100%;max-width:450px;padding:28px 26px 24px;border-radius:20px;background:var(--surface);border:1px solid var(--glass-border);box-shadow:var(--shadow);display:flex;flex-direction:column;gap:14px}
  .brand{display:flex;align-items:center;gap:12px}
  .mark{width:38px;height:38px;border-radius:11px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;color:#fff;background:linear-gradient(135deg,#4d9bff 0%,#1677ff 100%);box-shadow:0 3px 8px rgba(22,119,255,.32),inset 0 1px 0 rgba(255,255,255,.28)}
  .brand-text{display:flex;flex-direction:column;line-height:1.25}
  .brand-text strong{font-size:15px;font-weight:650}
  .brand-text span{font-size:12px;color:var(--muted)}
  h1{margin:2px 0 0;font-size:18.5px;font-weight:650;letter-spacing:-.02em}
  p{margin:0;color:var(--sec);font-size:13.5px}
  .uri{padding:8px 11px;border-radius:10px;background:var(--subtle);border:1px solid var(--border);font:12.5px/1.45 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--sec)}
  .warn{padding:9px 12px;border-radius:10px;background:var(--warn-bg);border:1px solid var(--warn-border);color:var(--warn-text);font-size:12.5px}
  .err{padding:9px 12px;border-radius:10px;background:var(--err-bg);border:1px solid var(--err-border);color:var(--err-text);font-size:13px}
  form{display:flex;flex-direction:column;gap:12px}
  .grants{display:flex;flex-direction:column;gap:8px;padding:10px 12px;border-radius:12px;background:var(--subtle);border:1px solid var(--border)}
  .grant-row{display:flex;align-items:flex-start;gap:10px;cursor:pointer}
  .grant-row input{margin-top:3px;width:16px;height:16px;accent-color:var(--accent);flex-shrink:0}
  .grant-row span{display:flex;flex-direction:column;gap:1px}
  .grant-row b{font-size:13.5px;font-weight:600;color:var(--text)}
  .grant-row small{font-size:12px;color:var(--muted)}
  .field{display:flex;flex-direction:column;gap:5px}
  .field span{font-size:12.5px;font-weight:500}
  .text-in{width:100%;height:38px;padding:0 11px;border-radius:9px;border:1px solid var(--border);background:var(--surface);color:var(--text);font:inherit}
  .hint{font-size:12px;color:var(--muted)}
  .actions{display:flex;gap:10px;margin-top:2px}
  button{flex:1;height:40px;font:inherit;font-weight:600;color:#fff;background:var(--accent);padding:0 18px;border:0;border-radius:11px;cursor:pointer;box-shadow:0 8px 18px -8px rgba(22,119,255,.6)}
  button.deny{flex:0 0 auto;background:var(--subtle);color:var(--text);border:1px solid var(--border);box-shadow:none;font-weight:500}
  .foot{margin-top:14px;font-size:12px;color:var(--muted)}
  </style></head><body>
  <main class="card">
    <div class="brand"><span class="mark" aria-hidden="true"><svg width="21" height="21" viewBox="0 0 24 24" fill="none"><path fill="currentColor" d="M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2m0 12 4.5-5.5 3.5 4 2.5-3L19 16zm10.5-8a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3"/></svg></span><span class="brand-text"><strong>ImgBed MCP</strong><span>图床 OAuth 2.1 授权</span></span></div>
    <h1>允许 ${esc(opts.clientName)} 访问图床？</h1>
    <p>客户端名称由申请方提供。请确认回调主机 <b>${esc(opts.redirectHost)}</b> 属于你正在连接的应用。</p>
    <div class="uri">${esc(opts.callback)}</div>
    ${opts.isLoopback ? '<p class="warn">仅当你刚刚在本机启动登录时才允许本地回调。</p>' : ""}
    ${opts.error ? `<p class="err" role="alert">${esc(opts.error)}</p>` : ""}
    <form method="post" action="${esc(opts.action)}">
      <input type="hidden" name="ticket" value="${esc(opts.ticket)}">
      <div class="grants">${checks}</div>
      <label class="field"><span>限定子目录（可选，留空访问 ${esc(opts.serverPrefix || "全部目录")}）</span><input class="text-in" type="text" name="sub_prefix" maxlength="160" value="${esc(opts.defaultPrefix)}" placeholder="例如 blog/2026"></label>
      ${
        opts.loggedIn
          ? '<p class="hint">已复用当前管理台登录会话；授权后可随时在「客户端授权」调整权限或一键吊销。</p>'
          : '<label class="field"><span>管理员密码</span><input class="text-in" required type="password" name="password" autocomplete="current-password" maxlength="256" placeholder="输入网关管理员密码确认授权"></label>'
      }
      <div class="actions"><button type="submit" name="decision" value="approve">${opts.loggedIn ? "确认授权" : "登录并确认授权"}</button><button type="submit" name="decision" value="deny" class="deny" formnovalidate>拒绝</button></div>
    </form>
  </main><p class="foot">ImgBed MCP · OAuth 2.1</p></body></html>`;

  return new Response(html, {
    status: opts.error ? 401 : 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "same-origin",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": `default-src 'none'; style-src 'nonce-${nonce}'; frame-ancestors 'none'; base-uri 'none'; form-action 'self' ${new URL(opts.callback).origin}`,
    },
  });
}
