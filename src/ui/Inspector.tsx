import { useState } from 'react'
import { canLight, hingeOf, itemName, PAINTS, resolve, SWATCHES } from '../catalog/items'
import { SURFACES, surfaceThumb } from '../catalog/textures'
import * as g from '../model/geometry'
import { useIssues } from './useIssues'
import { hasLedge, ledgeOf, openingType, OPENING_TYPES } from '../model/openings'
import { hasSkirt, SKIRT_PROFILES, skirtOf } from '../model/skirting'
import { editRoomFinish, selItems, useStore } from '../model/store'
import { ROOM_TYPES, type Finish, type Item, type Ledge, type Opening, type Project, type Room, type RoomType, type Skirt } from '../model/types'
import { clearDraft, cm, len3, m2 } from '../scene/stage'
import { GroupSection, instPlace, IssuesSection, MultiPanel, UnderlaySection, VariantsSection } from './Extras'
import { FacingHint, SurroundingsSection } from './Surroundings'
import { VariantSection } from './VariantPanel'
import { variantsOf } from '../catalog/variants'
import { Icon, Num, Section, Seg, soft, Swatches, swatchStyle, Text } from './bits'

const paintNames = Object.fromEntries(PAINTS.map(([n, c]) => [c, n])), paintList = PAINTS.map(([, c]) => c)
const wallName = (i: number) => 'Ściana ' + String.fromCharCode(65 + (i % 26))

export function Inspector({ onNewRoom, onTexture, onKitchen, onHall, onCompare }: { onHall: (wallId: string) => void; onKitchen: (group?: string, wallId?: string) => void; onCompare: () => void; onNewRoom: (t?: RoomType, wallId?: string) => void; onTexture: (use: (id: string) => void) => void }) {
  const p = useStore((s) => s.project), sel = useStore((s) => s.sel)
  useStore((s) => s.library)
  const room = sel?.kind === 'room' ? p.rooms.find((r) => r.id === sel.id) : undefined
  const edge = sel?.kind === 'wall' ? g.findEdge(p, sel.id) : undefined
  const op = sel?.kind === 'opening' ? p.openings.find((o) => o.id === sel.id) : undefined
  const it = sel?.kind === 'item' ? p.items.find((i) => i.id === sel.id) : undefined
  const me = sel?.kind === 'measure' ? p.measures.find((m) => m.id === sel.id) : undefined
  return (
    <aside className="right">
      <div className="scroll">
        {sel?.more?.length ? <MultiPanel ids={selItems(sel)} p={p} onKitchen={onKitchen} /> : room ? <RoomPanel key={room.id} room={room} p={p} onTexture={onTexture} /> : edge ? <WallPanel key={edge.id} e={edge} p={p} onNewRoom={onNewRoom} onTexture={onTexture} onKitchen={onKitchen} onHall={onHall} /> : op ? <OpeningPanel key={op.id} o={op} p={p} /> : it ? <ItemPanel key={it.id} it={it} p={p} onKitchen={onKitchen} /> : me ? (
          <><Head kind="Pomiar" title={cm(len3(me.a, me.b))} actions={<Del />} /><Section title="Składowe"><dl className="facts"><dt>Poziomo</dt><dd>{cm(Math.hypot(me.a[0] - me.b[0], me.a[2] - me.b[2]))}</dd><dt>Pionowo</dt><dd>{cm(Math.abs(me.a[1] - me.b[1]))}</dd></dl></Section></>
        ) : <ProjectPanel p={p} onNewRoom={() => onNewRoom()} onCompare={onCompare} />}
      </div>
    </aside>
  )
}

const Head = ({ kind, title, actions }: { kind: string; title: string; actions?: React.ReactNode }) => <header className="head"><small>{kind}</small><h2>{title}</h2><div className="acts">{actions}</div></header>
const Del = () => { const remove = useStore((s) => s.remove); return <button className="ic danger" title="Usuń (Delete)" aria-label="Usuń" onClick={remove}><Icon n="trash" /></button> }
const Dup = () => { const f = useStore((s) => s.duplicate); return <button className="ic" title="Duplikuj (Ctrl/⌘+D)" aria-label="Duplikuj" onClick={f}><Icon n="copy" /></button> }

