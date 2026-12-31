import polygonClipping from 'polygon-clipping'
import { itemName, itemParams, resolve } from '../catalog/items'
import * as g from './geometry'
import { openingType } from './openings'
import { OPEN_CELLS } from './layout'
import type { Item, Opening, Project, Room, Vec2 } from './types'

/* Kontrola układu: meble nachodzące na siebie, zastawione drzwi, ciasne przejścia. */

export interface Issue { id: string; bad: boolean; text: string; items: string[]; opening?: string; room?: string; at: Vec2 }

/** Elementy, które mogą zajmować to samo miejsce co inne. */
const LOOSE = new Set(['rug', 'curtain', 'blind', 'picture', 'inst', 'drain', 'faucet', 'showerset', 'bathacc', 'splash', 'wallpanel'])
const SEATS = new Set(['chair', 'shell', 'officechair', 'pouf'])
const TABLES = new Set(['table', 'desk', 'island', 'worktop'])
const HOLDERS = new Set(['shelf', 'cabinet', 'wallshelf', 'hooks', 'clothesrail'])
/** Wolne miejsce potrzebne z przodu, w metrach. */
const FRONT: Record<string, number> = { cabinet: 0.5, hallseat: 0.5, kitchen: 0.6, fridge: 0.6, cooker: 0.6, washer: 0.5, wc: 0.45, bidet: 0.45, vanity: 0.5, washbasin: 0.5, shower: 0.5 }

const quad = (it: Item, x0: number, x1: number, z0: number, z1: number): Vec2[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => g.rotatePt({ x: it.x + x, z: it.z + z }, it, it.rot))

/** Obrys mebla w rzucie; narożniki i szafki narożne to dwa prostokąty zamiast pełnego obrysu. `cut` zmniejsza go z każdej strony. */
export function footprint(it: Item, cut = 0): Vec2[][] {
  const { gen } = resolve(it.ref), p = itemParams(it), w = it.w / 2, d = it.d / 2, c = Math.min(cut, w * 0.9, d * 0.9)
  if (gen === 'sofa' && p.chaise) {
    const arm = p.arm ?? 0.18, n = p.seats ?? Math.max(1, Math.round((it.w - 2 * arm) / 0.72)), sw = (it.w - 2 * arm) / n, k = p.side ?? 1, x = [k * (w - arm - sw), k * (w - arm)].sort((a, b) => a - b), D = p.main ?? 0.9
    return [quad(it, -w + c, w - c, -d + c, -d + D - c), quad(it, x[0] + c, x[1] - c, -d + c, d - c)]
  }
  if (gen === 'kitchen' && p.corner) { const a = p.corner + 0.015; return [quad(it, -w + c, w - c, -d + c, -d + a - c), quad(it, -w + c, -w + a - c, -d + c, d - c)] }
  if (gen === 'lamp' && p.kind === 'arc') return [quad(it, -w + c, -w + 0.3 - c, -0.15 + c, 0.15 - c)]
  // okrągłe blaty i donice (bez liści, które można odgiąć)
  if ((p.round && gen !== 'mirror') || gen === 'pouf' || gen === 'plant') { const k = gen === 'plant' ? 0.45 : 1; return [Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * 2 * Math.PI; return g.rotatePt({ x: it.x + Math.cos(a) * (w * k - c), z: it.z + Math.sin(a) * (d * k - c) }, it, it.rot) })] }
  return [quad(it, -w + c, w - c, -d + c, d - c)]
}

const hits = (a: Vec2[][], b: Vec2[][], min = 1e-4) => a.some((p) => b.some((q) => {
  const x = g.bounds(p), y = g.bounds(q)
  return x.x0 < y.x1 && x.x1 > y.x0 && x.z0 < y.z1 && x.z1 > y.z0 && g.intersectionArea(p, q) > min
}))
const mid = (a: Vec2, b: Vec2): Vec2 => ({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 })

