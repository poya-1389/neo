// Admin panel: announcements/offers, global prompt, users management, site settings.
import { useEffect, useState } from 'react'
import { ChevronDown, Megaphone, Plus, Search, Trash2 } from 'lucide-react'
import { useApp } from '../../store'
import { AnnBody } from '../../components/Announce'
import { Area, Btn, Field, Input, Toggle, admGet, admPost, dateStr, errLine, num, type Ann, type SiteCfg, type UserRow } from './ui'

const g = (L: Record<string, string>, k: string, n?: Record<string, string | number>) => { let v = L[k] || k; if (n) for (const [a, b] of Object.entries(n)) v = v.replace(`{${a}}`, String(b)); return v }
const PL: [string, string][] = [['startup', 'annStart'], ['chat_top', 'annChatTop'], ['chat_empty', 'annChatEmpty'], ['sidebar', 'annSidebar'], ['login', 'annLogin']]

export const emptyAnn = (): Ann => ({ id: 'a' + Math.random().toString(36).slice(2, 10), text: '', placements: ['startup'], freq: 'once', active: true, btnLabel: '', btnUrl: '', start: '', end: '' })

// ---------------- announcements ----------------
export function AnnouncementsPanel({ snap, lang, L }: { snap: { announcements: Ann[] }; lang: 'fa' | 'en'; L: Record<string, string> }) {
  const [list, setList] = useState<Ann[]>(snap.announcements.map((a) => ({ ...emptyAnn(), ...a })))
  const [openId, setOpenId] = useState<string | null>(list[0]?.id || null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const patch = (id: string, p: Partial<Ann>) => setList((o) => o.map((x) => (x.id === id ? { ...x, ...p } : x)))
  const save = async () => { setBusy(true); setMsg(null); try { await admPost({ action: 'save_announcements', list }); setMsg({ ok: true, text: g(L, 'saved') }) } catch (e) { setMsg({ ok: false, text: errLine(e, (e as Error).message) }) } finally { setBusy(false) } }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-accent2">{g(L, 'tabAnn')} <span className="text-muted">({list.length})</span></h3>
        <div className="flex gap-2">
          <Btn onClick={() => { const a = emptyAnn(); setList((o) => [a, ...o]); setOpenId(a.id) }}><Plus size={15} />{g(L, 'annAdd')}</Btn>
          <Btn kind="primary" disabled={busy} onClick={save}>{busy ? '…' : g(L, 'save')}</Btn>
        </div>
      </div>
      {msg && <span className={`text-sm ${msg.ok ? 'text-ok' : 'text-err'}`}>{msg.text}</span>}
      {list.map((a) => {
        const open = openId === a.id
        return (
          <div key={a.id} className="glass rounded-2xl">
            <button className="flex w-full items-center gap-2 p-3.5 text-start" onClick={() => setOpenId(open ? null : a.id)} aria-expanded={open}>
              <Toggle on={a.active} onClick={() => patch(a.id, { active: !a.active })} />
              <span className="min-w-0 flex-1 truncate text-sm font-medium" dir="auto">{a.text.slice(0, 80) || '…'}</span>
              <span className="hidden shrink-0 rounded bg-elev px-1.5 py-0.5 text-[.62rem] text-muted sm:inline">{a.placements.map((p) => g(L, PL.find(([k]) => k === p)?.[1] || '')).join(' · ')}</span>
              <ChevronDown size={16} className={`shrink-0 text-muted transition ${open ? 'rotate-180' : ''}`} />
            </button>
            {open && (
              <div className="space-y-3 border-t border-line p-4">
                <Field label={g(L, 'annText')}><Area value={a.text} rows={6} dir="auto" onChange={(e) => patch(a.id, { text: e.target.value })} className="!text-sm" /></Field>
                <div>
                  <span className="mb-1.5 block text-sm font-medium text-ink">{g(L, 'annPlacements')}</span>
                  <div className="flex flex-wrap gap-1.5">{PL.map(([k, l]) => (
                    <button key={k} className={`btn !py-1.5 !text-xs ${a.placements.includes(k) ? 'btn-primary' : 'btn-line'}`} onClick={() => patch(a.id, { placements: a.placements.includes(k) ? a.placements.filter((x) => x !== k) : [...a.placements, k] })}>{g(L, l)}</button>))}</div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={g(L, 'annFreq')}>
                    <div className="flex gap-1">
                      <Btn kind={a.freq === 'once' ? 'primary' : 'line'} onClick={() => patch(a.id, { freq: 'once' })}>{g(L, 'annOnce')}</Btn>
                      <Btn kind={a.freq === 'always' ? 'primary' : 'line'} onClick={() => patch(a.id, { freq: 'always' })}>{g(L, 'annAlways')}</Btn>
                    </div>
                  </Field>
                  <div className="grid grid-cols-2 gap-2">
                    <Field label={g(L, 'annFrom')}><Input type="date" value={a.start?.slice(0, 10) || ''} onChange={(e) => patch(a.id, { start: e.target.value })} dir="ltr" /></Field>
                    <Field label={g(L, 'annTo')}><Input type="date" value={a.end?.slice(0, 10) || ''} onChange={(e) => patch(a.id, { end: e.target.value })} dir="ltr" /></Field>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={g(L, 'annBtnLabel')}><Input value={a.btnLabel} dir="auto" onChange={(e) => patch(a.id, { btnLabel: e.target.value })} /></Field>
                  <Field label={g(L, 'annBtnUrl')}><Input value={a.btnUrl} dir="ltr" placeholder="https://…" onChange={(e) => patch(a.id, { btnUrl: e.target.value })} className="font-mono !text-xs" /></Field>
                </div>
                <div>
                  <span className="mb-1.5 block text-sm font-medium text-ink">{g(L, 'annPreview')}</span>
                  <div className="rounded-2xl border border-accent/30 bg-bg2/60 p-4">{a.text.trim() ? <AnnBody a={a} /> : <span className="text-sm text-muted">…</span>}</div>
                </div>
                <div className="flex justify-end"><Btn kind="danger" onClick={() => { setList((o) => o.filter((x) => x.id !== a.id)); if (openId === a.id) setOpenId(null) }}><Trash2 size={15} />{g(L, 'delete')}</Btn></div>
              </div>)}
          </div>)
      })}
      {list.length === 0 && <p className="rounded-2xl border border-dashed border-line p-6 text-center text-sm text-muted"><Megaphone size={20} className="mx-auto mb-2 text-muted" />{g(L, 'annAdd')}</p>}
    </div>
  )
}

