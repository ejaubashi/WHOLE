import { execFile } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { chromium } from '@playwright/test';

const base = process.env.BASE_URL ?? 'http://localhost:4173';
const duration = Number(process.env.DUR ?? 10);
const only = (process.env.ONLY ?? '').split(',').filter(Boolean);
const shots = process.env.SHOTS === '1';
const mode = process.argv[2] ?? 'chrome';
const still = process.env.STILL === '1';
const extra = process.env.EXTRA ? `&${process.env.EXTRA}` : '';

const scenarios = [
  { name: 'webgpu-main', query: 'backend=webgpu&host=main' },
  { name: 'webgpu-worker', query: 'backend=webgpu&host=worker' },
  { name: 'webgl-main', query: 'backend=webgl&host=main' },
  { name: 'webgl-worker', query: 'backend=webgl&host=worker' },
  { name: 'webgpu-main-load8', query: 'backend=webgpu&host=main&load=8' },
  { name: 'webgpu-worker-load8', query: 'backend=webgpu&host=worker&load=8' },
  { name: 'webgl-main-load8', query: 'backend=webgl&host=main&load=8' },
  { name: 'webgl-worker-load8', query: 'backend=webgl&host=worker&load=8' },
].filter((s) => only.length === 0 || only.includes(s.name));

const f = (v, d = 1) => (typeof v === 'number' ? v.toFixed(d) : 'n/a');

const row = (name, r) => {
  const s = r.stats;
  return [
    name.padEnd(22),
    `${r.info.backend}/${r.mode}/${r.info.colorSpace}`.padEnd(26),
    `${f(s.frames.fps)} fps (budget ${f(s.budgetMs)})`.padEnd(24),
    `p50 ${f(s.frames.frameMs.p50)} p95 ${f(s.frames.frameMs.p95)} p99 ${f(s.frames.frameMs.p99)}`.padEnd(30),
    `drop ${f(s.frames.droppedRatio * 100)}%`.padEnd(12),
    `gpu ${f(s.gpuMs)}`.padEnd(10),
    `cpu95 ${f(s.cpuMs.p95)}`.padEnd(11),
    `x${f(s.scale, 2)} ${s.surfaceWidth}x${s.surfaceHeight}`.padEnd(18),
    `input p50 ${f(s.latencyMs.p50)} p95 ${f(s.latencyMs.p95)}`,
    r.info.particles > 0 ? ` n=${r.info.particles}` : '',
  ].join(' ');
};

async function runChrome() {
  await mkdir('.measure', { recursive: true });
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: false,
    args: ['--window-size=1440,900'],
    ignoreDefaultArgs: process.env.P3 === '1' ? ['--force-color-profile=srgb'] : [],
  });
  const results = {};
  for (const scenario of scenarios) {
    const [vw, vh] = (process.env.VIEWPORT ?? '1440x800').split('x').map(Number);
    const context = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 2 });
    const page = await context.newPage();
    const problems = [];
    page.on('console', (message) => {
      if (message.type() === 'error' || message.type() === 'warning') problems.push(`${message.type()}: ${message.text()}`);
    });
    page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
    await page.goto(`${base}/lab/?${scenario.query}&dur=${duration}${extra}`);
    const started = Date.now();
    const limit = (duration + 25) * 1000;
    let result = null;
    let failure = null;
    let shot = false;
    let angle = 0;
    while (Date.now() - started < limit) {
      angle += 0.045;
      if (still) await page.waitForTimeout(16);
      else await page.mouse.move(vw / 2 + Math.cos(angle) * vw * 0.13, vh / 2 + Math.sin(angle * 1.3) * vh * 0.19);
      const state = await page.evaluate(() => ({ result: window.__wholeResult ?? null, error: window.__wholeError ?? null }));
      if (state.error !== null) {
        failure = state.error;
        break;
      }
      if (state.result !== null) {
        result = state.result;
        break;
      }
      if (shots && !shot && Date.now() - started > 6000) {
        shot = true;
        await page.screenshot({ path: `.measure/${scenario.name}.png` });
      }
    }
    if (result !== null) {
      results[scenario.name] = result;
      console.log(row(scenario.name, result));
    } else {
      console.log(`${scenario.name.padEnd(22)} FAILED: ${failure ?? 'timed out'}`);
    }
    for (const problem of [...new Set(problems)].slice(0, 8)) console.log(`    ${problem.slice(0, 400)}`);
    await context.close();
  }
  await browser.close();
  return results;
}

async function runSafari() {
  const port = 4599;
  const waiting = new Map();
  const server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => {
      response.writeHead(204, { 'access-control-allow-origin': '*' }).end();
      const name = new URL(request.url ?? '/', 'http://localhost').searchParams.get('name') ?? '';
      waiting.get(name)?.(JSON.parse(body));
    });
  });
  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
  for (const scenario of scenarios.filter((s) => s.name.startsWith('webgl') && !s.name.includes('load'))) {
    const report = encodeURIComponent(`http://localhost:${port}/r?name=${scenario.name}`);
    const url = `${base}/lab/?${scenario.query}&dur=${duration}${extra}&report=${report}`;
    const result = await new Promise((resolve) => {
      const timer = setTimeout(() => resolve(null), (duration + 30) * 1000);
      waiting.set(scenario.name, (data) => {
        clearTimeout(timer);
        resolve(data);
      });
      execFile('open', ['-a', 'Safari', url]);
    });
    if (result === null) console.log(`${scenario.name.padEnd(22)} no report from Safari`);
    else if (result.error) console.log(`${scenario.name.padEnd(22)} Safari error: ${result.error}`);
    else console.log(row(`safari ${scenario.name}`, result));
  }
  server.close();
}

if (mode === 'safari') await runSafari();
else await runChrome();