/** Pole ruchu skrzydeł (albo miejsce, w które odsuwa się skrzydło przesuwne). */
export function doorZone(p: Project, edges: g.Edge[], o: Opening): Vec2[][] {
  const e = g.findEdge(p, o.wallId), t = openingType(o.type)
  if (!e || t.kind !== 'door') return []
  const th = g.thicknessAt(edges, e, o.offset), s = o.swing === 'in' ? 1 : -1
  // lokalnie: x wzdłuż ściany, z do wnętrza
  const at = (x: number, z: number) => g.add(g.add(e.a, e.dir, o.offset + x), e.n, th / 2 - z)
  if (t.pocket) return []
  if (t.slide) {
    const z = s * (th / 2 + 0.02), z1 = s * (th / 2 + 0.07), box = (a: number, b: number) => [at(a, z), at(b, z), at(b, z1), at(a, z1)]
    if (t.leaves === 2) return [box(-o.w, o.w)]
    return [o.hinge === 'l' ? box(-o.w * 1.45, o.w / 2) : box(-o.w / 2, o.w * 1.45)]
  }
  const lw = (o.w - (t.side ?? 0)) / t.leaves / (t.fold ? 2 : 1) - 0.03
  return Array.from({ length: t.leaves }, (_, i) => {
    const left = t.leaves === 2 ? i === 0 : o.hinge === 'l', d = left ? 1 : -1, hx = (-d * o.w) / 2
    return [[0, 0.03] as const, ...Array.from({ length: 9 }, (_, k) => { const a = (k / 8) * (Math.PI / 2); return [Math.cos(a) * lw, 0.03 + Math.sin(a) * lw] as const })].map(([x, z]) => at(hx + d * x, s * (th / 2 + z)))
  })
}

/** Najszersza droga między dwoma otworami pomieszczenia: szerokość i najwęższe miejsce. */
function widest(room: Room, solid: [Vec2, Vec2][], blocks: Vec2[][], from: Vec2, to: Vec2, step = 0.08) {
  const b = g.bounds(room.corners), nx = Math.ceil((b.x1 - b.x0) / step) + 1, nz = Math.ceil((b.z1 - b.z0) / step) + 1
  if (nx * nz > 40000) return null
  const free = new Float64Array(nx * nz).fill(-1), pt = (i: number): Vec2 => ({ x: b.x0 + (i % nx) * step, z: b.z0 + Math.floor(i / nx) * step })
  const clear = (i: number) => {
    if (free[i] >= 0) return free[i]
    const q = pt(i)
    let d = g.pointInPoly(q, room.corners) || Math.min(g.dist(q, from), g.dist(q, to)) < 0.12 ? 9 : 0
    if (d) for (const [a, c] of solid) d = Math.min(d, g.distToSegment(q, a, c))
    if (d) for (const poly of blocks) { if (g.pointInPoly(q, poly)) { d = 0; break } for (let k = 0; k < poly.length; k++) d = Math.min(d, g.distToSegment(q, poly[k], poly[(k + 1) % poly.length])) }
    return (free[i] = d)
  }
  const cell = (q: Vec2) => Math.max(0, Math.min(nx - 1, Math.round((q.x - b.x0) / step))) + nx * Math.max(0, Math.min(nz - 1, Math.round((q.z - b.z0) / step)))
  const s = cell(from), t = cell(to), best = new Float64Array(nx * nz), narrow = new Int32Array(nx * nz).fill(s)
  // kubełki co 1 cm zamiast kopca
  const buckets: number[][] = Array.from({ length: 101 }, () => []), key = (v: number) => Math.max(0, Math.min(100, Math.floor(v * 100)))
  best[s] = clear(s); buckets[key(best[s])].push(s)
  for (let k = 100; k > 0; k--) while (buckets[k].length) {
    const i = buckets[k].pop()!
    if (key(best[i]) !== k) continue
    if (i === t) return { w: best[i] * 2, at: pt(narrow[i]) }
    const x = i % nx, z = Math.floor(i / nx)
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      if ((!dx && !dz) || x + dx < 0 || z + dz < 0 || x + dx >= nx || z + dz >= nz) continue
      const j = i + dx + dz * nx, c = clear(j), v = Math.min(best[i], c)
      if (v > best[j] + 1e-6) { best[j] = v; narrow[j] = c < best[i] ? j : narrow[i]; buckets[key(v)].push(j) }
    }
  }
  return { w: 0, at: mid(from, to) }
}

export const MIN_PASS = 0.6

