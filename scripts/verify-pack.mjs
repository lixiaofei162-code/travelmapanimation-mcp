// Packs the project into a .mcpb bundle, checks its contents, unpacks it into
// a fresh temp folder and starts the server from there. Needs network once
// (npx fetches the pinned mcpb tool). Not part of `npm test`.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const MCPB = '@anthropic-ai/mcpb@2.1.2';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Read entries from the zip central directory (not the local headers). */
export function readZipEntries(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('not a zip file (no end-of-central-directory record)');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const entries = [];
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('bad central directory');
    const method = buf.readUInt16LE(p + 10);
    const compressedSize = buf.readUInt32LE(p + 20);
    const size = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOffset = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    entries.push({ name, method, compressedSize, size, localOffset });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

export function extractEntry(buf, e) {
  const l = e.localOffset;
  if (buf.readUInt32LE(l) !== 0x04034b50) throw new Error(`bad local header for ${e.name}`);
  const start = l + 30 + buf.readUInt16LE(l + 26) + buf.readUInt16LE(l + 28);
  const raw = buf.subarray(start, start + e.compressedSize);
  if (e.method === 0) return Buffer.from(raw);
  if (e.method === 8) return zlib.inflateRawSync(raw);
  throw new Error(`unsupported compression method ${e.method} for ${e.name}`);
}

function fail(msg) {
  console.error('verify:pack FAILED: ' + msg);
  process.exit(1);
}

function toolsListFrom(dir) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(dir, 'src', 'server.js')], { cwd: dir, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.on('error', reject);
    child.on('close', () => {
      const msg = out.split('\n').filter(Boolean).map((l) => JSON.parse(l)).find((m) => m.id === 2);
      msg?.result ? resolve(msg.result.tools) : reject(new Error('no tools/list reply: ' + out.slice(0, 300)));
    });
    const send = (m) => child.stdin.write(JSON.stringify(m) + '\n');
    send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'verify-pack', version: '0' } } });
    send({ jsonrpc: '2.0', method: 'notifications/initialized' });
    send({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    setTimeout(() => child.stdin.end(), 1500);
    setTimeout(() => child.kill(), 8000).unref();
  });
}

async function main() {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'tmm-pack-'));
  const bundle = path.join(work, 'travelmapanimation-mcp.mcpb');
  const run = (...args) => execFileSync('npx', ['-y', MCPB, ...args], { cwd: ROOT, stdio: ['ignore', 'inherit', 'inherit'] });

  run('validate', 'manifest.json');
  run('pack', '.', bundle);

  const buf = fs.readFileSync(bundle);
  const entries = readZipEntries(buf);
  const names = entries.map((e) => e.name);
  for (const must of ['manifest.json', 'src/server.js', 'assets/icon-512.png', 'node_modules/@modelcontextprotocol/sdk/package.json']) {
    if (!names.includes(must)) fail(`bundle is missing ${must}`);
  }
  for (const n of names) {
    if (/^(test|scripts|docs)\//.test(n)) fail(`bundle contains ${n}`);
    if (n.split('/').includes('..') || path.isAbsolute(n)) fail(`unsafe path in bundle: ${n}`);
  }

  const dest = fs.mkdtempSync(path.join(os.tmpdir(), 'tmm-unpacked-'));
  for (const e of entries) {
    if (e.name.endsWith('/')) continue;
    const target = path.join(dest, e.name);
    if (!target.startsWith(dest + path.sep)) fail(`path escapes the folder: ${e.name}`);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, extractEntry(buf, e));
  }
  fs.chmodSync(path.join(dest, 'src', 'server.js'), 0o755);

  const tools = await toolsListFrom(dest);
  const got = tools.map((t) => t.name).sort().join(',');
  if (got !== 'create_route_file,list_video_types,preview_route') fail(`unexpected tools: ${got}`);
  console.log(`verify:pack OK (${entries.length} files in bundle, 3 tools answered from the unpacked copy)`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
