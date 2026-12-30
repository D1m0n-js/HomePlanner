import { useEffect, useRef, useState, type ReactNode } from 'react'
import { surfaceById, surfaceThumb } from '../catalog/textures'
import { useStore } from '../model/store'
import type { Project } from '../model/types'

let lastKey = '', lastAt = 0
/** Seria szybkich zmian tej samej właściwości (np. suwak koloru) to jeden krok cofania. */
export function soft(key: string, fn: (p: Project) => void) {
  const now = Date.now(), s = useStore.getState()
  key === lastKey && now - lastAt < 900 ? s.live(fn) : s.commit(fn)
  lastKey = key
  lastAt = now
}

const fmt = (v: number) => String(Math.round(v * 100) / 100).replace('.', ',')

/** Pole liczbowe zatwierdzane Enterem lub wyjściem; `k` przelicza jednostki (domyślnie m → cm). */
export function Num({ label, value, onChange, unit = 'cm', k = 100, min = 0, max = Infinity, step = 1, disabled }: { label?: string; value: number; onChange: (v: number) => void; unit?: string; k?: number; min?: number; max?: number; step?: number; disabled?: boolean }) {
  const [text, setText] = useState(fmt(value * k)), focus = useRef(false)
  useEffect(() => { if (!focus.current) setText(fmt(value * k)) }, [value, k])
  const send = (t: string) => {
    const v = parseFloat(t.replace(',', '.'))
    if (!Number.isFinite(v)) return setText(fmt(value * k))
    const c = Math.min(max, Math.max(min, v))
    setText(fmt(c))
    if (Math.abs(c - value * k) > 0.004) onChange(c / k)
  }
  return (
    <label className="num">
      {label && <span>{label}</span>}
      <div className="box">
        <input
          inputMode="decimal" value={text} disabled={disabled} aria-label={label}
          onFocus={(e) => { focus.current = true; e.target.select() }} onChange={(e) => setText(e.target.value)}
          onBlur={() => { focus.current = false; send(text) }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); send(fmt(parseFloat(text.replace(',', '.')) + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1))) }
          }}
        />
        <i>{unit}</i>
      </div>
    </label>
  )
}

export function Text({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return <label className="num"><span>{label}</span><div className="box"><input className="txt" value={value} onChange={(e) => onChange(e.target.value)} /></div></label>
}

export const cssColor = (v: string) => (v.startsWith('wood:') ? v.slice(5) : v.startsWith('tex:') ? '#cccccc' : v)
/** Próbka koloru, drewna (`wood:`) albo powierzchni z bazy (`tex:`). */
export const swatchStyle = (v: string) => (v.startsWith('tex:') ? { backgroundImage: `url(${surfaceThumb(v.slice(4))})`, backgroundSize: 'cover' } : { backgroundColor: cssColor(v) })
const swatchName = (v: string) => (v.startsWith('wood:') ? 'Drewno' : v.startsWith('tex:') ? surfaceById.get(v.slice(4))?.name ?? v : v)

export function Swatches({ value, onPick, options, names }: { value: string; onPick: (c: string) => void; options: string[]; names?: Record<string, string> }) {
  return (
    <div className="swatches">
      {options.map((c) => <button key={c} className={(c === value ? 'on ' : '') + (c.startsWith('wood:') ? 'wood' : '')} style={swatchStyle(c)} title={names?.[c] ?? swatchName(c)} aria-label={names?.[c] ?? swatchName(c)} onClick={() => onPick(c)} />)}
      <label className="own" title="Własny kolor"><input type="color" value={/^#[0-9a-f]{6}$/i.test(cssColor(value)) ? cssColor(value) : '#ffffff'} onChange={(e) => onPick(e.target.value)} /></label>
    </div>
  )
}

export function Section({ title, children, open = true, extra }: { title: string; children: ReactNode; open?: boolean; extra?: ReactNode }) {
  const [on, set] = useState(open)
  return (
    <section className="sec">
      <h3><button aria-expanded={on} onClick={() => set(!on)}>{title}</button>{extra}</h3>
      {on && <div className="body">{children}</div>}
    </section>
  )
}

export function Seg<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: [T, string][]; label?: string }) {
  return <div className="seg" role="group" aria-label={label}>{options.map(([v, l]) => <button key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{l}</button>)}</div>
}

export function Dialog({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} className={wide ? 'wide' : ''} onClose={onClose} onPointerDown={(e) => { if (e.target === ref.current) ref.current.close() }}>
      <div className="dlg"><header><h2>{title}</h2><button className="x" aria-label="Zamknij" onClick={() => ref.current?.close()}>×</button></header>{children}</div>
    </dialog>
  )
}

const P: Record<string, string> = {
  undo: 'M9 7 4 12l5 5M4 12h10a5 5 0 0 1 0 10h-3', redo: 'm15 7 5 5-5 5M20 12H10a5 5 0 0 0 0 10h3', cursor: 'm5 3 14 8-6 2-3 6z', tape: 'M3 8h18v8H3zM7 8v4M11 8v3M15 8v4M19 8v3',
  rect: 'M4 5h16v14H4zM4 5h.01M20 19h.01', poly: 'M4 4h9v7h7v9H4z', fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', camera: 'M3 7h4l2-3h6l2 3h4v13H3zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8',
  image: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 5M15.5 9h.01', move: 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3', compare: 'M4 4h7v16H4zM13 4h7v16h-7z', left: 'm14 6-6 6 6 6', right: 'm10 6 6 6-6 6',
  al: 'M4 3v18M8 6h12v4H8zM8 14h7v4H8z', ac: 'M12 3v18M5 6h14v4H5zM8 14h8v4H8z', ar: 'M20 3v18M4 6h12v4H4zM9 14h7v4H9z', at: 'M3 4h18M6 8h4v12H6zM14 8h4v7h-4z', am: 'M3 12h18M6 5h4v14H6zM14 8h4v8h-4z', ab: 'M3 20h18M6 4h4v12H6zM14 9h4v7h-4z',
  area: 'M4 8V4h4M12 4h2M20 8V4h-4M4 12v2M4 16v4h4M20 12v2M20 16v4h-4M12 20h2', link: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1', print: 'M7 8V3h10v5M7 17H4V8h16v9h-3M7 14h10v7H7z', render: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M14.5 3.5 9 12M20.5 9.5H10.5M18 18.5 13 10M9.5 20.5 15 12M3.500 14.500h10M6 5.500l5 8.500', hall: 'M3 3h11v18H3zM8.500 3v18M7 11v2M10 11v2M14 15h7v6h-7M17.500 5v3M20 5v3', kitchen: 'M4 10h16v11H4zM2 10h20M12 10v11M9 13v2M15 13v2M8 10V6a2 2 0 0 1 4 0',
  rotate: 'M20 11a8 8 0 1 0-2 6M20 4v7h-7', copy: 'M8 8h12v12H8zM16 8V4H4v12h4', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', door: 'M6 21V3h12v18M3 21h18M14 12h.01', window: 'M4 3h16v18H4zM12 3v18M4 12h16', room: 'M3 3h18v18H3zM3 13h8M15 13h6M11 3v4',
  sofa: 'M5 11V6h14v5M3 11h3v5h12v-5h3v8H3z', paint: 'M4 4h13v6H4zM17 7h3v6h-9v3M9 16h4v5H9z', list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', folder: 'M3 6h7l2 3h9v11H3z', plus: 'M12 5v14M5 12h14', attach: 'M3 4h8v16H3zM21 8h-6v8h6zM15 12h-4',
}
export const Icon = ({ n }: { n: string }) => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" aria-hidden><path d={P[n]} /></svg>
