import { useEffect, useMemo, useRef, useState } from 'react'
import { CATALOG, CATEGORIES, itemName, resolve, type Mount } from '../catalog/items'
import * as g from '../model/geometry'
import { deleteProject, download, fileName, listProjects, loadProject, readAsDataURL, saveProject, type ProjectMeta } from '../model/storage'
import { emptyProject, useStore } from '../model/store'
import { ROOM_TYPES, uid, type CustomItem, type RoomType } from '../model/types'
import { parseModel, sizeOf } from '../scene/models'
import { cm, m2 } from '../scene/stage'
import { Dialog, Num, Seg, Text } from './bits'

/** Rzut do wskazywania ściany, z podglądem nowego pomieszczenia. */
function MiniPlan({ wallId, onPick, preview }: { wallId?: string; onPick: (id: string) => void; preview?: { x: number; z: number }[] }) {
  const p = useStore((s) => s.project), [hot, setHot] = useState<string>()
  const pts = [...p.rooms.flatMap((r) => r.corners), ...(preview ?? [])], b = g.bounds(pts), m = 0.7
  const u = Math.max(b.x1 - b.x0, b.z1 - b.z0) / 100
  return (
    <svg className="mini" viewBox={`${b.x0 - m} ${b.z0 - m} ${b.x1 - b.x0 + 2 * m} ${b.z1 - b.z0 + 2 * m}`} role="group" aria-label="Wybierz ścianę">
      {p.rooms.map((r) => { const c = g.centroid(r.corners); return <g key={r.id}><polygon points={r.corners.map((q) => `${q.x},${q.z}`).join(' ')} fill="#fff" /><text x={c.x} y={c.z} fontSize={u * 3.4} textAnchor="middle">{r.name}</text></g> })}
      {preview && <polygon points={preview.map((q) => `${q.x},${q.z}`).join(' ')} className="new" strokeWidth={u * 0.7} strokeDasharray={`${u * 2} ${u * 1.4}`} />}
      {g.allEdges(p).map((e) => {
        const a = g.add(e.a, e.n, e.t / 2), c = g.add(e.b, e.n, e.t / 2), on = e.id === wallId
        return (
          <g key={e.id} role="button" tabIndex={0} aria-pressed={on} aria-label={`${e.room.name}, ściana ${String.fromCharCode(65 + e.i)}, ${cm(e.len)}`} onClick={() => onPick(e.id)} onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onPick(e.id) } }} onPointerEnter={() => setHot(e.id)} onPointerLeave={() => setHot(undefined)}>
            <line x1={a.x} y1={a.z} x2={c.x} y2={c.z} strokeWidth={Math.max(e.t, u * 1.2)} className={on ? 'on' : hot === e.id ? 'hot' : 'w'} />
            <line x1={a.x - e.n.x * 0.1} y1={a.z - e.n.z * 0.1} x2={c.x - e.n.x * 0.1} y2={c.z - e.n.z * 0.1} stroke="transparent" strokeWidth={Math.max(0.35, u * 5)} />
          </g>
        )
      })}
    </svg>
  )
}

