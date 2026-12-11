/** Minimal big-endian NBT reader (Java Edition: .nbt, .dat, .schem, .litematic). Large arrays are summarised, not expanded. */
export function parseNBT(buf: Uint8Array): unknown {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  const td = new TextDecoder(); let p = 0; let nodes = 0
  const need = (n: number) => { if (p + n > buf.length) throw new Error('truncated NBT') }
  const str = (): string => { need(2); const n = dv.getUint16(p); p += 2; need(n); const s = td.decode(buf.subarray(p, p + n)); p += n; return s }
  const read = (t: number, depth: number): unknown => {
    if (depth > 64 || ++nodes > 400000) throw new Error('NBT too complex')
    switch (t) {
      case 1: need(1); return dv.getInt8(p++)
      case 2: { need(2); const v = dv.getInt16(p); p += 2; return v }
      case 3: { need(4); const v = dv.getInt32(p); p += 4; return v }
      case 4: { need(8); const v = dv.getBigInt64(p); p += 8; return Number(v) }
      case 5: { need(4); const v = dv.getFloat32(p); p += 4; return +v.toFixed(5) }
      case 6: { need(8); const v = dv.getFloat64(p); p += 8; return v }
      case 7: { need(4); const n = dv.getInt32(p); p += 4; need(n); p += n; return `<byte[${n}]>` }
      case 8: return str()
      case 9: {
        need(5); const it = dv.getUint8(p++); const n = dv.getInt32(p); p += 4
        const arr: unknown[] = []; let skipped = 0
        for (let i = 0; i < n; i++) { const v = read(it, depth + 1); if (arr.length < 40) arr.push(v); else skipped++ }
        if (skipped) arr.push(`… +${skipped} more`)
        return arr
      }
      case 10: {
        const o: Record<string, unknown> = {}; let keys = 0
        for (;;) {
          need(1); const tt = dv.getUint8(p++); if (tt === 0) break
          const k = str(); const v = read(tt, depth + 1)
          if (keys++ < 300) o[k] = v
        }
        return o
      }
      case 11: { need(4); const n = dv.getInt32(p); p += 4; need(n * 4); p += n * 4; return `<int[${n}]>` }
      case 12: { need(4); const n = dv.getInt32(p); p += 4; need(n * 8); p += n * 8; return `<long[${n}]>` }
      default: throw new Error('bad NBT tag ' + t)
    }
  }
  need(3); const rootType = dv.getUint8(p++); if (rootType !== 10) throw new Error('not NBT')
  const name = str(); const value = read(10, 0)
  return name ? { [name]: value } : value
}
