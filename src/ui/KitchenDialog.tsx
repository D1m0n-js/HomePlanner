import { useMemo, useState } from 'react'
import { SWATCHES } from '../catalog/items'
import * as g from '../model/geometry'
import { arms, autoLayout, BASE_H, defaultKitchen, dropUpper, freeSpan, HOOD_Y, kitchenWarnings, levels, MODS, oneDoor, resizeUpper, runs, SECOND, stretch, sumW, upperRange, upperRow, UPPER_Y, UPPERS, type AutoOpts } from '../model/kitchen'
import { useStore } from '../model/store'
import type { Kitchen, KitchenArm as Arm, KitchenKind, KitchenMod, KitchenUpper, Project, UpperKind } from '../model/types'
import { cm } from '../scene/stage'
import { Dialog, Icon, Num, Seg, Swatches } from './bits'
import { MiniPlan } from './dialogs'

type Row = 0 | 1 | 2
const ROWS: [string, string][] = [['0', 'Dolne'], ['1', 'Wiszące'], ['2', 'Drugi rząd']]
const SPLASH = ['tex:metro-white', 'tex:slab-carrara', 'tex:slab-calacatta', 'tex:slab-conglomerate', 'tex:slab-granite-black', '#f1f0ec', '#8d8f90', '#2f4d44', '#1d1f21', 'wood:#c9a477']
const ARM: Record<Arm, string> = { main: 'Ściana główna', left: 'Lewe ramię', right: 'Prawe ramię' }
export const FRONTS = ['#f4f4f1', '#e8e2d4', '#cfd3d1', '#8f9b97', '#4a5a57', '#2f4d44', '#3d4f63', '#26282a', '#d8b9a8', 'wood:#dcc097', 'wood:#c9a477', 'wood:#7a5338']

