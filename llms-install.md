# Install notes for AI assistants

travelmapanimation-mcp is a stdio MCP server (Node.js 20 or newer). It needs no API keys and no network access.

Quickest server config (runs straight from GitHub):

```json
{
  "mcpServers": {
    "routereel": {
      "command": "npx",
      "args": ["-y", "github:lixiaofei162-code/travelmapanimation-mcp"]
    }
  }
}
```

In Claude Code: `claude mcp add routereel -- npx -y github:lixiaofei162-code/travelmapanimation-mcp`

Or, with the folder where this project was downloaded or unpacked:

```json
{
  "mcpServers": {
    "routereel": {
      "command": "node",
      "args": ["<path-to-this-folder>/src/server.js"]
    }
  }
}
```

Install the dependencies once with `npm install --omit=dev` inside that folder.

Using it:

1. Call `create_route_file` with `stops`: an ordered list of `{ name, lat, lng }`. Always give real latitude and longitude (WGS84 decimal degrees) for every place; `name` is what the video shows.
2. Optional per stop: `cc`, and `mode`, `variant`, `day` for the leg from the previous stop.
3. Tell the user to open https://travelmapanimation.com/studio, choose **Open route file** in the project menu, and pick the saved file.
4. Use `preview_route` first if the user wants to check the plan before a file is written.