function ProjectPanel({ p, onNewRoom, onCompare }: { p: Project; onNewRoom: () => void; onCompare: () => void }) {
  const set = useStore((s) => s.set), commit = useStore((s) => s.commit)
  return (
    <>
      <Head kind="Projekt" title={p.name} />
      <Section title="Pomieszczenia" extra={<span className="sum">{m2(p.rooms.reduce((s, r) => s + g.area(r.corners), 0))}</span>}>
        <ul className="rooms">{p.rooms.map((r) => <li key={r.id}><button onClick={() => set({ sel: { kind: 'room', id: r.id } })}><i style={{ backgroundImage: `url(${surfaceThumb(r.floor.tex)})` }} />{r.name}<span>{m2(g.area(r.corners))}</span></button></li>)}</ul>
        {!p.rooms.length && <p className="hint">Projekt jest pusty. Zacznij od pierwszego pomieszczenia.</p>}
        <button className="btn wide" onClick={onNewRoom}><Icon n="plus" />Nowe pomieszczenie</button>
      </Section>
      {p.items.length > 0 && <IssuesSection />}
      <UnderlaySection p={p} />
      <SurroundingsSection p={p} />
      <VariantsSection p={p} onCompare={onCompare} />
      <Section title="Kolor ścian na zewnątrz" open={false}><Swatches value={p.exterior} options={['#e9e8e4', '#ffffff', '#d8c9b0', '#a3a7a8', '#4a4e52', '#8f4a37']} onPick={(c) => soft('ext', (d) => { d.exterior = c })} /></Section>
      {p.measures.length > 0 && <Section title={`Pomiary (${p.measures.length})`}><button className="btn wide" onClick={() => commit((d) => { d.measures = [] })}><Icon n="trash" />Usuń wszystkie pomiary</button></Section>}
      <Section title="Skróty" open={false}>
        <dl className="keys"><dt>R</dt><dd>obróć o 90° (Shift: 15°)</dd><dt>M</dt><dd>miarka</dd><dt>Shift + klik</dt><dd>zaznacz kilka mebli</dd><dt>Ctrl/⌘ A</dt><dd>zaznacz wszystkie meble (w wybranym pomieszczeniu)</dd><dt>Shift</dt><dd>przesuwaj bez przyciągania, wstawiaj seryjnie</dd><dt>Alt</dt><dd>przesuń ścianę bez sąsiada</dd><dt>Strzałki</dt><dd>przesuń o 1 cm (Shift: 10)</dd><dt>Ctrl/⌘ Z</dt><dd>cofnij (Shift: ponów)</dd><dt>Esc</dt><dd>przerwij</dd></dl>
      </Section>
    </>
  )
}

/* ---------- wykończenia ---------- */

function SurfaceGrid({ use, value, onPick, onTexture, none }: { use: 'floor' | 'wall'; value?: string; onPick: (id?: string) => void; onTexture: (use: (id: string) => void) => void; none?: boolean }) {
  const own = useStore((s) => s.library.textures), remove = useStore((s) => s.removeFromLibrary)
  const list = SURFACES.filter((s) => s.use === use || s.use === 'both'), groups = [...new Set(list.map((s) => s.group))]
  const [group, setGroup] = useState<string>(own.some((o) => o.id === value) ? 'own' : list.find((s) => s.id === value)?.group ?? groups[0])
  const shown = group === 'own' ? own.map((o) => ({ id: o.id, name: `${o.name} (${Math.round(o.w * 100)}×${Math.round(o.h * 100)} cm)` })) : list.filter((s) => s.group === group)
  return (
    <>
      <select value={group} onChange={(e) => setGroup(e.target.value)} aria-label="Rodzaj wykończenia">{groups.map((x) => <option key={x}>{x}</option>)}<option value="own">Moje tekstury</option></select>
      <div className="surfs">
        {none && <button className="none" aria-pressed={!value} onClick={() => onPick(undefined)}>Sama farba</button>}
        {shown.map((s) => <button key={s.id} aria-pressed={s.id === value} title={s.name} aria-label={s.name} onClick={() => onPick(s.id)} style={{ backgroundImage: `url(${surfaceThumb(s.id)})` }} />)}
      </div>
      {value && <p className="picked">{list.find((s) => s.id === value)?.name ?? own.find((s) => s.id === value)?.name ?? 'Brakująca tekstura'}</p>}
      <div className="row2">
        <button className="btn" onClick={() => onTexture((id) => { onPick(id); setGroup('own') })}><Icon n="plus" />Własna tekstura</button>
        {group === 'own' && own.some((o) => o.id === value) && <button className="btn" onClick={() => { if (confirm('Usunąć tę teksturę z biblioteki?')) { remove(value!); onPick(use === 'floor' ? 'oak-natural' : undefined) } }}>Usuń</button>}
      </div>
    </>
  )
}

