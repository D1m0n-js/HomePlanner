import polygonClipping from 'polygon-clipping'
import type { Corner, Item, Opening, Project, Room, Vec2 } from './types'
import { uid } from './types'

/*
 * Układ: x w prawo, z w dół (jak na ekranie w rzucie z góry), y w górę. Metry.
 * Narożniki pomieszczenia leżą na wewnętrznym licu ścian i są ułożone tak, że signedArea > 0,
 * dzięki czemu normalna zewnętrzna krawędzi to (dz, -dx).
 * Ściana „wspólna” powstaje wtedy, gdy dwie przeciwbieżne krawędzie dzieli odstęp mniejszy
 * niż suma ich grubości – odstęp jest wtedy faktyczną grubością tej ściany.
 */

export interface Edge {
  room: Room
  i: number
  id: string
  a: Vec2
  b: Vec2
  dir: Vec2
  n: Vec2
  len: number
  t: number
}

export const dot = (a: Vec2, b: Vec2) => a.x * b.x + a.z * b.z
export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, z: a.z - b.z })
export const add = (a: Vec2, b: Vec2, k = 1): Vec2 => ({ x: a.x + b.x * k, z: a.z + b.z * k })
export const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z)
const PAR = 0.9995

export function signedArea(p: Vec2[]) {
  let s = 0
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length]
    s += a.x * b.z - b.x * a.z
  }
  return s / 2
}
export const area = (p: Vec2[]) => Math.abs(signedArea(p))
export const perimeter = (p: Vec2[]) => p.reduce((s, a, i) => s + dist(a, p[(i + 1) % p.length]), 0)

export function centroid(p: Vec2[]): Vec2 {
  const A = signedArea(p)
  if (Math.abs(A) < 1e-9) return p[0]
  let x = 0, z = 0
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], c = a.x * b.z - b.x * a.z
    x += (a.x + b.x) * c
    z += (a.z + b.z) * c
  }
  return { x: x / (6 * A), z: z / (6 * A) }
}

export function pointInPoly(p: Vec2, poly: Vec2[]) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j]
    if (a.z > p.z !== b.z > p.z && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) inside = !inside
  }
  return inside
}

export function distToSegment(p: Vec2, a: Vec2, b: Vec2) {
  const d = sub(b, a), l2 = dot(d, d)
  const t = l2 ? Math.max(0, Math.min(1, dot(sub(p, a), d) / l2)) : 0
  return dist(p, add(a, d, t))
}

export function edgeAt(room: Room, i: number): Edge {
  const n = room.corners.length, c = room.corners[((i % n) + n) % n], b = room.corners[(((i + 1) % n) + n) % n]
  const len = dist(c, b) || 1e-9
  const dir = { x: (b.x - c.x) / len, z: (b.z - c.z) / len }
  return { room, i: ((i % n) + n) % n, id: c.wall.id, a: c, b, dir, n: { x: dir.z, z: -dir.x }, len, t: c.wall.thickness }
}
export const roomEdges = (room: Room) => room.corners.map((_, i) => edgeAt(room, i))
export const allEdges = (p: { rooms: Room[] }) => p.rooms.flatMap(roomEdges)
export const findEdge = (p: { rooms: Room[] }, wallId: string): Edge | undefined => {
  for (const r of p.rooms) {
    const i = r.corners.findIndex((c) => c.wall.id === wallId)
    if (i >= 0) return edgeAt(r, i)
  }
}

export interface Shared { edge: Edge; gap: number; u0: number; u1: number }

/** Krawędzie innych pomieszczeń tworzące z `e` jedną wspólną ścianę. u0/u1 – zakres wzdłuż `e`. */
export function sharedWith(edges: Edge[], e: Edge): Shared[] {
  const out: Shared[] = []
  for (const f of edges) {
    if (f.room.id === e.room.id || dot(e.dir, f.dir) > -PAR) continue
    const gap = dot(sub(f.a, e.a), e.n)
    if (gap < 0.005 || gap > e.t + f.t + 0.02) continue
    const u1 = Math.min(e.len, dot(sub(f.a, e.a), e.dir)), u0 = Math.max(0, dot(sub(f.b, e.a), e.dir))
    if (u1 - u0 > 0.02) out.push({ edge: f, gap, u0, u1 })
  }
  return out
}

