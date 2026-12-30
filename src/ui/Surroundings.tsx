import { useRef } from 'react'
import * as g from '../model/geometry'
import { useStore } from '../model/store'
import { BACKGROUNDS, facing, OUTSIDE, outsideOf } from '../model/sun'
import type { Opening, Outside, Project } from '../model/types'
import { Icon, Num, Section, soft } from './bits'

const norm = (v: number) => ((Math.round(v) % 360) + 360) % 360
const setNorth = (v: number) => soft('north', (d) => { d.north = norm(v) || undefined })

/** Róża wiatrów. Z `onTurn` można ją obracać myszą lub strzałkami. */
export function Compass({ north, size, onTurn }: { north: number; size: number; onTurn?: (v: number) => void }) {
  const ref = useRef<SVGSVGElement>(null)
  const turn = (e: React.PointerEvent) => {
    const b = ref.current!.getBoundingClientRect(), a = (Math.atan2(e.clientX - b.x - b.width / 2, -(e.clientY - b.y - b.height / 2)) * 180) / Math.PI
    onTurn!(e.shiftKey ? a : Math.round(a / 5) * 5)
  }
  const at = (deg: number, r: number) => { const a = ((north + deg) * Math.PI) / 180; return { x: Math.sin(a) * r, y: -Math.cos(a) * r } }
  return (
    <svg
      ref={ref} className={'compass' + (onTurn ? ' live' : '')} viewBox="-50 -50 100 100" width={size} height={size}
      {...(onTurn ? {
        role: 'slider', tabIndex: 0, 'aria-label': 'Kierunek północy na rzucie', 'aria-valuemin': 0, 'aria-valuemax': 359, 'aria-valuenow': north,
        onPointerDown: (e: React.PointerEvent) => { e.currentTarget.setPointerCapture(e.pointerId); turn(e) },
        onPointerMove: (e: React.PointerEvent) => { if (e.buttons & 1) turn(e) },
        onKeyDown: (e: React.KeyboardEvent) => { const k = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[e.key]; if (k) { e.preventDefault(); e.stopPropagation(); onTurn(north + k) } },
      } : { role: 'img', 'aria-label': `Północ ${north}° od góry rzutu` })}
    >
      <circle r="47" fill="#fff" stroke="#9fb0bc" strokeWidth="1.5" />
      <g transform={`rotate(${north})`}><path d="M0 -29 7 0H-7z" fill="#d0432f" /><path d="M0 29 7 0H-7z" fill="#9fb0bc" /></g>
      {([[0, 'Pn'], [90, 'Wsch'], [180, 'Pd'], [270, 'Zach']] as const).map(([d, l]) => { const q = at(d, l.length > 2 ? 30 : 38); return <text key={l} x={q.x} y={q.y} fontSize={l.length > 2 ? 11 : 13} fontWeight="600" textAnchor="middle" dominantBaseline="central" fill={d ? '#44525e' : '#d0432f'} stroke="#fff" strokeWidth="3" paintOrder="stroke">{l}</text> })}
    </svg>
  )
}

export async function loadOutside(f: File) {
  const { commit, say } = useStore.getState()
  try {
    const bmp = await createImageBitmap(f), k = Math.min(1, 4096 / bmp.width, 2048 / bmp.height), c = document.createElement('canvas')
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
    const image = c.toDataURL('image/jpeg', 0.85)
    commit((d) => { d.outside = { ...OUTSIDE, ...d.outside, bg: 'photo', image, full: undefined } })
  } catch { say('Nie udało się odczytać obrazu. Użyj pliku JPG, PNG lub WebP.', true) }
}

export function SurroundingsSection({ p }: { p: Project }) {
  const o = outsideOf(p), north = p.north ?? 0, view = useStore((s) => s.view), { set } = useStore.getState()
  const edit = (k: string, fn: (o: Outside) => void) => soft('out' + k, (d) => { d.outside ??= { ...OUTSIDE }; fn(d.outside) })
  return (
    <Section title="Otoczenie i strony świata" open={false}>
      <div className="sunrow">
        <Compass north={north} size={112} onTurn={setNorth} />
        <div><Num label="Północ od góry rzutu" unit="°" k={1} step={5} min={-360} max={360} value={north} onChange={setNorth} /><p className="hint small">Obróć różę tak, jak leży budynek. Słońce wschodzi na wschodzie i zachodzi na zachodzie według tego ustawienia.</p></div>
      </div>
      <label className="num"><span>Tło za oknem</span><select value={o.bg} onChange={(e) => { const bg = e.target.value as Outside['bg']; edit('b' + bg, (x) => { x.bg = bg }) }}>{BACKGROUNDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      {o.bg === 'photo' && <label className="btn wide filebtn"><Icon n="image" />{o.image ? 'Zmień zdjęcie' : 'Wczytaj zdjęcie widoku'}<input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void loadOutside(f) }} /></label>}
      {o.bg === 'photo' && o.image && <label className="check"><input type="checkbox" checked={!!o.full} onChange={(e) => edit('f' + e.target.checked, (x) => { x.full = e.target.checked || undefined })} />To panorama 360°</label>}
      {o.bg !== 'none' && (
        <>
          <label className="range"><span>Obrót tła</span><input type="range" min={0} max={359} value={o.rot} onChange={(e) => edit('r', (x) => { x.rot = +e.target.value })} /></label>
          {o.bg !== 'photo' && <Num label="Piętro, na którym jest mieszkanie" unit="" k={1} max={15} value={o.level} onChange={(v) => edit('l', (x) => { x.level = Math.round(v) })} />}
          {view === '2d' ? <button className="btn wide" onClick={() => set({ view: 'walk', placing: null, tool: 'select' })}>Zobacz w spacerze</button> : <p className="hint small">Tło najlepiej widać w spacerze i na dokładnym obrazie.</p>}
        </>
      )}
    </Section>
  )
}

/** Na którą stronę świata wychodzi okno. Otwory w ścianach między pokojami nie mają tej informacji. */
export function FacingHint({ o, p }: { o: Opening; p: Project }) {
  const e = g.findEdge(p, o.wallId)
  if (!e || g.sharedWith(g.allEdges(p), e).some((s) => o.offset >= s.u0 && o.offset <= s.u1)) return null
  const f = facing(e.n, p.north)
  return <p className="hint small">Wychodzi na {f.name}: {f.light}.</p>
}