// ---------------- global prompt ----------------
export function PromptPanel({ snap, lang, L }: { snap: { prompt: string }; lang: 'fa' | 'en'; L: Record<string, string> }) {
  const [val, setVal] = useState(snap.prompt || '')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const save = async (clear = false) => { setBusy(true); setMsg(null); try { await admPost({ action: 'save_prompt', prompt: clear ? '' : val }); if (clear) setVal(''); setMsg({ ok: true, text: g(L, 'saved') }) } catch (e) { setMsg({ ok: false, text: errLine(e, (e as Error).message) }) } finally { setBusy(false) } }
  return (
    <div className="space-y-3">
      <h3 className="text-sm font-bold text-accent2">{g(L, 'promptTitle')}</h3>
      <p className="text-sm leading-7 text-muted">{g(L, 'promptDesc')}</p>
      <Area value={val} rows={18} dir="auto" onChange={(e) => setVal(e.target.value)} className="!font-mono !text-xs !leading-6" />
      <div className="flex flex-wrap items-center gap-2">
        <Btn kind="primary" disabled={busy} onClick={() => save(false)}>{busy ? '…' : g(L, 'save')}</Btn>
        <Btn disabled={busy || !val} onClick={() => save(true)}>{g(L, 'promptEmpty')}</Btn>
        <span className="text-xs text-muted">{g(L, 'promptChars', { n: num(val.length) })}</span>
        {msg && <span className={`text-sm ${msg.ok ? 'text-ok' : 'text-err'}`}>{msg.text}</span>}
      </div>
      <p className="text-xs text-muted">{g(L, 'promptDefaultHint')}</p>
    </div>
  )
}

