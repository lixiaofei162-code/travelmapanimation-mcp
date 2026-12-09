#!/usr/bin/env node
// RouteReel travel route MCP server (stdio). Fully offline. Never log to stdout.
import { readFileSync } from 'node:fs';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { MODES } from './rules.js';
import { validateStops, buildRoute, buildProject, ASPECTS } from './route.js';
import { routeSlug, resolveOutDir, writeRouteFile } from './routefile.js';
import { formatLegs, formatCreated, formatProblems, formatIoError, formatVideoTypes } from './format.js';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

const reply = (text, isError = false) => ({ content: [{ type: 'text', text }], ...(isError ? { isError: true } : {}) });

const lang = z.enum(['en', 'zh']).optional()
  .describe('Reply language: "en" (default) or "zh" for Simplified Chinese. Use "zh" when the user writes in Chinese.');
const aspect = z.enum(ASPECTS).optional()
  .describe('Video shape: "16:9" (default), "9:16" (vertical), "1:1" or "4:5".');
const stops = z.array(z.object({
  name: z.string().describe('Place name shown in the video, e.g. "Reykjavik".'),
  lat: z.number().describe('Latitude of the place, WGS84 decimal degrees (-90 to 90). Give the real coordinates.'),
  lng: z.number().describe('Longitude of the place, WGS84 decimal degrees (-180 to 180). Give the real coordinates.'),
  cc: z.string().optional().describe('Optional two-letter country code, e.g. "IS".'),
  mode: z.enum(MODES).optional().describe('How the traveller gets FROM THE PREVIOUS STOP to this one. If omitted it is chosen from the distance. Ignored on the first stop.'),
  variant: z.string().optional().describe('Optional vehicle style for that leg, e.g. "jet" for flight, "bullet" for train. Ignored on the first stop.'),
  day: z.number().int().optional().describe('Optional trip day number (1 to 999) shown for that leg. Ignored on the first stop.'),
})).min(2).max(30).describe('The places in order, 2 to 30. Every stop needs a real latitude and longitude (WGS84 decimal degrees); name is what the video displays.');

const server = new McpServer({ name: 'routereel', version });

function prepare(args) {
  const check = validateStops(args.stops, { aspect: args.aspect });
  if (!check.ok) return { error: reply(formatProblems(check.problems, args.lang), true) };
  return { route: buildRoute(args.stops) };
}

server.registerTool('create_route_file', {
  title: 'Create a RouteReel route file',
  description: 'Turn an ordered list of places (name, latitude, longitude) into a .routereel.json file that opens in the free RouteReel studio at https://travelmapanimation.com/studio, where the trip plays as an animated travel-map video. Each stop needs real latitude and longitude. Distance and transport (plane, train, car, boat, walk, motorbike) are worked out per leg unless you set them. The file is saved to out_dir (default: Downloads) and never overwrites an existing file. Works fully offline.',
  inputSchema: {
    stops,
    title: z.string().max(80).optional().describe('Optional project title, also used for the file name.'),
    aspect,
    out_dir: z.string().optional().describe('Folder to save into: an absolute path or one starting with ~/. Default: ~/Downloads.'),
    lang,
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
}, async (args) => {
  const { error, route } = prepare(args);
  if (error) return error;
  try {
    const outDir = resolveOutDir(args.out_dir);
    const project = buildProject(route.scenes, { title: args.title, aspect: args.aspect });
    const base = routeSlug(args.title || `${args.stops[0].name.trim()}-${args.stops.at(-1).name.trim()}`);
    const file = await writeRouteFile(project, { outDir, fileBase: base });
    return reply(formatCreated({ path: file, legs: route.legs, warnings: route.warnings }, args.lang));
  } catch (e) {
    if (/^(INPUT|IO): /.test(e?.message ?? '')) return reply(formatIoError(e, args.lang), true);
    throw e;
  }
});

server.registerTool('preview_route', {
  title: 'Preview a route (no file written)',
  description: 'Check a list of places (name, latitude, longitude) and show each leg with its straight-line distance and the transport RouteReel would use, without writing any file. Use it to show the user the plan and fix mistakes before calling create_route_file. Each stop needs real latitude and longitude (WGS84 decimal degrees).',
  inputSchema: { stops, aspect, lang },
  annotations: { readOnlyHint: true, openWorldHint: false },
}, async (args) => {
  const { error, route } = prepare(args);
  if (error) return error;
  return reply(formatLegs(route.legs, route.warnings, args.lang));
});

server.registerTool('list_video_types', {
  title: 'What RouteReel can make',
  description: 'List the 8 kinds of animated map video that RouteReel (travelmapanimation.com) makes, such as flight paths, road trips, GPX tracks, Google Timeline, visited countries and states, travel wrapped and green-screen overlays, each with its page link and a link to the free studio.',
  inputSchema: { lang },
  annotations: { readOnlyHint: true, openWorldHint: false },
}, async ({ lang }) => reply(formatVideoTypes(lang)));

await server.connect(new StdioServerTransport());
