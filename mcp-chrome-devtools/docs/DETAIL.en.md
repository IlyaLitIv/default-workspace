# Chrome DevTools MCP

This bundle connects Google's official **Chrome DevTools** MCP server (`chrome-devtools-mcp@1.17.0`) to DSH. It gives the agent tools for a real Chrome browser: navigation and clicks, screenshots, console and network inspection, JavaScript evaluation, performance traces and memory analysis.

## Configuration

- Server name: `chrome-devtools`. Tools are named `mcp__chrome-devtools__<name>`.
- Launch command: `npx -y chrome-devtools-mcp@1.17.0` in **headless** mode (`--headless=true`), so no browser window opens.
- Tools are loaded **on demand** (`toolLoading: on-demand`): every session only gets the `mcp__chrome-devtools__load_tools` loader, so dozens of browser tool schemas do not consume context until they are needed.
- Google usage statistics (`--no-usage-statistics`) and CrUX trace-URL submission (`--no-performance-crux`) are disabled; update checks are disabled through an environment variable.
- Startup timeout is 60 seconds; tool call timeout is 120 seconds.

## Usage

Ask the agent to inspect or debug a web page, for example: "open the local page and check the console errors" or "record a performance trace and show the bottlenecks". The agent loads the needed tools and starts headless Chrome.

The server can be disabled or removed like any other plugin in DSH **Plugins**. To make the browser visible, remove `--headless=true` from the arguments in the installed bundle's `cordis.patch.yml` and reactivate the plugin; add `--isolated=true` for a temporary profile that is removed when the browser closes.

## Security and limits

The MCP server can access the browser it launched: DOM, console, network, cookies and page actions. Do not point it at pages containing secrets that must not enter the conversation. It launches its own Chrome DevTools MCP profile rather than your main Chrome profile.