function FinishEditor({ f, height, onChange, onTexture, k }: { f: Finish; height: number; onChange: (fn: (f: Finish) => void, key: string) => void; onTexture: (use: (id: string) => void) => void; k: string }) {
  return (
    <>
      <h4>Farba{paintNames[f.color] && <span> · {paintNames[f.color]}</span>}</h4>
      <Swatches value={f.color} options={paintList} names={paintNames} onPick={(c) => onChange((x) => { x.color = c }, k + 'color')} />
      <h4>Płytki, cegła, lamele</h4>
      <SurfaceGrid use="wall" none value={f.tex} onTexture={onTexture} onPick={(id) => onChange((x) => { x.tex = id }, k + 'tex' + id)} />
      {f.tex && <div className="grid2"><Num label="Do wysokości" value={f.texHeight ?? height} min={5} max={height * 100} onChange={(v) => onChange((x) => { x.texHeight = v >= height - 0.001 ? undefined : v }, k + 'th')} /><Num label="Skala" unit="%" value={f.scale ?? 1} min={10} max={500} step={5} onChange={(v) => onChange((x) => { x.scale = v }, k + 'sc')} /></div>}
    </>
  )
}

/* ---------- pomieszczenie ---------- */

function RoomPanel({ room, p, onTexture }: { room: Room; p: Project; onTexture: (use: (id: string) => void) => void }) {
  const { set, commit, rotateRoom, setThickness, setWallLength } = useStore.getState(), tool = useStore((s) => s.tool)
  const edges = g.roomEdges(room), all = g.allEdges(p), clash = g.overlappingRooms(p.rooms, room)
  const edit = (key: string, fn: (r: Room) => void) => soft(room.id + key, (d) => fn(d.rooms.find((r) => r.id === room.id)!))
  const rect = room.corners.length === 4
  return (
    <>
      <Head kind="Pomieszczenie" title={room.name} actions={<><button className="ic" title="Obróć o 90° (R)" aria-label="Obróć" onClick={() => rotateRoom(room.id, Math.PI / 2)}><Icon n="rotate" /></button><Dup /><Del /></>} />
      {clash.length > 0 && <p className="warn">Nachodzi na: {clash.map((c) => c.name).join(', ')}</p>}
      <Section title="Wymiary" extra={<span className="sum">{m2(g.area(room.corners))}</span>}>
        <Text label="Nazwa" value={room.name} onChange={(v) => edit('name', (r) => { r.name = v })} />
        <label className="num"><span>Typ</span><select value={room.type} onChange={(e) => edit('type', (r) => { r.type = e.target.value as RoomType })}>{Object.entries(ROOM_TYPES).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}</select></label>
        <div className="grid3">
          {rect && <Num label="Szerokość" value={edges[0].len} min={50} max={5000} onChange={(v) => setWallLength(edges[0].id, v)} />}
          {rect && <Num label="Długość" value={edges[1].len} min={50} max={5000} onChange={(v) => setWallLength(edges[1].id, v)} />}
          <Num label={rect ? 'Wysokość' : 'Wysokość ścian'} value={room.height} min={180} max={800} onChange={(v) => edit('h', (r) => { r.height = v })} />
        </div>
        <p className="hint small">Obwód {cm(g.perimeter(room.corners))}. Wysokość dotyczy wszystkich ścian; pojedynczą obniżysz po kliknięciu jej litery poniżej. Zmiana wymiaru odsuwa dołączone pomieszczenia (te ze wspólną ścianą), pozostałych nie rusza, a przeciągnięcie ściany w rzucie 2D przesuwa granicę między nimi.</p>
      </Section>
      <Section title="Położenie">
        <button className="btn wide" aria-pressed={tool === 'attach'} onClick={() => { clearDraft(); set({ tool: tool === 'attach' ? 'select' : 'attach' }) }}><Icon n="attach" />{tool === 'attach' ? 'Kliknij ścianę innego pomieszczenia…' : 'Dosuń do wybranej ściany'}</button>
        <p className="hint small">Możesz też złapać podłogę i przeciągnąć całe pomieszczenie.</p>
      </Section>
      <Section title="Ściany">
        <table className="walls"><thead><tr><th>Ściana</th><th>Długość</th><th>Grubość</th></tr></thead><tbody>
          {edges.map((e, i) => {
            const sh = g.sharedWith(all, e)
            return (
              <tr key={e.id}>
                <td><button className="link" onClick={() => set({ sel: { kind: 'wall', id: e.id } })}>{wallName(i).slice(7)}</button>{sh.length > 0 && <small title="Ściana wspólna">↔ {[...new Set(sh.map((s) => s.edge.room.name))].join(', ')}</small>}</td>
                <td><Num value={e.len} min={30} max={5000} onChange={(v) => setWallLength(e.id, v)} /></td>
                <td><Num value={sh.length ? Math.min(...sh.map((s) => s.gap)) : e.t} min={3} max={100} onChange={(v) => setThickness(e.id, v)} /></td>
              </tr>
            )
          })}
        </tbody></table>
      </Section>
      <Section title="Podłoga">
        <SurfaceGrid use="floor" value={room.floor.tex} onTexture={onTexture} onPick={(id) => edit('floor' + id, (r) => { if (id) r.floor.tex = id })} />
        <div className="grid2">
          <Num label="Obrót" unit="°" k={1} value={room.floor.rot} min={-360} max={360} step={15} onChange={(v) => edit('frot', (r) => { r.floor.rot = v })} />
          <Num label="Skala" unit="%" value={room.floor.scale} min={10} max={500} step={5} onChange={(v) => edit('fsc', (r) => { r.floor.scale = v })} />
        </div>
      </Section>
      <Section title="Wykończenie ścian">
        <FinishEditor k={room.id} f={room.wallFinish} height={room.height} onTexture={onTexture} onChange={(fn, k) => soft(k, (d) => editRoomFinish(d.rooms.find((r) => r.id === room.id)!, fn))} />
        {room.corners.some((c) => c.wall.finish) && <p className="hint small">Zmiana koloru lub płytek obejmuje też ściany pomalowane osobno. Pojedynczą ścianę zmienisz po jej kliknięciu.</p>}
        {room.corners.some((c) => c.wall.finish) && <button className="btn wide" onClick={() => commit((d) => { for (const c of d.rooms.find((r) => r.id === room.id)!.corners) delete c.wall.finish })}>Ujednolić wszystkie ściany</button>}
      </Section>
      <BandSection room={room} p={p} edit={edit} />
      <SkirtSection room={room} p={p} edit={edit} onTexture={onTexture} />
    </>
  )
}

