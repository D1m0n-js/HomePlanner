import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { resolve } from '../catalog/items'
import { surfaceById } from '../catalog/textures'
import { findIssues } from '../model/checks'
import { costOf, materials, shopping, totals, zl } from '../model/cost'
import * as g from '../model/geometry'
import { openingType } from '../model/openings'
import { encodeProject, type Link } from '../model/share'
import { download, fileName } from '../model/storage'
import { useStore } from '../model/store'
import type { Project } from '../model/types'
import { renderImage } from '../scene/render'
import { cm, m2, screenshot } from '../scene/stage'
import { Dialog, Icon, Num, Seg, soft } from './bits'
import { instPlace } from './Extras'
import { PlanSvg } from './PlanSvg'

const qty = (v: number, unit: string) => `${v.toLocaleString('pl-PL', { maximumFractionDigits: unit === 'szt.' ? 0 : 1, minimumFractionDigits: unit === 'szt.' ? 0 : 1 })} ${unit}`
const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms))

/* ---------- kosztorys i zakupy ---------- */

export function CostDialog({ onClose }: { onClose: () => void }) {
  const p = useStore((s) => s.project), lib = useStore((s) => s.library), [tab, setTab] = useState<'items' | 'mat'>('items'), [ikea, setIkea] = useState(false)
  const all = useMemo(() => shopping(p), [p]), rows = all.filter((r) => !ikea || r.ikea), mat = useMemo(() => materials(p, lib), [p, lib]), c = costOf(p), sum = totals(p, lib)
  const cost = (k: string, fn: (c: ReturnType<typeof costOf>) => void) => soft('cost' + k, (d) => { d.cost ??= { ...costOf(d), prices: { ...costOf(d).prices } }; fn(d.cost) })
  const missing = tab === 'mat' ? mat.filter((r) => !r.price).length : all.filter((r) => !r.price).length
  const csv = () => {
    const q = (v: unknown) => { const s = typeof v === 'number' ? String(Math.round(v * 100) / 100).replace('.', ',') : String(v); return `"${(/^[=+\-@]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"` }
    const t = [
      ['Grupa', 'Pozycja', 'Pomieszczenie', 'Wymiary (cm)', 'Ilość', 'Jednostka', 'Cena jedn.', 'Razem', 'Link'],
      ...all.map((r) => ['Meble i wyposażenie', r.name, r.room, r.size, r.n, 'szt.', r.price || '', r.price ? r.price * r.n : '', r.url ?? '']),
      ...mat.map((r) => [r.group, r.name, r.note, '', r.qty, r.unit, r.price || '', r.price ? r.price * r.qty : '', '']),
    ]
    download(fileName(p.name) + ' – kosztorys.csv', '\ufeff' + t.map((r) => r.map(q).join(';')).join('\r\n'), 'text/csv')
  }
  return (
    <Dialog title="Kosztorys i zakupy" onClose={onClose} wide>
      <div className="totals"><div><span>Meble i wyposażenie</span><b>{zl(sum.items)}</b></div><div><span>Materiały i instalacje</span><b>{zl(sum.mat)}</b></div><div><span>Razem</span><b>{zl(sum.all)}</b></div></div>
      <div className="bar"><Seg label="Część kosztorysu" value={tab} onChange={setTab} options={[['items', 'Meble'], ['mat', 'Materiały']]} />{tab === 'items' && <label className="check flat"><input type="checkbox" checked={ikea} onChange={(e) => setIkea(e.target.checked)} />Tylko IKEA</label>}<button className="btn" onClick={csv}>Pobierz CSV</button></div>
      <div className="tablewrap">
        {tab === 'items' ? (
          <table className="shop"><thead><tr><th>Pomieszczenie</th><th>Produkt</th><th>Wymiary (cm)</th><th>Szt.</th><th>Cena za szt.</th><th>Razem</th></tr></thead><tbody>{rows.map((r) => (
            <tr key={r.ids[0]}><td>{r.room}</td><td>{r.url ? <a href={r.url} target="_blank" rel="noreferrer">{r.name}</a> : r.name}</td><td>{r.size}</td><td>{r.n}</td><td><Num unit="zł" k={1} value={r.price} max={1e6} onChange={(v) => soft('price' + r.ids[0], (d) => { for (const i of d.items) if (r.ids.includes(i.id)) i.price = v || undefined })} /></td><td>{r.price ? zl(r.price * r.n) : '—'}</td></tr>
          ))}</tbody></table>
        ) : (
          <table className="shop"><thead><tr><th>Materiał</th><th>Gdzie</th><th>Ilość</th><th>Cena za jedn.</th><th>Razem</th></tr></thead><tbody>{mat.map((r, i) => [
            r.group !== mat[i - 1]?.group && <tr key={r.group} className="grp"><td colSpan={5}>{r.group}</td></tr>,
            <tr key={r.key}><td>{r.key.startsWith('paint:') && <i className="dot" style={{ background: r.key.slice(6) }} />}{r.name}</td><td>{r.note}</td><td>{qty(r.qty, r.unit)}</td><td><Num unit={'zł/' + r.unit} k={1} value={r.price} max={1e6} onChange={(v) => cost('p' + r.key, (x) => { x.prices[r.key] = v })} /></td><td>{r.price ? zl(r.price * r.qty) : '—'}</td></tr>,
          ])}</tbody></table>
        )}
      </div>
      {tab === 'mat' && <div className="grid3"><Num label="Zapas na docinki" unit="%" value={c.waste} max={50} onChange={(v) => cost('w', (x) => { x.waste = v })} /><Num label="Warstwy farby" unit="×" k={1} value={c.coats} min={1} max={5} onChange={(v) => cost('c', (x) => { x.coats = v })} /><Num label="Wydajność farby" unit="m²/l" k={1} value={c.cover} min={1} max={30} onChange={(v) => cost('l', (x) => { x.cover = v })} /></div>}
      <p className="hint small">{missing ? `Pozycje bez ceny: ${missing}. Nie wliczają się do sumy. ` : ''}Ceny wpisujesz samodzielnie, bo zmieniają się w sklepach. Ilości wynikają z wymiarów pomieszczeń po odjęciu drzwi i okien.</p>
    </Dialog>
  )
}

