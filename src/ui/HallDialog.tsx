import { useState, type ReactNode } from 'react'
import { SWATCHES } from '../catalog/items'
import * as g from '../model/geometry'
import { defaultHall, defaultLevels, depthOf, entryLeft, frontOf, goodDepth, HALL_FRONTS, HALL_MODS, HALL_OVERS, HALL_TOPS, hallEnd, hallHinge, hallLayout, hallLevels, hallSpan, hallStretch, hallSum, hallWarnings, hiEdge, LEVEL_NAMES, levelEdges, lookOf, lowOf, overOf, slideLayout, tierCells, topOf, type HallOpts } from '../model/hall'
import { useStore } from '../model/store'
import type { Hall, HallFront, HallKind, HallMod, HallOver, HallTop, Project } from '../model/types'
import { cm } from '../scene/stage'
import { Dialog, Icon, Num, Seg, Swatches } from './bits'
import { MiniPlan } from './dialogs'
import { Face, fill } from './face'
import { FRONTS, Hinge, swap } from './KitchenDialog'

const PANELS = ['wood:#c9a477', 'wood:#dcc097', 'wood:#a47b52', 'wood:#7a5338', '#f1f0ec', '#8f9b97', '#2f4d44', '#3d4f63', '#26282a']
const OPTS: [keyof HallOpts, string][] = [['ward', 'Szafa z drzwiami'], ['slide', 'Szafa przesuwna'], ['seat', 'Siedzisko z wieszakiem'], ['shoe', 'Szafka na buty'], ['chest', 'Komoda z lustrem'], ['shelf', 'Regał otwarty']]

