import { useState } from 'react'
import { itemName, resolve } from '../catalog/items'
import { zl } from '../model/cost'
import * as g from '../model/geometry'
import { pickItems, useStore } from '../model/store'
import type { Project } from '../model/types'
import { cm, stage } from '../scene/stage'
import { Icon, Num, Section, soft, Text } from './bits'
import { useIssues } from './useIssues'

/* ---------- podkład z planu ---------- */

const MAX_SIDE = 2400
export async function loadUnderlay(f: File) {
  const { commit, say, project } = useStore.getState()
  if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) return say('PDF trzeba najpierw zapisać jako obraz, na przykład zrzutem ekranu. Obsługiwane są JPG, PNG i WebP.', true)
  try {
    const bmp = await createImageBitmap(f), k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas')
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
    const x = c.getContext('2d')!
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height)
    const data = c.toDataURL('image/jpeg', 0.85), b = g.projectBounds(project), w = project.rooms.length ? Math.max(4, b.x1 - b.x0) : 10
    commit((d) => { d.underlay = { data, ratio: c.height / c.width, x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, w, rot: 0, opacity: 0.7, visible: true, locked: false } })
    useStore.getState().set({ view: '2d', tool: 'scale', sel: null, placing: null, calib: null })
    setTimeout(() => stage.fit?.(), 60)
  } catch { say('Nie udało się odczytać obrazu. Użyj pliku JPG, PNG lub WebP.', true) }
}

export function UnderlaySection({ p }: { p: Project }) {
  const { set, commit } = useStore.getState(), tool = useStore((s) => s.tool), u = p.underlay
  const edit = (k: string, fn: (u: NonNullable<Project['underlay']>) => void) => soft('un' + k, (d) => fn(d.underlay!))
  const toggle = (t: 'scale' | 'plan') => set({ tool: tool === t ? 'select' : t, view: '2d', sel: null, placing: null, calib: null })
  return (
    <Section title="Podkład z planu" open={!!u}>
      <label className="btn wide filebtn"><Icon n="image" />{u ? 'Zmień obraz' : 'Wczytaj zdjęcie lub skan planu'}<input type="file" accept="image/*,.pdf" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void loadUnderlay(f) }} /></label>
      {!u && <p className="hint small">Wczytaj rzut od dewelopera, wskaż na nim jeden znany wymiar, a potem obrysuj pomieszczenia.</p>}
      {u && (
        <>
          <div className="row2"><button className="btn" aria-pressed={tool === 'scale'} onClick={() => toggle('scale')}><Icon n="tape" />Ustaw skalę</button><button className="btn" aria-pressed={tool === 'plan'} onClick={() => toggle('plan')}><Icon n="move" />Przesuń</button></div>
          <div className="grid2"><Num label="Szerokość obrazu" value={u.w} min={50} max={20000} onChange={(v) => edit('w', (x) => { x.w = v })} /><Num label="Obrót" unit="°" k={1} step={0.5} min={-360} max={360} value={u.rot} onChange={(v) => edit('r', (x) => { x.rot = v })} /></div>
          <label className="range"><span>Widoczność</span><input type="range" min={0.1} max={1} step={0.05} value={u.opacity} onChange={(e) => edit('o', (x) => { x.opacity = +e.target.value })} /></label>
          <div className="row2"><label className="check"><input type="checkbox" checked={u.visible} onChange={(e) => edit('v' + e.target.checked, (x) => { x.visible = e.target.checked })} />Pokaż podkład</label><button className="btn" onClick={() => commit((d) => { delete d.underlay })}><Icon n="trash" />Usuń</button></div>
        </>
      )}
    </Section>
  )
}

/** Pytanie o rzeczywistą długość odcinka wskazanego na podkładzie. */
export function CalibBox() {
  const c = useStore((s) => s.calib), { calibrate, set } = useStore.getState(), [v, setV] = useState('')
  if (!c) return null
  const go = () => { const n = parseFloat(v.replace(',', '.')); if (n > 0) { calibrate(n / 100); setV(''); setTimeout(() => stage.fit?.(), 60) } }
  return (
    <form className="calib" onSubmit={(e) => { e.preventDefault(); go() }}>
      <label>Ile ten odcinek ma naprawdę?<div className="box"><input autoFocus inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} aria-label="Rzeczywista długość w centymetrach" /><i>cm</i></div></label>
      <button className="btn primary" disabled={!(parseFloat(v.replace(',', '.')) > 0)}>Ustaw skalę</button><button type="button" className="btn" onClick={() => { set({ calib: null }); setV('') }}>Wskaż jeszcze raz</button>
    </form>
  )
}

