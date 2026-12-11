import { FORMATS, ACCEPT as ACC } from './formats'
import { parseNBT } from './nbt'

export const ACCEPT = ACC
export const ext = (n: string) => { const l = n.toLowerCase(); return l.includes('.') ? l.split('.').pop()! : l }
export const fmtSize = (b: number) => (b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1048576).toFixed(1)} MB`)
export const uid = (): string => {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16) })
}

export interface Processed { kind: 'text' | 'image'; content: string; truncated?: boolean; fs?: Record<string, string> }
interface Opts { maxBytes: number; maxChars: number; onProgress: (p: number) => void }
const fail = (code: string): never => { throw new Error(code) }

// ---------- content sniffing: never trust the extension alone ----------
type Sniff = 'pdf' | 'zip' | 'png' | 'jpg' | 'gif' | 'webp' | 'bmp' | 'gzip' | 'ole' | 'text' | 'bin'
const is = (b: Uint8Array, ...s: number[]) => s.every((v, i) => b[i] === v)
function sniff(b: Uint8Array): Sniff {
  if (is(b, 0x25, 0x50, 0x44, 0x46)) return 'pdf'
  if (is(b, 0x50, 0x4b, 3, 4) || is(b, 0x50, 0x4b, 5, 6)) return 'zip'
  if (is(b, 0x89, 0x50, 0x4e, 0x47)) return 'png'
  if (is(b, 0xff, 0xd8, 0xff)) return 'jpg'
  if (is(b, 0x47, 0x49, 0x46, 0x38)) return 'gif'
  if (is(b, 0x52, 0x49, 0x46, 0x46) && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'webp'
  if (is(b, 0x1f, 0x8b)) return 'gzip'
  if (is(b, 0xd0, 0xcf, 0x11, 0xe0)) return 'ole'
  if (is(b, 0xff, 0xfe) || is(b, 0xfe, 0xff)) return 'text'
  let bad = 0; const n = Math.min(b.length, 4096)
  for (let i = 0; i < n; i++) { const x = b[i]; if (x === 0 || (x < 9) || (x > 13 && x < 32 && x !== 27)) bad++ }
  if (is(b, 0x42, 0x4d) && bad > 4) return 'bmp'
  return bad / Math.max(1, n) < 0.02 ? 'text' : 'bin'
}
function decode(b: Uint8Array): string {
  if (is(b, 0xff, 0xfe)) return new TextDecoder('utf-16le').decode(b.subarray(2))
  if (is(b, 0xfe, 0xff)) return new TextDecoder('utf-16be').decode(b.subarray(2))
  return new TextDecoder('utf-8').decode(b).replace(/^\uFEFF/, '')
}
const xml = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
const stripTags = (s: string) => xml(s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<\/(p|div|h\d|li|tr|br|text:p|text:h)>/gi, '\n').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ')).replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n')

async function gunzip(b: Uint8Array, limit = 100 * 1048576): Promise<Uint8Array> {
  const reader = new Blob([b as unknown as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip')).getReader(); const parts: Uint8Array[] = []; let total = 0
  for (;;) { const { done, value } = await reader.read(); if (done) break; total += value.length; if (total > limit) { reader.cancel(); fail('f_zip_bomb') } parts.push(value) }
  const out = new Uint8Array(total); let o = 0; for (const p of parts) { out.set(p, o); o += p.length } return out
}

async function downscale(dataUrl: string, max = 1280): Promise<string> {
  const img = new Image(); img.src = dataUrl
  await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('f_corrupt')) })
  const k = Math.min(1, max / Math.max(img.width, img.height))
  if (k === 1 && dataUrl.length < 900_000) return dataUrl
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.82)
}
const toDataUrl = (f: File) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.onerror = () => rej(new Error('f_corrupt')); r.readAsDataURL(f) })

// ---------- ZIP-family summaries (zip, jar, mcpack, mrpack, apk, whl, …) ----------
const MANIFESTS: [RegExp, string][] = [
  [/^fabric\.mod\.json$/, 'Minecraft mod (Fabric)'], [/^quilt\.mod\.json$/, 'Minecraft mod (Quilt)'], [/^META-INF\/neoforge\.mods\.toml$/, 'Minecraft mod (NeoForge)'],
  [/^META-INF\/mods\.toml$/, 'Minecraft mod (Forge)'], [/^mcmod\.info$/, 'Minecraft mod (legacy Forge)'], [/^paper-plugin\.yml$/, 'Minecraft plugin (Paper)'],
  [/^plugin\.yml$/, 'Minecraft plugin (Bukkit/Spigot/Paper)'], [/^bungee\.yml$/, 'Minecraft plugin (BungeeCord)'], [/^velocity-plugin\.json$/, 'Minecraft plugin (Velocity)'],
  [/^modrinth\.index\.json$/, 'Modrinth modpack'], [/^pack\.mcmeta$/, 'Minecraft datapack / resource pack'], [/^AndroidManifest\.xml$/, 'Android package'], [/^project\.json$/, 'Scratch project']
]
const KEY = /(^|\/)(fabric\.mod\.json|quilt\.mod\.json|mods\.toml|neoforge\.mods\.toml|mcmod\.info|plugin\.yml|paper-plugin\.yml|bungee\.yml|velocity-plugin\.json|pack\.mcmeta|manifest\.json|modrinth\.index\.json|MANIFEST\.MF|package\.json|pom\.xml|build\.gradle(\.kts)?|settings\.gradle(\.kts)?|gradle\.properties|pyproject\.toml|setup\.py|requirements\.txt|Cargo\.toml|go\.mod|project\.json|METADATA|index\.html|README(\.\w+)?|[\w.-]*\.mixins?\.json|[\w.-]*\.accesswidener)$/i
const SKIP_BIN = /\.(png|jpe?g|gif|webp|ogg|mp3|wav|mp4|ttf|otf|woff2?|class|so|dll|dylib|exe|bin|nbt|dat|jar|zip|gz|ico|psd|ogv|flac)$/i

async function zipSummary(buf: ArrayBuffer, name: string, o: Opts): Promise<Processed> {
  const JSZip = (await import('jszip')).default
  const zip = await JSZip.loadAsync(buf)
  type E = { path: string; size: number; entry: import('jszip').JSZipObject }
  const list: E[] = []; let total = 0
  zip.forEach((path, entry) => { if (entry.dir) return; const size = (entry as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0; total += size; list.push({ path, size, entry }) })
  if (list.length > 20000 || total > 400 * 1048576) fail('f_zip_bomb')
  const names = list.map((e) => e.path)
  const labels = new Set<string>()
  for (const n of names) for (const [re, label] of MANIFESTS) if (re.test(n)) labels.add(label)
  if (names.some((n) => /^data\//.test(n)) && names.includes('pack.mcmeta')) labels.add('datapack'); if (names.some((n) => /^assets\//.test(n)) && names.includes('pack.mcmeta')) labels.add('resource pack')
  if (names.includes('manifest.json') && (names.some((n) => /^(entities|blocks|items|scripts|texts)\//.test(n)))) labels.add('Minecraft Bedrock pack/add-on')
  const classes = names.filter((n) => n.endsWith('.class')); if (classes.length) labels.add(`Java archive (${classes.length} classes)`)
  const lines: string[] = [`ARCHIVE: ${name} — ${list.length} files, ${fmtSize(total)} unpacked.`]
  if (labels.size) lines.push(`DETECTED: ${[...labels].join('; ')}`)
  // tree (directories collapsed when huge)
  const shown = [...names].sort().slice(0, 350)
  lines.push('FILES:\n' + shown.map((n) => '  ' + n).join('\n') + (names.length > shown.length ? `\n  … and ${names.length - shown.length} more` : ''))
  if (classes.length) {
    const pk = new Map<string, number>(); for (const c of classes) { const d = c.slice(0, c.lastIndexOf('/')); pk.set(d, (pk.get(d) || 0) + 1) }
    lines.push('JAVA PACKAGES:\n' + [...pk.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([d, n]) => `  ${d.replace(/\//g, '.')} (${n})`).join('\n'))
  }
  // choose the most informative text files
  const score = (e: E) => {
    if (SKIP_BIN.test(e.path) || e.size > 400_000) return -1
    const e2 = ext(e.path); if (!(e2 in FORMATS) && !/\.(mf|info|mcmeta)$/i.test(e.path) && e2 !== 'mf') return -1
    let s = 1; if (KEY.test(e.path)) s += 100
    if (/(^|\/)en_us\.json$|\/lang\/en/i.test(e.path)) s += 20
    if (/\.(java|kt|js|ts|py|lua|mcfunction)$/i.test(e.path)) s += 12
    if (/\.(json|toml|ya?ml|properties|cfg|conf|xml)$/i.test(e.path)) s += 8
    return s - e.path.split('/').length * 0.5
  }
  const ranked = list.map((e) => ({ e, s: score(e) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s)
  const fs: Record<string, string> = {}; let used = lines.join('\n').length; let n = 0; const parts: string[] = []
  for (const { e, s } of ranked) {
    if (n >= 300) break
    let text: string; try { text = await e.entry.async('string') } catch { continue }
    if (text.includes('\u0000')) continue
    fs[e.path] = text.slice(0, 200_000); n++
    const room = o.maxChars - used - 200; if (room < 400 || parts.length >= 40) continue
    const cap = Math.min(s >= 100 ? 7000 : 3500, room); const body = text.length > cap ? text.slice(0, cap) + '\n[…truncated]' : text
    parts.push(`--- ${e.path} ---\n${body}`); used += body.length + e.path.length + 10
    o.onProgress(50 + Math.min(45, Math.round((n / 60) * 45)))
  }
  const content = lines.join('\n') + (parts.length ? '\n\nKEY FILES:\n' + parts.join('\n\n') : '')
  return { kind: 'text', content: content.slice(0, o.maxChars), truncated: content.length > o.maxChars || names.length > shown.length, fs }
}

// ---------- main entry ----------
export async function processFile(file: File, o: Opts): Promise<Processed> {
  if (file.size > o.maxBytes) fail('f_toobig')
  if (file.size === 0) fail('f_empty')
  const e = ext(file.name); const handler = FORMATS[e] ?? (file.type.startsWith('image/') ? 'image' : undefined)
  const buf = await file.arrayBuffer(); o.onProgress(30)
  const bytes = new Uint8Array(buf); const kind = sniff(bytes)
  const clip = (t: string, fs?: Record<string, string>): Processed => {
    t = t.trim(); if (!t) fail('f_empty')
    return t.length > o.maxChars ? { kind: 'text', content: t.slice(0, o.maxChars), truncated: true, fs } : { kind: 'text', content: t, fs }
  }
  const asText = (): Processed => { if (kind !== 'text') fail('f_mismatch'); return clip(decode(bytes)) }

  if (!handler) { if (kind === 'text') return asText(); fail('f_unsupported') } // unknown extension: accept only if the content really is text

  switch (handler) {
    case 'text': return asText()
    case 'image': {
      const okImg = kind === 'png' || kind === 'jpg' || kind === 'gif' || kind === 'webp' || (e === 'bmp' && kind === 'bmp') || (e === 'ico' && is(bytes, 0, 0, 1, 0)) || (e === 'avif' && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70)
      if (!okImg) fail('f_mismatch')
      return { kind: 'image', content: await downscale(await toDataUrl(file)) }
    }
    case 'pdf': {
      if (kind !== 'pdf') fail('f_mismatch')
      const pdfjs = await import('pdfjs-dist')
      pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
      const doc = await pdfjs.getDocument({ data: new Uint8Array(buf.slice(0)) }).promise; let out = ''
      for (let i = 1; i <= doc.numPages && out.length <= o.maxChars; i++) { const tc = await (await doc.getPage(i)).getTextContent(); out += `\n[Page ${i}]\n` + tc.items.map((x) => ('str' in x ? x.str : '')).join(' '); o.onProgress(40 + Math.round((i / doc.numPages) * 55)) }
      if (!out.replace(/\[Page \d+\]/g, '').trim()) fail('f_noText')
      return clip(out)
    }
    case 'docx': { if (kind !== 'zip') fail('f_mismatch'); const mammoth = await import('mammoth'); return clip((await mammoth.extractRawText({ arrayBuffer: buf })).value) }
    case 'sheet': {
      if (kind !== 'zip' && kind !== 'ole') fail('f_mismatch')
      const XLSX = await import('xlsx'); const wb = XLSX.read(bytes, { type: 'array' }); let out = ''
      for (const n of wb.SheetNames.slice(0, 20)) { const csv = XLSX.utils.sheet_to_csv(wb.Sheets[n]); out += `=== Sheet: ${n} ===\n${csv.split('\n').slice(0, 3000).join('\n')}\n\n` }
      return clip(out)
    }
    case 'rtf': {
      const t = decode(bytes); if (!t.startsWith('{\\rtf')) fail('f_mismatch')
      return clip(t.replace(/\\par[d]?/g, '\n').replace(/\\'([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\[a-z]+-?\d* ?/gi, '').replace(/[{}]/g, ''))
    }
    case 'ipynb': {
      let nb: { cells?: { cell_type: string; source: string | string[]; outputs?: { text?: string | string[] }[] }[]; metadata?: { language_info?: { name?: string } } }
      try { nb = JSON.parse(decode(bytes)) } catch { return fail('f_corrupt') }
      const lang = nb.metadata?.language_info?.name || 'python'; const join = (v: string | string[] | undefined) => (Array.isArray(v) ? v.join('') : v || '')
      return clip((nb.cells || []).map((c, i) => c.cell_type === 'markdown' ? `[cell ${i + 1} · markdown]\n${join(c.source)}` : `[cell ${i + 1} · code]\n\`\`\`${lang}\n${join(c.source)}\n\`\`\`` + (c.outputs || []).map((x) => (x.text ? `\n[output]\n${join(x.text).slice(0, 1200)}` : '')).join('')).join('\n\n'))
    }
    case 'pptx': case 'odf': case 'epub': {
      if (kind !== 'zip') fail('f_mismatch')
      const zip = await (await import('jszip')).default.loadAsync(buf); let out = ''
      if (handler === 'pptx') {
        const slides = Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => parseInt(a.replace(/\D/g, '')) - parseInt(b.replace(/\D/g, '')))
        for (const [i, n] of slides.entries()) out += `[Slide ${i + 1}]\n` + xml((await zip.files[n].async('string')).replace(/<\/a:p>/g, '\n').replace(/<(?!a:t[ >])[^>]+>/g, '').replace(/<a:t[^>]*>/g, '').replace(/<\/a:t>/g, '')) + '\n'
      } else if (handler === 'odf') out = stripTags(await (zip.file('content.xml')?.async('string') ?? fail('f_corrupt')))
      else for (const n of Object.keys(zip.files).filter((x) => /\.(x?html?)$/i.test(x) && !x.startsWith('META-INF')).sort()) { out += stripTags(await zip.files[n].async('string')) + '\n'; if (out.length > o.maxChars * 2) break }
      return clip(out)
    }
    case 'zip': { if (kind !== 'zip') fail('f_mismatch'); const r = await zipSummary(buf, file.name, o); return r }
    case 'gzip': case 'nbt': {
      let data: Uint8Array = bytes; if (kind === 'gzip') data = await gunzip(bytes)
      else if (handler === 'gzip') fail('f_mismatch')
      if (data[0] === 0x0a && (handler === 'nbt' || sniff(data) !== 'text')) {
        try { return clip(JSON.stringify(parseNBT(data), null, 1)) } catch { if (handler === 'nbt') fail('f_corrupt') }
      }
      if (handler === 'nbt') fail('f_unsupported')
      if (sniff(data) !== 'text') fail('f_unsupported')
      return clip(decode(data))
    }
  }
}