/* ---------- wydruk / PDF ---------- */

type Part = 'image' | 'plan' | 'inst' | 'rooms' | 'cost'
const PARTS: Record<Part, string> = { image: 'Obraz 3D na stronie tytułowej', plan: 'Rzut z wymiarami', inst: 'Rzut instalacji z tabelą punktów', rooms: 'Zestawienie pomieszczeń, drzwi i okien', cost: 'Lista zakupów i kosztorys' }

export function DocsDialog({ onClose }: { onClose: () => void }) {
  const p = useStore((s) => s.project), hasInst = p.items.some((i) => resolve(i.ref).gen === 'inst')
  const [on, setOn] = useState<Record<Part, boolean>>({ image: true, plan: true, inst: hasInst, rooms: true, cost: true }), [busy, setBusy] = useState(false), [img, setImg] = useState<string | null>(null), [go, setGo] = useState(false)
  const start = async () => {
    setBusy(true)
    let url: string | null = null
    if (on.image) {
      const { view, sel, checks, set } = useStore.getState()
      set({ sel: null, checks: false, ...(view === '2d' ? { view: '3d' as const } : {}) })
      await wait(view === '2d' ? 900 : 250)
      const b = await screenshot().catch(() => null)
      set({ sel, checks, ...(view === '2d' ? { view } : {}) })
      if (b) url = URL.createObjectURL(b)
    }
    setImg(url)
    setGo(true)
  }
  useEffect(() => {
    if (!go) return
    let live = true
    const done = () => { setGo(false); setBusy(false) }
    addEventListener('afterprint', done)
    void (async () => {
      await Promise.all([...document.querySelectorAll<HTMLImageElement>('.print img')].map((i) => i.decode().catch(() => {})))
      if (live) print()
    })()
    return () => { live = false; removeEventListener('afterprint', done); if (img) URL.revokeObjectURL(img) }
  }, [go])
  return (
    <Dialog title="Dokumentacja do PDF" onClose={onClose}>
      <p className="hint">Otworzy się okno drukowania. Jako drukarkę wybierz „Zapisz jako PDF”.</p>
      {(Object.keys(PARTS) as Part[]).filter((k) => k !== 'inst' || hasInst).map((k) => <label key={k} className="check"><input type="checkbox" checked={on[k]} onChange={(e) => setOn({ ...on, [k]: e.target.checked })} />{PARTS[k]}</label>)}
      {!hasInst && <p className="hint small">Rzut instalacji pojawi się tutaj, gdy dodasz gniazda, łączniki lub przyłącza z kategorii Instalacje.</p>}
      <footer><button className="btn" onClick={onClose}>Zamknij</button><button className="btn primary" disabled={busy || !Object.values(on).some(Boolean) || !p.rooms.length} onClick={() => void start()}><Icon n="print" />{busy ? 'Przygotowuję…' : 'Drukuj lub zapisz PDF'}</button></footer>
      {go && createPortal(<Printout p={p} on={on} img={img} />, document.body)}
    </Dialog>
  )
}

