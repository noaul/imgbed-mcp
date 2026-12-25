"""Run after npm run build with Python Playwright and Chromium installed. No network."""
import json
import os
from pathlib import Path
import subprocess
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parent.parent
output = root / "docs" / "screenshots"
output.mkdir(parents=True, exist_ok=True)
data = subprocess.check_output(["node", "--input-type=module", "-e", """
import { dashboard } from './dist/console.js';
const callback = "https://chatgpt.com/connector_platform_oauth_redirect";
const pages = {};
for (const path of ["/admin", "/admin/clients", "/admin/access"]) {
    const response = dashboard("https://mcp.example.org/mcp", "资料/插图", [
        {id:"demo",callback,expires:Date.UTC(2027,1,28)},
        {id:"device",name:"小米手机",enabled:1,scope:"read upload",expires:Date.UTC(2027,4,12)}
    ], path, undefined, "https://images.example.org", new Set(["read","upload","tags","move"]));
    pages["https://mcp.example.org"+path] = {
        body: await response.text(), headers: Object.fromEntries(response.headers)
    };
}
console.log(JSON.stringify(pages));
"""], cwd=root).decode("utf-8")
pages = json.loads(data)


def serve(route):
    if route.request.method == "GET" and route.request.url in pages:
        route.fulfill(**pages[route.request.url])
    else:
        route.abort()


with sync_playwright() as runtime:
    browser = runtime.chromium.launch(executable_path=os.getenv("MCP_TEST_BROWSER"))
    for mode in ("light", "dark"):
        page = browser.new_page(color_scheme=mode)
        page.set_default_timeout(5000)
        page.route("**/*", serve)
        page.add_init_script("""
            Object.defineProperty(navigator, "clipboard", {value: {
                writeText: async text => { window.copied = text; }
            }});
        """)
        for width in (1366, 390, 320):
            page.set_viewport_size({"width": width, "height": 860})
            page.goto("https://mcp.example.org/admin")
            if width == 1366:
                page.screenshot(path=output / f"console-{mode}.png")
            page.locator("#copy").click()
            assert page.locator("#copy").inner_text() == "已复制"
            assert page.evaluate("window.copied") == "https://mcp.example.org/mcp"
            for label in ("客户端授权", "访问范围", "概览"):
                page.locator("nav").get_by_role("link", name=label).click()
                assert page.locator("h1").inner_text() == label
                assert page.locator("nav [aria-current=page]").inner_text() == label
                assert page.evaluate("document.documentElement.scrollWidth") <= width
            page.locator(".stats a").first.click()
            assert page.get_by_text("撤销授权").count() == 2
            assert page.get_by_text("重置 Token").is_visible()
            if width == 1366:
                page.screenshot(path=output / f"clients-{mode}.png")
            page.once("dialog", lambda dialog: dialog.dismiss())
            page.get_by_text("撤销授权").first.click()
            assert page.url.endswith("/admin/clients")
            page.evaluate("() => { navigator.clipboard.writeText = async () => {throw Error()} }")
            page.locator("#copy").click()
            assert "手动复制" in page.locator("#copy").inner_text()
            assert page.evaluate("document.querySelector('#endpoint').selectionEnd") > 0
        page.close()
    browser.close()