/** Ściany, które naprawdę należą do dwóch pomieszczeń naraz. Pokój stojący obok, z własną ścianą, nie jest dołączony. */
export const joinedWith = (edges: Edge[], e: Edge) => sharedWith(edges, e).filter((s) => s.gap <= Math.max(e.t, s.edge.t) + 0.02)

/** Podłoga pod drzwiami i przejściami: pasy łączące pomieszczenia. Przy wspólnej ścianie każde z nich dochodzi do jej środka. */
export function doorFloors(rooms: Room[], openings: Opening[]): Map<string, Vec2[][]> {
  const edges = allEdges({ rooms }), out = new Map<string, Vec2[][]>()
  for (const e of edges) for (const c of cutsOn(openings, edges, e)) {
    if (c.y0 > 0.02) continue
    const mid = (c.u0 + c.u1) / 2, shared = sharedWith(edges, e).some((s) => mid >= s.u0 && mid <= s.u1), d = shared ? thicknessAt(edges, e, mid) / 2 : e.t
    const at = (u: number, k: number) => add(add(e.a, e.dir, u), e.n, k)
    out.set(e.room.id, [...(out.get(e.room.id) ?? []), [at(c.u0, 0), at(c.u0, d), at(c.u1, d), at(c.u1, 0)]])
  }
  return out
}

/** Faktyczna grubość ściany w punkcie u (przy ścianie wspólnej – odstęp między pomieszczeniami). */
export function thicknessAt(edges: Edge[], e: Edge, u: number) {
  const s = sharedWith(edges, e).filter((s) => u >= s.u0 - 1e-6 && u <= s.u1 + 1e-6)
  return s.length ? Math.min(...s.map((s) => s.gap)) : e.t
}

export interface Cut { id: string; u0: number; u1: number; y0: number; y1: number }

/** Otwory widoczne w ścianie – własne oraz te należące do sąsiada po drugiej stronie. */
export function cutsOn(openings: Opening[], edges: Edge[], e: Edge): Cut[] {
  const cuts: Cut[] = []
  const push = (o: Opening, u: number, max: number) => {
    const u0 = Math.max(0, u - o.w / 2), u1 = Math.min(e.len, u + o.w / 2)
    if (u1 - u0 > 0.01) cuts.push({ id: o.id, u0, u1, y0: Math.max(0, o.sill), y1: Math.min(max - 0.01, o.sill + o.h) })
  }
  for (const o of openings) if (o.wallId === e.id) push(o, o.offset, e.room.height)
  for (const s of sharedWith(edges, e))
    for (const o of openings)
      if (o.wallId === s.edge.id) push(o, dot(sub(add(s.edge.a, s.edge.dir, o.offset), e.a), e.dir), e.room.height)
  return cuts
}

/** Najmniejsza wysokość ściany na odcinku u0–u1. Obniżenie działa po obu stronach ściany wspólnej. */
export function wallTop(edges: Edge[], e: Edge, u0 = e.len / 2, u1 = u0) {
  let top = Math.min(e.room.height, wallOf(e).height ?? Infinity)
  for (const s of sharedWith(edges, e)) if (s.u0 <= u1 && s.u1 >= u0) top = Math.min(top, wallOf(s.edge).height ?? Infinity)
  return top
}
const wallOf = (e: Edge) => e.room.corners[e.i].wall

/** Obniżenia ściany zapisane tak jak otwory: brak materiału powyżej zadanej wysokości. */
export function heightCuts(edges: Edge[], e: Edge): Cut[] {
  const H = e.room.height, out: Cut[] = []
  const push = (u0: number, u1: number, h?: number) => { if (h !== undefined && h < H - 1e-3) out.push({ id: '', u0, u1, y0: h, y1: H }) }
  push(0, e.len, wallOf(e).height)
  for (const s of sharedWith(edges, e)) push(s.u0, s.u1, wallOf(s.edge).height)
  return out
}

/** Pełna powierzchnia ściany od strony pomieszczenia, bez otworów i obniżeń. */
export const wallArea = (openings: Opening[], edges: Edge[], e: Edge) =>
  wallBands(e.len, e.room.height, [...cutsOn(openings, edges, e), ...heightCuts(edges, e)]).reduce((s, b) => s + b.solid.reduce((q, [y0, y1]) => q + (y1 - y0) * (b.u1 - b.u0), 0), 0)

