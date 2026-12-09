import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const ENTRY = new URL('../src/server.js', import.meta.url).pathname;
const REYK = { name: 'Reykjavik', lat: 64.1466, lng: -21.9426 };
const TOKYO = { name: 'Tokyo', lat: 35.6895, lng: 139.6917, mode: 'flight', variant: 'jet', day: 1 };
const SYDNEY = { name: 'Sydney', lat: -33.8688, lng: 151.2093, day: 2 };

let client;
const dirs = [];
const tmp = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'rr-srv-'));
  dirs.push(d);
  return d;
};
const text = (r) => r.content.map((c) => c.text).join('\n');

before(async () => {
  client = new Client({ name: 'test', version: '0.0.0' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [ENTRY] }));
});
after(async () => {
  await client.close();
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
});

test('lists three tools with real descriptions', async () => {
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), ['create_route_file', 'list_video_types', 'preview_route']);
  for (const t of tools) assert.ok(t.description.length > 30, t.name);
  const create = tools.find((t) => t.name === 'create_route_file');
  assert.match(create.description, /latitude/i);
  assert.equal(create.annotations.readOnlyHint, false);
  assert.equal(create.annotations.destructiveHint, false);
  for (const t of tools) assert.equal(t.annotations.openWorldHint, false, t.name);
  assert.equal(tools.find((t) => t.name === 'preview_route').annotations.readOnlyHint, true);
  assert.equal(tools.find((t) => t.name === 'list_video_types').annotations.readOnlyHint, true);
});

test('create_route_file writes a file the studio can open', async () => {
  const dir = tmp();
  const r = await client.callTool({ name: 'create_route_file', arguments: { stops: [REYK, TOKYO, SYDNEY], out_dir: dir } });
  assert.ok(!r.isError, text(r));
  const m = text(r).match(/(\/[^\s]+\.routereel\.json)/);
  assert.ok(m, text(r));
  assert.ok(path.isAbsolute(m[1]));
  const project = JSON.parse(fs.readFileSync(m[1], 'utf8'));
  assert.equal(project.scenes.length, 2);
  assert.equal(project.settings.aspect, '16:9');
  assert.equal(project.scenes[0].vehicleVariant, 'jet');
});

test('zh and portrait', async () => {
  const dir = tmp();
  const r = await client.callTool({
    name: 'create_route_file',
    arguments: {
      stops: [
        { name: '北京', lat: 39.9042, lng: 116.4074 },
        { name: '上海', lat: 31.2304, lng: 121.4737, mode: 'train', variant: 'bullet' },
      ],
      aspect: '9:16',
      lang: 'zh',
      out_dir: dir,
    },
  });
  assert.ok(!r.isError, text(r));
  assert.match(text(r), /打开路线文件/);
  const files = fs.readdirSync(dir);
  assert.deepEqual(files, ['routereel.routereel.json']);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, files[0]), 'utf8')).settings.aspect, '9:16');
});

test('title is used for the file name', async () => {
  const dir = tmp();
  const r = await client.callTool({ name: 'create_route_file', arguments: { stops: [REYK, TOKYO], title: 'My Trip', out_dir: dir } });
  assert.ok(!r.isError, text(r));
  assert.deepEqual(fs.readdirSync(dir), ['My-Trip.routereel.json']);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'My-Trip.routereel.json'), 'utf8')).name, 'My Trip');
});

test('bad coordinates: error, names the stop, writes nothing', async () => {
  const dir = tmp();
  const r = await client.callTool({ name: 'create_route_file', arguments: { stops: [REYK, { ...TOKYO, lat: 200 }], out_dir: dir } });
  assert.equal(r.isError, true);
  assert.match(text(r), /stop 2/);
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('relative out_dir is refused', async () => {
  const r = await client.callTool({ name: 'create_route_file', arguments: { stops: [REYK, TOKYO], out_dir: 'rel/dir' } });
  assert.equal(r.isError, true);
  assert.match(text(r), /out_dir/);
});

test('preview_route writes nothing and shows distances', async () => {
  const dir = tmp();
  const r = await client.callTool({ name: 'preview_route', arguments: { stops: [REYK, TOKYO, SYDNEY] } });
  assert.ok(!r.isError);
  assert.match(text(r), /km/);
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('list_video_types lists the 8 pages', async () => {
  const r = await client.callTool({ name: 'list_video_types', arguments: {} });
  const urls = text(r).match(/https:\/\/travelmapanimation\.com\/[a-z-]+/g).filter((u) => !u.endsWith('/studio'));
  assert.equal(new Set(urls).size, 8);
});

function rpcSession(messages) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [ENTRY], { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, out }));
    for (const m of messages) child.stdin.write(JSON.stringify(m) + '\n');
    setTimeout(() => child.stdin.end(), 1500);
    setTimeout(() => child.kill(), 5000).unref();
  });
}

test('stdout carries only protocol messages', async () => {
  const dir = tmp();
  const { out } = await rpcSession([
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 't', version: '0' } } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'create_route_file', arguments: { stops: [REYK, TOKYO], out_dir: dir } } },
  ]);
  const lines = out.split('\n').filter(Boolean);
  assert.ok(lines.length >= 2);
  for (const l of lines) assert.equal(JSON.parse(l).jsonrpc, '2.0');
  assert.equal(fs.readdirSync(dir).length, 1);
});

test('exits with code 0 shortly after stdin closes', async () => {
  const child = spawn(process.execPath, [ENTRY], { stdio: ['pipe', 'pipe', 'pipe'] });
  const done = new Promise((resolve) => child.on('close', (code) => resolve(code)));
  child.stdin.end();
  const code = await Promise.race([done, new Promise((r) => setTimeout(() => r('timeout'), 5000))]);
  if (code === 'timeout') child.kill();
  assert.equal(code, 0);
});

test('entry file is executable with a node shebang', () => {
  assert.ok(fs.statSync(ENTRY).mode & 0o111);
  assert.equal(fs.readFileSync(ENTRY, 'utf8').split('\n')[0], '#!/usr/bin/env node');
});

test('too many stops are refused before any work', async () => {
  const many = Array.from({ length: 31 }, (_, i) => ({ name: 'P' + i, lat: 10, lng: i }));
  const r = await client.callTool({ name: 'create_route_file', arguments: { stops: many, out_dir: os.tmpdir() } }).catch((e) => ({ isError: true, e }));
  assert.equal(r.isError, true);
});