// ---------------- users ----------------
export function UsersPanel({ lang, L }: { lang: 'fa' | 'en'; L: Record<string, string> }) {
  const { t } = useApp()
  const [users, setUsers] = useState<UserRow[] | null>(null)
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [tempDate, setTempDate] = useState<Record<string, string>>({})
  const load = async () => { try { const j = await admGet('users'); setUsers(j.users || []) } catch { setUsers([]) } }
  useEffect(() => { load() }, [])
  const act = async (id: string, patch: object) => {
    setBusy(id); setMsg(null)
    try { await admPost({ action: 'user_set', id, patch }); await load(); setMsg({ ok: true, text: g(L, 'saved') }) }
    catch (e) { setMsg({ ok: false, text: errLine(e, (e as Error).message === 'self' ? g(L, 'userSelf') : t('err_server_error')) }) }
    finally { setBusy('') }
  }
  const delUser = async (id: string) => {
    setBusy(id); setMsg(null)
    try { await admPost({ action: 'user_delete', id }); await load(); setMsg({ ok: true, text: g(L, 'saved') }) }
    catch (e) { setMsg({ ok: false, text: errLine(e, (e as Error).message === 'self' ? g(L, 'userSelf') : t('err_server_error')) }) }
    finally { setBusy('') }
  }
  const list = (users || []).filter((u) => (u.username + u.display_name).toLowerCase().includes(q.toLowerCase()))
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-accent2">{g(L, 'usersTitle')} <span className="text-muted">({users ? users.length : '…'})</span></h3>
        <div className="relative"><Search size={14} className="absolute start-3 top-2.5 text-muted" /><Input value={q} placeholder={g(L, 'search')} onChange={(e) => setQ(e.target.value)} className="!ps-8 !py-2" /></div>
      </div>
      {msg && <span className={`text-sm ${msg.ok ? 'text-ok' : 'text-err'}`}>{msg.text}</span>}
      <div className="space-y-2">
        {list.map((u) => {
          const disabledNow = u.disabled && (!u.disabled_until || new Date(u.disabled_until) > new Date())
          return (
            <div key={u.id} className={`glass rounded-2xl p-3.5 ${disabledNow ? 'opacity-70' : ''}`}>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`h-2 w-2 shrink-0 rounded-full ${disabledNow ? 'bg-err' : 'bg-ok'}`} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate font-semibold text-sm" dir="auto">{u.display_name}</span>
                    <span className="truncate text-xs text-muted" dir="ltr">@{u.username}</span>
                    {u.role === 'admin' && <span className="rounded bg-accent/15 px-1.5 text-[.62rem] font-semibold text-accent2">{g(L, 'userAdmin')}</span>}
                    {disabledNow && <span className="rounded bg-err/15 px-1.5 text-[.62rem] font-semibold text-err">{g(L, 'userDisabled')}{u.disabled_until && u.disabled && ` · ${g(L, 'userUntil', { d: dateStr(u.disabled_until) })}`}</span>}
                  </div>
                  <div className="text-[.7rem] text-muted">{g(L, 'userReq30')}: {num(u.requests30 || 0)} · {g(L, 'userLast')}: {u.lastSeen ? dateStr(u.lastSeen) : '—'} · {dateStr(u.created_at)}</div>
                </div>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                {disabledNow ? <Btn onClick={() => act(u.id, { disabled: false })}>{g(L, 'userEnable')}</Btn> : <>
                  <Input type="date" value={tempDate[u.id] || ''} onChange={(e) => setTempDate((o) => ({ ...o, [u.id]: e.target.value }))} className="!w-36 !py-1.5 !text-xs" dir="ltr" />
                  <Btn disabled={!tempDate[u.id]} onClick={() => act(u.id, { disabled: true, disabled_until: tempDate[u.id] })}>{g(L, 'userDisableTemp')}</Btn>
                  <Btn kind="danger" onClick={() => act(u.id, { disabled: true, disabled_until: null })}>{g(L, 'userDisablePerm')}</Btn>
                </>}
                {u.role === 'admin'
                  ? <Btn onClick={() => act(u.id, { role: 'user' })}>{g(L, 'userDemote')}</Btn>
                  : <Btn onClick={() => act(u.id, { role: 'admin' })}>{g(L, 'userMakeAdmin')}</Btn>}
                <Btn kind="danger" onClick={() => { if (window.confirm(g(L, 'userDelete') + ' @' + u.username + '?')) delUser(u.id) }}><Trash2 size={14} /></Btn>
                {busy === u.id && <span className="text-xs text-muted">…</span>}
              </div>
              {disabledNow && u.disabled_note && <p className="mt-2 rounded-lg bg-bg2 px-2.5 py-1.5 text-xs text-muted" dir="auto">{u.disabled_note}</p>}
            </div>)
        })}
        {users && list.length === 0 && <p className="rounded-2xl border border-dashed border-line p-6 text-center text-sm text-muted">{g(L, 'userNone')}</p>}
        {!users && <p className="p-6 text-center text-sm text-muted">…</p>}
      </div>
    </div>
  )
}

