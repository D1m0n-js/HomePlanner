import type { ReactNode } from 'react'

export const fill = (c: string) => (c.startsWith('wood:') ? c.slice(5) : c.startsWith('tex:') ? '#cfcfca' : c)
const LINE = { stroke: '#17212b', strokeWidth: 0.008 }, FAINT = { fill: 'none', stroke: '#17212b', strokeWidth: 0.006, strokeDasharray: '0.03 0.02', opacity: 0.55 }

/** Pole mebla na widoku z przodu. x, y – lewy górny róg w metrach; symbole jak w model/layout. */
export function Face({ k, x, y, w, h, front }: { k: string; x: number; y: number; w: number; h: number; front: string }) {
  const glass = 'gjG'.includes(k), mirror = 'zZ'.includes(k), open = 'opwi'.includes(k)
  const at = (n: number): ReactNode => Array.from({ length: Math.max(0, n - 1) }, (_, i) => <path key={i} d={`M${x} ${y + ((i + 1) * h) / n}h${w}`} {...LINE} />)
  // kreski schodzą się po stronie zawiasów
  const swing = (left: boolean) => { const a = left ? x + w : x, c = left ? x : x + w; return <path d={`M${a} ${y}L${c} ${y + h / 2}L${a} ${y + h}`} {...FAINT} /> }
  return (
    <>
      <rect x={x} y={y} width={w} height={h} fill={glass ? '#d3e6f2' : mirror ? '#dbe9f0' : open ? '#e6e2d8' : k === 'v' || k === 'm' ? '#3a3f42' : front} {...LINE} />
      {'DGZq'.includes(k) && <path d={`M${x + w / 2} ${y}v${h}`} {...LINE} />}
      {(k === 'l' || k === 'j') && swing(true)}
      {(k === 'r' || k === 'g') && swing(false)}
      {k === 'u' && <path d={`M${x} ${y + h}L${x + w / 2} ${y}L${x + w} ${y + h}`} {...FAINT} />}
      {(k === 'd' || k === 'q') && (k === 'q' ? [0.25, 0.75] : [0.5]).map((q) => <path key={q} d={`M${x + w * q - Math.min(0.06, w * 0.12)} ${y + Math.min(0.05, h * 0.3)}h${Math.min(0.12, w * 0.24)}`} {...LINE} strokeWidth={0.014} />)}
      {k === 'p' && at(Math.max(1, Math.round(h / 0.34)))}
      {(k === 'i' || k === 'e') && at(2)}
      {k === 'w' && <><path d={`M${x} ${y + 0.09}h${w}`} {...LINE} strokeWidth={0.02} />{h > 0.5 && Array.from({ length: Math.max(1, Math.floor(w / 0.14)) }, (_, i, a = Math.max(1, Math.floor(w / 0.14))) => <path key={i} d={`M${x + ((i + 0.5) * w) / a} ${y + 0.09}v${Math.min(h - 0.2, 0.9)}`} stroke="#8fa0ab" strokeWidth={0.03} />)}</>}
      {k === 'b' && <rect x={x + w * 0.38} y={y + h * 0.18} width={w * 0.24} height={h * 0.08} fill="#17212b" />}
    </>
  )
}