/** Pasek innego koloru między ścianą a sufitem. */
function BandSection({ room, p, edit }: { room: Room; p: Project; edit: (k: string, fn: (r: Room) => void) => void }) {
  const b = room.band, size = String(b ? Math.round(b.h * 1000) / 10 : 0)
  const width = (h: number) => edit('bandh', (r) => { if (h > 0) r.band = { color: '#ffffff', ...r.band, h }; else delete r.band })
  return (
    <Section title="Pasek pod sufitem" extra={<span className="sum">{b ? cm(b.h) : 'brak'}</span>}>
      <Seg label="Szerokość paska" value={size} onChange={(v) => width(+v / 100)} options={[['0', 'Brak'], ['5', '5'], ['10', '10'], ['15', '15'], ['20', '20'], ['30', '30']]} />
      {b && (
        <>
          <Num label="Szerokość paska" value={b.h} min={1} max={Math.min(150, room.height * 100)} step={1} onChange={width} />
          <h4>Kolor paska</h4>
          <Swatches value={b.color} options={paintList} names={paintNames} onPick={(c) => edit('bandc', (r) => { if (r.band) r.band.color = c })} />
          {p.rooms.length > 1 && <button className="btn wide" onClick={() => { useStore.getState().commit((d) => { for (const r of d.rooms) r.band = { ...b } }); useStore.getState().say('Pasek jest teraz we wszystkich pomieszczeniach.') }}>Zastosuj do wszystkich pomieszczeń</button>}
        </>
      )}
      <p className="hint small">{b ? 'Pasek biegnie po wszystkich ścianach pomieszczenia i zakrywa górę farby lub płytek.' : 'Pasek oddziela kolor ściany od sufitu. Najlepiej widać go w spacerze.'}</p>
    </Section>
  )
}