// ---------------- site settings ----------------
export function SettingsPanel({ snap, lang, L }: { snap: { site: SiteCfg; providers: { id: string; name: string }[]; env: Record<string, boolean> }; lang: 'fa' | 'en'; L: Record<string, string> }) {
  const [site, setSite] = useState<SiteCfg>(snap.site || {})
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const p = (x: Partial<SiteCfg>) => setSite((o) => ({ ...o, ...x }))
  const save = async () => { setBusy(true); setMsg(null); try { await admPost({ action: 'save_site', site }); setMsg({ ok: true, text: g(L, 'saved') }) } catch (e) { setMsg({ ok: false, text: errLine(e, (e as Error).message) }) } finally { setBusy(false) } }
  const REMOVABLE = ['AI_API_KEY', 'AI_BASE_URL', 'AI_PROVIDER_NAME', 'AI_MODELS', 'AI_IMAGE_MODEL', 'AI_IMAGE_BASE_URL', 'AI_IMAGE_API_KEY', 'AI_IMAGE_CHAT_MODEL', 'TAVILY_API_KEY', 'AI_MAX_TOKENS', 'AI_CONTEXT_CHARS', 'AI_WORKSPACE_CHARS', 'ACCESS_CODE']
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-bold text-accent2">{g(L, 'setTitle')}</h3>
        <div className="flex items-center gap-2"><Btn kind="primary" disabled={busy} onClick={save}>{busy ? '…' : g(L, 'save')}</Btn>{msg && <span className={`text-sm ${msg.ok ? 'text-ok' : 'text-err'}`}>{msg.text}</span>}</div>
      </div>
      <div className="glass space-y-4 rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <Toggle on={!!site.maintenance?.enabled} onClick={() => p({ maintenance: { ...site.maintenance, enabled: !site.maintenance?.enabled } })} label={g(L, 'setMaintenance')} />
        </div>
        {site.maintenance?.enabled && <Field label={g(L, 'setMaintMsg')}><Area value={site.maintenance?.message || ''} rows={2} dir="auto" onChange={(e) => p({ maintenance: { enabled: true, message: e.target.value } })} /></Field>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={g(L, 'setAccess')}><Input value={site.accessCode || ''} dir="ltr" onChange={(e) => p({ accessCode: e.target.value })} className="font-mono !text-xs" /></Field>
          <Field label={g(L, 'setTavily')}><Input value={site.tavilyKey || ''} dir="ltr" type="password" placeholder={snap.env?.tavily ? '•••• (env)' : ''} onChange={(e) => p({ tavilyKey: e.target.value })} className="font-mono !text-xs" /></Field>
        </div>
      </div>
      <div className="glass space-y-4 rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3"><h4 className="text-sm font-semibold">{g(L, 'setImage')}</h4>
          <Toggle on={!!site.image?.enabled} onClick={() => p({ image: { ...site.image, enabled: !site.image?.enabled } })} label={g(L, 'setImgEnabled')} /></div>
        {site.image?.enabled && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={g(L, 'setImgProv')}>
              <div className="relative">
                <select className="input appearance-none pe-8" value={site.image?.providerId || ''} onChange={(e) => p({ image: { ...site.image, providerId: e.target.value } })}>
                  <option value="">—</option>
                  {snap.providers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
                <ChevronDown size={15} className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-muted" />
              </div>
            </Field>
            <Field label={g(L, 'setImgModel')}><Input value={site.image?.model || ''} dir="ltr" onChange={(e) => p({ image: { ...site.image, model: e.target.value } })} className="font-mono !text-xs" /></Field>
            <Field label={g(L, 'setImgChat')}><Input value={site.image?.chatModel || ''} dir="ltr" onChange={(e) => p({ image: { ...site.image, chatModel: e.target.value } })} className="font-mono !text-xs" /></Field>
          </div>)}
      </div>
      <div className="glass grid gap-3 rounded-2xl p-4 sm:grid-cols-3 sm:p-5">
        <Field label={g(L, 'setTokens')}><Input type="number" min={1024} max={64000} value={site.maxTokens || ''} dir="ltr" onChange={(e) => p({ maxTokens: Number(e.target.value) || undefined })} /></Field>
        <Field label={g(L, 'setContext')}><Input type="number" min={4000} max={1000000} value={site.contextChars || ''} dir="ltr" onChange={(e) => p({ contextChars: Number(e.target.value) || undefined })} /></Field>
        <Field label={g(L, 'setWs')}><Input type="number" min={4000} max={1000000} value={site.workspaceChars || ''} dir="ltr" onChange={(e) => p({ workspaceChars: Number(e.target.value) || undefined })} /></Field>
      </div>
      <div className="rounded-2xl border border-line bg-bg2/50 p-4 text-xs leading-6 text-muted">
        <p className="mb-1 font-semibold text-ink">{g(L, 'setEnvHint')}</p>
        <div className="flex flex-wrap gap-1.5">{REMOVABLE.map((k) => <code key={k} className="rounded bg-elev px-1.5 py-0.5 font-mono text-[.68rem]" dir="ltr">{k}</code>)}</div>
        <p className="mt-2">SUPABASE_URL · SUPABASE_SERVICE_ROLE_KEY · ADMIN_PASSWORD · NEO_* — <span className="text-ink">{lang === 'fa' ? 'این‌ها را نگه دارید.' : 'keep these.'}</span></p>
      </div>
    </div>
  )
}