export function KitchenDialog({ group, wallId, onClose }: { group?: string; wallId?: string; onClose: () => void }) {
  const p = useStore((s) => s.project), build = useStore((s) => s.buildKitchen)
  const saved = group ? p.kitchens?.[group] : undefined
  const [opt, setOpt] = useState<AutoOpts>({ fridge: true, oven: false, pantry: false, dish: true, washer: false })
  const [k, setK] = useState<Kitchen | null>(() => (saved && g.findEdge(p, saved.wallId) ? saved : wallId ? plan(p, defaultKitchen(wallId), opt) : null))
  const [touched, setTouched] = useState(false), [arm, setArm] = useState<Arm>('main'), [at, setAt] = useState(0), [row, setRow] = useState<Row>(0)
  const side = useMemo(() => (k ? arms(p, k.wallId) : {}), [p, k?.wallId]), rs = k ? runs(p, k) : null, warn = k ? kitchenWarnings(p, k) : [], all = k ? [...k.main, ...(k.left ?? []), ...(k.right ?? [])] : []
  const lost = !saved || touched ? (Object.keys(opt) as (keyof AutoOpts)[]).filter((x) => opt[x] && !all.some((m) => m.t === x)).map((x) => MODS[x].label) : []
  const up = (x: Partial<Kitchen>) => setK((o) => o && { ...o, ...x })
  const cur = arm !== 'main' && !k?.[arm] ? 'main' : arm, run = rs?.[cur], mods = run?.mods ?? [], m = mods[at] as KitchenMod | undefined
  const setMods = (list: KitchenMod[], i = at) => { up({ [cur]: list }); setAt(Math.max(0, Math.min(i, list.length - 1))) }
  // nowy układ szafek dolnych układa od nowa także wiszące
  const auto = (o = opt, base = k) => { if (base) { setTouched(true); setK(plan(p, { ...base, up: undefined, up2: undefined }, o)); setAt(0); setRow(0) } }
  const key = row === 2 ? 'up2' : 'up', uppers = k && row ? upperRow(p, k, cur, row) : [], um = uppers[at] as KitchenUpper | undefined, own = !!(row && k?.[key]?.[cur]), range = k && upperRange(p, k, cur), uFree = range ? range.to - range.from - sumW(uppers) : 0
  const setUppers = (list: KitchenUpper[], i = at) => { if (k) up({ [key]: { ...k[key], [cur]: list } }); setAt(Math.max(0, Math.min(i, list.length - 1))) }
  const goRow = (r: Row) => { if (r === 2 && !k?.second) up({ second: true }); setRow(r); setAt(0) }
  const addUpper = () => {
    const t: UpperKind = row === 2 ? 'lift' : 'door', cell = uppers[at]
    // w przerwie nowa szafka zajmuje jej miejsce, w innym wypadku staje za wybraną
    if (cell?.t === 'gap' && cell.w >= UPPERS[t].min) { const w = Math.min(0.6, cell.w), rest = cell.w - w; setUppers([...uppers.slice(0, at), { t, w }, ...(rest > 0.005 ? [{ t: 'gap' as const, w: rest }] : []), ...uppers.slice(at + 1)]) }
    else setUppers([...uppers.slice(0, at + 1), { t, w: Math.min(0.6, Math.max(UPPERS[t].min, uFree)) }, ...uppers.slice(at + 1)], uppers.length ? at + 1 : 0)
  }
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
            {p.rooms.length ? <MiniPlan wallId={k?.wallId} onPick={(id) => { setArm('main'); setAt(0); setRow(0); setK(plan(p, { ...(k ?? defaultKitchen(id)), wallId: id, from: 0, left: undefined, right: undefined, up: undefined, up2: undefined }, opt)) }} /> : <p className="hint">Najpierw dodaj pomieszczenie.</p>}
          </div>
          {k && (
            <div>
              <h4>Kształt</h4>
              <Seg label="Kształt zabudowy" value={shape} onChange={setShape} options={[['i', 'Prosta'], ...(side.left ? [['l', 'L w lewo'] as [string, string]] : []), ...(side.right ? [['r', 'L w prawo'] as [string, string]] : []), ...(side.left && side.right ? [['u', 'U'] as [string, string]] : [])]} />
              <h4>Co ma się zmieścić</h4>
              <div className="ticks">{([['fridge', 'Lodówka w zabudowie'], ['dish', 'Zmywarka'], ['oven', 'Piekarnik w słupku'], ['pantry', 'Szafka spiżarniana'], ['washer', 'Pralka']] as const).map(([key, l]) => <label key={key} className="check"><input type="checkbox" checked={opt[key]} onChange={() => toggle(key)} />{l}</label>)}</div>
              <p className="hint small">Zlew i płyta są zawsze. Zmiana tych opcji układa szafki od nowa.</p>
              <div className="ticks"><label className="check"><input type="checkbox" checked={k.upper} onChange={(e) => up({ upper: e.target.checked, up: undefined, up2: undefined })} />Szafki wiszące</label><label className="check"><input type="checkbox" checked={k.hood} onChange={(e) => up({ hood: e.target.checked, up: undefined, up2: undefined })} />Okap nad płytą</label><label className="check"><input type="checkbox" checked={!!k.second} onChange={(e) => { up({ second: e.target.checked || undefined }); if (row === 2) goRow(0) }} />Drugi rząd wiszących</label></div>
              <div className="grid3">
                <Num label="Spód wiszących" value={k.upperY ?? UPPER_Y} min={120} max={200} onChange={(v) => up({ upperY: v })} />
                <Num label="Wysokość" value={k.upperH} min={30} max={120} onChange={(v) => up({ upperH: v })} />
                {k.second && <Num label="Drugi rząd" value={k.secondH ?? 0.4} min={15} max={100} onChange={(v) => up({ secondH: v })} />}
              </div>
            </div>
          )}
        </div>
        {k && run && (
          <>
            <div className="bar">
              {(k.left || k.right) ? <Seg label="Ściana" value={cur} onChange={(a) => { setArm(a); setAt(0) }} options={(['left', 'main', 'right'] as Arm[]).filter((a) => a === 'main' || k[a]).map((a) => [a, ARM[a]])} /> : <b>Układ szafek</b>}
              <Seg label="Rząd szafek" value={String(row)} onChange={(v) => goRow(+v as Row)} options={ROWS} />
              <span className="sum">{row ? (uFree < -0.004 ? `Brakuje ${cm(-uFree)}` : uFree > 0.004 ? `Wolne ${cm(uFree)}` : 'Wypełnia całą ścianę') : free > 0.004 ? `Zostaje ${cm(free)}` : free < -0.004 ? `Brakuje ${cm(-free)}` : 'Wypełnia całą ścianę'}</span>
            </div>
            <Elevation p={p} k={k} arm={cur} row={row} at={at} onPick={(r, i) => { setRow(r); setAt(i) }} />
            {row > 0 && (
              <div className="modrow">
                {um && (
                  <>
                    <label className="num"><span>Wybrana szafka</span><select value={um.t} onChange={(e) => { const t = e.target.value as UpperKind, M = UPPERS[t], w = Math.min(M.max, Math.max(M.min, um.w)), list = uppers.map((x, i) => (i === at ? { ...x, t } : x)); setUppers(resizeUpper(list, at, w)) }}>{Object.entries(UPPERS).filter(([id]) => row === 1 || SECOND.includes(id as UpperKind)).map(([id, M]) => <option key={id} value={id}>{M.label}</option>)}</select></label>
                    <Num label="Szerokość" value={um.w} min={UPPERS[um.t].min * 100} max={UPPERS[um.t].max * 100} onChange={(w) => setUppers(resizeUpper(uppers, at, w))} />
                    {oneDoor(um, true) && <Hinge value={um.hinge} onChange={(hinge) => setUppers(uppers.map((x, i) => (i === at ? { ...x, hinge } : x)))} />}
                    <button className="ic" title="Przesuń w lewo" aria-label="Przesuń w lewo" disabled={!at} onClick={() => setUppers(swap(uppers, at, at - 1), at - 1)}><Icon n="left" /></button>
                    <button className="ic" title="Przesuń w prawo" aria-label="Przesuń w prawo" disabled={at > uppers.length - 2} onClick={() => setUppers(swap(uppers, at, at + 1), at + 1)}><Icon n="right" /></button>
                    <button className="ic danger" title={um.t === 'gap' ? 'Usuń przerwę' : 'Usuń szafkę'} aria-label={um.t === 'gap' ? 'Usuń przerwę' : 'Usuń szafkę'} onClick={() => setUppers(dropUpper(uppers, at), at)}><Icon n="trash" /></button>
                  </>
                )}
                <button className="btn" onClick={addUpper}><Icon n="plus" />Dodaj</button>
                {own ? <button className="btn" onClick={() => { up({ [key]: { ...k[key], [cur]: undefined } }); setAt(0) }}>Ułóż automatycznie</button> : <span className="hint small">Układ wynika z szafek dolnych. Pierwsza zmiana przełączy go na ręczny.</span>}
              </div>
            )}
            {!row && <div className="modrow">
              {m && (
                <>
                  <label className="num"><span>Wybrany moduł</span><select value={m.t} onChange={(e) => { const t = e.target.value as KitchenKind, M = MODS[t]; setMods(mods.map((x, i) => (i === at ? { ...x, t, w: t === 'filler' ? M.w : Math.min(M.max, Math.max(M.min, x.w)) } : x))) }}>{Object.entries(MODS).map(([id, M]) => <option key={id} value={id}>{M.label}</option>)}</select></label>
                  <Num label="Szerokość" value={m.w} min={MODS[m.t].min * 100} max={MODS[m.t].max * 100} onChange={(v) => setMods(mods.map((x, i) => (i === at ? { ...x, w: v } : x)))} />
                  {oneDoor(m) && <Hinge value={m.hinge} onChange={(hinge) => setMods(mods.map((x, i) => (i === at ? { ...x, hinge } : x)))} />}
                  <button className="ic" title="Przesuń w lewo" aria-label="Przesuń w lewo" disabled={!at} onClick={() => setMods(swap(mods, at, at - 1), at - 1)}><Icon n="left" /></button>
                  <button className="ic" title="Przesuń w prawo" aria-label="Przesuń w prawo" disabled={at > mods.length - 2} onClick={() => setMods(swap(mods, at, at + 1), at + 1)}><Icon n="right" /></button>
                  <button className="ic danger" title="Usuń moduł" aria-label="Usuń moduł" onClick={() => setMods(mods.filter((_, i) => i !== at), at - 1)}><Icon n="trash" /></button>
                </>
              )}
              <button className="btn" onClick={() => setMods([...mods.slice(0, at + 1), { t: 'draw', w: Math.min(0.6, Math.max(0.3, free)) }, ...mods.slice(at + 1)], at + 1)}><Icon n="plus" />Dodaj</button>
              <button className="btn" disabled={Math.abs(free) < 0.004} onClick={() => setMods(stretch(mods, run.room))}>Dopasuj szerokości</button>
              {cur === 'main' && !k.left && <Num label="Od lewego rogu" value={k.from} max={run.e.len * 100 - 60} onChange={(v) => up({ from: v })} />}
            </div>}
            {lost.length > 0 && <p className="hint">Nie ma w układzie: {lost.join(', ')}. Dodaj ręcznie albo zmień kształt zabudowy.</p>}
            {warn.map((w) => <p key={w} className="warn">{w}</p>)}
            <div className="looks">
              <div><h4>Fronty dolne</h4><Swatches value={k.front} options={FRONTS} onPick={(c) => up({ front: c, body: c })} /><Seg label="Rodzaj frontów" value={k.style ?? 'flat'} onChange={(style) => up({ style })} options={[['flat', 'Gładkie'], ['shaker', 'Ramkowe']]} /></div>
              <div><h4>Fronty wiszące</h4><Swatches value={k.frontUp ?? k.front} options={FRONTS} onPick={(c) => up({ frontUp: c })} />{k.frontUp && <button className="btn" onClick={() => up({ frontUp: undefined })}>Takie jak dolne</button>}</div>
              <div><h4>Blat</h4><Swatches value={k.top} options={SWATCHES.top} onPick={(top) => up({ top })} /></div>
              <div><h4>Panel nad blatem</h4><Swatches value={k.splash ?? ''} options={SPLASH} onPick={(splash) => up({ splash })} />{k.splash ? <button className="btn" onClick={() => up({ splash: undefined })}>Usuń panel</button> : <p className="hint small">Bez panelu widać ścianę.</p>}</div>
              <div><h4>Uchwyty</h4><Seg label="Rodzaj uchwytów" value={k.handle} onChange={(handle) => up({ handle })} options={[['bar', 'Relingi'], ['knob', 'Gałki'], ['groove', 'Frezowane'], ['none', 'Bez']]} /><Swatches value={k.metal} options={['#9a9da0', '#26282a', '#b8925a', '#c98d6b', '#f1f1ee']} onPick={(metal) => up({ metal })} /></div>
            </div>
          </>
        )}
        <footer><button className="btn" onClick={onClose}>Anuluj</button><button className="btn primary" disabled={!k || !sumW(k.main)} onClick={() => { build(k!, group); onClose() }}>{group ? 'Zbuduj ponownie' : 'Zbuduj kuchnię'}</button></footer>
      </div>
    </Dialog>
  )
}

