import { useMemo, useState } from 'react'
import { CATALOG, CATEGORIES, resolve, type Category } from '../catalog/items'
import { OPENING_TYPES } from '../model/openings'
import { useStore } from '../model/store'
import { ROOM_TYPES, type RoomType } from '../model/types'
import { clearDraft } from '../scene/stage'
import { Icon, Seg } from './bits'
import { useThumb } from './thumbs'

type Tab = 'rooms' | 'openings' | 'items'
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l')

export function Catalog({ onNewRoom, onCustom }: { onNewRoom: (t?: RoomType) => void; onCustom: () => void }) {
  const [tab, setTab] = useState<Tab>('items')
  return (
    <aside className="left">
      <div className="tabs" role="tablist">
        {([['rooms', 'Pomieszczenia', 'room'], ['openings', 'Drzwi i okna', 'door'], ['items', 'Meble', 'sofa']] as const).map(([k, l, i]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}><Icon n={i} />{l}</button>)}
      </div>
      {tab === 'rooms' && <RoomsTab onNew={onNewRoom} />}
      {tab === 'openings' && <OpeningsTab />}
      {tab === 'items' && <ItemsTab onCustom={onCustom} />}
    </aside>
  )
}

function RoomsTab({ onNew }: { onNew: (t?: RoomType) => void }) {
  const set = useStore((s) => s.set), tool = useStore((s) => s.tool)
  const start = (t: 'rect' | 'poly') => { clearDraft(); set({ tool: tool === t ? 'select' : t, placing: null, view: '2d' }) }
  return (
    <div className="scroll pad">
      <p className="hint">Podaj wymiary i wybierz ścianę, do której pomieszczenie ma przylegać.</p>
      <div className="types">{(Object.keys(ROOM_TYPES) as RoomType[]).map((t) => <button key={t} onClick={() => onNew(t)}><b>{ROOM_TYPES[t].label}</b><span>{ROOM_TYPES[t].w.toLocaleString('pl')} × {ROOM_TYPES[t].d.toLocaleString('pl')} m</span></button>)}</div>
      <h4>Albo narysuj na planie</h4>
      <div className="row2">
        <button className="btn" aria-pressed={tool === 'rect'} onClick={() => start('rect')}><Icon n="rect" />Prostokąt</button>
        <button className="btn" aria-pressed={tool === 'poly'} onClick={() => start('poly')}><Icon n="poly" />Dowolny kształt</button>
      </div>
      <h4>Jak przenosić</h4>
      <p className="hint">Kliknij podłogę, żeby zaznaczyć pomieszczenie, a potem przeciągnij je w dowolne miejsce. Meble i drzwi jadą razem z nim, a ściany same dosuwają się do sąsiadów. Shift wyłącza przyciąganie.</p>
    </div>
  )
}

