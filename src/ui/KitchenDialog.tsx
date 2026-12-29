import { useMemo, useState } from 'react'
import { SWATCHES } from '../catalog/items'
import * as g from '../model/geometry'
import { arms, autoLayout, BASE_H, defaultKitchen, freeSpan, kitchenWarnings, MODS, runs, stretch, sumW, UPPER_Y, type AutoOpts } from '../model/kitchen'
import { useStore } from '../model/store'
import type { Kitchen, KitchenKind, KitchenMod, Project } from '../model/types'
import { cm } from '../scene/stage'
import { Dialog, Icon, Num, Seg, Swatches } from './bits'
import { MiniPlan } from './dialogs'

type Arm = 'main' | 'left' | 'right'
const ARM: Record<Arm, string> = { main: 'Ściana główna', left: 'Lewe ramię', right: 'Prawe ramię' }
const FRONTS = ['#f4f4f1', '#e8e2d4', '#cfd3d1', '#8f9b97', '#4a5a57', '#2f4d44', '#3d4f63', '#26282a', '#d8b9a8', 'wood:#dcc097', 'wood:#c9a477', 'wood:#7a5338']

export function KitchenDialog({ group, wallId, onClose }: { group?: string; wallId?: string; onClose: () => void }) {
  const p = useStore((s) => s.project), build = useStore((s) => s.buildKitchen)
  const saved = group ? p.kitchens?.[group] : undefined
  const [opt, setOpt] = useState<AutoOpts>({ fridge: true, oven: false, pantry: false, dish: true, washer: false })
  const [k, setK] = useState<Kitchen | null>(() => (saved && g.findEdge(p, saved.wallId) ? saved : wallId ? plan(p, defaultKitchen(wallId), opt) : null))
  const [touched, setTouched] = useState(false), [arm, setArm] = useState<Arm>('main'), [at, setAt] = useState(0)
  const side = useMemo(() => (k ? arms(p, k.wallId) : {}), [p, k?.wallId]), rs = k ? runs(p, k) : null, warn = k ? kitchenWarnings(p, k) : [], all = k ? [...k.main, ...(k.left ?? []), ...(k.right ?? [])] : []
  const lost = !saved || touched ? (Object.keys(opt) as (keyof AutoOpts)[]).filter((x) => opt[x] && !all.some((m) => m.t === x)).map((x) => MODS[x].label) : []
  const up = (x: Partial<Kitchen>) => setK((o) => o && { ...o, ...x })
  const cur = arm !== 'main' && !k?.[arm] ? 'main' : arm, run = rs?.[cur], mods = run?.mods ?? [], m = mods[at] as KitchenMod | undefined
  const setMods = (list: KitchenMod[], i = at) => { up({ [cur]: list }); setAt(Math.max(0, Math.min(i, list.length - 1))) }
  const auto = (o = opt, base = k) => { if (base) { setTouched(true); setK(plan(p, base, o)); setAt(0) } }
  const toggle = (key: keyof AutoOpts) => { const o = { ...opt, [key]: !opt[key] }; setOpt(o); auto(o) }
  const shape = k ? (k.left && k.right ? 'u' : k.left ? 'l' : k.right ? 'r' : 'i') : 'i'
  const setShape = (s: string) => { if (k) { setArm('main'); auto(opt, { ...k, left: s === 'l' || s === 'u' ? [] : undefined, right: s === 'r' || s === 'u' ? [] : undefined }) } }
  const free = run ? run.room - sumW(mods) : 0

  return (
    <Dialog title="Kreator kuchni" onClose={onClose} wide>
      <div className="kitchen">
        <div className="cols">
          <div>
            <h4>Ściana, przy której stanie kuchnia</h4>
            {p.rooms.length ? <MiniPlan wallId={k?.wallId} onPick={(id) => { setArm('main'); setAt(0); setK(plan(p, { ...(k ?? defaultKitchen(id)), wallId: id, from: 0, left: undefined, right: undefined }, opt)) }} /> : <p className="hint">Najpierw dodaj pomieszczenie.</p>}
          </div>
          {k && (
            <div>
              <h4>Kształt</h4>
              <Seg label="Kształt zabudowy" value={shape} onChange={setShape} options={[['i', 'Prosta'], ...(side.left ? [['l', 'L w lewo'] as [string, string]] : []), ...(side.right ? [['r', 'L w prawo'] as [string, string]] : []), ...(side.left && side.right ? [['u', 'U'] as [string, string]] : [])]} />
              <h4>Co ma się zmieścić</h4>
              <div className="ticks">{([['fridge', 'Lodówka w zabudowie'], ['dish', 'Zmywarka'], ['oven', 'Piekarnik w słupku'], ['pantry', 'Szafka spiżarniana'], ['washer', 'Pralka']] as const).map(([key, l]) => <label key={key} className="check"><input type="checkbox" checked={opt[key]} onChange={() => toggle(key)} />{l}</label>)}</div>
              <p className="hint small">Zlew i płyta są zawsze. Zmiana tych opcji układa szafki od nowa.</p>
              <div className="ticks"><label className="check"><input type="checkbox" checked={k.upper} onChange={(e) => up({ upper: e.target.checked })} />Szafki górne</label><label className="check"><input type="checkbox" checked={k.hood} onChange={(e) => up({ hood: e.target.checked })} />Okap nad płytą</label></div>
              {k.upper && <Num label="Wysokość szafek górnych" value={k.upperH} min={30} max={120} onChange={(v) => up({ upperH: v })} />}
            </div>
          )}
        </div>
        {k && run && (
          <>
            <div className="bar">
              {(k.left || k.right) ? <Seg label="Ściana" value={cur} onChange={(a) => { setArm(a); setAt(0) }} options={(['left', 'main', 'right'] as Arm[]).filter((a) => a === 'main' || k[a]).map((a) => [a, ARM[a]])} /> : <b>Układ szafek</b>}
              <span className="sum">{free > 0.004 ? `Zostaje ${cm(free)}` : free < -0.004 ? `Brakuje ${cm(-free)}` : 'Wypełnia całą ścianę'}</span>
            </div>
            <Elevation p={p} k={k} arm={cur} at={at} onPick={setAt} />
            <div className="modrow">
              {m && (
                <>
                  <label className="num"><span>Wybrany moduł</span><select value={m.t} onChange={(e) => { const t = e.target.value as KitchenKind, M = MODS[t]; setMods(mods.map((x, i) => (i === at ? { t, w: t === 'filler' ? M.w : Math.min(M.max, Math.max(M.min, x.w)) } : x))) }}>{Object.entries(MODS).map(([id, M]) => <option key={id} value={id}>{M.label}</option>)}</select></label>
                  <Num label="Szerokość" value={m.w} min={MODS[m.t].min * 100} max={MODS[m.t].max * 100} onChange={(v) => setMods(mods.map((x, i) => (i === at ? { ...x, w: v } : x)))} />
                  <button className="ic" title="Przesuń w lewo" aria-label="Przesuń w lewo" disabled={!at} onClick={() => setMods(swap(mods, at, at - 1), at - 1)}><Icon n="left" /></button>
                  <button className="ic" title="Przesuń w prawo" aria-label="Przesuń w prawo" disabled={at > mods.length - 2} onClick={() => setMods(swap(mods, at, at + 1), at + 1)}><Icon n="right" /></button>
                  <button className="ic danger" title="Usuń moduł" aria-label="Usuń moduł" onClick={() => setMods(mods.filter((_, i) => i !== at), at - 1)}><Icon n="trash" /></button>
                </>
              )}
              <button className="btn" onClick={() => setMods([...mods.slice(0, at + 1), { t: 'draw', w: Math.min(0.6, Math.max(0.3, free)) }, ...mods.slice(at + 1)], at + 1)}><Icon n="plus" />Dodaj</button>
              <button className="btn" disabled={Math.abs(free) < 0.004} onClick={() => setMods(stretch(mods, run.room))}>Dopasuj szerokości</button>
              {cur === 'main' && !k.left && <Num label="Od lewego rogu" value={k.from} max={run.e.len * 100 - 60} onChange={(v) => up({ from: v })} />}
            </div>
            {lost.length > 0 && <p className="hint">Nie ma w układzie: {lost.join(', ')}. Dodaj ręcznie albo zmień kształt zabudowy.</p>}
            {warn.map((w) => <p key={w} className="warn">{w}</p>)}
            <div className="looks">
              <div><h4>Fronty</h4><Swatches value={k.front} options={FRONTS} onPick={(c) => up({ front: c, body: c })} /></div>
              <div><h4>Blat</h4><Swatches value={k.top} options={SWATCHES.top} onPick={(top) => up({ top })} /></div>
              <div><h4>Uchwyty</h4><Seg label="Rodzaj uchwytów" value={k.handle} onChange={(handle) => up({ handle })} options={[['bar', 'Relingi'], ['knob', 'Gałki'], ['groove', 'Frezowane'], ['none', 'Bez']]} /><Swatches value={k.metal} options={['#9a9da0', '#26282a', '#b8925a', '#c98d6b', '#f1f1ee']} onPick={(metal) => up({ metal })} /></div>
            </div>
          </>
        )}
        <footer><button className="btn" onClick={onClose}>Anuluj</button><button className="btn primary" disabled={!k || !sumW(k.main)} onClick={() => { build(k!, group); onClose() }}>{group ? 'Zbuduj ponownie' : 'Zbuduj kuchnię'}</button></footer>
      </div>
    </Dialog>
  )
}

