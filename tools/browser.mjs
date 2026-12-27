// Opens the tabletop in a real Chrome or Edge, straight from its files and with the internet blocked.
// Used by the browser checks and by the screenshot script. Nothing to install: it talks to the browser directly.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FOUND = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(p => p && fs.existsSync(p));
export const sleep = ms => new Promise(r => setTimeout(r, ms));

const TABLE = `document.readyState === 'complete' && !!window.vtt?.R && document.getElementById('cover').hidden`; // the tabletop has finished drawing
export async function openTable({ width = 1280, height = 800, touch = false, scale = 1, page = 'play.html', ready = page === 'play.html' ? TABLE : `document.readyState === 'complete'` } = {}) {
  if (!FOUND) throw Error('Chrome or Edge was not found. Set the CHROME environment variable to its path.');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tabletop-')), downloads = path.join(dir, 'downloads'); fs.mkdirSync(downloads);
  const args = ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${path.join(dir, 'profile')}`, '--no-first-run', '--enable-unsafe-swiftshader', '--host-resolver-rules=MAP * ~NOTFOUND'];
  if (process.env.CI) args.push('--no-sandbox', '--use-angle=swiftshader');
  const chrome = spawn(FOUND, [...args, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const port = await new Promise((ok, no) => { let text = ''; const t = setTimeout(() => { chrome.kill(); no(Error('The browser did not start.')); }, 60000); chrome.stderr.on('data', d => { text += d; const m = /127\.0\.0\.1:(\d+)/.exec(text); if (m) { clearTimeout(t); ok(m[1]); } }); });
  const tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'), ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise(r => { ws.onopen = r; });
  let n = 0; const waiting = new Map(), errors = [], online = [];
  ws.onmessage = m => {
    const d = JSON.parse(m.data); if (d.id) { waiting.get(d.id)(d); waiting.delete(d.id); }
    if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description);
    if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error') errors.push(d.params.entry.text);
    if (d.method === 'Network.requestWillBeSent' && /^https?:/.test(d.params.request.url)) online.push(d.params.request.url);
  };
  // If the browser stops, say so at once instead of waiting for an answer that never comes.
  let gone = ''; const stop = why => { gone ||= why; for (const f of waiting.values()) f({ error: { message: gone } }); waiting.clear(); };
  ws.onclose = () => stop('the browser closed'); chrome.once('exit', (code, signal) => stop(`the browser stopped (${signal || code})`));
  const send = async (method, params = {}) => { if (gone) throw Error(`${method}: ${gone}`); const r = await new Promise(ok => { waiting.set(++n, ok); ws.send(JSON.stringify({ id: n, method, params })); }); if (r.error) throw Error(`${method}: ${r.error.message}`); return r.result; };
  const run = async code => { const r = await send('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description); return r.result.value; };
  // Wait for something to become true instead of guessing how long it takes.
  const until = async (code, ms = 45000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) if (await run(code).catch(() => false)) return; throw Error(`Timed out waiting for: ${code}`); };
  // Wait until the page has drawn itself again. Without a graphics card one picture can take most of a second.
  const drawn = () => run('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))');
  const close = async () => { const left = chrome.exitCode !== null || chrome.signalCode ? null : new Promise(r => chrome.once('exit', r)); send('Browser.close').catch(() => { }); await Promise.race([left, sleep(5000)]); chrome.kill(); try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { } };
  // The name of a file the page has saved, once it is all there. The browser gives it its real name last.
  const saved = async (match = f => f.endsWith('.json')) => { for (const end = Date.now() + 45000; Date.now() < end; await sleep(50)) { const f = fs.readdirSync(downloads).find(match); if (f) return f; } throw Error('No file was saved.'); };
  for (const d of ['Page', 'Runtime', 'Log', 'Network', 'DOM']) await send(d + '.enable');
  await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads });
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: touch });
  if (touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  const load = async () => { await send('Page.navigate', { url: 'about:blank' }); await send('Page.navigate', { url: pathToFileURL(path.join(ROOT, page)).href }); await until(`location.protocol === 'file:' && ${ready}`); await sleep(400); };
  const touches = (type, points) => send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  try { await load(); } catch (e) { await close(); throw e; } // a browser left open would keep the check waiting for ever
  return {
    run, until, drawn, saved, close, send, load, errors, online, downloads,
    press: async (text, inside = '#dlg') => { const ok = await run(`(() => { const b = [...document.querySelectorAll('${inside} button')].find(b => b.textContent === ${JSON.stringify(text)}); b?.click(); return !!b; })()`); if (!ok) throw Error(`No button says "${text}".`); },
    choose: async (selector, file) => { const { result } = await send('Runtime.evaluate', { expression: `document.querySelector('${selector}')` }); await send('DOM.setFileInputFiles', { files: [file], objectId: result.objectId }); },
    touch: async (from, to, steps = 8) => { // one array of [x, y] per moment, one point per finger
      await touches('touchStart', from.slice(0, 1)); if (from.length > 1) await touches('touchStart', from);
      for (let i = 1; i <= steps && to; i++) await touches('touchMove', from.map((p, k) => p.map((v, j) => v + (to[k][j] - v) * i / steps)));
      await touches('touchEnd', []); await sleep(250);
    },
    mouse: async (from, to, steps = 10) => { // press, drag and let go
      const at = (type, [x, y], buttons) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: 1 }); await at('mousePressed', from, 1);
      for (let i = 1; i <= steps; i++) await at('mouseMoved', from.map((v, j) => v + (to[j] - v) * i / steps), 1); await at('mouseReleased', to, 0); await sleep(250);
    },
    picture: async (file, whole = false, clip = null) => fs.writeFileSync(file, Buffer.from((await send('Page.captureScreenshot', { format: 'webp', quality: 86, captureBeyondViewport: whole, ...(whole ? { clip: { x: 0, y: 0, width, height: await run('document.documentElement.scrollHeight'), scale: 1 } } : clip ? { clip: { ...clip, scale: 1 } } : {}) })).data, 'base64')),
  };
}