export interface Band { u0: number; u1: number; solid: [number, number][] }

/** Dzieli ścianę na pionowe pasy z listą pełnych odcinków wysokości. */
export function wallBands(len: number, height: number, cuts: Cut[]): Band[] {
  const us = [...new Set([0, len, ...cuts.flatMap((c) => [c.u0, c.u1])])].sort((a, b) => a - b)
  const bands: Band[] = []
  for (let k = 0; k < us.length - 1; k++) {
    const u0 = us[k], u1 = us[k + 1]
    if (u1 - u0 < 1e-4) continue
    const mid = (u0 + u1) / 2
    let solid: [number, number][] = [[0, height]]
    for (const c of cuts) {
      if (c.u0 > mid || c.u1 < mid) continue
      solid = solid.flatMap(([a, b]) => ([[a, Math.min(b, c.y0)], [Math.max(a, c.y1), b]] as [number, number][]).filter(([p, q]) => q - p > 1e-4))
    }
    bands.push({ u0, u1, solid })
  }
  return bands
}

/** Zewnętrzny punkt narożnika na początku krawędzi `e` (złączenie na ucios). */
function outerCorner(prev: Edge, e: Edge): Vec2 {
  const square = add(e.a, e.n, e.t)
  const cr = prev.dir.x * e.dir.z - prev.dir.z * e.dir.x
  if (Math.abs(cr) < 0.02) return square
  // punkt q: (q-a)·n1 = t1, (q-a)·n2 = t2
  const det = prev.n.x * e.n.z - prev.n.z * e.n.x
  const q = { x: (prev.t * e.n.z - e.t * prev.n.z) / det, z: (prev.n.x * e.t - e.n.x * prev.t) / det }
  return Math.hypot(q.x, q.z) > 4 * Math.max(prev.t, e.t) ? square : add(e.a, q)
}

type Ring = [number, number][]
export interface Piece { poly: Vec2[]; y0: number; y1: number }

/** Bryły ściany: obrysy w rzucie wraz z zakresem wysokości, przycięte do wnętrz innych pomieszczeń. */
export function wallPieces(rooms: Room[], openings: Opening[], edges: Edge[], e: Edge): Piece[] {
  const prev = edgeAt(e.room, e.i - 1), next = edgeAt(e.room, e.i + 1)
  const outA = outerCorner(prev, e), outB = outerCorner(e, next)
  const at = (u: number, t: number) => add(add(e.a, e.dir, u), e.n, t)
  const bands = wallBands(e.len, e.room.height, [...cutsOn(openings, edges, e), ...heightCuts(edges, e)])
  // przy ścianach różnej wysokości wyższa zabiera cały narożnik, żeby jej czoło nie kończyło się ukosem
  const turn = (p: Edge, q: Edge) => p.dir.x * q.dir.z - p.dir.z * q.dir.x
  const fill = (p: Edge, q: Edge, c: Vec2, mine: Edge, other: Edge) => {
    const k = turn(p, q)
    return Math.abs(k) < 0.02 ? [] : [k > 0 ? add(c, other.n, other.t) : add(c, mine.n, mine.t)]
  }
  const fillA = wallTop(edges, e, 0) > wallTop(edges, prev, prev.len) + 1e-3 ? fill(prev, e, e.a, e, prev) : []
  const fillB = wallTop(edges, e, e.len) > wallTop(edges, next, 0) + 1e-3 ? fill(e, next, e.b, e, next) : []
  const r = (v: number) => Math.round(v * 1e4) / 1e4
  const ring = (p: Vec2[]): Ring => p.map((q) => [r(q.x), r(q.z)])
  const others = rooms.filter((o) => o.id !== e.room.id)
  const out: Piece[] = []
  bands.forEach((b, k) => {
    const first = k === 0, last = k === bands.length - 1
    const quad = [first ? e.a : at(b.u0, 0), last ? e.b : at(b.u1, 0), ...(last ? [...fillB, outB] : [at(b.u1, e.t)]), ...(first ? [outA, ...fillA] : [at(b.u0, e.t)])]
    let polys: Vec2[][] = [quad]
    const box = bounds(quad)
    const clip = others.filter((o) => {
      const c = bounds(o.corners)
      return c.x0 < box.x1 && c.x1 > box.x0 && c.z0 < box.z1 && c.z1 > box.z0
    })
    if (clip.length) {
      try {
        polys = polygonClipping
          .difference([ring(quad)], ...clip.map((o) => [ring(o.corners)] as Ring[]))
          .map((pg) => pg[0].slice(0, -1).map(([x, z]) => ({ x, z })))
          .filter((pg) => area(pg) > 1e-5)
      } catch {
        polys = [quad]
      }
    }
    for (const poly of polys) for (const [y0, y1] of b.solid) out.push({ poly, y0, y1 })
  })
  return out
}