const swap = <T,>(a: T[], i: number, j: number) => { const b = [...a]; [b[i], b[j]] = [b[j], b[i]]; return b }

/** Układ automatyczny z zachowaniem wybranej ściany, kształtu i kolorów. */
function plan(p: Project, k: Kitchen, o: AutoOpts): Kitchen {
  const e = g.findEdge(p, k.wallId)
  if (!e) return k
  const s = freeSpan(p, e), from = k.left ? 0 : s.u0, q = { ...k, from }, r = runs(p, q)!
  const limit = Math.min(r.main.room, s.u1 - r.main.u0)
  const side = (a: 'left' | 'right') => {
    if (!k[a] || !r[a]) return undefined
    const f = freeSpan(p, r[a]!.e), room = a === 'left' ? r.left!.e.len - 0.95 - f.u0 : f.u1 - 0.95
    // zmywarka, która nie weszła na główną ścianę, trafia na ramię, tuż przy narożniku
    const list = autoLayout(Math.max(0, Math.min(room, 2.4)), { ...o, dish: need }, true)
    if (list.some((m) => m.t === 'dish')) need = false
    return a === 'left' ? list.reverse() : list
  }
  const main = autoLayout(Math.max(0, limit), o)
  let need = o.dish && !main.some((m) => m.t === 'dish')
  return { ...q, main, left: side('left'), right: side('right') }
}

