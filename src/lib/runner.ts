/** Runs code inside a Web Worker in the user's own browser — never on the server. Hard timeouts, no network for JavaScript. */
export interface RunResult { ok: boolean; out: string; err?: string; ms: number }
const MAX_OUT = 20000
const blobWorker = (src: string) => new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })))

const JS_WORKER = `
const fmt = (v) => { if (typeof v === 'string') return v; try { return JSON.stringify(v, (k, x) => typeof x === 'bigint' ? x.toString() + 'n' : x, 2) ?? String(v) } catch { return String(v) } };
self.onmessage = async (e) => {
  const out = []; const push = (p, a) => { out.push(p + a.map(fmt).join(' ')) };
  self.console = { log: (...a) => push('', a), info: (...a) => push('', a), debug: (...a) => push('', a), warn: (...a) => push('[warn] ', a), error: (...a) => push('[error] ', a), table: (...a) => push('', a) };
  for (const k of ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts', 'indexedDB', 'caches']) { try { self[k] = undefined } catch {} }
  try {
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
    const r = await new AsyncFunction(e.data)();
    if (r !== undefined) out.push('→ ' + fmt(r));
    postMessage({ ok: true, out: out.join('\\n') });
  } catch (err) { postMessage({ ok: false, out: out.join('\\n'), err: String((err && err.stack) || err) }); }
};`

const PY_WORKER = `
let pyodide = null;
importScripts('https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js');
self.onmessage = async (e) => {
  const out = [];
  try {
    if (!pyodide) { postMessage({ status: 'loading' }); pyodide = await loadPyodide(); }
    pyodide.setStdout({ batched: (s) => out.push(s) }); pyodide.setStderr({ batched: (s) => out.push('[stderr] ' + s) });
    try { await pyodide.loadPackagesFromImports(e.data); } catch {}
    const r = await pyodide.runPythonAsync(e.data);
    if (r !== undefined && r !== null) out.push('→ ' + String(r));
    postMessage({ ok: true, out: out.join('\\n') });
  } catch (err) { postMessage({ ok: false, out: out.join('\\n'), err: String((err && err.message) || err) }); }
};`

let py: Worker | null = null
function exec(worker: Worker, code: string, timeout: number, onStatus?: (s: string) => void): Promise<RunResult> {
  const t0 = performance.now()
  return new Promise((resolve) => {
    const done = (r: Omit<RunResult, 'ms'>, kill: boolean) => { clearTimeout(timer); worker.onmessage = null; worker.onerror = null; if (kill) worker.terminate(); resolve({ ...r, out: r.out.slice(0, MAX_OUT), ms: Math.round(performance.now() - t0) }) }
    const timer = setTimeout(() => { if (worker === py) py = null; done({ ok: false, out: '', err: 'timeout' }, true) }, timeout)
    worker.onmessage = (e) => { if (e.data?.status) return onStatus?.(e.data.status); done(e.data, false) }
    worker.onerror = (e) => { if (worker === py) py = null; done({ ok: false, out: '', err: e.message || 'worker error' }, true) }
    worker.postMessage(code)
  })
}
export const runJS = (code: string, timeout = 8000) => exec(blobWorker(JS_WORKER), code, timeout).then((r) => r)
export function runPython(code: string, timeout = 60000, onStatus?: (s: string) => void) {
  py ||= blobWorker(PY_WORKER)
  return exec(py, code, timeout, onStatus)
}