export function HallDialog({ group, wallId, onClose }: { group?: string; wallId?: string; onClose: () => void }) {
  const p = useStore((s) => s.project), build = useStore((s) => s.buildHall), saved = group ? p.halls?.[group] : undefined
  const [opt, setOpt] = useState<HallOpts>(() => (saved ? (Object.fromEntries(OPTS.map(([t]) => [t, saved.mods.some((m) => m.t === t)])) as unknown as HallOpts) : { ward: true, slide: false, seat: true, shoe: true, chest: false, shelf: false }))
  const [k, setK] = useState<Hall | null>(() => (saved && g.findEdge(p, saved.wallId) ? saved : wallId ? plan(p, defaultHall(wallId), opt, group, true) : null))
  const [touched, setTouched] = useState(!saved), [at, setAt] = useState(0)
  const e = k ? g.findEdge(p, k.wallId) : undefined, mods = k?.mods ?? [], m = mods[at] as HallMod | undefined, M = m && HALL_MODS[m.t]
  const up = (x: Partial<Hall>) => setK((o) => o && { ...o, ...x })
  const setMods = (list: HallMod[], i = at) => { up({ mods: list }); setAt(Math.max(0, Math.min(i, list.length - 1))) }
  const edit = (x: Partial<HallMod>) => setMods(mods.map((q, i) => (i === at ? { ...q, ...x } : q)))
  const toggle = (t: keyof HallOpts) => { const o = { ...opt, [t]: !opt[t] }; setOpt(o); setTouched(true); if (k) { setK(plan(p, k, o, group)); setAt(0) } }
  const pickWall = (id: string) => { setAt(0); setTouched(true); setK(plan(p, { ...(k ?? defaultHall(id)), wallId: id }, opt, group, true)) }
  const end = e && k ? hallEnd(p, e, k, group) : 0, free = k ? end - k.from - hallSum(mods) : 0, lv = k && e ? hallLevels(k, e.room.height) : null
  const edges = k && lv ? levelEdges(k, lv.h) : [0, 0], levels = edges.length - 1, setLevel = (i: number, v: number) => up({ levels: k!.levels!.map((x, j) => (j === i ? v : x)) })
  const tall = m && (m.t === 'ward' || m.t === 'shelf') && levels > 1
  const lost = k && touched ? OPTS.filter(([t]) => opt[t] && !mods.some((x) => x.t === t)).map(([, l]) => l) : []
  const add = () => { const w = Math.min(0.9, Math.max(0.45, free)); setMods([...mods.slice(0, at + 1), { t: 'ward', w }, ...mods.slice(at + 1)], mods.length ? at + 1 : 0) }

  return (
    <Dialog title="Kreator przedpokoju" onClose={onClose} wide>
      <div className="kitchen">
        <div className="cols">
          <div>
            <h4>Ściana, przy której stanie zabudowa</h4>
            {p.rooms.length ? <MiniPlan wallId={k?.wallId} onPick={pickWall} /> : <p className="hint">Najpierw dodaj pomieszczenie.</p>}
          </div>
          {k && e && (
            <div>
              <h4>Co ma się zmieścić</h4>
              <div className="ticks">{OPTS.map(([t, l]) => <label key={t} className="check"><input type="checkbox" checked={opt[t]} onChange={() => toggle(t)} />{l}</label>)}</div>
              <p className="hint small">Zmiana tych opcji układa zabudowę od nowa, w najdłuższym wolnym odcinku ściany.</p>
              <div className="grid3">
                <Num label="Wysokość szaf" value={k.h} min={120} max={Math.round(e.room.height * 100) - 2} onChange={(h) => up({ h })} />
                <Num label="Głębokość" value={k.d} min={20} max={80} onChange={(d) => up({ d })} />
                {k.top !== 'none' && <Num label="Nadstawki" value={k.topH ?? lv!.topH} min={15} max={150} onChange={(topH) => up({ topH })} />}
              </div>
              <h4>Poziomy szafy</h4>
              <Seg label="Liczba poziomów szafy" value={String((k.levels?.length ?? 0) + 1)} onChange={(n) => up({ levels: defaultLevels(+n, lv!.h) })} options={[['1', 'Jeden'], ['2', 'Dwa'], ['3', 'Trzy']]} />
              {k.levels && <div className="grid3">{k.levels.map((v, i) => <Num key={i} label={LEVEL_NAMES[k.levels!.length + 1][i]} value={v} min={20} max={Math.round(lv!.h * 100) - 20} onChange={(x) => setLevel(i, x)} />)}<label className="num"><span>Góra</span><output>{cm(edges[levels] - edges[levels - 1])}</output></label></div>}
              <p className="hint small">{(k.levels?.length ?? 0) + 1 + (lv!.top ? 1 : 0) === 1 ? 'Szafa ma jeden front na całą wysokość.' : `Razem z nadstawkami: ${levels + (lv!.top ? 1 : 0)} ${levels + (lv!.top ? 1 : 0) > 4 ? 'segmentów' : 'segmenty'} na wysokość. Fronty poziomów wybierzesz po kliknięciu modułu.`}</p>
              <h4>Szafki podsufitowe (nadstawki)</h4>
              <Seg label="Rodzaj nadstawek" value={k.top} onChange={(top) => up({ top })} options={Object.entries(HALL_TOPS) as [HallTop, string][]} />
              {k.top !== 'none' && <label className="check"><input type="checkbox" checked={k.topH === undefined} onChange={(ev) => up({ topH: ev.target.checked ? undefined : Math.max(0.15, Math.min(0.4, lv!.topH)) })} />Pod sam sufit</label>}
            </div>
          )}
        </div>
        {k && e && (
          <>
            <div className="bar">
              <b>Układ modułów</b>
              <button className="btn" onClick={() => setMods([...mods].reverse().map((x) => (x.hinge || hallHinge(x, k) ? { ...x, hinge: x.hinge === 'r' ? 'l' : 'r' } : x)), mods.length - 1 - at)}>Odbij lustrzanie</button>
              <span className="sum">{free > 0.004 ? `Zostaje ${cm(free)}` : free < -0.004 ? `Brakuje ${cm(-free)}` : 'Wypełnia całe wolne miejsce'}</span>
            </div>
            <Elevation p={p} k={k} e={e} at={at} onPick={setAt} />
            <div className="modrow">
              {m && M && (
                <>
                  <label className="num"><span>Wybrany moduł</span><select value={m.t} onChange={(ev) => { const t = ev.target.value as HallKind, N = HALL_MODS[t]; edit({ t, w: t === 'filler' ? N.w : Math.min(N.max, Math.max(N.min, m.w)), d: undefined, look: undefined, over: undefined, lv: undefined, hi: undefined }) }}>{Object.entries(HALL_MODS).map(([id, N]) => <option key={id} value={id}>{N.label}</option>)}</select></label>
                  <Num label="Szerokość" value={m.w} min={M.min * 100} max={M.max * 100} onChange={(w) => edit({ w })} />
                  {m.t !== 'gap' && <Num label="Głębokość" value={depthOf(k, m)} min={m.t === 'shoe' ? 17 : 20} max={80} onChange={(d) => edit({ d })} />}
                  {M.looks && !tall && <label className="num mid"><span>{m.t === 'seat' ? 'Pod siedziskiem' : 'Fronty'}</span><select value={lookOf(m)} onChange={(ev) => edit({ look: ev.target.value })}>{M.looks.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></label>}
                  {M.overs && <label className="num mid"><span>Nad spodem</span><select value={overOf(m)} onChange={(ev) => edit({ over: ev.target.value as HallOver })}>{M.overs.map((id) => <option key={id} value={id}>{HALL_OVERS[id]}</option>)}</select></label>}
                  {tall && Array.from({ length: levels }, (_, i) => levels - 1 - i).map((i) => <label key={i} className="num mid"><span>{LEVEL_NAMES[levels][i]}</span><select value={frontOf(m, i, levels)} onChange={(ev) => edit({ lv: Array.from({ length: levels }, (_, j) => (j === i ? (ev.target.value as HallFront) : m.lv?.[j] ?? undefined)) })}>{Object.entries(HALL_FRONTS).filter(([id]) => i > 0 || id !== 'join').map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></label>)}
                  {M.overs && levels > 1 && <label className="num"><span>Górny poziom</span><select value={m.hi ?? 'none'} onChange={(ev) => edit({ hi: ev.target.value as HallTop })}>{Object.entries(HALL_TOPS).map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></label>}
                  {k.top !== 'none' && <label className="num"><span>Nadstawka</span><select value={topOf(k, m)} onChange={(ev) => edit({ top: ev.target.value as HallTop })}>{Object.entries(HALL_TOPS).map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></label>}
                  {hallHinge(m, k) && <Hinge value={m.hinge} onChange={(hinge) => edit({ hinge })} />}
                  <button className="ic" title="Przesuń w lewo" aria-label="Przesuń w lewo" disabled={!at} onClick={() => setMods(swap(mods, at, at - 1), at - 1)}><Icon n="left" /></button>
                  <button className="ic" title="Przesuń w prawo" aria-label="Przesuń w prawo" disabled={at > mods.length - 2} onClick={() => setMods(swap(mods, at, at + 1), at + 1)}><Icon n="right" /></button>
                  <button className="ic danger" title="Usuń moduł" aria-label="Usuń moduł" onClick={() => setMods(mods.filter((_, i) => i !== at), at - 1)}><Icon n="trash" /></button>
                </>
              )}
              <button className="btn" onClick={add}><Icon n="plus" />Dodaj</button>
              <button className="btn" disabled={Math.abs(free) < 0.004 || !mods.length} onClick={() => setMods(hallStretch(mods, end - k.from))}>Dopasuj szerokości</button>
              <Num label="Od lewego rogu" value={k.from} max={Math.max(0, e.len * 100 - 30)} onChange={(from) => up({ from })} />
            </div>
            {!mods.length && <p className="hint">Na tej ścianie nie ma wolnego odcinka na szafy. Wybierz inną ścianę albo dodaj moduły ręcznie.</p>}
            {mods.length > 0 && lost.length > 0 && <p className="hint">Nie zmieściło się: {lost.join(', ')}. Odznacz coś albo dodaj moduł ręcznie.</p>}
            {hallWarnings(p, k).map((w) => <p key={w} className="warn">{w}</p>)}
            <div className="looks">
              <div><h4>Fronty</h4><Swatches value={k.front} options={FRONTS} onPick={(c) => up({ front: c, body: c })} /><Seg label="Rodzaj frontów" value={k.style ?? 'flat'} onChange={(style) => up({ style })} options={[['flat', 'Gładkie'], ['shaker', 'Ramkowe']]} /></div>
              <div><h4>Nadstawki</h4><Swatches value={k.frontTop ?? k.front} options={FRONTS} onPick={(c) => up({ frontTop: c })} />{k.frontTop && <button className="btn" onClick={() => up({ frontTop: undefined })}>Takie jak szafy</button>}</div>
              <div><h4>Panel ścienny</h4><Swatches value={k.panel} options={PANELS} onPick={(panel) => up({ panel })} /><Seg label="Rodzaj panelu" value={k.panelStyle} onChange={(panelStyle) => up({ panelStyle })} options={[['slats', 'Lamele'], ['flat', 'Gładki'], ['soft', 'Tapicerowany']]} /><label className="check"><input type="checkbox" checked={!!k.led} onChange={(ev) => up({ led: ev.target.checked || undefined })} />Oświetlenie LED</label></div>
              <div><h4>Poduszka siedziska</h4><Swatches value={k.fabric} options={SWATCHES.fabric} onPick={(fabric) => up({ fabric })} /></div>
              <div><h4>Uchwyty i haczyki</h4><Seg label="Rodzaj uchwytów" value={k.handle} onChange={(handle) => up({ handle })} options={[['bar', 'Relingi'], ['knob', 'Gałki'], ['groove', 'Frezowane'], ['none', 'Bez']]} /><Swatches value={k.metal} options={['#9a9da0', '#26282a', '#b8925a', '#c98d6b', '#f1f1ee']} onPick={(metal) => up({ metal })} /></div>
            </div>
          </>
        )}
        <footer><button className="btn" onClick={onClose}>Anuluj</button><button className="btn primary" disabled={!k || !e || !mods.some((x) => x.t !== 'gap')} onClick={() => { build(k!, group); onClose() }}>{group ? 'Zbuduj ponownie' : 'Zbuduj zabudowę'}</button></footer>
      </div>
    </Dialog>
  )
}

/** Układ automatyczny; przy nowej ścianie dobiera też głębokość do szerokości przedpokoju. */
function plan(p: Project, k: Hall, o: HallOpts, group?: string, fresh = false): Hall {
  const e = g.findEdge(p, k.wallId)
  if (!e) return k
  const q = fresh ? { ...k, d: goodDepth(e) } : k, s = hallSpan(p, e, q, group)
  return { ...q, from: s.u0, mods: hallLayout(s.u1 - s.u0, o, entryLeft(p, e)) }
}

/** Widok ściany na wprost: moduły, panele, nadstawki, okna i drzwi. */
function Elevation({ p, k, e, at, onPick }: { p: Project; k: Hall; e: g.Edge; at: number; onPick: (i: number) => void }) {
  const H = e.room.height, L = e.len, y = (v: number) => H - v, lv = hallLevels(k, H), line = { stroke: '#17212b', strokeWidth: 0.008 }, cuts = g.cutsOn(p.openings, g.allEdges(p), e)
  const faint = { fill: 'none', stroke: '#17212b', strokeWidth: 0.006, strokeDasharray: '0.03 0.02', opacity: 0.55 }
  const swing = (x: number, b: number, w: number, h: number, hinge: 'l' | 'r' = 'l') => { const a = hinge === 'l' ? x + w : x, c = hinge === 'l' ? x : x + w; return <path d={`M${a} ${y(b + h)}L${c} ${y(b + h / 2)}L${a} ${y(b)}`} {...faint} /> }
  const doors = (x: number, b: number, w: number, h: number, hinge?: 'l' | 'r') => (w > 0.62 ? <path d={`M${x + w / 2} ${y(b + h)}v${h}`} {...line} /> : swing(x, b, w, h, hinge))
  const hlines = (x: number, w: number, ys: number[]) => ys.map((v) => <path key={v} d={`M${x} ${y(v)}h${w}`} {...line} />)
  let u = k.from
  return (
    <svg className="elev" viewBox={`-0.06 -0.06 ${L + 0.12} ${H + 0.2}`} role="group" aria-label="Widok ściany">
      <rect width={L} height={H} fill="#fff" stroke="#9fb0bc" strokeWidth="0.012" />
      {cuts.map((c, i) => <rect key={i} x={c.u0} y={y(c.y1)} width={c.u1 - c.u0} height={c.y1 - c.y0} fill={c.y0 > 0.05 ? '#d3e6f2' : '#e9edf0'} stroke="#9fb0bc" strokeWidth="0.012" />)}
      {mods()}
    </svg>
  )
  function mods() {
    return k.mods.map((m, i) => {
      const x = u, M = HALL_MODS[m.t], w = m.w, look = lookOf(m), low = lowOf(m), h = M.tall ? lv.h : low, over = overOf(m), hi = hiEdge(k, m, lv.h), pt = hi ?? lv.h, hasOver = !!M.overs && over !== 'none' && pt - low > 0.3, split = (m.t === 'ward' || m.t === 'shelf') && levelEdges(k, lv.h).length > 2, top = lv.top ? topOf(k, m) : 'none', front = fill(k.front)
      const full = top !== 'none' ? lv.h + lv.topH : M.tall || hasOver || hi !== null || m.t === 'gap' ? lv.h : Math.max(low, 0.3)
      u += w
      const cols = m.t === 'slide' ? slideLayout(w, look).split('|') : [], n = Math.max(1, Math.round(w / 0.7)), mh = Math.min(pt - low - 0.24, 1.3), mw = Math.min(w - 0.16, 0.9)
      const rail = low + Math.max(0.15, Math.min(pt - low - 0.2, 1.68 - low)), tn = Math.max(1, Math.ceil(w / (top === 'lift' ? 1 : 1.2) - 0.01)), tw = w / tn
      return (
        <g key={i} role="button" tabIndex={0} aria-pressed={i === at} aria-label={`${M.label}, ${cm(w)}`} onClick={() => onPick(i)} onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onPick(i) } }}>
          <rect x={x} y={y(full)} width={w} height={full} fill="#fff" fillOpacity="0" stroke="#9fb0bc" strokeWidth="0.006" strokeDasharray="0.04 0.03" />
          {hasOver && <rect x={x} y={y(pt)} width={w} height={pt - low} fill={fill(k.panel)} {...line} />}
          {hasOver && k.panelStyle === 'slats' && Array.from({ length: Math.max(1, Math.round(w / 0.09)) }, (_, j) => <path key={j} d={`M${x + ((j + 1) * w) / (Math.round(w / 0.09) + 1)} ${y(pt)}V${y(low)}`} stroke="#17212b" strokeWidth="0.004" opacity="0.35" />)}
          {hasOver && over === 'hooks' && <><path d={`M${x + 0.05} ${y(rail)}h${w - 0.1}`} stroke={fill(k.metal)} strokeWidth="0.03" />{Array.from({ length: Math.max(2, Math.round(w / 0.17)) }, (_, j, a = Math.max(2, Math.round(w / 0.17))) => <path key={j} d={`M${x + 0.05 + ((j + 0.5) * (w - 0.1)) / a} ${y(rail)}v0.07`} stroke={fill(k.metal)} strokeWidth="0.018" />)}</>}
          {hasOver && over === 'mirror' && mh > 0.3 && mw > 0.2 && <rect x={x + (w - mw) / 2} y={y(low + Math.min(0.14, (pt - low - mh) / 2) + mh)} width={mw} height={mh} fill="#dbe9f0" {...line} />}
          {m.t !== 'gap' && h > 0 && <rect x={x} y={y(h)} width={w} height={h - 0.06} fill={m.t === 'shelf' || (m.t === 'seat' && look === 'open') ? '#e6e2d8' : look === 'glass' ? '#d3e6f2' : look === 'mirror' ? '#dbe9f0' : front} {...line} />}
          {cols.map((c, j) => <rect key={j} x={x + (j * w) / cols.length} y={y(h)} width={w / cols.length} height={h - 0.06} fill={c === 'z' ? '#dbe9f0' : front} {...line} />)}
          {split && tierCells(k, m, lv.h).reduce<{ y: number; el: ReactNode[] }>((a, r, j) => ({ y: a.y - r.v, el: [...a.el, <Face key={j} k={r.k === 'l' && m.hinge === 'r' ? 'r' : r.k === 'j' && m.hinge === 'r' ? 'g' : r.k} x={x} y={y(a.y)} w={w} h={r.v} front={front} />] }), { y: lv.h, el: [] }).el}
          {hi !== null && <Face k={m.hi === 'open' ? 'o' : m.hi === 'lift' ? 'u' : w > 0.62 ? 'D' : m.hinge === 'r' ? 'r' : 'l'} x={x} y={y(lv.h)} w={w} h={lv.h - hi} front={fill(k.frontTop ?? k.front)} />}
          {m.t === 'ward' && !split && doors(x, 0.06, w, h - 0.06, hallHinge(m, k) ? m.hinge : undefined)}
          {m.t === 'shelf' && !split && hlines(x, w, Array.from({ length: Math.max(2, Math.round(h / 0.36)) - 1 }, (_, j, a = Math.max(2, Math.round(h / 0.36))) => 0.06 + ((j + 1) * (h - 0.06)) / a))}
          {(m.t === 'shoe' || (m.t === 'chest' && look === 'drawer')) && hlines(x, w, [0.06 + (h - 0.06) / 3, 0.06 + ((h - 0.06) * 2) / 3])}
          {m.t === 'chest' && (look === 'door' ? doors(x, 0.06, w, h - 0.06) : w > 1.1 && <path d={`M${x + w / 2} ${y(h)}v${h - 0.06}`} {...line} />)}
          {m.t === 'seat' && low > 0 && <>{Array.from({ length: n - 1 }, (_, j) => <path key={j} d={`M${x + ((j + 1) * w) / n} ${y(h)}v${h - 0.06}`} {...line} />)}<rect x={x + 0.005} y={y(h)} width={w - 0.01} height="0.055" rx="0.02" fill={fill(k.fabric)} {...line} /></>}
          {top !== 'none' && Array.from({ length: tn }, (_, j) => { const tx = x + j * tw; return <g key={j}><rect x={tx} y={y(lv.h + lv.topH)} width={tw} height={lv.topH} fill={top === 'open' ? '#e6e2d8' : fill(k.frontTop ?? k.front)} {...line} />{top === 'door' && doors(tx, lv.h, tw, lv.topH, m.hinge)}{top === 'lift' && <path d={`M${tx} ${y(lv.h)}L${tx + tw / 2} ${y(lv.h + lv.topH)}L${tx + tw} ${y(lv.h)}`} {...faint} />}</g> })}
          {i === at && <rect x={x + 0.012} y={y(full) + 0.012} width={Math.max(0, w - 0.024)} height={full - 0.024} fill="none" stroke="#2f6bff" strokeWidth="0.03" />}
          <text x={x + w / 2} y={H + 0.065} fontSize="0.075" textAnchor="middle">{Math.round(w * 1000) / 10}</text>
        </g>
      )
    })
  }
}
