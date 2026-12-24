"""Run after npm run build with Python Playwright and Chromium installed. No network."""
import os
from pathlib import Path
import subprocess
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parent.parent
output = root / "docs" / "screenshots"
output.mkdir(parents=True, exist_ok=True)
html = subprocess.check_output(["node", "--input-type=module", "-e", """
import { dashboard } from './dist/console.js';
const callback = "https://chatgpt.com/connector_platform_oauth_redirect";
console.log(await dashboard("https://mcp.example.org/mcp","资料/插图",[
    {id:"demo",callback,expires:Date.UTC(2027,1,28)}
]).text());
"""], cwd=root).decode("utf-8")
with sync_playwright() as runtime:
    browser = runtime.chromium.launch(executable_path=os.getenv("MCP_TEST_BROWSER"))
    for mode in ("light", "dark"):
        page = browser.new_page(color_scheme=mode, viewport={"width":1366,"height":860})
        page.route("**/*", lambda route: route.abort())
        page.set_content(html)
        assert page.get_by_text("撤销授权").is_visible()
        page.screenshot(path=output/f"console-{mode}.png")
        page.set_viewport_size({"width":390,"height":860})
        assert page.evaluate("document.documentElement.scrollWidth") <= 390
        page.close()
    browser.close()