function OpeningsTab() {
  const placing = useStore((s) => s.placing), set = useStore((s) => s.set)
  const pick = (id: string) => set({ placing: placing?.kind === 'opening' && placing.type === id ? null : { kind: 'opening', type: id }, tool: 'select', sel: null, ...(useStore.getState().view === 'walk' ? { view: '3d' as const } : {}) })
  return (
    <div className="scroll pad">
      <p className="hint">Wybierz typ i kliknij ścianę. W ścianie wspólnej otwór powstaje po obu stronach.</p>
      {(['door', 'window'] as const).map((k) => (
        <div key={k}>
          <h4>{k === 'door' ? 'Drzwi i przejścia' : 'Okna'}</h4>
          <div className="cards ops">
            {OPENING_TYPES.filter((o) => (o.kind === 'window') === (k === 'window')).map((o) => (
              <button key={o.id} className="card" aria-pressed={placing?.kind === 'opening' && placing.type === o.id} onPointerDown={(e) => { e.currentTarget.releasePointerCapture?.(e.pointerId) }} onClick={() => pick(o.id)}>
                <OpeningIcon o={o} /><b>{o.name}</b><span>{Math.round(o.w * 100)} × {Math.round(o.h * 100)} cm</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function OpeningIcon({ o }: { o: (typeof OPENING_TYPES)[number] }) {
  const s = 26, w = o.w * s, h = o.h * s, x = 40 - w / 2, y = 66 - (o.sill + o.h) * s, lw = w / Math.max(1, o.leaves), fill = o.color.replace('wood:', '')
  return (
    <svg viewBox="0 0 80 70" aria-hidden>
      <path d="M0 66h80" stroke="#9fb0bc" />
      <rect x={x} y={y} width={w} height={h} fill={o.kind === 'pass' ? '#dbe3e8' : fill} stroke="#17212b" strokeDasharray={o.kind === 'pass' ? '3 2' : undefined} />
      {Array.from({ length: o.leaves }, (_, i) => <g key={i}>
        {(o.kind === 'window' || o.glazed) && <rect x={x + i * lw + 3} y={y + 3} width={lw - 6} height={h - (o.glazed ? 14 : 6)} fill="#b9d6e8" stroke="#17212b" strokeWidth=".7" />}
        {i > 0 && <path d={`M${x + i * lw} ${y}v${h}`} stroke="#17212b" />}
        {o.kind === 'door' && <circle cx={x + (i === 0 && o.leaves === 2 ? lw - 3 : o.leaves === 2 ? lw + 3 : w - 4)} cy={y + h * 0.52} r="1.2" fill="#17212b" />}
      </g>)}
      {o.slide && <path d={`M${x - 10} ${y - 3}h${w + 20}`} stroke="#17212b" strokeWidth="2" />}
    </svg>
  )
}

type Brand = 'all' | 'ikea' | 'std' | 'own'
function ItemsTab({ onCustom }: { onCustom: () => void }) {
  const [cat, setCat] = useState<Category>('living'), [brand, setBrand] = useState<Brand>('all'), [q, setQ] = useState('')
  const own = useStore((s) => s.library.items), remove = useStore((s) => s.removeFromLibrary)
  const list = useMemo(() => {
    const words = plain(q).split(/\s+/).filter(Boolean)
    return CATALOG.filter((c) => (words.length ? words.every((w) => plain(`${c.name} ${c.desc} ${CATEGORIES[c.cat]} ${c.ikea ? 'ikea' : ''}`).includes(w)) : c.cat === cat) && (brand === 'all' || !!c.ikea === (brand === 'ikea')))
  }, [q, cat, brand])
  const mine = brand === 'own' || (q && brand === 'all') ? own.filter((o) => plain(o.name).includes(plain(q))) : []
  return (
    <>
      <div className="pad filters">
        <input className="search" type="search" placeholder="Szukaj: sofa, KALLAX, bateria…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Szukaj mebli" />
        <Seg label="Źródło" value={brand} onChange={setBrand} options={[['all', 'Wszystkie'], ['ikea', 'IKEA'], ['std', 'Na wymiar'], ['own', 'Moje']]} />
        {brand !== 'own' && !q && <select value={cat} onChange={(e) => setCat(e.target.value as Category)} aria-label="Kategoria">{Object.entries(CATEGORIES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>}
      </div>
      <div className="scroll pad">
        {brand === 'own' && <button className="btn primary wide" onClick={onCustom}><Icon n="plus" />Dodaj własny mebel</button>}
        {brand === 'own' && !own.length && <p className="hint">Wczytaj model 3D (GLB, OBJ, STL) albo zbuduj mebel na wymiar z gotowej bryły. Trafi tutaj i będzie dostępny we wszystkich projektach.</p>}
        <div className="cards">
          {mine.map((o) => <Card key={o.id} id={o.id} onRemove={() => { if (confirm(`Usunąć „${o.name}” z biblioteki? W projektach zostanie w jego miejscu szara bryła.`)) remove(o.id) }} />)}
          {brand !== 'own' && list.map((c) => <Card key={c.id} id={c.id} />)}
        </div>
        {brand !== 'own' && !list.length && !mine.length && <p className="hint">Nic nie pasuje do „{q}”. Możesz dodać taki mebel samodzielnie w zakładce Moje.</p>}
        {brand === 'ikea' && <p className="hint small">Modele to uproszczone bryły w wymiarach katalogowych, a nie oryginalne modele IKEA. Przed zakupem porównaj wymiar na stronie produktu – link jest w panelu mebla.</p>}
      </div>
    </>
  )
}

function Card({ id, onRemove }: { id: string; onRemove?: () => void }) {
  const r = resolve(id), url = useThumb(id), start = useStore((s) => s.startItem), placing = useStore((s) => s.placing), set = useStore((s) => s.set)
  const on = placing?.kind === 'item' && placing.item.ref === id, [w, d, h] = r.sizes[0]
  return (
    <div className="cardwrap">
      {/* mebel „łapie się” już przy naciśnięciu, więc działa i kliknięcie, i przeciągnięcie na scenę */}
      <button className="card" aria-pressed={on} onPointerDown={(e) => { if (e.button) return; if (e.currentTarget.hasPointerCapture?.(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); on ? set({ placing: null }) : start(id) }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); start(id) } }}>
        <div className="pic">{url && <img src={url} alt="" draggable={false} />}</div>
        <b>{r.name}</b><span>{r.desc}</span>
        <em>{Math.round(w)} × {Math.round(d)} × {Math.round(h)}{r.sizes.length > 1 && ` +${r.sizes.length - 1}`}</em>
      </button>
      {onRemove && <button className="x mini" aria-label={`Usuń ${r.name} z biblioteki`} onClick={onRemove}>×</button>}
    </div>
  )
}