/* ---------- uwagi do układu ---------- */

export function IssuesSection() {
  const list = useIssues((s) => s.list), on = useStore((s) => s.checks), { set } = useStore.getState(), bad = list.filter((i) => i.bad).length, [all, setAll] = useState(false)
  return (
    <Section title="Kontrola układu" extra={on && <span className={'sum' + (bad ? ' alarm' : '')}>{list.length ? `${bad ? `${bad} do poprawy` : 'drobne uwagi'}` : 'bez uwag'}</span>}>
      <label className="check"><input type="checkbox" checked={on} onChange={(e) => set({ checks: e.target.checked })} />Sprawdzaj kolizje i przejścia</label>
      {on && list.length > 0 && <ul className="issues">{(all ? list : list.slice(0, 8)).map((i) => <li key={i.id}><button className={i.bad ? 'bad' : ''} onClick={() => set({ sel: i.items.length ? pickItems(i.items) : i.opening ? { kind: 'opening', id: i.opening } : i.room ? { kind: 'room', id: i.room } : null })}>{i.text}</button></li>)}</ul>}
      {on && list.length > 8 && <button className="link" onClick={() => setAll(!all)}>{all ? 'Pokaż mniej' : `Pokaż wszystkie (${list.length})`}</button>}
      {on && !list.length && <p className="hint small">Meble na siebie nie nachodzą, drzwi otwierają się swobodnie, a przejścia mają co najmniej 60 cm.</p>}
    </Section>
  )
}

/* ---------- warianty ---------- */

export function VariantsSection({ p, onCompare }: { p: Project; onCompare: () => void }) {
  const { addVariant, switchVariant, removeVariant } = useStore.getState(), list = p.variants ?? [], cur = list.find((v) => v.id === p.variant)
  return (
    <Section title="Warianty" extra={cur && <span className="sum">{cur.name}</span>} open={list.length > 0}>
      {list.length > 0 && <ul className="plist short">{list.map((v) => <li key={v.id}><button className="open" aria-current={v.id === p.variant} onClick={() => switchVariant(v.id)}><b>{v.name}</b><span>{v.id === p.variant ? 'otwarty teraz' : `${v.data!.items.length} elementów, ${v.data!.rooms.length} pomieszczeń`}</span></button>{v.id !== p.variant && <button className="x" aria-label={`Usuń ${v.name}`} onClick={() => { if (confirm(`Usunąć „${v.name}”?`)) removeVariant(v.id) }}>×</button>}</li>)}</ul>}
      {cur && <Text label="Nazwa otwartego wariantu" value={cur.name} onChange={(t) => soft('vn' + cur.id, (d) => { d.variants!.find((v) => v.id === cur.id)!.name = t })} />}
      <div className={list.length > 1 ? 'row2' : ''}><button className={'btn' + (list.length > 1 ? '' : ' wide')} onClick={() => addVariant('')}><Icon n="copy" />{list.length ? 'Nowy z tego' : 'Utwórz drugi wariant'}</button>{list.length > 1 && <button className="btn" onClick={onCompare}><Icon n="compare" />Porównaj</button>}</div>
      {!list.length && <p className="hint small">Wariant to osobna wersja tego samego mieszkania. Możesz zmieniać ją bez utraty obecnej i porównać obie obok siebie.</p>}
    </Section>
  )
}

/* ---------- kilka mebli naraz ---------- */