function SkirtSection({ room, p, edit, onTexture }: { room: Room; p: Project; edit: (k: string, fn: (r: Room) => void) => void; onTexture: (use: (id: string) => void) => void }) {
  const s = skirtOf(room), floor = 'tex:' + room.floor.tex, off = room.corners.filter((c) => !hasSkirt(room, c.wall)).length, any = off < room.corners.length
  const set = (k: string, fn: (s: Skirt) => void) => edit('sk' + k, (r) => { r.skirt ??= { ...skirtOf(r) }; fn(r.skirt) })
  const pick = (c: string) => set('c', (x) => { x.color = c })
  const options = [...new Set([...SWATCHES.skirt, floor, ...(s.color.startsWith('tex:') ? [s.color] : [])])]
  return (
    <Section title="Listwy przypodłogowe">
      <label className="check"><input type="checkbox" checked={any} onChange={(e) => edit('sk' + e.target.checked, (r) => { r.skirting = e.target.checked; for (const c of r.corners) delete c.wall.skirting })} />Listwy w tym pomieszczeniu</label>
      {any && (
        <>
          <label className="num"><span>Kształt</span><select value={s.profile} onChange={(e) => set('p' + e.target.value, (x) => { x.profile = e.target.value as Skirt['profile'] })}>{SKIRT_PROFILES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <div className="grid2">
            <Num label="Wysokość" value={s.h} min={2} max={40} step={0.5} onChange={(v) => set('h', (x) => { x.h = v })} />
            <Num label="Grubość" value={s.t} min={0.4} max={5} step={0.1} onChange={(v) => set('t', (x) => { x.t = v })} />
          </div>
          <h4>Kolor lub materiał</h4>
          <Swatches value={s.color} options={options} names={{ [floor]: 'Jak podłoga' }} onPick={pick} />
          <div className="row2"><button className="btn" onClick={() => pick(floor)}>Jak podłoga</button><button className="btn" onClick={() => onTexture((id) => pick('tex:' + id))}><Icon n="plus" />Własna tekstura</button></div>
          <p className="hint small">{off > 0 ? `Bez listwy: ${off} z ${room.corners.length} ścian. ` : ''}Przy jednej ścianie listwę włączysz lub wyłączysz po kliknięciu tej ściany.</p>
          {p.rooms.length > 1 && <button className="btn wide" onClick={() => { useStore.getState().commit((d) => { for (const r of d.rooms) r.skirt = { ...s } }); useStore.getState().say('Wszystkie pomieszczenia mają taki sam wzór listew. Tam, gdzie listwy są wyłączone, nadal ich nie ma.') }}>Zastosuj do wszystkich pomieszczeń</button>}
        </>
      )}
    </Section>
  )
}

function WallPanel({ e, p, onNewRoom, onTexture, onKitchen, onHall }: { onHall: (wallId: string) => void; onKitchen: (group?: string, wallId?: string) => void; e: g.Edge; p: Project; onNewRoom: (t?: RoomType, wallId?: string) => void; onTexture: (use: (id: string) => void) => void }) {
  const { set, commit, setThickness, setWallHeight, setWallLength, splitWall } = useStore.getState(), wall = e.room.corners[e.i].wall
  const all = g.allEdges(p), sh = g.sharedWith(all, e), area = g.wallArea(p.openings, all, e), top = g.wallTop(all, e)
  const edit = (fn: (f: Finish) => void, k: string) => soft(k, (d) => { for (const r of d.rooms) for (const c of r.corners) if (c.wall.id === wall.id) { c.wall.finish ??= { ...r.wallFinish }; fn(c.wall.finish) } })
  return (
    <>
      <Head kind={e.room.name} title={wallName(e.i)} actions={<button className="ic" title="Zaznacz całe pomieszczenie" aria-label="Zaznacz pomieszczenie" onClick={() => set({ sel: { kind: 'room', id: e.room.id } })}><Icon n="room" /></button>} />
      <Section title="Wymiary" extra={<span className="sum">{m2(area)} do malowania</span>}>
        <div className="grid3"><Num label="Długość" value={e.len} min={30} max={5000} onChange={(v) => setWallLength(e.id, v)} /><Num label="Grubość" value={sh.length ? Math.min(...sh.map((s) => s.gap)) : e.t} min={3} max={100} onChange={(v) => setThickness(e.id, v)} /><Num label="Wysokość" value={top} min={10} max={e.room.height * 100} onChange={(v) => setWallHeight(e.id, v)} /></div>
        {top < e.room.height - 0.001 && <button className="btn wide" onClick={() => setWallHeight(e.id, e.room.height)}>Przywróć pełną wysokość ({cm(e.room.height)})</button>}
        {sh.length > 0 && <p className="hint small">Wspólna z: {[...new Set(sh.map((s) => s.edge.room.name))].join(', ')}. Zmiana grubości przesuwa pomieszczenia po drugiej stronie, więc ich wymiary zostają.</p>}
        <div className="row2"><button className="btn" onClick={() => onNewRoom(undefined, e.id)}><Icon n="plus" />Dobuduj tu pokój</button><button className="btn" onClick={() => splitWall(e.id)}>Podziel ścianę</button></div>
      </Section>
      <Section title="Wstaw w tę ścianę">
        <div className="row2"><button className="btn" onClick={() => set({ placing: { kind: 'opening', type: 'door' }, sel: null })}><Icon n="door" />Drzwi</button><button className="btn" onClick={() => set({ placing: { kind: 'opening', type: 'win-2' }, sel: null })}><Icon n="window" />Okno</button></div>
        <button className="btn wide" onClick={() => onKitchen(undefined, e.id)}><Icon n="kitchen" />Zabudowa kuchenna</button>
        <button className="btn wide" onClick={() => onHall(e.id)}><Icon n="hall" />Zabudowa przedpokoju</button>
      </Section>
      <Section title="Wykończenie tej ściany">
        <FinishEditor k={e.id} f={wall.finish ?? e.room.wallFinish} height={top} onTexture={onTexture} onChange={edit} />
        <label className="check"><input type="checkbox" checked={hasSkirt(e.room, wall)} onChange={(ev) => commit((d) => { for (const r of d.rooms) for (const c of r.corners) if (c.wall.id === wall.id) { if (ev.target.checked === r.skirting) delete c.wall.skirting; else c.wall.skirting = ev.target.checked } })} />Listwa przypodłogowa przy tej ścianie</label>
        {wall.finish && <button className="btn wide" onClick={() => commit((d) => { for (const r of d.rooms) for (const c of r.corners) if (c.wall.id === wall.id) delete c.wall.finish })}>Przywróć wykończenie pomieszczenia</button>}
      </Section>
    </>
  )
}

function OpeningPanel({ o, p }: { o: Opening; p: Project }) {
  const t = openingType(o.type), e = g.findEdge(p, o.wallId)
  const edit = (k: string, fn: (o: Opening) => void) => soft(o.id + k, (d) => fn(d.openings.find((x) => x.id === o.id)!))
  if (!e) return null
  const top = g.wallTop(g.allEdges(p), e, o.offset - o.w / 2, o.offset + o.w / 2)
  return (
    <>
      <Head kind={e.room.name} title={t.name} actions={<Del />} />
      <Section title="Wymiary i położenie">
        <label className="num"><span>Rodzaj</span><select value={o.type} onChange={(ev) => edit('t' + ev.target.value, (x) => { x.type = ev.target.value })}>{OPENING_TYPES.filter((x) => (x.kind === 'window') === (t.kind === 'window')).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        <div className="grid2">
          <Num label="Szerokość" value={o.w} min={30} max={e.len * 100} onChange={(v) => edit('w', (x) => { x.w = v; x.offset = g.clampOffset(x.offset, v, e.len) })} />
          <Num label="Wysokość" value={o.h} min={30} max={(top - o.sill) * 100 - 1} onChange={(v) => edit('h', (x) => { x.h = v })} />
          {t.kind === 'window' && <Num label="Parapet od podłogi" value={o.sill} max={(top - o.h) * 100 - 1} onChange={(v) => edit('s', (x) => { x.sill = v })} />}
          <Num label="Od lewego narożnika" value={o.offset - o.w / 2} max={(e.len - o.w) * 100} onChange={(v) => edit('o', (x) => { x.offset = g.clampOffset(v + x.w / 2, x.w, e.len) })} />
        </div>
        <p className="hint small">Przeciągnij, aby przesunąć wzdłuż ściany lub przenieść do innej.</p>
        {t.kind !== 'pass' && <FacingHint o={o} p={p} />}
      </Section>
      {t.kind === 'window' && o.sill > 0.05 && <LedgeSection o={o} p={p} edit={edit} />}
      {t.kind !== 'pass' && (
        <Section title="Skrzydło">
          {(t.leaves === 1 && !t.fixed) && <Seg label="Zawiasy" value={o.hinge} onChange={(v) => edit('hi' + v, (x) => { x.hinge = v })} options={[['l', 'Zawiasy z lewej'], ['r', 'Z prawej']]} />}
          {t.kind === 'door' && !t.pocket && <Seg label="Kierunek" value={o.swing} onChange={(v) => edit('sw' + v, (x) => { x.swing = v })} options={[['in', 'Do wewnątrz'], ['out', 'Na zewnątrz']]} />}
          {!t.fixed && <label className="range"><span>Otwarcie</span><input type="range" min={0} max={1} step={0.05} value={o.open} onChange={(ev) => edit('op', (x) => { x.open = +ev.target.value })} /></label>}
          <Swatches value={o.color} options={['#f7f7f5', '#d9d6cc', '#8f9698', '#3a3f42', '#232527', '#2f4d44', '#4a6076', '#7a2f2a', 'wood:#a47b52', 'wood:#dcc097', 'wood:#c9a477', 'wood:#7a5338']} onPick={(c) => edit('c', (x) => { x.color = c })} />
        </Section>
      )}
    </>
  )
}

function LedgeSection({ o, p, edit }: { o: Opening; p: Project; edit: (k: string, fn: (o: Opening) => void) => void }) {
  const l = ledgeOf(o), on = hasLedge(o), e = g.findEdge(p, o.wallId)!, wall = g.thicknessAt(g.allEdges(p), e, o.offset)
  const set = (k: string, fn: (l: Ledge) => void) => edit('le' + k, (x) => { x.ledge ??= { ...ledgeOf(x) }; fn(x.ledge) })
  const others = p.openings.filter((x) => x.id !== o.id && openingType(x.type).kind === 'window' && x.sill > 0.05)
  return (
    <Section title="Parapet wewnętrzny">
      <label className="check"><input type="checkbox" checked={on} onChange={(ev) => set('on' + ev.target.checked, (x) => { x.on = ev.target.checked })} />Parapet pod oknem</label>
      {on && (
        <>
          <div className="grid3">
            <Num label="Wysunięcie" value={l.out} max={80} onChange={(v) => set('out', (x) => { x.out = v })} />
            <Num label="Na boki" value={l.side} max={100} onChange={(v) => set('side', (x) => { x.side = v })} />
            <Num label="Grubość" value={l.t} min={1} max={12} step={0.5} onChange={(v) => set('t', (x) => { x.t = v })} />
          </div>
          <p className="hint small">Płyta {cm(o.w + 2 * l.side)} × {cm(wall / 2 + l.out)}. Wysunięcie liczy się od lica ściany. Możesz stawiać na nim rośliny i dodatki.</p>
          <h4>Materiał</h4>
          <Swatches value={l.color} options={SWATCHES.ledge} onPick={(c) => set('c' + c, (x) => { x.color = c })} />
        </>
      )}
      {others.length > 0 && <button className="btn wide" onClick={() => { useStore.getState().commit((d) => { for (const x of d.openings) if (x.id === o.id || others.some((y) => y.id === x.id)) x.ledge = { ...l, on } }); useStore.getState().say('Parapety we wszystkich oknach są takie same.') }}>Zastosuj do wszystkich okien</button>}
    </Section>
  )
}

function ItemPanel({ it, p, onKitchen }: { it: Item; p: Project; onKitchen: (group?: string) => void }) {
  const issues = useIssues((s) => s.list).filter((i) => i.items.includes(it.id))
  const r = resolve(it.ref), room = g.roomAt(p.rooms, it)
  const edit = (k: string, fn: (i: Item) => void) => soft(it.id + k, (d) => fn(d.items.find((x) => x.id === it.id)!))
  const near = g.wallDistances(p, it), deg = ((Math.round((it.rot * 180) / Math.PI) % 360) + 360) % 360
  const size = r.sizes.findIndex(([w, d, h]) => Math.abs(w / 100 - it.w) + Math.abs(d / 100 - it.d) + Math.abs(h / 100 - it.h) < 0.002)
  return (
    <>
      <Head kind={r.ikea ? 'IKEA' : room?.name ?? 'Poza pomieszczeniem'} title={it.name || `${r.name}, ${it.p?.desc ?? r.desc}`} actions={<><button className="ic" title="Obróć o 90° (R)" aria-label="Obróć" onClick={() => edit('r90' + Date.now(), (i) => { i.rot += Math.PI / 2 })}><Icon n="rotate" /></button><Dup /><Del /></>} />
      {issues.map((i) => <p key={i.id} className={i.bad ? 'warn' : 'note'}>{i.text}</p>)}
      {it.group && <GroupSection group={it.group} p={p} onKitchen={onKitchen} />}
      <Section title="Rozmiar">
        {r.sizes.length > 1 && !variantsOf(it.ref) && <select value={size} aria-label="Wariant" onChange={(e) => { const [w, d, h] = r.sizes[+e.target.value]; edit('var' + e.target.value, (i) => { i.w = w / 100; i.d = d / 100; i.h = h / 100 }) }}>{size < 0 && <option value={-1}>Własny wymiar</option>}{r.sizes.map((s, i) => <option key={i} value={i}>{s.join(' × ')} cm</option>)}</select>}
        {r.ikea ? (r.sizes.length === 1 || variantsOf(it.ref)) && <p className="fixed">{[it.w, it.d, it.h].map((v) => Math.round(v * 1000) / 10).join(' × ')} cm</p> : <div className="grid3">{([['w', 'Szerokość'], ['d', 'Głębokość'], ['h', 'Wysokość']] as const).map(([k, l]) => <Num key={k} label={l} value={it[k]} min={1} max={2000} onChange={(v) => edit(k, (i) => { i[k] = v })} />)}</div>}
        {r.url && <a className="ext" href={r.url} target="_blank" rel="noreferrer">{r.ikea ? 'Sprawdź na ikea.pl' : 'Strona produktu'} ↗</a>}
      </Section>
      <VariantSection it={it} />
      <Section title="Położenie">
        <div className="grid2">
          <Num label="Nad podłogą" value={it.y} max={800} onChange={(v) => edit('y', (i) => { i.y = v })} />
          <Num label="Obrót" unit="°" k={1} value={deg} min={-360} max={360} step={5} onChange={(v) => edit('rot', (i) => { i.rot = (v * Math.PI) / 180 })} />
        </div>
        {r.gen === 'inst' && (() => { const at = instPlace(p, it.id); return <dl className="facts">{at.wall && <><dt>{wallName(at.wall.i)}, od lewego rogu</dt><dd>{cm(at.left)}</dd></>}{r.mount === 'wall' && <><dt>Środek nad podłogą</dt><dd>{cm(at.h)}</dd></>}</dl> })()}
        {near.length > 0 && r.gen !== 'inst' && <dl className="facts">{near.map((n, i) => { const a = Math.round((Math.atan2(n.to.x - n.from.x, n.to.z - n.from.z) - it.rot) / (Math.PI / 2)), l = ['Od przodu', 'Z prawej', 'Od tyłu', 'Z lewej'][((a % 4) + 4) % 4]; return [<dt key={i + 'a'}>{l}</dt>, <dd key={i + 'b'}>{cm(n.d)}</dd>] })}</dl>}
      </Section>
      {hingeOf(it) && <Section title={r.gen === 'fridge' || /lodówka/i.test(r.name + r.desc) ? 'Otwieranie lodówki' : 'Otwieranie drzwi'}><Seg label="Strona zawiasów" value={hingeOf(it)!} onChange={(v) => edit('hg' + v, (i) => { i.p = { ...i.p, hinge: v } })} options={[['l', 'Zawiasy z lewej'], ['r', 'Zawiasy z prawej']]} /></Section>}
      {canLight(it.ref) && <Section title="Światło"><label className="check"><input type="checkbox" checked={!!it.on} onChange={(e) => edit('on' + e.target.checked, (i) => { i.on = e.target.checked })} />Włączone</label></Section>}
      {!r.custom?.model && (
        <Section title="Kolory i materiały">
          {Object.entries(r.slots).filter(([k]) => r.gen !== 'shelf' || k === 'body' || it.p?.layout || it.p?.fill).map(([k, [label, def, kind]]) => {
            const v = it.colors?.[k] ?? def, set = kind === 'fabric' || kind === 'leather' || kind === 'shade' ? SWATCHES.fabric : kind === 'metal' ? SWATCHES.metal : k === 'top' ? SWATCHES.top : SWATCHES.hard
            return <div key={k}><h4><i className="dot" style={swatchStyle(v)} />{label}</h4><Swatches value={v} options={set} onPick={(c) => edit('c' + k, (i) => { i.colors = { ...i.colors, [k]: c } })} /></div>
          })}
        </Section>
      )}
      <Section title="Lista zakupów" open={false}>
        <Text label="Własna nazwa" value={it.name ?? ''} onChange={(v) => edit('n', (i) => { i.name = v || undefined })} />
        <Num label="Cena" unit="zł" k={1} value={it.price ?? 0} max={1e6} onChange={(v) => edit('p', (i) => { i.price = v || undefined })} />
        <p className="hint small">„{itemName(it)}” trafi z tą ceną do kosztorysu.</p>
      </Section>
    </>
  )
}