export function bounds(p: Vec2[]) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
  for (const q of p) {
    x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x)
    z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z)
  }
  return { x0, x1, z0, z1 }
}

export const projectBounds = (p: Project) => {
  const pts: Vec2[] = [...p.rooms.flatMap((r) => r.corners), ...p.items]
  return pts.length ? bounds(pts) : { x0: -3, x1: 3, z0: -3, z1: 3 }
}

export function intersectionArea(a: Vec2[], b: Vec2[]) {
  try {
    const r = polygonClipping.intersection([a.map((p) => [p.x, p.z]) as Ring], [b.map((p) => [p.x, p.z]) as Ring])
    return r.reduce((s, pg) => s + area(pg[0].map(([x, z]) => ({ x, z }))), 0)
  } catch {
    return 0
  }
}
export const overlappingRooms = (rooms: Room[], room: Room) =>
  rooms.filter((o) => o.id !== room.id && intersectionArea(o.corners, room.corners) > 0.02)

export const roomAt = (rooms: Room[], p: Vec2) => rooms.find((r) => pointInPoly(p, r.corners))

/* ---------- tworzenie i przekształcanie ---------- */

export function rectCorners(x: number, z: number, w: number, d: number, t: number | number[]): Corner[] {
  const th = (i: number) => (Array.isArray(t) ? t[i] : t)
  return [{ x, z }, { x: x + w, z }, { x: x + w, z: z + d }, { x, z: z + d }].map((p, i) => ({ ...p, wall: { id: uid(), thickness: th(i) } }))
}

export function polyCorners(pts: Vec2[], t: number): Corner[] {
  const p = signedArea(pts) < 0 ? [...pts].reverse() : pts
  return p.map((q) => ({ x: q.x, z: q.z, wall: { id: uid(), thickness: t } }))
}

export const translate = <T extends Vec2>(c: T[], d: Vec2): T[] => c.map((p) => ({ ...p, x: p.x + d.x, z: p.z + d.z }))

/** Obrót zgodny z rotation.y w three.js. */
export function rotatePt(p: Vec2, o: Vec2, a: number): Vec2 {
  const c = Math.cos(a), s = Math.sin(a), x = p.x - o.x, z = p.z - o.z
  return { x: o.x + x * c + z * s, z: o.z - x * s + z * c }
}

/** Kąt obrotu, który przeprowadza kierunek `from` na `to`. */
export const angleBetween = (from: Vec2, to: Vec2) => Math.atan2(from.z, from.x) - Math.atan2(to.z, to.x)

export type Align = 'start' | 'center' | 'end'

/** Ustawia obrys tak, by jego krawędź `own` przylegała do ściany `target` przez ścianę o grubości `gap`. */
export function attachCorners(corners: Corner[], own: number, target: Edge, gap: number, align: Align | number) {
  const n = corners.length
  const a = corners[own], b = corners[(own + 1) % n], len = dist(a, b)
  const dir = { x: (b.x - a.x) / len, z: (b.z - a.z) / len }
  const angle = angleBetween(dir, { x: -target.dir.x, z: -target.dir.z })
  const u = typeof align === 'number' ? align : align === 'start' ? 0 : align === 'end' ? target.len - len : (target.len - len) / 2
  // własna krawędź biegnie przeciwnie, więc jej początek wypada w u + len
  const goal = add(add(target.a, target.n, gap), target.dir, u + len)
  const origin = { x: a.x, z: a.z }
  const delta = sub(goal, origin)
  const move = (p: Vec2) => add(rotatePt(p, origin, angle), delta)
  return { corners: corners.map((c) => ({ ...c, ...move(c) })), move, angle }
}