export function MultiPanel({ ids, p, onKitchen }: { ids: string[]; p: Project; onKitchen: (group: string) => void }) {
  const { rotateItems, alignItems, duplicate, remove, set, commit } = useStore.getState(), list = p.items.filter((i) => ids.includes(i.id)), sum = list.reduce((s, i) => s + (i.price ?? 0), 0)
  const groups = [...new Set(list.map((i) => i.group))], kitchen = groups.length === 1 && groups[0] && (p.kitchens?.[groups[0]] || p.halls?.[groups[0]]) ? groups[0] : undefined, hall = !!kitchen && !!p.halls?.[kitchen]
  const A = ({ how, n, l }: { how: Parameters<typeof alignItems>[1]; n: string; l: string }) => <button className="ic" title={l} aria-label={l} onClick={() => alignItems(ids, how)}><Icon n={n} /></button>
  return (
    <>
      <header className="head"><small>{hall ? 'Zabudowa przedpokoju' : kitchen ? 'Zabudowa kuchenna' : 'Zaznaczono'}</small><h2>{list.length} elementów</h2><div className="acts"><button className="ic" title="Obróć razem o 90° (R)" aria-label="Obróć" onClick={() => rotateItems(ids, Math.PI / 2)}><Icon n="rotate" /></button><button className="ic" title="Duplikuj (Ctrl/⌘+D)" aria-label="Duplikuj" onClick={duplicate}><Icon n="copy" /></button><button className="ic danger" title="Usuń (Delete)" aria-label="Usuń" onClick={remove}><Icon n="trash" /></button></div></header>
      {kitchen && <Section title={hall ? 'Kreator przedpokoju' : 'Kreator kuchni'}><button className="btn primary wide" onClick={() => onKitchen(kitchen)}>Edytuj układ w kreatorze</button><p className="hint small">Kreator zbuduje zabudowę od nowa, więc ręczne przesunięcia szafek przepadną.</p></Section>}
      <Section title="Wyrównaj" extra={sum > 0 && <span className="sum">{zl(sum)}</span>}>
        <div className="icons"><A how="x0" n="al" l="Do lewej" /><A how="x" n="ac" l="Do środka w poziomie" /><A how="x1" n="ar" l="Do prawej" /><A how="z0" n="at" l="Do górnej krawędzi rzutu" /><A how="z" n="am" l="Do środka w pionie" /><A how="z1" n="ab" l="Do dolnej krawędzi rzutu" /></div>
        {list.length > 2 && <div className="row2"><button className="btn" onClick={() => alignItems(ids, 'dx')}>Równe odstępy ↔</button><button className="btn" onClick={() => alignItems(ids, 'dz')}>Równe odstępy ↕</button></div>}
        <p className="hint small">Przeciągnij dowolny z zaznaczonych elementów, żeby przesunąć wszystkie. Shift lub Ctrl i kliknięcie dodaje albo zdejmuje element.</p>
      </Section>
      <Section title="Elementy"><ul className="rooms">{list.map((i) => <li key={i.id}><button onClick={() => set({ sel: { kind: 'item', id: i.id } })}>{itemName(i)}<span>{cm(i.w)}</span></button></li>)}</ul></Section>
      {groups.some(Boolean) && !kitchen && <Section title="Grupa" open={false}><button className="btn wide" onClick={() => commit((d) => { for (const i of d.items) if (ids.includes(i.id)) delete i.group })}>Rozdziel zabudowę na osobne meble</button></Section>}
    </>
  )
}

export function GroupSection({ group, p, onKitchen }: { group: string; p: Project; onKitchen: (group: string) => void }) {
  const { set } = useStore.getState(), hall = !!p.halls?.[group]
  return <Section title={hall ? 'Zabudowa przedpokoju' : p.kitchens?.[group] ? 'Zabudowa kuchenna' : 'Zabudowa'}><div className="row2"><button className="btn" onClick={() => set({ sel: pickItems(p.items.filter((i) => i.group === group).map((i) => i.id)) })}>Zaznacz całą</button>{(p.kitchens?.[group] || hall) && <button className="btn" onClick={() => onKitchen(group)}>Kreator</button>}</div></Section>
}

/** Wysokość i odległości punktu instalacji od narożników ściany. */
export function instPlace(p: Project, id: string) {
  const i = p.items.find((x) => x.id === id)!, r = resolve(i.ref), room = g.roomAt(p.rooms, i)
  if (r.mount !== 'wall' || !room) return { room, wall: undefined, left: 0, h: i.y + (r.mount === 'wall' ? i.h / 2 : 0) }
  const e = g.roomEdges(room).reduce((a, b) => (g.distToSegment(i, b.a, b.b) < g.distToSegment(i, a.a, a.b) ? b : a))
  return { room, wall: e, left: g.dot(g.sub(i, e.a), e.dir), h: i.y + i.h / 2 }
}
