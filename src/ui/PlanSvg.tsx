import { itemName, resolve } from '../catalog/items'
import { footprint } from '../model/checks'
import * as g from '../model/geometry'
import { hasLedge, ledgeOf, openingType } from '../model/openings'
import type { Opening, Project, VariantData, Vec2 } from '../model/types'
import { cm, m2 } from '../scene/stage'

/** Rzut wektorowy: do wydruku i porównywania wariantów. Współrzędne w metrach. */
export function PlanSvg({ p, dims = true, inst = false, names = false, furniture = true, className }: { p: VariantData | Project; dims?: boolean; inst?: boolean; names?: boolean; furniture?: boolean; className?: string }) {
  const edges = g.allEdges(p), pts = p.rooms.flatMap((r) => r.corners)
  if (!pts.length) return <p className="hint">Pusty projekt.</p>
  const b = g.bounds(pts), m = dims ? 1.15 : 0.5, W = b.x1 - b.x0 + 2 * m, H = b.z1 - b.z0 + 2 * m, d = (q: Vec2[]) => q.map((c, i) => `${i ? 'L' : 'M'}${c.x.toFixed(3)} ${c.z.toFixed(3)}`).join('') + 'Z'
  const wide = (id: string) => ['rug'].includes(id), order = [...p.items].filter((i) => resolve(i.ref).gen !== 'inst').sort((a, c) => a.y + a.h - c.y - c.h)
  return (
    <svg className={className} viewBox={`${b.x0 - m} ${b.z0 - m} ${W} ${H}`} fontFamily="Barlow, sans-serif" style={{ aspectRatio: `${W} / ${H}` }}>
      {p.rooms.map((r) => <path key={r.id} d={d(r.corners)} fill="#fff" />)}
      {furniture && order.map((i) => {
        const r = resolve(i.ref), ceiling = r.mount === 'ceiling', high = !ceiling && i.y > 1.2, f = footprint(i), front = [[-1, 1], [1, 1]].map(([x, z]) => g.rotatePt({ x: i.x + (x * i.w) / 2, z: i.z + (z * i.d) / 2 }, i, i.rot))
        const small = Math.min(i.w, i.d) < 0.34 || Math.max(i.w, i.d) < 0.5
        return (
          <g key={i.id} opacity={inst ? 0.45 : 1}>
            {f.map((q, k) => <path key={k} d={d(q)} fill={ceiling || high || wide(r.gen) ? 'none' : '#eef2f5'} stroke={ceiling ? '#d9a63a' : '#7b8a96'} strokeWidth="0.012" strokeDasharray={ceiling || high ? '0.05 0.04' : undefined} />)}
            {!ceiling && !high && !wide(r.gen) && f.length === 1 && i.d > 0.3 && <path d={`M${front[0].x} ${front[0].z}L${front[1].x} ${front[1].z}`} stroke="#7b8a96" strokeWidth="0.03" />}
            {names && !small && !ceiling && !high && !wide(r.gen) && <text x={i.x} y={i.z + 0.03} fontSize="0.085" textAnchor="middle" fill="#44525e">{(i.name || r.name).slice(0, Math.max(6, Math.round(i.w / 0.045)))}<title>{itemName(i)}</title></text>}
          </g>
        )
      })}
      {edges.flatMap((e) => {
        const lower = g.heightCuts(edges, e)
        return g.wallPieces(p.rooms, p.openings, edges, e).map((pc, k) => {
          const c = g.centroid(pc.poly), u = Math.max(0, Math.min(e.len, g.dot(g.sub(c, e.a), e.dir))), partial = pc.y0 === 0 && lower.some((q) => u >= q.u0 && u <= q.u1 && Math.abs(q.y0 - pc.y1) < 1e-3)
          return !partial && pc.y1 - pc.y0 < e.room.height - 0.01 ? null : <path key={e.id + k} d={d(pc.poly)} fill={partial ? '#aeb8c0' : '#2b343b'} stroke={partial ? '#aeb8c0' : '#2b343b'} strokeWidth="0.004" />
        })
      })}
      {p.openings.map((o) => <OpeningMark key={o.id} o={o} p={p} edges={edges} />)}
      {dims && p.rooms.flatMap((r) => g.roomEdges(r)).map((e) => {
        if (e.len < 0.3) return null
        const q = g.add(g.add(e.a, e.dir, e.len / 2), e.n, -0.1), a = (Math.atan2(e.dir.z, e.dir.x) * 180) / Math.PI, flip = a > 91 || a <= -89 ? a + 180 : a
        return <text key={e.id} transform={`translate(${q.x} ${q.z}) rotate(${flip})`} fontSize="0.115" textAnchor="middle" dominantBaseline="middle" fill="#2459e0" stroke="#fff" strokeWidth="0.03" paintOrder="stroke">{cm(e.len).replace(' cm', '')}</text>
      })}
      {p.rooms.map((r) => { const q = g.centroid(r.corners), c = { x: q.x, z: q.z + (inst && p.items.some((i) => Math.hypot(i.x - q.x, i.z - q.z) < 0.4 && resolve(i.ref).gen === 'inst') ? 0.42 : 0) }; return <g key={r.id} textAnchor="middle" fill="#17212b" stroke="#fff" strokeWidth="0.05" paintOrder="stroke"><text x={c.x} y={c.z - 0.03} fontSize="0.17" fontWeight="600">{r.name}</text><text x={c.x} y={c.z + 0.16} fontSize="0.14">{m2(g.area(r.corners))}</text></g> })}
      {dims && <Overall b={outer(p, edges)} />}
      {dims && 'id' in p && <g transform={`translate(${b.x1 + m - 0.42} ${b.z0 - m + 0.42}) rotate(${p.north ?? 0})`}><path d="M0 -0.3 0.1 0.12 0 0.05 -0.1 0.12z" fill="#17212b" /><text y="0.29" fontSize="0.15" fontWeight="600" textAnchor="middle" transform={`rotate(${-(p.north ?? 0)} 0 0.24)`} fill="#17212b">Pn</text></g>}
      {inst && p.items.map((i) => { const r = resolve(i.ref); if (r.gen !== 'inst') return null; const f = g.front(i.rot), k = r.mount === 'wall' ? 0.16 : 0; return <g key={i.id} transform={`translate(${i.x + f.x * k} ${i.z + f.z * k})`}><circle r="0.115" fill="#fff" stroke={r.p.col} strokeWidth="0.02" /><text fontSize={r.p.sym.length > 2 ? 0.075 : 0.11} fontWeight="600" textAnchor="middle" dominantBaseline="central" fill="#17212b">{r.p.sym}</text></g> })}
    </svg>
  )
}

