export const BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000'
export const url = p => `${BASE}/files/${p}`
async function req(path, opt = {}) {
  let r; try { r = await fetch(BASE + path, opt) } catch { throw new Error('Backend unreachable. Is it running on ' + BASE + '?') }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.detail || r.statusText); return j
}
export const get = p => req(p)
export const del = p => req(p, { method: 'DELETE' })
export const post = (p, obj) => { const f = new FormData(); Object.entries(obj).forEach(([k, v]) => f.append(k, v)); return req(p, { method: 'POST', body: f }) }