export function Printout({ p, on, img }: { p: Project; on: Record<Part, boolean>; img: string | null }) {
  const lib = useStore.getState().library, date = new Date().toLocaleDateString('pl-PL', { dateStyle: 'long' }), area = p.rooms.reduce((s, r) => s + g.area(r.corners), 0), variant = p.variants?.find((v) => v.id === p.variant)?.name
  const inst = p.items.filter((i) => resolve(i.ref).gen === 'inst').map((i) => ({ i, r: resolve(i.ref), at: instPlace(p, i.id) })).sort((a, b) => (a.at.room?.name ?? '').localeCompare(b.at.room?.name ?? '', 'pl') || a.r.p.sym.localeCompare(b.r.p.sym, 'pl'))
  const items = shopping(p), mat = materials(p, lib), sum = totals(p, lib), tex = (id?: string) => (id ? surfaceById.get(id)?.name ?? lib.textures.find((t) => t.id === id)?.name ?? '' : '')
  const Page = ({ title, children, cls = '' }: { title: string; children: ReactNode; cls?: string }) => <section className={'page ' + cls}><header><b>{title}</b><span>{p.name}{variant ? `, ${variant}` : ''} · {date}</span></header>{children}</section>
  return (
    <div className="print">
      {on.image && <Page title={p.name}>{img && <img src={img} alt="" />}<p className="facts-line">{m2(area)} · {p.rooms.length} {p.rooms.length === 1 ? 'pomieszczenie' : 'pomieszczeń'}: {p.rooms.map((r) => r.name).join(', ')}</p></Page>}
      {on.plan && <Page title="Rzut z wymiarami (cm)"><PlanSvg p={p} names /></Page>}
      {on.inst && inst.length > 0 && <Page title="Rzut instalacji"><PlanSvg p={p} inst dims={false} /></Page>}
      {on.inst && inst.length > 0 && <Page title="Punkty instalacji" cls="flow"><table><thead><tr><th>Znak</th><th>Punkt</th><th>Pomieszczenie</th><th>Ściana</th><th>Od lewego rogu</th><th>Wysokość środka</th></tr></thead><tbody>{inst.map(({ i, r, at }) => <tr key={i.id}><td><b>{r.p.sym}</b></td><td>{i.name || `${r.name} ${r.desc}`}</td><td>{at.room?.name ?? '—'}</td><td>{at.wall ? String.fromCharCode(65 + (at.wall.i % 26)) : '—'}</td><td>{at.wall ? cm(at.left) : '—'}</td><td>{r.mount === 'ceiling' ? 'sufit' : cm(at.h)}</td></tr>)}</tbody></table></Page>}
      {on.rooms && (
        <Page title="Pomieszczenia, drzwi i okna" cls="flow">
          <table><thead><tr><th>Pomieszczenie</th><th>Powierzchnia</th><th>Obwód</th><th>Wysokość</th><th>Podłoga</th><th>Ściany</th></tr></thead><tbody>{p.rooms.map((r) => <tr key={r.id}><td>{r.name}</td><td>{m2(g.area(r.corners))}</td><td>{cm(g.perimeter(r.corners))}</td><td>{cm(r.height)}</td><td>{tex(r.floor.tex)}</td><td>farba {r.wallFinish.color}{r.wallFinish.tex ? `, ${tex(r.wallFinish.tex)}${r.wallFinish.texHeight ? ` do ${cm(r.wallFinish.texHeight)}` : ''}` : ''}</td></tr>)}</tbody></table>
          <table><thead><tr><th>Otwór</th><th>Pomieszczenie</th><th>Szerokość</th><th>Wysokość</th><th>Parapet</th></tr></thead><tbody>{p.openings.map((o) => { const e = g.findEdge(p, o.wallId); return e && <tr key={o.id}><td>{openingType(o.type).name}</td><td>{e.room.name}, ściana {String.fromCharCode(65 + (e.i % 26))}</td><td>{cm(o.w)}</td><td>{cm(o.h)}</td><td>{o.sill > 0 ? cm(o.sill) : '—'}</td></tr> })}</tbody></table>
        </Page>
      )}
      {on.cost && (
        <Page title="Lista zakupów i kosztorys" cls="flow">
          <table><thead><tr><th>Produkt</th><th>Pomieszczenie</th><th>Wymiary (cm)</th><th>Szt.</th><th>Razem</th></tr></thead><tbody>{items.map((r) => <tr key={r.key}><td>{r.name}</td><td>{r.room}</td><td>{r.size}</td><td>{r.n}</td><td>{r.price ? zl(r.price * r.n) : '—'}</td></tr>)}</tbody></table>
          <table><thead><tr><th>Materiał</th><th>Gdzie</th><th>Ilość</th><th>Razem</th></tr></thead><tbody>{mat.map((r) => <tr key={r.key}><td>{r.name}</td><td>{r.note}</td><td>{qty(r.qty, r.unit)}</td><td>{r.price ? zl(r.price * r.qty) : '—'}</td></tr>)}</tbody></table>
          {sum.all > 0 && <p className="facts-line"><b>Razem {zl(sum.all)}</b> (meble {zl(sum.items)}, materiały {zl(sum.mat)}). Pozycje z kreską nie mają wpisanej ceny.</p>}
        </Page>
      )}
    </div>
  )
}