export const swap = <T,>(a: T[], i: number, j: number) => { const b = [...a]; [b[i], b[j]] = [b[j], b[i]]; return b }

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

/** Strona zawiasów; drzwi otwierają się od przeciwnej strony. */
export const Hinge = ({ value, onChange }: { value?: 'l' | 'r'; onChange: (v: 'l' | 'r') => void }) => <div className="hinge"><span>Zawiasy</span><Seg label="Strona zawiasów" value={value ?? 'l'} onChange={onChange} options={[['l', 'Z lewej'], ['r', 'Z prawej']]} /></div>

export const fill = (c: string) => (c.startsWith('wood:') ? c.slice(5) : c.startsWith('tex:') ? '#cfcfca' : c)

/** Widok ściany na wprost: moduły, blat, oba rzędy szafek wiszących, okna i drzwi. */
function Elevation({ p, k, arm, row, at, onPick }: { p: Project; k: Kitchen; arm: Arm; row: Row; at: number; onPick: (row: Row, i: number) => void }) {
  const r = runs(p, k)![arm]!, H = r.e.room.height, L = r.e.len, y = (v: number) => H - v, lv = levels(k, H), tall = lv.tall
  const cuts = g.cutsOn(p.openings, g.allEdges(p), r.e), corner = arm === 'main' ? [k.left && [0, 0.95], k.right && [L - 0.95, L]] : arm === 'left' ? [[L - 0.95, L]] : [[0, 0.95]]
  const pick = (rw: Row, i: number, label: string) => ({ role: 'button', tabIndex: 0, 'aria-pressed': row === rw && i === at, 'aria-label': label, onClick: () => onPick(rw, i), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(rw, i) } } })
  // kreski schodzą się po stronie zawiasów, jak na rysunkach mebli
  const swing = (x: number, b: number, w: number, h: number, hinge: 'l' | 'r' = 'l') => { const a = hinge === 'l' ? x + w : x, c = hinge === 'l' ? x : x + w; return <path d={`M${a} ${y(b + h)}L${c} ${y(b + h / 2)}L${a} ${y(b)}`} fill="none" stroke="#17212b" strokeWidth="0.006" strokeDasharray="0.03 0.02" opacity="0.55" /> }
  const mark = (x: number, b: number, w: number, h: number) => <rect x={x + 0.012} y={y(b + h) + 0.012} width={Math.max(0, w - 0.024)} height={Math.max(0, h - 0.024)} fill="none" stroke="#2f6bff" strokeWidth="0.03" />
  const hanging = (rw: 1 | 2) => {
    if (rw === 2 && !lv.second) return null
    let u = upperRange(p, k, arm)!.from
    const b0 = rw === 1 ? lv.y1 : lv.y2, h0 = Math.max(0.05, rw === 1 ? lv.h1 : lv.h2), col = fill(k.frontUp ?? k.front)
    return upperRow(p, k, arm, rw).map((m, i) => {
      const x = u, on = row === rw && at === i, line = { stroke: '#17212b', strokeWidth: 0.008 }
      u += m.w
      const hood = m.t === 'hood', b = hood || m.t === 'hoodflat' ? Math.max(hood ? 0 : b0, HOOD_Y) : b0, h = hood ? Math.min(0.9, H - HOOD_Y) : Math.max(0.05, b0 + h0 - b)
      return (
        <g key={rw + '-' + i} {...pick(rw, i, `${UPPERS[m.t].label}, ${cm(m.w)}`)}>
          {m.t === 'gap' ? <rect x={x} y={y(b + h)} width={m.w} height={h} fill="#fff" fillOpacity="0" stroke="#9fb0bc" strokeWidth="0.006" strokeDasharray="0.04 0.03" />
            : hood ? <path d={`M${x} ${y(b)}h${m.w}l${-m.w * 0.32} -0.2V${y(b + h)}h${-m.w * 0.36}V${y(b + 0.2)}z`} fill="#cfd2d4" {...line} />
            : <rect x={x} y={y(b + h)} width={m.w} height={h} fill={m.t === 'glass' ? '#d3e6f2' : m.t === 'open' ? '#e6e2d8' : col} {...line} />}
          {m.t === 'open' && h > 0.45 && <path d={`M${x} ${y(b + h / 2)}h${m.w}`} {...line} />}
          {(m.t === 'door' || m.t === 'glass') && (m.w > 0.62 ? <path d={`M${x + m.w / 2} ${y(b + h)}v${h}`} {...line} /> : swing(x, b, m.w, h, m.hinge))}
          {(m.t === 'lift' || m.t === 'hoodflat') && <path d={`M${x} ${y(b + (m.t === 'lift' ? 0 : 0.12))}L${x + m.w / 2} ${y(b + h)}L${x + m.w} ${y(b + (m.t === 'lift' ? 0 : 0.12))}`} fill="none" stroke="#17212b" strokeWidth="0.006" strokeDasharray="0.03 0.02" opacity="0.55" />}
          {m.t === 'hoodflat' && <rect x={x} y={y(b + 0.12)} width={m.w} height="0.12" fill="#cfd2d4" {...line} />}
          {m.t === 'micro' && <rect x={x + 0.03} y={y(b + Math.min(h, 0.38) - 0.02)} width={Math.max(0, m.w - 0.06)} height={Math.max(0, Math.min(h, 0.38) - 0.04)} fill="#26282a" rx="0.02" />}
          {on && mark(x, b, m.w, h)}
        </g>
      )
    })
  }
  let u = r.u0
  return (
    <svg className="elev" viewBox={`-0.06 -0.06 ${L + 0.12} ${H + 0.2}`} role="group" aria-label="Widok ściany">
      <rect width={L} height={H} fill="#fff" stroke="#9fb0bc" strokeWidth="0.012" />
      {cuts.map((c, i) => <rect key={i} x={c.u0} y={y(c.y1)} width={c.u1 - c.u0} height={c.y1 - c.y0} fill={c.y0 > 0.05 ? '#d3e6f2' : '#e9edf0'} stroke="#9fb0bc" strokeWidth="0.012" />)}
      {corner.map((c, i) => Array.isArray(c) && <g key={i}><rect x={c[0]} y={y(BASE_H)} width={c[1] - c[0]} height={BASE_H} fill={fill(k.front)} stroke="#17212b" strokeWidth="0.01" opacity="0.6" /><text x={(c[0] + c[1]) / 2} y={y(0.42)} fontSize="0.1" textAnchor="middle">narożnik</text></g>)}
      {r.mods.map((m, i) => {
        const x = u, M = MODS[m.t], h = m.t === 'freefridge' ? Math.min(1.86, H) : M.tall ? tall : BASE_H, on = row === 0 && i === at, solo = oneDoor(m)
        u += m.w
        const lines = m.t === 'draw' ? [0.3, 0.6, 0.78] : m.t === 'hob' ? [0.28] : m.t === 'open' ? [0.45] : m.t === 'fridge' || m.t === 'freefridge' ? [0.75] : m.t === 'oven' ? [0.75, 1.32] : []
        const low = m.t === 'fridge' || m.t === 'freefridge' ? 0.75 : m.t === 'oven' ? 1.32 : 0.08
        return (
          <g key={i} {...pick(0, i, `${M.label}, ${cm(m.w)}`)}>
            <rect x={x} y={y(h)} width={m.w} height={h - (m.t === 'gap' ? 0 : 0.08)} fill={m.t === 'gap' ? '#ffffff' : m.t === 'washer' ? '#f2f3f3' : m.t === 'freefridge' ? '#d5d8da' : m.t === 'open' ? '#e6e2d8' : fill(k.front)} fillOpacity={m.t === 'gap' ? 0 : 1} stroke={m.t === 'gap' ? '#9fb0bc' : '#17212b'} strokeWidth="0.01" strokeDasharray={m.t === 'gap' ? '0.04 0.03' : undefined} />
            {lines.map((v) => <path key={v} d={`M${x} ${y(v)}h${m.w}`} stroke="#17212b" strokeWidth="0.008" />)}
            {solo && swing(x, low, m.w, h - low, m.hinge)}
            {solo && low === 0.75 && swing(x, 0.08, m.w, 0.67, m.hinge)}
            {m.t === 'door' && !solo && <path d={`M${x + m.w / 2} ${y(h)}v${h - 0.08}`} stroke="#17212b" strokeWidth="0.008" />}
            {(m.t === 'hob' || m.t === 'oven') && <rect x={x + 0.05} y={y(m.t === 'hob' ? 0.8 : 1.26)} width={m.w - 0.1} height="0.42" fill="#26282a" rx="0.02" />}
            {m.t === 'washer' && <circle cx={x + m.w / 2} cy={y(0.42)} r="0.17" fill="#8fa0ab" stroke="#17212b" strokeWidth="0.01" />}
            {m.t === 'sink' && <path d={`M${x + m.w / 2} ${y(BASE_H)}v-0.28a0.07 0.07 0 0 1 0.14 0v0.06`} fill="none" stroke="#6d7880" strokeWidth="0.03" />}
            {!M.tall && m.t !== 'gap' && <rect x={x} y={y(BASE_H)} width={m.w} height="0.038" fill={fill(k.top)} stroke="#17212b" strokeWidth="0.006" />}
            {on && mark(x, 0, m.w, h)}
            <text x={x + m.w / 2} y={H + 0.065} fontSize="0.075" textAnchor="middle">{Math.round(m.w * 1000) / 10}</text>
          </g>
        )
      })}
      {hanging(1)}
      {hanging(2)}
    </svg>
  )
}
