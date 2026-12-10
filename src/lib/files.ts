const TEXT_EXT = ['txt', 'md', 'csv', 'json', 'js', 'jsx', 'ts', 'tsx', 'py', 'html', 'htm', 'css', 'xml', 'yml', 'yaml', 'log']
export const ACCEPT = '.pdf,.txt,.md,.docx,.csv,.json,.js,.jsx,.ts,.tsx,.py,.html,.css,image/*'
export const ext = (n: string) => (n.split('.').pop() || '').toLowerCase()
export const fmtSize = (b: number) => (b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1048576).toFixed(1)} MB`)
export const uid = (): string => {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16) })
}

function readFile(file: File, mode: 'text' | 'buffer' | 'url', onProgress: (p: number) => void): Promise<any> {
  return new Promise((res, rej) => {
    const r = new FileReader()
    r.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 70))
    r.onerror = () => rej(new Error('Could not read the file'))
    r.onload = () => res(r.result)
    mode === 'text' ? r.readAsText(file) : mode === 'buffer' ? r.readAsArrayBuffer(file) : r.readAsDataURL(file)
  })
}

async function downscale(dataUrl: string, max = 1280): Promise<string> {
  const img = new Image(); img.src = dataUrl
  await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('Invalid image')) })
  const k = Math.min(1, max / Math.max(img.width, img.height))
  if (k === 1 && dataUrl.length < 900_000) return dataUrl
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.82)
}

export interface Processed { kind: 'text' | 'image'; content: string; truncated?: boolean }

export async function processFile(file: File, o: { maxBytes: number; maxChars: number; onProgress: (p: number) => void }): Promise<Processed> {
  if (file.size > o.maxBytes) throw new Error(`File is larger than ${Math.round(o.maxBytes / 1048576)} MB`)
  const e = ext(file.name)
  const clip = (t: string): Processed => {
    t = t.trim(); if (!t) throw new Error('No readable text found in the file')
    return t.length > o.maxChars ? { kind: 'text', content: t.slice(0, o.maxChars), truncated: true } : { kind: 'text', content: t }
  }
  if (file.type.startsWith('image/')) {
    const url = await readFile(file, 'url', o.onProgress); o.onProgress(90)
    return { kind: 'image', content: await downscale(url) }
  }
  if (e === 'pdf') {
    const buf: ArrayBuffer = await readFile(file, 'buffer', o.onProgress)
    const pdfjs = await import('pdfjs-dist')
    const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
    pdfjs.GlobalWorkerOptions.workerSrc = worker
    const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise
    let out = ''
    for (let i = 1; i <= doc.numPages && out.length <= o.maxChars; i++) {
      const tc = await (await doc.getPage(i)).getTextContent()
      out += `\n[Page ${i}]\n` + tc.items.map((x: any) => x.str).join(' ')
      o.onProgress(70 + Math.round((i / doc.numPages) * 28))
    }
    if (!out.replace(/\[Page \d+\]/g, '').trim()) throw new Error('No extractable text (scanned PDF?)')
    return clip(out)
  }
  if (e === 'docx') {
    const buf: ArrayBuffer = await readFile(file, 'buffer', o.onProgress)
    const mammoth = await import('mammoth')
    o.onProgress(85)
    return clip((await mammoth.extractRawText({ arrayBuffer: buf })).value)
  }
  if (TEXT_EXT.includes(e) || file.type.startsWith('text/')) return clip(await readFile(file, 'text', o.onProgress))
  throw new Error('Unsupported file type')
}