/* ---------- link ---------- */

export function ShareDialog({ onClose }: { onClose: () => void }) {
  const [link, setLink] = useState<Link | null>(null), [media, setMedia] = useState(false), [err, setErr] = useState(''), [ok, setOk] = useState(false), box = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    let live = true
    setLink(null); setOk(false); setErr('')
    const { project, library } = useStore.getState()
    encodeProject(project, library, media).then((l) => { if (live) setLink(l) }).catch(() => { if (live) setErr('Ta przeglądarka nie potrafi przygotować linku. Użyj eksportu do pliku.') })
    return () => { live = false }
  }, [media])
  const url = link ? `${location.origin}${location.pathname}#p=${link.code}` : '', local = /^(localhost|127\.|.*\.localhost$)/.test(location.hostname), [had, setHad] = useState(false)
  useEffect(() => { if (link?.dropped.length) setHad(true) }, [link])
  const copy = async () => { try { await navigator.clipboard.writeText(url); setOk(true) } catch { box.current?.select(); setErr('Przeglądarka zablokowała schowek. Link jest zaznaczony, skopiuj go skrótem Ctrl+C.') } }
  return (
    <Dialog title="Udostępnij linkiem" onClose={onClose}>
      <p className="hint">Cały projekt jest zapisany w samym linku. Kto go otworzy, dostanie własną kopię, a Twoja się nie zmieni.</p>
      <textarea ref={box} className="linkbox" readOnly value={url || 'Przygotowuję…'} rows={4} aria-label="Link do projektu" onFocus={(e) => e.target.select()} />
      {link && <p className="hint small">Długość: {url.length.toLocaleString('pl-PL')} znaków.{url.length > 8000 ? ' Niektóre komunikatory mogą uciąć tak długi link. Pewniejszy będzie eksport do pliku.' : ''}</p>}
      {!!link?.dropped.length && <p className="warn">W linku nie ma: {link.dropped.join(', ')}.</p>}
      {had && <label className="check"><input type="checkbox" checked={media} onChange={(e) => setMedia(e.target.checked)} />Dołącz obrazy i modele (link będzie bardzo długi)</label>}
      {local && <p className="warn">Ta strona działa tylko na Twoim komputerze, więc link otworzy się wyłącznie tutaj. Do wysłania innym utwórz go w opublikowanej wersji.</p>}
      {err && <p className="warn">{err}</p>}
      <footer><button className="btn" onClick={onClose}>Zamknij</button><button className="btn primary" disabled={!link} onClick={() => void copy()}><Icon n="link" />{ok ? 'Skopiowano' : 'Kopiuj link'}</button></footer>
    </Dialog>
  )
}

/* ---------- porównanie wariantów ---------- */

