// Provider-aware helpers: Google Gemini (and Vertex-style Google hosts) need special URLs.
// Native Gemini API:  GET {base}/models with the key in the "x-goog-api-key" header.
// OpenAI-compat layer: {base}/openai/chat/completions with "Authorization: Bearer <key>".
// The admin can paste either URL; we normalise here so both work.

const IS_GOOGLE = /(^|\.)generativelanguage\.googleapis\.com$/i

export function providerKind(baseUrl) {
  return IS_GOOGLE.test(String(baseUrl || '').replace(/^https?:\/\//i, '').split('/')[0].split(':')[0]) ? 'gemini' : ''
}

/** Ensures a Gemini base URL has a version path; other providers pass through untouched. */
export function normalizeBase(baseUrl) {
  let b = String(baseUrl || '').trim().replace(/\/+$/, '')
  if (!b) return b
  if (providerKind(b) && !/\/(v1|v1beta|v1alpha)(\/|$)/.test(b)) b += '/v1beta'
  return b
}

/** The base to use for OpenAI-style chat completions (Gemini → /openai sub-path). */
export function chatBase(baseUrl, kind) {
  const b = normalizeBase(baseUrl)
  if (kind === 'gemini' && !/\/openai$/.test(b)) return b + '/openai'
  return b
}

function parseOpenAI(j) {
  const list = Array.isArray(j?.data) ? j.data : Array.isArray(j?.models) ? j.models : Array.isArray(j) ? j : []
  return list.filter((m) => typeof m?.id === 'string').map((m) => ({
    id: m.id, owner: m.owned_by,
    description: typeof m.description === 'string' ? m.description.slice(0, 220) : undefined,
    context: Number(m.context_length || m.context_window || m.max_context_length) || undefined
  }))
}

function parseGeminiNative(j) {
  const raw = Array.isArray(j?.models) ? j.models : []
  const chat = raw.filter((m) => typeof m?.name === 'string' && (!Array.isArray(m.supportedGenerationMethods) || m.supportedGenerationMethods.includes('generateContent')))
  const use = chat.length ? chat : raw
  return use.map((m) => ({
    id: m.name.replace(/^models\//, ''),
    owner: 'google',
    description: typeof m.description === 'string' ? m.description.slice(0, 220) : undefined,
    context: Number(m.inputTokenLimit) || undefined
  }))
}

/**
 * Lists models for any provider. Returns { kind, baseUrl, ok, status, models, detail }.
 * Gemini: native list first (rich metadata, x-goog-api-key), OpenAI-compat list as fallback.
 * Everything else: OpenAI-compatible GET /models with Bearer auth.
 */
export async function discoverModels(baseUrl, apiKey) {
  const kind = providerKind(baseUrl)
  const base = normalizeBase(baseUrl)
  if (!base || !apiKey) return { kind, baseUrl: base, ok: false, status: 0, models: [], detail: 'missing base url or key' }

  if (kind === 'gemini') {
    // 1) native list — works with the plain AI Studio key
    try {
      const r = await fetch(`${base}/models`, { headers: { 'x-goog-api-key': apiKey }, signal: AbortSignal.timeout(15000) })
      if (r.ok) {
        const models = parseGeminiNative(await r.json())
        if (models.length) return { kind, baseUrl: base, ok: true, status: 200, models, via: 'native' }
      }
    } catch { /* fall through */ }
    // 2) OpenAI-compat list (Bearer) — in case the native path is blocked
    try {
      const r = await fetch(`${chatBase(base, kind)}/models`, { headers: { Authorization: `Bearer ${apiKey}` }, signal: AbortSignal.timeout(15000) })
      if (r.ok) return { kind, baseUrl: base, ok: true, status: 200, models: parseOpenAI(await r.json()), via: 'openai' }
      return { kind, baseUrl: base, ok: false, status: r.status, models: [], detail: (await r.text()).slice(0, 200) }
    } catch (e) { return { kind, baseUrl: base, ok: false, status: 0, models: [], detail: String(e?.message || 'network error').slice(0, 200) } }
  }

  try {
    const r = await fetch(`${base}/models`, { headers: { Authorization: `Bearer ${apiKey}` }, signal: AbortSignal.timeout(15000) })
    if (!r.ok) return { kind, baseUrl: base, ok: false, status: r.status, models: [], detail: (await r.text()).slice(0, 200) }
    return { kind, baseUrl: base, ok: true, status: 200, models: parseOpenAI(await r.json()) }
  } catch (e) { return { kind, baseUrl: base, ok: false, status: 0, models: [], detail: String(e?.message || 'network error').slice(0, 200) } }
}
