// Admin panel: providers (unlimited API bases + keys) and the curated model list.
import { useState } from 'react'
import { Check, ChevronDown, Copy, Pencil, Plug, Plus, Search, Trash2, X } from 'lucide-react'
import { useApp } from '../../store'
import { Area, Btn, Field, Input, Toggle, admGet, admPost, num, type MEntry, type Provider } from './ui'

const g = (L: Record<string, string>, k: string, n?: Record<string, string | number>) => { let v = L[k] || k; if (n) for (const [a, b] of Object.entries(n)) v = v.replace(`{${a}}`, String(b)); return v }

export function ModelsPanel({ snap, reload, lang, L }: { snap: { providers: Provider[]; models: MEntry[] }; reload: () => void; lang: 'fa' | 'en'; L: Record<string, string> }) {
  const { t } = useApp()
  const [providers, setProviders] = useState<Provider[]>(snap.providers)
  const [entries, setEntries] = useState<MEntry[]>(snap.models)
  const [dirty, setDirty] = useState({ p: false, m: false })
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [edit, setEdit] = useState<MEntry | null>(null)
  const [discover, setDiscover] = useState<{ providerId: string; name: string; ok: boolean; models: string[] }[]>([])
  const [dlOpen, setDlOpen] = useState(false)
  const [dq, setDq] = useState('')
  const fa = lang === 'fa'; void fa

  const note = msg && <span className={`text-sm ${msg.ok ? 'text-ok' : 'text-err'}`} role={msg.ok ? 'status' : 'alert'}>{msg.text}</span>

  const saveP = async () => {
    setBusy('p'); setMsg(null)
    try { await admPost({ action: 'save_providers', providers: providers.map((p) => ({ id: p.id, name: p.name, baseUrl: p.baseUrl, apiKey: p.apiKey || '', enabled: p.enabled })) }); setDirty({ p: false, m: dirty.m }); setMsg({ ok: true, text: g(L, 'saved') }); reload() }
    catch (e) { setMsg({ ok: false, text: (e as Error).message === 'invalid' ? g(L, 'provFail') : t('err_server_error') }) }
    finally { setBusy('') }
  }
  const saveM = async () => {
    setBusy('m'); setMsg(null)
    try { await admPost({ action: 'save_models', entries: entries.map((e, i) => ({ ...e, order: i })) }); setDirty({ p: dirty.p, m: false }); setMsg({ ok: true, text: g(L, 'saved') }); reload() }
    catch (e) { setMsg({ ok: false, text: (e as Error).message === 'invalid' ? g(L, 'provFail') : t('err_server_error') }) }
    finally { setBusy('') }
  }
  const test = async (p: { baseUrl?: string; apiKey?: string }) => {
    setBusy('t'); setMsg(null)
    try {
      const r = await admPost({ action: 'test_provider', baseUrl: p.baseUrl, apiKey: p.apiKey })
      setMsg({ ok: !!r.ok, text: r.ok ? g(L, 'provOk', { n: num(r.count || 0) }) + (r.sample?.length ? ` · ${r.sample.slice(0, 4).join(', ')}` : '') : `${g(L, 'provFail')} (HTTP ${r.status}) ${r.detail || ''}` })
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }) }
    finally { setBusy('') }
  }
  const discoverNow = async () => {
    setBusy('d'); setDlOpen(true); setDiscover([])
    try { const r = await admGet('discover'); setDiscover(r.discover || []) } catch { setDiscover([]) } finally { setBusy('') }
  }
  const addEntry = (upstream?: string, providerId?: string) => {
    const e: MEntry = { id: 'm' + Math.random().toString(36).slice(2, 10), providerId: providerId || providers[0]?.id || 'default', upstream: upstream || '', name: upstream || '', desc: '', tags: [], tier: '', locked: false, enabled: true, prompt: '' }
    setEntries((o) => [...o, e]); setEdit(e); setDirty({ p: dirty.p, m: true }); setDlOpen(false)
  }
  const patch = (id: string, p: Partial<MEntry>) => { setEntries((o) => o.map((x) => (x.id === id ? { ...x, ...p } : x))); setEdit((e) => (e && e.id === id ? { ...e, ...p } : e)); setDirty({ p: dirty.p, m: true }) }
  const copyEntry = (e: MEntry) => {
    const c: MEntry = { ...e, id: e.id + '-copy' + Math.random().toString(36).slice(2, 5), name: e.name + ' ✳', order: (e.order || 0) + 1 }
    setEntries((o) => [...o, c]); setDirty({ p: dirty.p, m: true }); setEdit(c)
  }
  const del = (id: string) => { setEntries((o) => o.filter((x) => x.id !== id)); setEdit(null); setDirty({ p: dirty.p, m: true }) }
  const provName = (id: string) => providers.find((p) => p.id === id)?.name || id

  return (
    <div className="space-y-6">
      {note}
      {/* ---------- providers ---------- */}
      <section className="glass rounded-2xl p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-accent2">{g(L, 'providers')} <span className="text-muted">({providers.length})</span></h3>
          <div className="flex gap-2">
            <Btn onClick={() => { setProviders((o) => [...o, { id: 'p' + Math.random().toString(36).slice(2, 8), name: '', baseUrl: '', enabled: true, apiKey: '' }]); setDirty({ p: true, m: dirty.m }) }}><Plus size={15} />{g(L, 'provAdd')}</Btn>
            <Btn kind="primary" disabled={busy === 'p' || !dirty.p} onClick={saveP}>{busy === 'p' ? '…' : g(L, 'save')}</Btn>
          </div>
        </div>
        <p className="mb-3 text-xs text-muted">{g(L, 'provKeepKey')}</p>
        <div className="space-y-2">
          {providers.map((p) => (
            <div key={p.id} className="rounded-xl border border-line bg-bg2/50 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <Toggle on={p.enabled} onClick={() => { setProviders((o) => o.map((x) => (x.id === p.id ? { ...x, enabled: !x.enabled } : x))); setDirty({ p: true, m: dirty.m }) }} />
                <Input value={p.name} placeholder={g(L, 'provName')} onChange={(e) => { setProviders((o) => o.map((x) => (x.id === p.id ? { ...x, name: e.target.value } : x))); setDirty({ p: true, m: dirty.m }) }} className="!w-36 sm:!w-44" />
                <Input value={p.baseUrl} dir="ltr" placeholder="https://api.openai.com/v1" onChange={(e) => { setProviders((o) => o.map((x) => (x.id === p.id ? { ...x, baseUrl: e.target.value } : x))); setDirty({ p: true, m: dirty.m }) }} className="min-w-0 flex-1 font-mono !text-xs" />
                <Input value={p.apiKey ?? ''} dir="ltr" type="password" placeholder={p.keyHint || g(L, 'provKey')} onChange={(e) => { setProviders((o) => o.map((x) => (x.id === p.id ? { ...x, apiKey: e.target.value } : x))); setDirty({ p: true, m: dirty.m }) }} className="!w-44 font-mono !text-xs" />
                <Btn disabled={busy === 't'} onClick={() => test({ baseUrl: p.baseUrl, apiKey: p.apiKey || (p.keyHint ? 'keep' : '') })} title={g(L, 'provTest')}><Plug size={15} /></Btn>
                <Btn kind="danger" onClick={() => { setProviders((o) => o.filter((x) => x.id !== p.id)); setDirty({ p: true, m: dirty.m }) }}><Trash2 size={15} /></Btn>
              </div>
            </div>))}
          {providers.length === 0 && <div className="rounded-xl border border-dashed border-line p-4 text-center text-sm text-muted">{g(L, 'noProviders')}</div>}
        </div>
        <div className="mt-2 flex gap-2">
          <Btn disabled={busy === 't'} onClick={() => test({})}>{busy === 't' ? '…' : g(L, 'provTest')}</Btn>
        </div>
      </section>

      {/* ---------- model list ---------- */}
      <section className="glass rounded-2xl p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-accent2">{g(L, 'modelsList')} <span className="text-muted">({entries.length})</span>{dirty.m && <span className="ms-2 rounded bg-orange-500/15 px-1.5 text-[.65rem] text-orange-400">{g(L, 'dirty')}</span>}</h3>
          <div className="flex gap-2">
            <Btn onClick={discoverNow} disabled={busy === 'd'}><Search size={15} />{busy === 'd' ? '…' : g(L, 'modelFromUp')}</Btn>
            <Btn onClick={() => addEntry()}><Plus size={15} />{g(L, 'manualId')}</Btn>
            <Btn kind="primary" disabled={busy === 'm' || !dirty.m} onClick={saveM}>{busy === 'm' ? '…' : g(L, 'save')}</Btn>
          </div>
        </div>
        {entries.length === 0 && <p className="rounded-xl border border-dashed border-line p-4 text-center text-sm text-muted">{g(L, 'noProviders')}</p>}
        <ul className="divide-y divide-line">
          {entries.map((e, i) => (
            <li key={e.id} className="flex flex-wrap items-center gap-2 py-2.5">
              <span className="w-6 text-center text-xs text-muted">{i + 1}</span>
              <Toggle on={e.enabled} onClick={() => patch(e.id, { enabled: !e.enabled })} />
              <button className="min-w-0 flex-1 text-start" onClick={() => setEdit(e)}>
                <span className="flex flex-wrap items-center gap-1.5"><span className="truncate font-semibold text-sm" dir="ltr">{e.name || e.upstream}</span>
                  {e.locked && <span className="rounded bg-elev px-1.5 text-[.62rem] text-muted">{g(L, 'modelLocked')}</span>}
                  {e.tier && <span className="rounded bg-elev px-1.5 text-[.62rem] text-muted">{g(L, e.tier === 'free' ? 'tierFree' : 'tierPaid')}</span>}
                  {e.tags.map((tag) => <span key={tag} className="rounded bg-accent/15 px-1.5 text-[.62rem] text-accent2" dir="auto">{tag}</span>)}
                  {e.prompt && <span className="rounded bg-indigo-500/15 px-1.5 text-[.62rem] text-indigo-400" dir="auto">{g(L, 'modelPrompt').split('(')[0]}</span>}
                </span>
                <span className="block truncate text-xs text-muted" dir="ltr">{provName(e.providerId)} · {e.upstream}</span>
              </button>
              <Btn onClick={() => setEdit(e)} aria-label={g(L, 'edit')}><Pencil size={14} /></Btn>
              <Btn onClick={() => copyEntry(e)} aria-label={g(L, 'modelCopy')}><Copy size={14} /></Btn>
              <Btn kind="danger" onClick={() => del(e.id)} aria-label={g(L, 'delete')}><Trash2 size={14} /></Btn>
            </li>))}
        </ul>
      </section>

      {/* ---------- discovery drawer ---------- */}
      {dlOpen && (
        <div className="fixed inset-0 z-[90] grid place-items-end bg-black/60 sm:place-items-center" onClick={() => setDlOpen(false)}>
          <div className="glass max-h-[80dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl p-4 sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between"><h4 className="font-bold">{g(L, 'modelFromUp')}</h4><Btn onClick={() => setDlOpen(false)}><X size={16} /></Btn></div>
            <Input value={dq} placeholder={g(L, 'search')} onChange={(e) => setDq(e.target.value)} className="mb-2" />
            {discover.map((d) => (
              <div key={d.providerId} className="mb-3">
                <div className="mb-1 text-xs font-semibold text-accent2" dir="auto">{d.name} {d.ok ? `· ${d.models.length}` : `· ${g(L, 'provFail')}`}</div>
                <ul className="max-h-40 space-y-1 overflow-y-auto">
                  {d.models.filter((m) => m.toLowerCase().includes(dq.toLowerCase())).map((m) => (
                    <li key={m}>
                      <button className="flex w-full items-center justify-between gap-2 rounded-lg border border-line px-2.5 py-1.5 text-start text-xs font-mono transition hover:border-accent/60" dir="ltr" onClick={() => addEntry(m, d.providerId)}>
                        <span className="truncate">{m}</span><Plus size={13} className="shrink-0 text-accent2" />
                      </button>
                    </li>))}
                </ul>
              </div>))}
            {discover.length === 0 && <p className="py-6 text-center text-sm text-muted">…</p>}
          </div>
        </div>)}

      {/* ---------- entry editor ---------- */}
      {edit && (
        <div className="fixed inset-0 z-[90] grid place-items-end bg-black/60 sm:place-items-center" onClick={() => setEdit(null)}>
          <div className="glass max-h-[88dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl p-4 sm:rounded-3xl sm:p-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between"><h4 className="font-bold" dir="ltr">{edit.name || edit.upstream || '…'}</h4><Btn onClick={() => setEdit(null)}><X size={16} /></Btn></div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={g(L, 'modelName')}><Input value={edit.name} onChange={(e) => patch(edit.id, { name: e.target.value })} /></Field>
              <Field label={g(L, 'modelUpstream')}><Input dir="ltr" value={edit.upstream} onChange={(e) => patch(edit.id, { upstream: e.target.value })} className="font-mono !text-xs" /></Field>
              <Field label={g(L, 'modelDesc')}><Input value={edit.desc} dir="auto" onChange={(e) => patch(edit.id, { desc: e.target.value })} /></Field>
              <Field label={g(L, 'modelTier')}>
                <div className="flex gap-1">
                  {(['', 'free', 'paid'] as const).map((x) => <Btn key={x || 'n'} kind={edit.tier === x ? 'primary' : 'line'} onClick={() => patch(edit.id, { tier: x })}>{x ? g(L, x === 'free' ? 'tierFree' : 'tierPaid') : g(L, 'tierNone')}</Btn>)}
                </div>
              </Field>
              <Field label={g(L, 'modelTags')}><Input value={edit.tags.join(', ')} dir="auto" onChange={(e) => patch(edit.id, { tags: e.target.value.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 4) })} /></Field>
              <Field label={g(L, 'providers')}>
                <div className="relative">
                  <select className="input appearance-none pe-8" value={edit.providerId} onChange={(e) => patch(edit.id, { providerId: e.target.value })}>
                    {providers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                  <ChevronDown size={15} className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-muted" />
                </div>
              </Field>
              <div className="flex items-center gap-4 sm:col-span-2">
                <Toggle on={edit.enabled} onClick={() => patch(edit.id, { enabled: !edit.enabled })} label={g(L, 'modelEnabled')} />
                <Toggle on={edit.locked} onClick={() => patch(edit.id, { locked: !edit.locked })} label={g(L, 'modelLocked')} />
              </div>
              <div className="sm:col-span-2">
                <Field label={g(L, 'modelPrompt')} hint={g(L, 'modelPromptNote')}>
                  <Area value={edit.prompt} dir="auto" rows={7} className="!font-mono !text-xs" onChange={(e) => patch(edit.id, { prompt: e.target.value })} />
                </Field>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <Btn kind="danger" onClick={() => { del(edit.id) }}><Trash2 size={15} />{g(L, 'modelDelete')}</Btn>
              <Btn kind="primary" onClick={() => setEdit(null)}><Check size={15} />{g(L, 'save')}</Btn>
            </div>
          </div>
        </div>)}
    </div>
  )
}
