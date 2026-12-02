import React, {useEffect, useState, useCallback} from 'react'
import {LayoutDashboard, Database, Sparkles, Images, Search, FlaskConical, Settings as Cog, Trash2, Download} from 'lucide-react'
import {BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend, PieChart, Pie, Cell} from 'recharts'
import {get, post, del, url} from './api'

const CATS = ['sneakers','sandals','heels','boots','formal']
const useLoad = (p) => { const [d, setD] = useState(null), [e, setE] = useState(''); const load = useCallback(() => get(p).then(setD).catch(x => setE(x.message)), [p]); useEffect(() => { load() }, [load]); return [d, e, load] }
const Err = ({m}) => m ? <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-3 text-sm my-2">{m}</div> : null
const Stat = ({l, v}) => <div className="card"><div className="text-slate-500 text-sm">{l}</div><div className="text-3xl font-bold text-slate-900">{v ?? '…'}</div></div>
const Th = ({i, onDel}) => <div className="card !p-2"><img src={url(i.path)} className="rounded-xl h-36 w-full object-cover"/><div className="text-xs mt-2 truncate font-medium">{i.name}</div><div className="text-xs text-slate-500">{i.kind} · {i.category} · {i.created?.slice(0,10)}</div>
  <div className="flex gap-2 mt-2"><a className="text-indigo-600" href={url(i.path)} download><Download size={16}/></a>{onDel && <button onClick={() => confirm('Delete this image?') && onDel(i.id)} className="text-red-500"><Trash2 size={16}/></button>}</div></div>

function Dashboard() {
  const [d, e] = useLoad('/api/dashboard')
  return <div className="space-y-5"><Err m={e}/>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4"><Stat l="Footwear images" v={d?.catalogue}/><Stat l="AI-generated images" v={d?.generated}/><Stat l="Augmentation operations" v={d?.augment_ops}/><Stat l="Visual searches" v={d?.searches}/></div>
    <div className="grid lg:grid-cols-2 gap-4"><div className="card"><h3 className="font-semibold mb-2">Dataset by category</h3>
      {d?.by_category.length ? <ResponsiveContainer height={220}><PieChart><Pie data={d.by_category} dataKey="value" nameKey="name" label>{d.by_category.map((_, i) => <Cell key={i} fill={['#6366f1','#0ea5e9','#10b981','#f59e0b','#ef4444'][i % 5]}/>)}</Pie><Tooltip/></PieChart></ResponsiveContainer> : <p className="text-sm text-slate-500">No data yet.</p>}</div>
      <div className="card"><h3 className="font-semibold mb-2">Recent activity</h3>{d?.recent.length ? d.recent.map(r => <div key={r.id} className="text-sm py-1 border-b border-slate-100"><b>{r.kind}</b> · {r.detail} <span className="text-slate-400 text-xs">{r.created}</span></div>) : <p className="text-sm text-slate-500">No activity yet.</p>}</div></div></div>
}

function Dataset() {
  const [q, setQ] = useState(''), [cat, setCat] = useState(''), [err, setErr] = useState(''), [up, setUp] = useState({category: 'sneakers', product: ''})
  const [list,, load] = useLoad(`/api/images?kind=catalogue&q=${q}&category=${cat}`)
  const upload = async ev => { setErr(''); try { for (const f of ev.target.files) await post('/api/images', {file: f, ...up}); load() } catch (x) { setErr(x.message) } ev.target.value = '' }
  return <div className="space-y-4"><div className="card grid md:grid-cols-4 gap-3 items-end">
    <div><label className="text-xs">Category</label><select className="inp" value={up.category} onChange={e => setUp({...up, category: e.target.value})}>{CATS.map(c => <option key={c}>{c}</option>)}</select></div>
    <div><label className="text-xs">Product ID (label for evaluation; defaults to filename)</label><input className="inp" value={up.product} onChange={e => setUp({...up, product: e.target.value})}/></div>
    <div className="md:col-span-2"><label className="text-xs">Upload JPG/PNG/WEBP (max 10 MB)</label><input type="file" multiple accept=".jpg,.jpeg,.png,.webp" onChange={upload} className="inp"/></div></div>
    <div className="flex gap-3"><input className="inp" placeholder="Search by name" value={q} onChange={e => setQ(e.target.value)}/><select className="inp !w-48" value={cat} onChange={e => setCat(e.target.value)}><option value="">All categories</option>{CATS.map(c => <option key={c}>{c}</option>)}</select></div>
    <Err m={err}/><div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">{list?.map(i => <Th key={i.id} i={i} onDel={async id => { await del('/api/images/' + id); load() }}/>)}</div></div>
}

