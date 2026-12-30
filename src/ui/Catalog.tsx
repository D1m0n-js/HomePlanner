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

export function Catalog({ onNewRoom, onCustom, onKitchen, onHall }: { onNewRoom: (t?: RoomType) => void; onCustom: () => void; onKitchen: () => void; onHall: () => void }) {
  const [tab, setTab] = useState<Tab>('items')
  return (
    <aside className="left">
      <div className="tabs" role="tablist">
        {([['rooms', 'Pomieszczenia', 'room'], ['openings', 'Drzwi i okna', 'door'], ['items', 'Meble', 'sofa']] as const).map(([k, l, i]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}><Icon n={i} />{l}</button>)}
      </div>
      {tab === 'rooms' && <RoomsTab onNew={onNewRoom} />}
      {tab === 'openings' && <OpeningsTab />}
      {tab === 'items' && <ItemsTab onCustom={onCustom} onKitchen={onKitchen} onHall={onHall} />}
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
  const s = Math.min(26, 74 / o.w), h = o.h * s, W = o.w * s, x = 40 - W / 2, y = 66 - (o.sill + o.h) * s, fill = o.color.replace('wood:', ''), sd = (o.side ?? 0) * s, w = W - sd, lw = w / Math.max(1, o.leaves)
  const tr = (o.transom ?? 0) * s, glass = o.kind === 'window' || o.glazed || o.full || !!o.grid, pad = o.fixed || o.full ? 2 : 3, low = o.kind === 'window' ? pad : o.half ? h * 0.5 : o.grid ? 9 : o.full ? pad : 11
  const pane = (px: number, py: number, pw: number, ph: number, k: string) => <g key={k}><rect x={px} y={py} width={pw} height={ph} fill="#b9d6e8" stroke="#17212b" strokeWidth=".7" />{o.grid && <path d={[...Array(o.grid[0] - 1).keys()].map((i) => `M${px + ((i + 1) * pw) / o.grid![0]} ${py}v${ph}`).join('') + [...Array(o.grid[1] - 1).keys()].map((i) => `M${px} ${py + ((i + 1) * ph) / o.grid![1]}h${pw}`).join('')} stroke={fill} strokeWidth="1" />}</g>
  return (
    <svg viewBox="0 0 80 70" aria-hidden>
      <path d="M0 66h80" stroke="#9fb0bc" />
      <rect x={x} y={y} width={W} height={h} fill={o.kind === 'pass' ? '#dbe3e8' : o.full ? '#e4eef4' : fill} stroke="#17212b" strokeDasharray={o.kind === 'pass' ? '3 2' : undefined} />
      {tr > 0 && pane(x + 3, y + 3, W - 6, tr - 4, 't')}
      {sd > 0 && pane(x + w + 1, y + 3, sd - 4, h - 6, 's')}
      {Array.from({ length: o.leaves }, (_, i) => <g key={i}>
        {glass && pane(x + i * lw + pad, y + tr + pad, lw - 2 * pad, h - tr - low - pad, 'l')}
        {i > 0 && <path d={`M${x + i * lw} ${y + tr}v${h - tr}`} stroke="#17212b" />}
        {o.fold && <path d={`M${x + lw / 2} ${y}v${h}`} stroke="#17212b" strokeWidth=".7" />}
        {o.barn && <path d={`M${x + 2} ${y + 6}h${lw - 4}M${x + 2} ${y + h / 2}h${lw - 4}M${x + 2} ${y + h - 5}h${lw - 4}M${x + 2} ${y + h / 2}L${x + lw - 2} ${y + 6}M${x + 2} ${y + h - 5}L${x + lw - 2} ${y + h / 2}`} stroke="#17212b" strokeWidth=".8" />}
        {o.vents && [0, 1, 2].map((k) => <circle key={k} cx={x + lw / 2 + (k - 1) * 4} cy={y + h - 5} r="1.1" fill="#17212b" />)}
        {o.kind === 'door' && <circle cx={x + (i === 0 && o.leaves === 2 ? lw - 3 : o.leaves === 2 ? lw + 3 : w - 4)} cy={y + h * 0.52} r="1.2" fill="#17212b" />}
      </g>)}
      {o.slide && o.kind === 'door' && <path d={o.pocket ? `M${x - 12} ${y}v${h}h12v${-h}z` : `M${x - 10} ${y - 3}h${W + 20}`} stroke="#17212b" strokeWidth={o.pocket ? 0.8 : 2} fill="none" strokeDasharray={o.pocket ? '2 2' : undefined} />}
      {o.slide && o.kind === 'window' && <path d={`M${x + w * 0.35} ${y + h / 2}h${w * 0.3}m-4 -3l4 3l-4 3`} stroke="#17212b" fill="none" />}
    </svg>
  )
}

/** Podgrupy najliczniejszych kategorii, według generatora bryły. */
const SUBS: Partial<Record<Category, [string, string[]][]>> = {
  inst: [['Gniazda i łączniki', ['inst:e']], ['Woda i kanalizacja', ['inst:w']], ['Internet i alarm', ['inst:t']], ['Ogrzewanie i wentylacja', ['inst:h']]],
  bath: [['Baterie', ['faucet']], ['Prysznice', ['shower', 'showerset', 'drain', 'screen']], ['Wanny', ['bathtub']], ['Umywalki', ['washbasin', 'vanity', 'worktop']], ['Toalety', ['wc', 'bidet', 'flush', 'urinal']], ['Szafki i lustra', ['cabinet', 'mirror', 'vanity']], ['Dodatki', ['bathacc', 'towelrad']], ['Pralki', ['washer']]],
}

const INST: Record<string, string> = { '#e09a00': 'inst:e', '#1f7fc4': 'inst:w', '#7a5a3c': 'inst:w', '#6b56c9': 'inst:t', '#5f7a77': 'inst:h', '#d24a35': 'inst:h' }

type Brand = 'all' | 'ikea' | 'std' | 'own'
function ItemsTab({ onCustom, onKitchen, onHall }: { onCustom: () => void; onKitchen: () => void; onHall: () => void }) {
  const [cat, setCat] = useState<Category>('living'), [brand, setBrand] = useState<Brand>('all'), [q, setQ] = useState(''), [sub, setSub] = useState('')
  const own = useStore((s) => s.library.items), remove = useStore((s) => s.removeFromLibrary)
  const subs = SUBS[cat]
  const list = useMemo(() => {
    const words = plain(q).split(/\s+/).filter(Boolean)
    return CATALOG.filter((c) => (words.length ? words.every((w) => plain(`${c.name} ${c.desc} ${CATEGORIES[c.cat]} ${c.ikea ? 'ikea' : ''}`).includes(w))  : c.cat === cat && (!subs || !sub || !!subs.find(([l]) => l === sub)?.[1].includes(c.gen === 'inst' ? INST[c.p?.col] ?? '' : c.gen))) && (brand === 'all' || !!c.ikea === (brand === 'ikea')))
  }, [q, cat, brand, sub])
  const mine = brand === 'own' || (q && brand === 'all') ? own.filter((o) => plain(o.name).includes(plain(q))) : []
  return (
    <>
      <div className="pad filters">
        <input className="search" type="search" placeholder="Szukaj: sofa, KALLAX, bateria…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Szukaj mebli" />
        <Seg label="Źródło" value={brand} onChange={setBrand} options={[['all', 'Wszystkie'], ['ikea', 'IKEA'], ['std', 'Na wymiar'], ['own', 'Moje']]} />
        {brand !== 'own' && !q && <select value={cat} onChange={(e) => { setCat(e.target.value as Category); setSub('') }} aria-label="Kategoria">{Object.entries(CATEGORIES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>}
        {brand !== 'own' && !q && subs && <div className="chips" role="group" aria-label="Podgrupa">{['', ...subs.map(([l]) => l)].map((l) => <button key={l} aria-pressed={sub === l} onClick={() => setSub(l)}>{l || 'Wszystko'}</button>)}</div>}
      </div>
      <div className="scroll pad">
        {brand !== 'own' && !q && cat === 'kitchen' && <button className="btn primary wide top0" onClick={onKitchen}><Icon n="kitchen" />Kreator kuchni</button>}
        {brand !== 'own' && !q && cat === 'storage' && <button className="btn primary wide top0" onClick={onHall}><Icon n="hall" />Kreator przedpokoju</button>}
        {brand !== 'own' && !q && cat === 'inst' && <p className="hint small top0">Punkty mają znaki na rzucie 2D i osobną stronę w dokumentacji PDF. Wysokość i odległość od narożnika zmienisz po zaznaczeniu.</p>}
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