/** Przesuwa ścianę równolegle; przy współliniowych sąsiadach tworzy uskok (np. do pokoju w kształcie L). */
export function moveEdge(corners: Corner[], i: number, delta: number): Corner[] | null {
  const n = corners.length
  const a = corners[i], b = corners[(i + 1) % n], p = corners[(i - 1 + n) % n], q = corners[(i + 2) % n]
  const unit = (v: Vec2) => { const l = Math.hypot(v.x, v.z) || 1; return { x: v.x / l, z: v.z / l } }
  const dir = unit(sub(b, a)), nrm = { x: dir.z, z: -dir.x }
  const slide = (pt: Vec2, d: Vec2) => (Math.abs(dot(d, nrm)) < 0.02 ? null : add(pt, d, delta / dot(d, nrm)))
  const na = slide(a, unit(sub(a, p))), nb = slide(b, unit(sub(q, b)))
  const out: Corner[] = []
  for (let k = 0; k < n; k++) {
    const c = corners[k]
    if (k === i) {
      if (na) out.push({ ...c, ...na })
      else out.push({ ...c, wall: { id: uid(), thickness: c.wall.thickness } }, { ...c, ...add(a, nrm, delta) })
    } else if (k === (i + 1) % n) {
      if (nb) out.push({ ...c, ...nb })
      else out.push({ x: b.x + nrm.x * delta, z: b.z + nrm.z * delta, wall: { id: uid(), thickness: a.wall.thickness } }, c)
    } else out.push(c)
  }
  // odrzuć ruch, który odwraca albo zgniata którąś ze ścian
  for (let k = 0; k < out.length; k++) {
    const c = out[k], d = out[(k + 1) % out.length]
    const old = corners.findIndex((o) => o.wall.id === c.wall.id)
    if (old < 0) continue
    if (dot(sub(d, c), sub(corners[(old + 1) % n], corners[old])) <= 0 || dist(c, d) < 0.1) return null
  }
  return signedArea(out) > 0.3 ? out : null
}

/** Po zmianie obrysu zachowuje położenie otworów w świecie (na ile pozwala nowa długość ściany). */
export function reanchorOpenings(openings: Opening[], before: Room, after: Room) {
  for (const o of openings) {
    const i = before.corners.findIndex((c) => c.wall.id === o.wallId)
    const j = after.corners.findIndex((c) => c.wall.id === o.wallId)
    if (i < 0 || j < 0) continue
    const e = edgeAt(before, i), f = edgeAt(after, j)
    o.offset = clampOffset(dot(sub(add(e.a, e.dir, o.offset), f.a), f.dir), o.w, f.len)
  }
}
export const clampOffset = (u: number, w: number, len: number) => (w >= len ? len / 2 : Math.max(w / 2, Math.min(len - w / 2, u)))

/** Zbiór krawędzi połączonych (także pośrednio) wspólną ścianą z `e`. */
export function sharedCluster(edges: Edge[], e: Edge): Edge[] {
  const seen = new Map([[e.id, e]]), queue = [e]
  while (queue.length) for (const s of joinedWith(edges, queue.pop()!)) if (!seen.has(s.edge.id)) { seen.set(s.edge.id, s.edge); queue.push(s.edge) }
  return [...seen.values()]
}

/**
 * Przesuwa pomieszczenia dołączone do ściany `e` (także pośrednio) i leżące za nią o `delta` wzdłuż jej normalnej.
 * Pomieszczenia stojące osobno zostają na miejscu.
 * `sync` wyrównuje grubości równoległych ścian, które się przy tym rozsunęły (zmiana grubości, nie wymiaru pokoju).
 */
export function pushBeyond(p: Project, e: Edge, delta: number, sync = true) {
  const n = { ...e.n }, a = { x: e.a.x, z: e.a.z }, side = (q: Vec2) => dot(sub(q, a), n)
  const beyond = new Set(p.rooms.filter((r) => r.id !== e.room.id && r.corners.every((c) => side(c) > 0.001)).map((r) => r.id))
  const edges = allEdges(p), near = sync ? sharedWith : joinedWith, moved = new Set<string>(), queue = [e]
  while (queue.length) for (const s of near(edges, queue.pop()!)) {
    const r = s.edge.room
    if (beyond.has(r.id) && !moved.has(r.id)) { moved.add(r.id); queue.push(...edges.filter((f) => f.room.id === r.id)) }
  }
  if (!moved.size) return
  const pairs: [string, string, number][] = []
  if (sync) for (const f of edges) {
    if (moved.has(f.room.id) || dot(f.n, n) < PAR) continue
    for (const s of sharedWith(edges, f)) if (moved.has(s.edge.room.id)) pairs.push([f.id, s.edge.id, s.gap + delta])
  }
  for (const it of p.items) {
    const r = roomAt(p.rooms, it)
    if (r && moved.has(r.id)) { it.x += n.x * delta; it.z += n.z * delta }
  }
  for (const r of p.rooms) if (moved.has(r.id)) for (const c of r.corners) { c.x += n.x * delta; c.z += n.z * delta }
  for (const [f, g, t] of pairs) for (const r of p.rooms) for (const c of r.corners) if (c.wall.id === f || c.wall.id === g) c.wall.thickness = Math.max(0.03, t)
}