export function findIssues(p: Project): Issue[] {
  const out: Issue[] = [], edges = g.allEdges(p), name = (i: Item) => `„${itemName(i)}”`
  const list = p.items.map((it) => { const r = resolve(it.ref); return { it, gen: r.gen, mount: r.mount, foot: footprint(it, 0.012), seat: SEATS.has(r.gen) || itemParams(it).kind === 'bench' } }).filter((x) => !LOOSE.has(x.gen))
  const over = (a: Item, y0: number, y1: number) => a.y < y1 - 0.02 && a.y + a.h > y0 + 0.02

  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j]
    if (!over(a.it, b.it.y, b.it.y + b.it.h) || (a.it.group && a.it.group === b.it.group)) continue
    if (g.dist(a.it, b.it) > (Math.hypot(a.it.w, a.it.d) + Math.hypot(b.it.w, b.it.d)) / 2) continue
    if ((a.seat && TABLES.has(b.gen)) || (b.seat && TABLES.has(a.gen))) continue
    if ((a.mount === 'surface' && HOLDERS.has(b.gen)) || (b.mount === 'surface' && HOLDERS.has(a.gen))) continue
    if (hits(a.foot, b.foot)) out.push({ id: `c${a.it.id}${b.it.id}`, bad: true, text: `${name(a.it)} nachodzi na ${name(b.it)}`, items: [a.it.id, b.it.id], at: mid(a.it, b.it) })
  }

  for (const { it, foot, mount } of list) {
    const room = g.roomAt(p.rooms, it)
    if (!room || mount === 'ceiling' || (it.y > 0.3 && Math.max(it.w, it.d) < 0.5)) continue // drobiazgi na parapecie wchodzą we wnękę
    let outside = 0
    try { outside = foot.reduce((s, f) => s + polygonClipping.difference([f.map((q) => [q.x, q.z] as [number, number])], [room.corners.map((q) => [q.x, q.z] as [number, number])]).reduce((q, pg) => q + g.area(pg[0].map(([x, z]) => ({ x, z }))), 0), 0) } catch { /* obrys zdegenerowany */ }
    if (outside > 0.002) out.push({ id: `w${it.id}`, bad: true, text: `${name(it)} wchodzi w ścianę`, items: [it.id], room: room.id, at: it })
  }

  for (const o of p.openings) {
    const zone = doorZone(p, edges, o)
    if (!zone.length) continue
    const top = o.sill + o.h, hit = list.filter(({ it, foot }) => over(it, 0.03, top) && hits(foot, zone, 0.002))
    const e = g.findEdge(p, o.wallId)!
    if (hit.length) out.push({ id: `d${o.id}`, bad: true, text: `${openingType(o.type).name} (${e.room.name}): skrzydło zahacza o ${hit.map((h) => name(h.it)).join(', ')}`, items: hit.map((h) => h.it.id), opening: o.id, at: g.centroid(zone[0]) })
  }

  for (const a of list) {
    const need = FRONT[a.gen], prm = itemParams(a.it)
    if (!need || a.it.y > 1.2 || (a.gen === 'cabinet' && String(prm.layout ?? '').split(/[|,]/).every((x) => OPEN_CELLS.includes(x[0]))) || prm.corner) continue
    const zone = [quad(a.it, -a.it.w / 2 + 0.04, a.it.w / 2 - 0.04, a.it.d / 2 + 0.02, a.it.d / 2 + need)], room = g.roomAt(p.rooms, a.it)
    const hit = list.find((b) => b !== a && !b.seat && !(a.it.group && a.it.group === b.it.group) && over(b.it, a.it.y, a.it.y + a.it.h) && hits(zone, b.foot, 0.004))
    const wall = room && zone[0].slice(2).some((q) => !g.pointInPoly(q, room.corners)) && !!g.roomAt(p.rooms, a.it) && zone[0].slice(2).some((q) => !g.roomAt(p.rooms, q))
    if (hit || wall) out.push({ id: `f${a.it.id}`, bad: false, text: `Przed ${name(a.it)} jest mniej niż ${Math.round(need * 100)} cm wolnego miejsca${hit ? ` (${name(hit.it)})` : ''}`, items: [a.it.id], at: g.centroid(zone[0]) })
  }

  for (const room of p.rooms) {
    const doors: Vec2[] = [], solid: [Vec2, Vec2][] = []
    for (const e of g.roomEdges(room)) {
      const cuts = g.cutsOn(p.openings, edges, e).filter((c) => c.y0 < 0.1 && c.y1 > 1.8 && c.u1 - c.u0 > 0.5).sort((a, b) => a.u0 - b.u0)
      let u = 0
      for (const c of cuts) { if (c.u0 > u) solid.push([g.add(e.a, e.dir, u), g.add(e.a, e.dir, c.u0)]); u = Math.max(u, c.u1); doors.push(g.add(e.a, e.dir, (c.u0 + c.u1) / 2)) }
      if (u < e.len) solid.push([g.add(e.a, e.dir, u), e.b])
    }
    if (!doors.length) continue
    const blocks = list.filter(({ it, seat }) => !seat && over(it, 0.1, 1.9) && g.roomAt(p.rooms, it)?.id === room.id).flatMap(({ it }) => footprint(it))
    for (let i = 1; i < doors.length; i++) {
      const r = widest(room, solid, blocks, doors[0], doors[i])
      if (r && r.w < MIN_PASS - 0.04) out.push({ id: `p${room.id}${i}`, bad: r.w < 0.4, text: r.w < 0.1 ? `${room.name}: meble odcinają jedno z przejść` : `${room.name}: przejście między drzwiami ma w najwęższym miejscu ok. ${Math.round(r.w * 20) * 5} cm`, items: [], room: room.id, at: r.at })
    }
  }
  return out.sort((a, b) => Number(b.bad) - Number(a.bad))
}