export function RoomDialog({ type: t0 = 'other', wallId: w0, onClose, onAdded }: { type?: RoomType; wallId?: string; onClose: () => void; onAdded: () => void }) {
  const p = useStore((s) => s.project), addRoom = useStore((s) => s.addRoom)
  const [type, setType] = useState<RoomType>(t0), [name, setName] = useState(ROOM_TYPES[t0].label), [w, setW] = useState(ROOM_TYPES[t0].w), [d, setD] = useState(ROOM_TYPES[t0].d), [height, setH] = useState(p.rooms[0]?.height ?? 2.6)
  const [th, setTh] = useState<[number, number, number, number]>([0.12, 0.12, 0.12, 0.12]), [wall, setWall] = useState<string | undefined>(w0)
  const [align, setAlign] = useState<g.Align | 'custom'>('start'), [off, setOff] = useState(0)
  const target = wall ? g.findEdge(p, wall) : undefined
  const [gap, setGap] = useState(target?.t ?? 0.12)
  const pickWall = (id: string) => { if (id === wall) return setWall(undefined); setWall(id); setGap(g.findEdge(p, id)!.t) }
  const change = (k: RoomType) => { setType(k); if (name === ROOM_TYPES[type].label) setName(ROOM_TYPES[k].label); setW(ROOM_TYPES[k].w); setD(ROOM_TYPES[k].d) }
  const al = align === 'custom' ? off : align
  const preview = useMemo(() => (target ? g.attachCorners(g.rectCorners(0, 0, w, d, th), 2, target, gap, al).corners : undefined), [target, w, d, gap, al, th])
  const clash = preview ? p.rooms.filter((r) => g.intersectionArea(r.corners, preview) > 0.02) : []
  // numeracja odpowiada narożnikom prostokąta: 0 naprzeciw, 1 i 3 boki, 2 przylega
  const names = target ? ['Naprzeciwko', 'Bok 1', '', 'Bok 2'] : ['Górna', 'Prawa', 'Dolna', 'Lewa']
  return (
    <Dialog title="Nowe pomieszczenie" onClose={onClose} wide>
      <form className="cols" onSubmit={(e) => { e.preventDefault(); addRoom({ name: name || ROOM_TYPES[type].label, type, w, d, height, thickness: th, target: target ? { wallId: target.id, align: al, gap } : undefined }); onAdded(); onClose() }}>
        <div>
          <label className="num"><span>Typ</span><select value={type} onChange={(e) => change(e.target.value as RoomType)}>{Object.entries(ROOM_TYPES).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}</select></label>
          <Text label="Nazwa" value={name} onChange={setName} />
          <div className="grid3"><Num label={target ? 'Wzdłuż ściany' : 'Szerokość'} value={w} min={50} max={5000} onChange={setW} /><Num label={target ? 'W głąb' : 'Długość'} value={d} min={50} max={5000} onChange={setD} /><Num label="Wysokość" value={height} min={180} max={800} onChange={setH} /></div>
          <h4>Grubość ścian</h4>
          <div className="grid2">
            {target && <Num label="Wspólna" value={gap} min={3} max={100} onChange={setGap} />}
            {names.map((n, i) => n && <Num key={i} label={n} value={th[i]} min={3} max={100} onChange={(v) => setTh(th.map((x, k) => (k === i ? v : x)) as typeof th)} />)}
          </div>
        </div>
        <div>
          <h4>{p.rooms.length ? 'Przylega do ściany' : 'Pierwsze pomieszczenie'}</h4>
          {p.rooms.length > 0 ? <MiniPlan wallId={wall} onPick={pickWall} preview={preview} /> : <p className="hint">Kolejne pomieszczenia dobudujesz do ścian tego pierwszego.</p>}
          {p.rooms.length > 0 && !target && <p className="hint">Kliknij ścianę na planie. Bez wyboru pomieszczenie stanie osobno, obok reszty.</p>}
          {target && (
            <>
              <Seg label="Wyrównanie" value={align} onChange={setAlign} options={[['start', 'Do początku'], ['center', 'Środek'], ['end', 'Do końca'], ['custom', 'Odstęp']]} />
              {align === 'custom' && <Num label="Przesunięcie od początku ściany" value={off} min={-5000} max={5000} onChange={setOff} />}
            </>
          )}
          {clash.length > 0 && <p className="warn">Przy tych wymiarach nachodzi na: {clash.map((c) => c.name).join(', ')}</p>}
        </div>
        <footer><button type="button" className="btn" onClick={onClose}>Anuluj</button><button className="btn primary">Dodaj pomieszczenie</button></footer>
      </form>
    </Dialog>
  )
}

