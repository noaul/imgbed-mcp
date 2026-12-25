"""Run after npm run build with Python Playwright and Chromium installed. No network."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import subprocess
import json

root = Path(__file__).resolve().parent.parent
output = root / "docs" / "screenshots"
output.mkdir(parents=True, exist_ok=True)

assets = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", """
import { CONSOLE_CSS, CONSOLE_JS, consoleResponse } from './dist/console.js';
const html = await consoleResponse().text();
console.log(JSON.stringify({ html, css: CONSOLE_CSS, js: CONSOLE_JS }));
"""], cwd=root).decode("utf-8"))

MOCK_STATE = {
    "endpoint": "https://imgmcp.uov.me/mcp",
    "origin": "https://imgbed.uov.me",
    "upstreamHost": "imgbed.uov.me",
    "serverPrefix": "",
    "serverScopes": ["read", "upload", "tags", "move"],
    "channel": "cfr2",
    "hasStaticKey": False,
    "settings": {
        "enabled": True,
        "allowMove": True,
        "defaultScopes": ["read"],
        "defaultPrefix": ""
    },
    "stats": {"callsToday": 18},
    "clients": [
        {
            "id": "d8f29a1c4b70e112",
            "kind": "token",
            "name": "小米手机",
            "enabled": True,
            "permissions": ["read", "upload"],
            "subPrefix": "",
            "effectivePrefix": "",
            "created": 1766560000000,
            "expires": 1782112000000,
            "callbackHost": ""
        },
        {
            "id": "a4c18e90f32b7741",
            "kind": "oauth",
            "name": "ChatGPT · chatgpt.com",
            "enabled": True,
            "permissions": ["read", "upload", "tags"],
            "subPrefix": "",
            "effectivePrefix": "",
            "created": 1766550000000,
            "expires": 1769142000000,
            "callbackHost": "chatgpt.com"
        }
    ],
    "logs": [
        {"created": 1766563200000, "client": "小米手机", "tool": "imgbed_upload", "ok": True},
        {"created": 1766562900000, "client": "ChatGPT · chatgpt.com", "tool": "imgbed_list", "ok": True},
        {"created": 1766562100000, "client": "小米手机", "tool": "imgbed_download", "ok": True},
        {"created": 1766561000000, "client": "管理台", "tool": "admin.probe", "ok": True}
    ],
    "csrf": "demo-csrf-token"
}


def serve(route):
    url = route.request.url
    if url.endswith("/admin/api/state"):
        route.fulfill(status=200, content_type="application/json", body=json.dumps(MOCK_STATE))
    elif url.endswith("/admin/api/test"):
        route.fulfill(status=200, content_type="application/json", body=json.dumps({
            "ok": True, "durationMs": 42, "endpoint": MOCK_STATE["endpoint"],
            "upstreamHost": "imgbed.uov.me", "rootPrefix": "/", "enabledScopes": MOCK_STATE["serverScopes"]
        }))
    elif "/admin/assets/app.css" in url:
        route.fulfill(status=200, content_type="text/css; charset=utf-8", body=assets["css"])
    elif "/admin/assets/app.js" in url:
        route.fulfill(status=200, content_type="text/javascript; charset=utf-8", body=assets["js"])
    elif "/admin" in url:
        route.fulfill(status=200, content_type="text/html; charset=utf-8", body=assets["html"])
    else:
        route.abort()


with sync_playwright() as runtime:
    browser = runtime.chromium.launch(executable_path=os.getenv("MCP_TEST_BROWSER"))
    for mode in ("light", "dark"):
        page = browser.new_page(color_scheme=mode)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.set_default_timeout(5000)
        page.route("**/*", serve)
        page.add_init_script(f"""
            localStorage.setItem('imgbed-mcp-theme', '{mode}');
            Object.defineProperty(navigator, 'clipboard', {{
                value: {{ writeText: async text => {{ window.copied = text; }} }}
            }});
        """)
        for width in (1366, 390):
            page.set_viewport_size({"width": width, "height": 860})
            page.goto("https://imgmcp.uov.me/admin")
            page.locator(".kpi-grid").wait_for(timeout=5000)
            assert page.evaluate("document.documentElement.scrollWidth") <= width
            if width == 1366:
                # Test DaMail appearance popover & accent switching
                page.get_by_role("button", name="外观", exact=True).click()
                page.get_by_role("button", name="酱紫", exact=True).click()
                assert page.evaluate("document.documentElement.getAttribute('data-accent')") == "purple"
                page.get_by_role("button", name="拂晓蓝", exact=True).click()
                page.get_by_role("button", name="关闭外观设置", exact=True).click()
                page.screenshot(path=output / f"console-{mode}.png")

                # Navigate to unified client authorization page
                page.locator(".sidebar-nav").get_by_role("button", name="客户端授权").click()
                page.locator(".client-list").wait_for(timeout=5000)
                assert "小米手机" in page.locator(".client-list").inner_text()
                assert "ChatGPT · chatgpt.com" in page.locator(".client-list").inner_text()
                page.screenshot(path=output / f"clients-{mode}.png")

                # Navigate through remaining tabs and verify layout
                for label in ("目录与工具", "接入说明", "调用日志", "系统设置", "仪表盘"):
                    page.locator(".sidebar-nav").get_by_role("button", name=label).click()
                    assert page.locator(".topbar-title").inner_text() == label
                    assert page.evaluate("document.documentElement.scrollWidth") <= width
        assert not errors, errors
        page.close()
    browser.close()
print("ImgBed MCP UI tests and light/dark screenshots passed.")