const outer = (p: VariantData | Project, edges: g.Edge[]) => g.bounds(edges.flatMap((e) => g.wallPieces(p.rooms, [], edges, e).flatMap((q) => q.poly)))

function Overall({ b }: { b: ReturnType<typeof g.bounds> }) {
  const y = b.z0 - 0.35, x = b.x0 - 0.35, st = { stroke: '#17212b', strokeWidth: 0.012 }
  return (
    <g fontSize="0.14" textAnchor="middle" fill="#17212b">
      <path d={`M${b.x0} ${y}H${b.x1}M${b.x0} ${y - 0.08}v.16M${b.x1} ${y - 0.08}v.16M${x} ${b.z0}V${b.z1}M${x - 0.08} ${b.z0}h.16M${x - 0.08} ${b.z1}h.16`} {...st} />
      <text x={(b.x0 + b.x1) / 2} y={y - 0.08}>{cm(b.x1 - b.x0)}</text>
      <text transform={`translate(${x - 0.08} ${(b.z0 + b.z1) / 2}) rotate(-90)`}>{cm(b.z1 - b.z0)}</text>
    </g>
  )
}

function OpeningMark({ o, p, edges }: { o: Opening; p: VariantData | Project; edges: g.Edge[] }) {
  const e = g.findEdge(p, o.wallId), t = openingType(o.type)
  if (!e) return null
  const th = g.thicknessAt(edges, e, o.offset), c = g.add(g.add(e.a, e.dir, o.offset), e.n, th / 2), w = o.w / 2, s = o.swing === 'in' ? 1 : -1, ink = { stroke: '#17212b', strokeWidth: 0.014, fill: 'none' }
  // lokalnie: x wzdłuż ściany, y do wnętrza pomieszczenia
  const inward = { x: -e.n.x, z: -e.n.z }, l = ledgeOf(o)
  return (
    <g transform={`matrix(${e.dir.x} ${e.dir.z} ${inward.x} ${inward.z} ${c.x} ${c.z})`}>
      <rect x={-w} y={-th / 2 - 0.004} width={o.w} height={th + 0.008} fill="#fff" />
      <path d={`M${-w} ${-th / 2}v${th}M${w} ${-th / 2}v${th}`} {...ink} />
      {t.kind === 'window' && <><path d={`M${-w} ${-th / 2}h${o.w}M${-w} ${th / 2}h${o.w}`} {...ink} /><path d={`M${-w} 0h${o.w}`} stroke="#4d8fc4" strokeWidth="0.03" /></>}
      {hasLedge(o) && <rect x={-w - l.side} y={th / 2} width={o.w + 2 * l.side} height={l.out} {...ink} strokeWidth={0.008} />}
      {t.kind === 'door' && t.slide && <path d={t.leaves === 2 ? `M${-o.w * 0.9} ${s * (th / 2 + 0.03)}h${o.w * 0.6}M${o.w * 0.9} ${s * (th / 2 + 0.03)}h${-o.w * 0.6}` : `M${o.hinge === 'l' ? -o.w * 1.2 : o.w * 0.2} ${t.pocket ? 0 : s * (th / 2 + 0.03)}h${o.w}`} {...ink} strokeWidth={0.035} stroke={t.pocket ? '#8b98a3' : '#17212b'} />}
      {t.kind === 'door' && !t.slide && Array.from({ length: t.leaves }, (_, i) => {
        const left = t.leaves === 2 ? i === 0 : o.hinge === 'l', d = left ? 1 : -1, r = (o.w - (t.side ?? 0)) / t.leaves / (t.fold ? 2 : 1), hx = -d * w, y = (s * th) / 2
        return <g key={i}><path d={`M${hx} ${y}v${s * r}`} {...ink} strokeWidth={0.035} /><path d={`M${hx} ${y + s * r}A${r} ${r} 0 0 ${d * s > 0 ? 0 : 1} ${hx + d * r} ${y}`} {...ink} strokeWidth={0.01} /></g>
      })}
    </g>
  )
}