export function CustomDialog({ onClose }: { onClose: () => void }) {
  const add = useStore((s) => s.addCustomItem), start = useStore((s) => s.startItem)
  const [mode, setMode] = useState<'model' | 'build'>('model'), [c, setC] = useState<CustomItem>({ id: 'own-' + uid(), name: '', w: 0.8, d: 0.4, h: 0.8, mount: 'floor' })
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), ratio = useRef<[number, number, number] | null>(null), [keep, setKeep] = useState(true)
  const up = (x: Partial<CustomItem>) => setC((o) => ({ ...o, ...x }))
  const file = async (f?: File) => {
    if (!f) return
    setErr('')
    const ext = f.name.split('.').pop()!.toLowerCase(), format = ext === 'glb' || ext === 'gltf' ? 'glb' : ext === 'obj' || ext === 'stl' ? ext : null
    if (!format) return setErr('Obsługiwane formaty to GLB, GLTF (jeden plik), OBJ i STL.')
    setBusy(true)
    try {
      const { s } = sizeOf(await parseModel(format, await f.arrayBuffer()))
      if (!(s.x > 0 && s.y > 0)) throw new Error('empty')
      // pliki bywają w mm lub cm – zgadujemy jednostkę po największym wymiarze
      const big = Math.max(s.x, s.y, s.z), k = big > 100 ? 0.001 : big > 8 ? 0.01 : 1
      ratio.current = [s.x * k, s.z * k, s.y * k]
      up({ name: c.name || f.name.replace(/\.\w+$/, ''), w: s.x * k, d: Math.max(0.005, s.z * k), h: s.y * k, model: { format, data: await readAsDataURL(f) } })
    } catch { setErr('Nie udało się odczytać modelu. Jeśli to plik .gltf z osobnymi teksturami, zapisz go jako jeden plik GLB.') }
    setBusy(false)
  }
  const dim = (k: 'w' | 'd' | 'h', v: number) => { const s = mode === 'model' && keep ? v / c[k] : 1; up(s === 1 ? { [k]: v } : { w: c.w * s, d: c.d * s, h: c.h * s }) }
  const base = (id: string) => { const r = resolve(id), [w, d, h] = r.sizes[0]; up({ base: id, w: w / 100, d: d / 100, h: h / 100, mount: r.mount, name: c.name || `${r.name} ${r.desc}` }) }
  const ok = mode === 'model' ? !!c.model : !!c.base
  return (
    <Dialog title="Własny mebel" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (!ok) return setErr(mode === 'model' ? 'Najpierw wybierz plik modelu.' : 'Wybierz bryłę bazową.'); const { model, base: b, ...rest } = c; add({ ...rest, name: c.name || 'Mój mebel', ...(mode === 'model' ? { model } : { base: b }) }); onClose(); start(c.id) }}>
        <Seg label="Sposób" value={mode} onChange={(m) => { setErr(''); setMode(m) }} options={[['model', 'Wczytaj model 3D'], ['build', 'Zbuduj z bryły']]} />
        {mode === 'model' ? (
          <label className="drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void file(e.dataTransfer.files[0]) }}>
            <input type="file" accept=".glb,.gltf,.obj,.stl" onChange={(e) => void file(e.target.files?.[0])} />
            <b>{busy ? 'Wczytuję…' : c.model ? 'Model wczytany – kliknij, aby zmienić' : 'Wybierz lub upuść plik GLB, OBJ albo STL'}</b><span>Modele GLB znajdziesz u wielu producentów mebli i w bibliotekach 3D.</span>
          </label>
        ) : (
          <label className="num"><span>Bryła bazowa</span><select value={c.base ?? ''} onChange={(e) => base(e.target.value)}><option value="" disabled>Wybierz…</option>{Object.entries(CATEGORIES).map(([k, l]) => <optgroup key={k} label={l}>{CATALOG.filter((x) => !x.ikea && x.cat === k).map((x) => <option key={x.id} value={x.id}>{x.name} – {x.desc}</option>)}</optgroup>)}</select></label>
        )}
        <Text label="Nazwa" value={c.name} onChange={(name) => up({ name })} />
        <div className="grid3"><Num label="Szerokość" value={c.w} min={0.5} max={3000} onChange={(v) => dim('w', v)} /><Num label="Głębokość" value={c.d} min={0.5} max={3000} onChange={(v) => dim('d', v)} /><Num label="Wysokość" value={c.h} min={0.5} max={3000} onChange={(v) => dim('h', v)} /></div>
        {mode === 'model' && <label className="check"><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />Zachowaj proporcje modelu</label>}
        <label className="num"><span>Montaż</span><select value={c.mount} onChange={(e) => up({ mount: e.target.value as Mount })}><option value="floor">Stoi na podłodze</option><option value="wall">Wisi na ścianie</option><option value="surface">Stoi na meblu lub blacie</option><option value="ceiling">Wisi pod sufitem</option></select></label>
        <Text label="Link do produktu (opcjonalnie)" value={c.url ?? ''} onChange={(url) => up({ url: /^https?:\/\//.test(url) ? url : url ? 'https://' + url.replace(/^https?:?\/*/, '') : undefined })} />
        {err && <p className="warn">{err}</p>}
        <footer><button type="button" className="btn" onClick={onClose}>Anuluj</button><button className="btn primary" disabled={busy}>Dodaj i wstaw</button></footer>
      </form>
    </Dialog>
  )
}

export function TextureDialog({ onClose, onAdded }: { onClose: () => void; onAdded: (id: string) => void }) {
  const add = useStore((s) => s.addTexture), [img, setImg] = useState<{ data: string; r: number }>(), [name, setName] = useState(''), [w, setW] = useState(0.6), [h, setH] = useState(0.6), [err, setErr] = useState('')
  const file = async (f?: File) => {
    if (!f) return
    setErr('')
    try {
      const bmp = await createImageBitmap(f), k = Math.min(1, 1536 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas')
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
      c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
      setImg({ data: c.toDataURL('image/jpeg', 0.88), r: c.height / c.width }); setH(w * (c.height / c.width)); setName((n) => n || f.name.replace(/\.\w+$/, ''))
    } catch { setErr('Nie udało się odczytać obrazu. Użyj pliku JPG, PNG lub WebP.') }
  }
  return (
    <Dialog title="Własna tekstura" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (!img) return setErr('Najpierw wybierz zdjęcie.'); const id = 'tex-' + uid(); add({ id, name: name || 'Moja tekstura', data: img.data, w, h }); onAdded(id); useStore.getState().say('Tekstura dodana i zastosowana. Znajdziesz ją w grupie „Moje tekstury”.'); onClose() }}>
        <label className="drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void file(e.dataTransfer.files[0]) }}><input type="file" accept="image/*" onChange={(e) => void file(e.target.files?.[0])} />{img ? <img src={img.data} alt="Podgląd tekstury" /> : <><b>Wybierz lub upuść zdjęcie JPG, PNG albo WebP</b><span>Najlepiej kadr na wprost, bez cieni, który da się powtarzać.</span></>}</label>
        <Text label="Nazwa" value={name} onChange={setName} />
        <h4>Ile w rzeczywistości mierzy to, co widać na zdjęciu?</h4>
        <div className="grid2"><Num label="Szerokość" value={w} min={1} max={2000} onChange={(v) => { setW(v); if (img) setH(v * img.r) }} /><Num label="Wysokość" value={h} min={1} max={2000} onChange={setH} /></div>
        {err && <p className="warn">{err}</p>}
        <footer><button type="button" className="btn" onClick={onClose}>Anuluj</button><button className="btn primary">Dodaj teksturę</button></footer>
      </form>
    </Dialog>
  )
}

export function ProjectsDialog({ onClose, demo }: { onClose: () => void; demo: () => ReturnType<typeof emptyProject> }) {
  const [list, setList] = useState<ProjectMeta[]>([]), { open, say } = useStore.getState(), cur = useStore((s) => s.project)
  const load = () => listProjects().then(setList).catch(() => setList([]))
  useEffect(() => { void saveProject(useStore.getState().project).catch(() => {}).then(load) }, [])
  const go = (p: ReturnType<typeof emptyProject>) => { open(p); void saveProject(p).catch(() => {}); onClose() }
  return (
    <Dialog title="Projekty" onClose={onClose}>
      <div className="row2"><button className="btn primary" onClick={() => go(emptyProject())}>Nowy pusty projekt</button><button className="btn" onClick={() => go(demo())}>Nowy z przykładu</button></div>
      <ul className="plist">{list.map((m) => (
        <li key={m.id}><button className="open" aria-current={m.id === cur.id} onClick={async () => { const p = await loadProject(m.id); p ? go(p) : say('Nie znaleziono danych tego projektu.', true) }}><b>{m.name}</b><span>{m.id === cur.id ? 'otwarty teraz' : new Date(m.updatedAt).toLocaleString('pl-PL', { dateStyle: 'medium', timeStyle: 'short' })}</span></button>
          {m.id !== cur.id && <button className="x" aria-label={`Usuń projekt ${m.name}`} onClick={async () => { if (confirm(`Trwale usunąć projekt „${m.name}”?`)) { await deleteProject(m.id); void load() } }}>×</button>}</li>
      ))}</ul>
      <p className="hint small">Projekty zapisują się automatycznie w tej przeglądarce. Żeby przenieść je na inny komputer, użyj eksportu.</p>
    </Dialog>
  )
}

export function ShoppingDialog({ onClose }: { onClose: () => void }) {
  const p = useStore((s) => s.project), [only, setOnly] = useState<'all' | 'ikea'>('all')
  const rows = useMemo(() => {
    const m = new Map<string, { name: string; ikea: boolean; size: string; room: string; n: number; price: number; url?: string }>()
    for (const it of p.items) {
      const r = resolve(it.ref); if (r.gen === 'block' && !r.custom) continue
      const size = [it.w, it.d, it.h].map((v) => Math.round(v * 1000) / 10).join(' × '), room = g.roomAt(p.rooms, it)?.name ?? '—', key = [itemName(it), size, room, it.price].join('|')
      const e = m.get(key) ?? { name: itemName(it), ikea: r.ikea, size, room, n: 0, price: it.price ?? 0, url: r.url }
      e.n++; m.set(key, e)
    }
    return [...m.values()].filter((r) => only === 'all' || r.ikea).sort((a, b) => a.room.localeCompare(b.room, 'pl') || a.name.localeCompare(b.name, 'pl'))
  }, [p, only])
  const sum = rows.reduce((s, r) => s + r.n * r.price, 0), zl = (v: number) => v.toLocaleString('pl-PL', { style: 'currency', currency: 'PLN' })
  const csv = () => {
    const q = (v: unknown) => { const s = String(v); return `"${(/^[=+\-@]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"` }
    download(fileName(p.name) + ' – lista zakupów.csv', '\ufeff' + [['Pomieszczenie', 'Produkt', 'Marka', 'Wymiary (cm)', 'Sztuk', 'Cena', 'Link'], ...rows.map((r) => [r.room, r.name, r.ikea ? 'IKEA' : '', r.size, r.n, r.price || '', r.url ?? ''])].map((r) => r.map(q).join(';')).join('\r\n'), 'text/csv')
  }
  return (
    <Dialog title="Lista zakupów" onClose={onClose} wide>
      <div className="bar"><Seg label="Zakres" value={only} onChange={setOnly} options={[['all', 'Wszystko'], ['ikea', 'Tylko IKEA']]} /><button className="btn" onClick={csv}>Pobierz CSV</button></div>
      <div className="tablewrap"><table className="shop"><thead><tr><th>Pomieszczenie</th><th>Produkt</th><th>Wymiary (cm)</th><th>Szt.</th><th>Cena</th></tr></thead><tbody>{rows.map((r, i) => <tr key={i}><td>{r.room}</td><td>{r.url ? <a href={r.url} target="_blank" rel="noreferrer">{r.name}</a> : r.name}</td><td>{r.size}</td><td>{r.n}</td><td>{r.price ? zl(r.price * r.n) : '—'}</td></tr>)}</tbody></table></div>
      <p className="hint small">{sum ? `Razem ${zl(sum)}. ` : ''}Ceny wpisujesz przy meblu, w sekcji „Lista zakupów”. Podłogi: {p.rooms.map((r) => `${r.name} ${m2(g.area(r.corners))}`).join(', ')}.</p>
    </Dialog>
  )
}