function Studio() {
  const [list] = useLoad('/api/images?kind=catalogue'), [sel, setSel] = useState(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [out, setOut] = useState([])
  const [o, setO] = useState({prompt: 'Place this shoe in a premium studio photography environment', environment: 'studio', lighting: 'soft studio light', background: 'clean white', shadow: 'medium', n: 2})
  const S = (k, opts) => <div><label className="text-xs capitalize">{k}</label><select className="inp" value={o[k]} onChange={e => setO({...o, [k]: e.target.value})}>{opts.map(x => <option key={x}>{x}</option>)}</select></div>
  const run = async () => { setErr(''); setBusy(true); try { const r = await post('/api/augment/generate', {image_id: sel.id, ...o}); setOut(r.images) } catch (x) { setErr(x.message) } setBusy(false) }
  const conv = async () => { setErr(''); try { await post('/api/augment/conventional', {image_id: sel.id}); setErr('Conventional augmentation saved to gallery.') } catch (x) { setErr(x.message) } }
  return <div className="grid lg:grid-cols-3 gap-4"><div className="card lg:col-span-1 space-y-3"><h3 className="font-semibold">1. Choose original</h3>
    <div className="grid grid-cols-3 gap-2 max-h-48 overflow-auto">{list?.map(i => <img key={i.id} src={url(i.path)} onClick={() => setSel(i)} className={`h-20 w-full object-cover rounded-lg cursor-pointer border-2 ${sel?.id === i.id ? 'border-indigo-600' : 'border-transparent'}`}/>)}</div>
    <textarea className="inp" rows={3} value={o.prompt} onChange={e => setO({...o, prompt: e.target.value})}/>
    {S('environment', ['studio','outdoor','wooden floor','luxury display','street'])}{S('lighting', ['soft studio light','natural daylight','golden hour','dramatic'])}
    {S('background', ['clean white','luxury','gradient','textured wall'])}{S('shadow', ['none','light','medium','strong'])}
    <div><label className="text-xs">Variations (1–4)</label><input type="number" min="1" max="4" className="inp" value={o.n} onChange={e => setO({...o, n: +e.target.value})}/></div>
    <button className="btn w-full" disabled={!sel || busy} onClick={run}>{busy ? 'Generating…' : 'Generate with AI'}</button>
    <button className="btn w-full !bg-slate-700" disabled={!sel} onClick={conv}>Conventional augment (flip/rotate)</button><Err m={err}/></div>
    <div className="lg:col-span-2 card"><h3 className="font-semibold mb-3">2. Original vs generated</h3><div className="grid grid-cols-2 md:grid-cols-3 gap-3">
      {sel && <div><div className="text-xs mb-1">Original</div><img src={url(sel.path)} className="rounded-xl"/></div>}
      {out.map(i => <div key={i.id}><div className="text-xs mb-1">Generated (auto-saved to gallery & usable as augmentation)</div><img src={url(i.path)} className="rounded-xl"/><a className="text-indigo-600 text-sm" href={url(i.path)} download>Download</a></div>)}</div>
      {!sel && <p className="text-sm text-slate-500">Select an image to begin.</p>}</div></div>
}

function Gallery() {
  const [k, setK] = useState(''), [cmp, setCmp] = useState(null)
  const [list,, load] = useLoad(`/api/images?kind=${k}`)
  const par = cmp && list?.find(x => x.id === cmp.parent_id)
  return <div className="space-y-4"><select className="inp !w-56" value={k} onChange={e => setK(e.target.value)}><option value="">All types</option><option value="catalogue">Original</option><option value="generated">AI-generated</option><option value="augmented">Conventional</option></select>
    {cmp && <div className="card"><div className="flex justify-between"><b>{cmp.name}</b><button onClick={() => setCmp(null)}>Close</button></div><div className="grid grid-cols-2 gap-3 mt-2">{par ? <img src={url(par.path)} className="rounded-xl"/> : <p className="text-sm text-slate-500">No parent image available.</p>}<img src={url(cmp.path)} className="rounded-xl"/></div><p className="text-xs text-slate-500 mt-2">{cmp.prompt}</p></div>}
    <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">{list?.map(i => <div key={i.id}><Th i={i} onDel={async id => { await del('/api/images/' + id); load() }}/>{i.parent_id && <button className="text-xs text-indigo-600" onClick={() => setCmp(i)}>Compare with original</button>}</div>)}</div></div>
}

function VSearch() {
  const [r, setR] = useState(null), [q, setQ] = useState(null), [err, setErr] = useState(''), [inc, setInc] = useState(false), [busy, setBusy] = useState(false)
  const go = async f => { setErr(''); setBusy(true); setQ(URL.createObjectURL(f)); try { setR(await post('/api/search', {file: f, include_generated: inc})) } catch (x) { setErr(x.message); setR(null) } setBusy(false) }
  return <div className="space-y-4"><div className="card flex flex-wrap gap-4 items-center"><input type="file" accept=".jpg,.jpeg,.png,.webp" className="inp !w-72" onChange={e => e.target.files[0] && go(e.target.files[0])}/>
    <label className="text-sm"><input type="checkbox" checked={inc} onChange={e => setInc(e.target.checked)}/> Include AI-generated images in index</label>{busy && <span className="text-sm">Searching (first run loads the model)…</span>}</div><Err m={err}/>
    {r && <div className="card"><div className="text-sm text-slate-500 mb-3">Search time: {r.search_ms} ms · {r.note}</div><div className="grid grid-cols-2 md:grid-cols-6 gap-3"><div><div className="text-xs">Query</div><img src={q} className="rounded-xl"/></div>
      {r.results.map((i, n) => <div key={i.id}><div className="text-xs">#{n + 1} · similarity {i.similarity.toFixed(3)}</div><img src={url(i.path)} className="rounded-xl"/><div className="text-xs truncate">{i.name} ({i.kind})</div></div>)}</div></div>}</div>
}

function Evaluation() {
  const [res, e, load] = useLoad('/api/evaluation/run'), [qs,, lq] = useLoad('/api/evaluation/queries'), [prod, setProd] = useState(''), [err, setErr] = useState('')
  const add = async ev => { setErr(''); try { await post('/api/evaluation/queries', {file: ev.target.files[0], product: prod}); lq(); load() } catch (x) { setErr(x.message) } ev.target.value = '' }
  const m = res?.ready ? ['recall_at_1','recall_at_5','mAP'].map(k => ({metric: k, Baseline: +res.baseline[k].toFixed(3), Proposed: +res.proposed[k].toFixed(3)})) : []
  const exp = () => { const b = new Blob([JSON.stringify(res, null, 2)], {type: 'application/json'}); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'evaluation.json'; a.click() }
  return <div className="space-y-4"><Err m={e || err}/><div className="card"><h3 className="font-semibold">Labelled query images</h3><p className="text-xs text-slate-500 mb-2">Product ID must equal the “Product ID” given to catalogue images of the same shoe.</p>
    <div className="flex gap-3"><input className="inp !w-56" placeholder="Product ID" value={prod} onChange={e => setProd(e.target.value)}/><input type="file" disabled={!prod} accept=".jpg,.jpeg,.png,.webp" onChange={add} className="inp"/></div>
    <div className="flex flex-wrap gap-2 mt-3">{qs?.map(q => <div key={q.id} className="text-xs text-center"><img src={url(q.path)} className="h-16 w-16 object-cover rounded-lg"/>{q.product}<button className="block mx-auto text-red-500" onClick={async () => { await del('/api/evaluation/queries/' + q.id); lq(); load() }}>remove</button></div>)}</div></div>
    {res && !res.ready && <div className="card bg-amber-50 text-amber-800 text-sm">Evaluation cannot be calculated yet. {res.reason}</div>}
    {res?.ready && <div className="card"><div className="flex justify-between"><h3 className="font-semibold">Baseline vs Proposed ({res.queries_used} queries, {res.catalogue} catalogue + {res.generated} generated)</h3><button className="btn" onClick={exp}>Export JSON</button></div>
      <ResponsiveContainer height={260}><BarChart data={m}><XAxis dataKey="metric"/><YAxis domain={[0, 1]}/><Tooltip/><Legend/><Bar dataKey="Baseline" fill="#94a3b8"/><Bar dataKey="Proposed" fill="#6366f1"/></BarChart></ResponsiveContainer>
      <p className="text-sm mt-2">Mean latency: baseline {res.baseline.latency_ms.toFixed(2)} ms ({res.baseline.gallery_size} images) · proposed {res.proposed.latency_ms.toFixed(2)} ms ({res.proposed.gallery_size} images)</p></div>}</div>
}

function Settings() {
  const [s, e] = useLoad('/api/settings')
  return <div className="card space-y-2 max-w-xl"><Err m={e}/>{s ? Object.entries({'Backend': s.backend, 'Image API key configured': s.api_configured ? 'Yes' : 'No (set IMAGE_API_KEY in backend/.env)', 'Provider URL': s.provider_url, 'Image model': s.image_model, 'Embedding model': s.embedding_model, 'Storage': s.storage, 'Version': s.version}).map(([k, v]) => <div key={k} className="flex justify-between text-sm border-b border-slate-100 py-1"><span className="text-slate-500">{k}</span><span>{String(v)}</span></div>) : !e && 'Loading…'}</div>
}

const PAGES = [['Dashboard', LayoutDashboard, Dashboard], ['Dataset Manager', Database, Dataset], ['AI Studio', Sparkles, Studio], ['Gallery', Images, Gallery], ['Visual Search', Search, VSearch], ['Evaluation', FlaskConical, Evaluation], ['Settings', Cog, Settings]]
export default function App() {
  const [p, setP] = useState(0); const P = PAGES[p][2]
  return <div className="min-h-screen md:flex"><aside className="md:w-60 bg-gradient-to-b from-slate-900 to-indigo-950 text-slate-200 p-4 md:min-h-screen"><div className="text-xl font-bold text-white mb-6">👟 SoleAugment AI</div>
    <nav className="flex md:block gap-1 overflow-auto">{PAGES.map(([n, I], i) => <button key={n} onClick={() => setP(i)} className={`flex items-center gap-2 w-full text-left px-3 py-2 rounded-xl text-sm whitespace-nowrap transition ${i === p ? 'bg-indigo-600 text-white' : 'hover:bg-white/10'}`}><I size={16}/>{n}</button>)}</nav></aside>
    <main className="flex-1 p-6"><h1 className="text-2xl font-bold text-slate-900 mb-4">{PAGES[p][0]}</h1><P/></main></div>
}