/** Widok ściany na wprost: moduły, blat, szafki górne, okna i drzwi. */
function Elevation({ p, k, arm, at, onPick }: { p: Project; k: Kitchen; arm: Arm; at: number; onPick: (i: number) => void }) {
  const r = runs(p, k)![arm]!, H = r.e.room.height, L = r.e.len, y = (v: number) => H - v, tall = Math.min(UPPER_Y + k.upperH, H - 0.02), fill = (c: string) => (c.startsWith('wood:') ? c.slice(5) : c.startsWith('tex:') ? '#cfcfca' : c)
  const cuts = g.cutsOn(p.openings, g.allEdges(p), r.e), corner = arm === 'main' ? [k.left && [0, 0.95], k.right && [L - 0.95, L]] : arm === 'left' ? [[L - 0.95, L]] : [[0, 0.95]]
  let u = r.u0
  return (
    <svg className="elev" viewBox={`-0.06 -0.06 ${L + 0.12} ${H + 0.2}`} role="group" aria-label="Widok ściany">
      <rect width={L} height={H} fill="#fff" stroke="#9fb0bc" strokeWidth="0.012" />
      {cuts.map((c, i) => <rect key={i} x={c.u0} y={y(c.y1)} width={c.u1 - c.u0} height={c.y1 - c.y0} fill={c.y0 > 0.05 ? '#d3e6f2' : '#e9edf0'} stroke="#9fb0bc" strokeWidth="0.012" />)}
      {corner.map((c, i) => Array.isArray(c) && <g key={i}><rect x={c[0]} y={y(BASE_H)} width={c[1] - c[0]} height={BASE_H} fill={fill(k.front)} stroke="#17212b" strokeWidth="0.01" opacity="0.6" /><text x={(c[0] + c[1]) / 2} y={y(0.42)} fontSize="0.1" textAnchor="middle">narożnik</text></g>)}
      {r.mods.map((m, i) => {
        const x = u, M = MODS[m.t], h = M.tall ? tall : BASE_H, on = i === at
        u += m.w
        const lines = m.t === 'draw' ? [0.3, 0.6, 0.78] : m.t === 'hob' ? [0.28] : m.t === 'fridge' ? [0.75] : m.t === 'oven' ? [0.75, 1.32] : []
        return (
          <g key={i} role="button" tabIndex={0} aria-pressed={on} aria-label={`${M.label}, ${cm(m.w)}`} onClick={() => onPick(i)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(i) } }}>
            <rect x={x} y={y(h)} width={m.w} height={h - 0.08} fill={m.t === 'washer' ? '#f2f3f3' : fill(k.front)} stroke="#17212b" strokeWidth="0.01" />
            {lines.map((v) => <path key={v} d={`M${x} ${y(v)}h${m.w}`} stroke="#17212b" strokeWidth="0.008" />)}
            {(m.t === 'hob' || m.t === 'oven') && <rect x={x + 0.05} y={y(m.t === 'hob' ? 0.8 : 1.26)} width={m.w - 0.1} height="0.42" fill="#26282a" rx="0.02" />}
            {m.t === 'washer' && <circle cx={x + m.w / 2} cy={y(0.42)} r="0.17" fill="#8fa0ab" stroke="#17212b" strokeWidth="0.01" />}
            {m.t === 'sink' && <path d={`M${x + m.w / 2} ${y(BASE_H)}v-0.28a0.07 0.07 0 0 1 0.14 0v0.06`} fill="none" stroke="#6d7880" strokeWidth="0.03" />}
            {!M.tall && <rect x={x} y={y(BASE_H)} width={m.w} height="0.038" fill={fill(k.top)} stroke="#17212b" strokeWidth="0.006" />}
            {k.upper && !M.tall && !(m.t === 'hob' && k.hood) && !cuts.some((c) => c.y1 > UPPER_Y && c.u0 < x + m.w && c.u1 > x) && <rect x={x} y={y(tall)} width={m.w} height={Math.max(0, tall - UPPER_Y)} fill={fill(k.front)} stroke="#17212b" strokeWidth="0.008" opacity="0.75" />}
            {m.t === 'hob' && k.hood && <path d={`M${x} ${y(1.6)}h${m.w}l${-m.w * 0.32} -0.2V${y(Math.min(2.5, H))}h${-m.w * 0.36}V${y(1.8)}z`} fill="#cfd2d4" stroke="#17212b" strokeWidth="0.008" />}
            {on && <rect x={x + 0.012} y={y(h) + 0.012} width={Math.max(0, m.w - 0.024)} height={h - 0.024} fill="none" stroke="#2f6bff" strokeWidth="0.03" />}
            <text x={x + m.w / 2} y={H + 0.065} fontSize="0.075" textAnchor="middle">{Math.round(m.w * 1000) / 10}</text>
          </g>
        )
      })}
    </svg>
  )
}