/* ---------- przyciąganie ---------- */

/** Korekta położenia przeciąganego pomieszczenia: dosuwa do ścian sąsiadów i wyrównuje lica. */
export function snapRoom(rooms: Room[], id: string, corners: Corner[], reach = 0.3): { delta: Vec2; hits: string[] } {
  const me: Room = { ...rooms.find((r) => r.id === id)!, corners }
  const others = rooms.filter((r) => r.id !== id).flatMap(roomEdges)
  let delta: Vec2 = { x: 0, z: 0 }, first: Vec2 | null = null
  const hits: string[] = []
  for (let pass = 0; pass < 2; pass++) {
    let best: { d: number; k: number; n: Vec2; id?: string } | null = null
    for (const e0 of roomEdges(me)) {
      const a = add(e0.a, delta), b = add(e0.b, delta)
      if (first && Math.abs(dot(first, e0.n)) > 0.05) continue
      for (const f of others) {
        const c = dot(e0.dir, f.dir)
        const off = dot(sub(f.a, a), e0.n)
        if (c < -PAR) {
          const k = off - Math.max(e0.t, f.t)
          const lo = Math.max(0, Math.min(dot(sub(f.a, a), e0.dir), dot(sub(f.b, a), e0.dir)))
          const hi = Math.min(dist(a, b), Math.max(dot(sub(f.a, a), e0.dir), dot(sub(f.b, a), e0.dir)))
          if (Math.abs(k) < reach && hi - lo > 0.1) { const w = Math.abs(k) * 0.6; if (!best || w < best.d) best = { d: w, k, n: e0.n, id: f.id } }
        } else if (c > PAR && Math.abs(off) < reach * 0.6) {
          const near = Math.min(dist(a, f.b), dist(b, f.a), dist(a, f.a), dist(b, f.b)) < 1.5
          if (near && (!best || Math.abs(off) < best.d)) best = { d: Math.abs(off), k: off, n: e0.n }
        }
      }
    }
    if (!best) break
    delta = add(delta, best.n, best.k)
    first = best.n
    if (best.id) hits.push(best.id)
  }
  return { delta, hits }
}

export const itemCorners = (it: Pick<Item, 'x' | 'z' | 'w' | 'd' | 'rot'>): Vec2[] =>
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => rotatePt({ x: it.x + (sx * it.w) / 2, z: it.z + (sz * it.d) / 2 }, it, it.rot))

export const front = (rot: number): Vec2 => ({ x: Math.sin(rot), z: Math.cos(rot) })
export const rotFacing = (d: Vec2) => Math.atan2(d.x, d.z)

type Box = Pick<Item, 'id' | 'x' | 'y' | 'z' | 'w' | 'd' | 'h' | 'rot'>