export function CompareDialog({ onClose }: { onClose: () => void }) {
  const p = useStore((s) => s.project), lib = useStore((s) => s.library), list = p.variants ?? [], switchVariant = useStore((s) => s.switchVariant)
  const [ids, setIds] = useState<[string, string]>([p.variant ?? '', list.find((v) => v.id !== p.variant)?.id ?? ''])
  const sides = useMemo(() => ids.map((id) => { const v = list.find((x) => x.id === id), q: Project = { ...p, ...(v?.data ?? {}) }; return { id, q, area: q.rooms.reduce((s, r) => s + g.area(r.corners), 0), n: q.items.filter((i) => resolve(i.ref).gen !== 'inst').length, sum: totals(q, lib), bad: findIssues(q).filter((i) => i.bad).length } }), [p, ids, lib])
  if (list.length < 2) return null
  const rows: [string, (s: (typeof sides)[number]) => string][] = [['Powierzchnia', (s) => m2(s.area)], ['Pomieszczenia', (s) => String(s.q.rooms.length)], ['Meble i wyposażenie', (s) => String(s.n)], ['Koszt mebli', (s) => zl(s.sum.items)], ['Koszt materiałów', (s) => zl(s.sum.mat)], ['Razem', (s) => zl(s.sum.all)], ['Kolizje', (s) => (s.bad ? String(s.bad) : 'brak')]]
  return (
    <Dialog title="Porównanie wariantów" onClose={onClose} wide>
      <div className="compare">{sides.map((s, i) => (
        <div key={i}>
          <select value={s.id} aria-label={i ? 'Drugi wariant' : 'Pierwszy wariant'} onChange={(e) => setIds(i ? [ids[0], e.target.value] : [e.target.value, ids[1]])}>{list.map((v) => <option key={v.id} value={v.id}>{v.name}{v.id === p.variant ? ' (otwarty)' : ''}</option>)}</select>
          <PlanSvg p={s.q} dims={false} className="cmp" />
          <dl className="facts">{rows.map(([l, f]) => { const same = f(sides[0]) === f(sides[1]); return [<dt key={l}>{l}</dt>, <dd key={l + 'v'} className={same ? '' : 'diff'}>{f(s)}</dd>] })}</dl>
          <button className="btn wide" disabled={s.id === p.variant} onClick={() => { switchVariant(s.id); onClose() }}>{s.id === p.variant ? 'Otwarty teraz' : 'Otwórz ten wariant'}</button>
        </div>
      ))}</div>
    </Dialog>
  )
}

/* ---------- dokładny obraz ---------- */

const SIZES = { fhd: [1920, 1080], '4k': [3840, 2160], sq: [1600, 1600], port: [1080, 1920] } as const
const QUALITY = { fast: 48, good: 160, best: 480 } as const

export function RenderDialog({ onClose }: { onClose: () => void }) {
  const [size, setSize] = useState<keyof typeof SIZES>('fhd'), [q, setQ] = useState<keyof typeof QUALITY>('good'), [k, setK] = useState<number | null>(null), [img, setImg] = useState<{ url: string; blob: Blob } | null>(null), [err, setErr] = useState('')
  const stop = useRef(false), name = useStore((s) => s.project.name), { set } = useStore.getState()
  useEffect(() => { if (useStore.getState().view === '2d') set({ view: '3d' }); return () => { stop.current = true } }, [])
  useEffect(() => () => { if (img) URL.revokeObjectURL(img.url) }, [img])
  const go = async () => {
    stop.current = false
    setErr(''); setK(0)
    const { sel } = useStore.getState()
    set({ sel: null })
    await wait(200) // znika ramka zaznaczenia
    try {
      const [w, h] = SIZES[size], c = await renderImage({ w, h, samples: QUALITY[q], inside: useStore.getState().view === 'walk', onProgress: setK, stopped: () => stop.current })
      const blob = c && (await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/png')))
      if (blob) setImg({ blob, url: URL.createObjectURL(blob) })
    } catch (e) { console.error(e); setErr(e instanceof Error ? e.message : 'Nie udało się przygotować obrazu.') }
    set({ sel })
    setK(null)
  }
  return (
    <Dialog title="Dokładny obraz" onClose={onClose} wide>
      <p className="hint">Obraz z tego samego miejsca, które widzisz w widoku 3D lub podczas spaceru, z miękkimi cieniami i wygładzonymi krawędziami. Porę dnia i włączone lampy ustaw wcześniej.</p>
      <div className="row2">
        <div><h4>Format</h4><Seg label="Format" value={size} onChange={setSize} options={[['fhd', 'Full HD'], ['4k', '4K'], ['sq', 'Kwadrat'], ['port', 'Pion']]} /></div>
        <div><h4>Jakość</h4><Seg label="Jakość" value={q} onChange={setQ} options={[['fast', 'Szybka'], ['good', 'Dobra'], ['best', 'Najlepsza']]} /></div>
      </div>
      <div className="shot">{img ? <img src={img.url} alt="Gotowy obraz" /> : <p className="hint">{k === null ? 'Tu pojawi się gotowy obraz.' : 'Liczę światło i cienie…'}</p>}</div>
      {k !== null && <progress value={k} max={1} aria-label="Postęp" />}
      {err && <p className="warn">{err}</p>}
      <footer>{k !== null ? <button className="btn" onClick={() => { stop.current = true }}>Przerwij</button> : <button className="btn" onClick={onClose}>Zamknij</button>}{img && k === null && <button className="btn" onClick={() => download(fileName(name) + ' – render.png', img.blob)}>Zapisz PNG</button>}<button className="btn primary" disabled={k !== null} onClick={() => void go()}><Icon n="render" />{img ? 'Zrób ponownie' : 'Zrób obraz'}</button></footer>
    </Dialog>
  )
}

