# RouteReel travel route MCP server

Turn a list of places into an animated travel-map video.

This MCP server takes an ordered list of places (name, latitude, longitude), works out the distance and the transport for every leg, and saves a `.routereel.json` file. Open that file in the free [RouteReel studio](https://travelmapanimation.com/studio) to play it or export it as a video.

It runs fully offline: no network access, no accounts, nothing collected. The only thing it writes is one `.json` file in the folder you choose.

## Install

**Claude Desktop (one click):** download `travelmapanimation-mcp.mcpb` from the latest release at https://github.com/lixiaofei162-code/travelmapanimation-mcp/releases/latest and double-click it.

**Claude Code:**

```bash
claude mcp add routereel -- npx -y github:lixiaofei162-code/travelmapanimation-mcp
```

**Other MCP clients** (Cursor, Cline, Windsurf and so on):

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

Requires Node.js 20 or newer. No API keys.

## Tools

| Tool | What it does |
|---|---|
| `create_route_file` | Takes 2 to 30 stops and saves a `.routereel.json` file (default folder: Downloads; never overwrites an existing file). |
| `preview_route` | Shows each leg with its straight-line distance and transport, without writing a file. |
| `list_video_types` | Lists the 8 kinds of map video RouteReel makes, with links. |

Each stop is `{ name, lat, lng }` with real WGS84 decimal-degree coordinates, plus optional `cc` (two-letter country code), `mode`, `variant` and `day`. `mode`, `variant` and `day` describe the leg from the previous stop to this one. When `mode` is left out it is chosen from the distance (over 850 km a plane, 180 to 850 km a train, 12 to 180 km a car, shorter on foot).

Other options: `title`, `aspect` (`16:9` default, `9:16`, `1:1`, `4:5`), `out_dir` (absolute path or `~/...`) and `lang` (`en` or `zh`).

## Example

> "Make a route video: Reykjavik, then fly to Tokyo, then train to Kyoto, then fly to Sydney on day 3."

The assistant calls `create_route_file` with:

```json
{
  "stops": [
    { "name": "Reykjavik", "lat": 64.1466, "lng": -21.9426, "cc": "IS" },
    { "name": "Tokyo", "lat": 35.6895, "lng": 139.6917, "cc": "JP", "mode": "flight" },
    { "name": "Kyoto", "lat": 35.0116, "lng": 135.7681, "cc": "JP", "mode": "train" },
    { "name": "Sydney", "lat": -33.8688, "lng": 151.2093, "cc": "AU", "mode": "flight", "day": 3 }
  ],
  "aspect": "16:9"
}
```

中文示例：「帮我做一个路线视频：北京坐高铁到上海，再飞东京。」助手会带上经纬度调用 `create_route_file`，并设置 `lang: "zh"`。

## Agent skill

[skills/travel-map-video](skills/travel-map-video/SKILL.md) teaches an AI assistant the whole job: check the stops and coordinates, build the route file with this server (or write a one-line trip sentence when the server is not installed), then play and export the video in the studio.

To use it in Claude Code, copy the `skills/travel-map-video` folder into `~/.claude/skills/`.

## Open the file in RouteReel

1. Go to https://travelmapanimation.com/studio
2. Open the project menu at the top and choose **Open route file** (the Chinese interface calls it 打开路线文件).
3. Pick the saved file, then play or export the video.

## What RouteReel can make

- Flight paths: https://travelmapanimation.com/flight-path-animation
- Road trips: https://travelmapanimation.com/animated-road-trip-map
- GPX to video: https://travelmapanimation.com/gpx-to-video
- Google Timeline: https://travelmapanimation.com/google-timeline-visualizer
- Visited countries: https://travelmapanimation.com/visited-countries-map
- Visited US states: https://travelmapanimation.com/visited-states-map
- Travel wrapped: https://travelmapanimation.com/travel-wrapped
- Green-screen map overlay: https://travelmapanimation.com/travel-map-overlay

You can also compare RouteReel with similar tools: https://travelmapanimation.com/compare

## Notes

- Distances are straight-line (great-circle) distances between places, not road distances.
- Requires Node.js 20 or newer.
- Licence: MIT.