/** Przyciąga mebel plecami do ściany (z obrotem), bokami do ścian prostopadłych i do sąsiednich mebli. */
export function snapItem(p: Project, it: Box, p0: Vec2, opts: { rotate: boolean; ref?: Item[] }): { x: number; z: number; rot: number } {
  const room = roomAt(p.rooms, p0)
  let pos: Vec2 = { ...p0 }, rot = it.rot
  let wall: Edge | null = null
  if (room) {
    let best = 0.3
    for (const e of roomEdges(room)) {
      const rel = sub(p0, e.a), u = dot(rel, e.dir)
      if (u < -0.2 || u > e.len + 0.2) continue
      const depth = -dot(rel, e.n)
      const f = front(rot), back = Math.abs(dot(f, e.n)) > 0.7 ? it.d / 2 : it.w / 2
      const g = Math.min(Math.abs(depth - back), Math.abs(depth - it.d / 2))
      if (g < best || (depth < back && depth < best)) { best = Math.min(g, depth); wall = e }
    }
    if (wall) {
      const inward = { x: -wall.n.x, z: -wall.n.z }
      if (opts.rotate) rot = rotFacing(inward)
      const half = Math.abs(dot(front(rot), wall.n)) > 0.7 ? it.d / 2 : it.w / 2
      const rel = sub(pos, wall.a)
      pos = add(pos, inward, half + dot(rel, wall.n))
    }
  }
  // ściany prostopadłe
  const locked: Vec2[] = wall ? [wall.n] : []
  if (room) {
    for (const e of roomEdges(room)) {
      if (locked.some((n) => Math.abs(dot(n, e.n)) > 0.05)) continue
      const along = Math.abs(dot(front(rot), e.n))
      if (along > 0.02 && along < 0.98) continue
      const half = along > 0.5 ? it.d / 2 : it.w / 2
      const u = dot(sub(pos, e.a), e.dir)
      if (u < 0 || u > e.len) continue
      const gap = -dot(sub(pos, e.a), e.n) - half
      if (gap < 0.12 && gap > -half) { pos = add(pos, e.n, gap); locked.push(e.n) }
    }
  }
  // sąsiednie meble
  const ax = front(rot + Math.PI / 2), az = front(rot)
  for (const [axis, half, other, otherHalf] of [[ax, it.w / 2, az, it.d / 2], [az, it.d / 2, ax, it.w / 2]] as [Vec2, number, Vec2, number][]) {
    if (locked.some((n) => Math.abs(dot(n, axis)) > 0.05)) continue
    let best: number | null = null
    for (const o of opts.ref ?? p.items) {
      if (o.id === it.id) continue
      const c = Math.abs(dot(front(o.rot), az))
      if (c > 0.02 && c < 0.98) continue
      if (o.y >= it.y + it.h || o.y + o.h <= it.y) continue
      const oh = c > 0.5 === (axis === ax) ? o.w / 2 : o.d / 2, ooh = c > 0.5 === (axis === ax) ? o.d / 2 : o.w / 2
      const du = dot(sub(o, pos), axis), dv = Math.abs(dot(sub(o, pos), other))
      if (dv > otherHalf + ooh + 0.05) continue
      const cand = [du - oh - half, du + oh + half]
      if (dv > otherHalf + ooh - 0.05) cand.push(du - oh + half, du + oh - half)
      for (const k of cand) if (Math.abs(k) < 0.09 && (best === null || Math.abs(k) < Math.abs(best))) best = k
    }
    if (best !== null) pos = add(pos, axis, best)
  }
  return { ...pos, rot }
}

/** Najbliższa ściana względem punktu na rzucie. */
export function nearestWall(p: { rooms: Room[] }, q: Vec2, max = 0.6): { edge: Edge; u: number; d: number } | null {
  let best: { edge: Edge; u: number; d: number } | null = null
  for (const e of allEdges(p)) {
    const d = distToSegment(q, add(e.a, e.n, e.t / 2), add(e.b, e.n, e.t / 2))
    if (d < max && (!best || d < best.d - 1e-6)) best = { edge: e, u: dot(sub(q, e.a), e.dir), d }
  }
  return best
}

/** Odległości mebla od ścian pomieszczenia: lewo, prawo, tył, przód (w układzie mebla). */
export function wallDistances(p: Project, it: Item): { from: Vec2; to: Vec2; d: number }[] {
  const room = roomAt(p.rooms, it)
  if (!room) return []
  const out: { from: Vec2; to: Vec2; d: number }[] = []
  for (let k = 0; k < 4; k++) {
    const dir = front(it.rot + (k * Math.PI) / 2)
    const from = add(it, dir, k % 2 ? it.w / 2 : it.d / 2)
    let best = Infinity
    for (const e of roomEdges(room)) {
      const dn = dot(dir, e.n)
      if (dn < 1e-3) continue
      const s = dot(sub(e.a, from), e.n) / dn
      const u = dot(sub(add(from, dir, s), e.a), e.dir)
      if (s > -0.001 && u >= -0.001 && u <= e.len + 0.001) best = Math.min(best, s)
    }
    if (best < Infinity && best > 0.01) out.push({ from, to: add(from, dir, best), d: best })
  }
  return out
}
