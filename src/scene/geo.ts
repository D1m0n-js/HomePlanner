import * as THREE from 'three'
import { getTexture } from '../catalog/textures'
import * as g from '../model/geometry'
import { hasSkirt, skirtOf, skirtProfile } from '../model/skirting'
import type { Finish, Opening, Room, Vec2 } from '../model/types'

class Tris {
  p: number[] = []; n: number[] = []; uv: number[] = []
  quad(a: number[], b: number[], c: number[], d: number[], n: number[], uv: number[][]) {
    for (const [v, t] of [[a, uv[0]], [b, uv[1]], [c, uv[2]], [a, uv[0]], [c, uv[2]], [d, uv[3]]]) { this.p.push(...v); this.n.push(...n); this.uv.push(...t) }
  }
  cap(poly: Vec2[], y: number, up: boolean, uv: (v: Vec2) => number[] = (v) => [v.x, v.z]) {
    const pts = poly.map((q) => new THREE.Vector2(q.x, q.z))
    for (const t of THREE.ShapeUtils.triangulateShape(pts, [])) {
      const v = t.map((i) => poly[i])
      const pos = g.signedArea(v) > 0
      for (const q of pos === up ? [v[0], v[2], v[1]] : v) { this.p.push(q.x, y, q.z); this.n.push(0, up ? 1 : -1, 0); this.uv.push(...uv(q)) }
    }
  }
  build() {
    const b = new THREE.BufferGeometry()
    b.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3))
    b.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3))
    b.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    return b
  }
}

/** Współrzędne tekstury liczone w metrach, więc wzór ma rzeczywisty rozmiar na każdej powierzchni. */
function uvFor(tex: string | undefined, rot = 0, scale = 1) {
  const t = tex ? getTexture(tex) : null
  if (!t) return (u: number, v: number) => [u, v]
  const a = ((rot + t.rot) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a)
  return (u: number, v: number) => [(u * c - v * s) / (t.size[0] * scale), (u * s + v * c) / (t.size[1] * scale)]
}

export interface WallGeo {
  id: string
  roomId: string
  body: THREE.BufferGeometry
  cap: THREE.BufferGeometry
  paint: THREE.BufferGeometry
  tiled: THREE.BufferGeometry
  /** pasek pod sufitem */
  band: THREE.BufferGeometry
  skirting: THREE.BufferGeometry
  mid: Vec2
  n: Vec2
  finish: Finish
  skirtColor: string
  bandColor: string
  cuts: string[]
  /** ścianka niepełna na całej długości – niczego nie zasłania */
  low: boolean
  /** pomieszczenia po drugiej stronie */
  across: string[]
}

/** O ile skrócić listwę na jednostkę odsunięcia od ściany: 1 w zwykłym narożniku, -1 (wydłużenie) w wypukłym. */
function miterAt(room: Room, i: number) {
  const c = room.corners, n = c.length, p = c[i], a = c[(i + n - 1) % n], b = c[(i + 1) % n]
  if (!hasSkirt(room, a.wall) || !hasSkirt(room, p.wall)) return 0
  const d0 = g.sub(p, a), d1 = g.sub(b, p), turn = Math.atan2(d0.x * d1.z - d0.z * d1.x, g.dot(d0, d1))
  return Math.max(-3, Math.min(3, Math.tan(turn / 2)))
}

export function buildWalls(rooms: Room[], openings: Opening[], maxH: number, plan: boolean): WallGeo[] {
  const edges = g.allEdges({ rooms })
  return edges.map((e) => {
    const side = new Tris(), cap = new Tris(), paint = new Tris(), tiled = new Tris(), band = new Tris(), sk = new Tris()
    const H = e.room.height, top = Math.min(H, maxH), cuts = g.cutsOn(openings, edges, e), lower = g.heightCuts(edges, e)
    for (const pc of g.wallPieces(rooms, openings, edges, e)) {
      const c = g.centroid(pc.poly), u = Math.max(0, Math.min(e.len, g.dot(g.sub(c, e.a), e.dir)))
      const partial = pc.y0 === 0 && lower.some((q) => u >= q.u0 && u <= q.u1 && Math.abs(q.y0 - pc.y1) < 1e-3)
      if (plan && !partial && pc.y1 - pc.y0 < H - 0.01) continue // w rzucie otwory pokazują symbole
      const y0 = pc.y0, y1 = Math.min(pc.y1, top)
      if (y1 - y0 < 0.001) continue
      const poly = g.signedArea(pc.poly) > 0 ? pc.poly : [...pc.poly].reverse()
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length], L = g.dist(a, b)
        if (L < 1e-4) continue
        const n = [(b.z - a.z) / L, 0, -(b.x - a.x) / L]
        side.quad([a.x, y0, a.z], [a.x, y1, a.z], [b.x, y1, b.z], [b.x, y0, b.z], n, [[0, y0], [0, y1], [L, y1], [L, y0]])
      }
      ;(y1 >= top - 0.001 ? cap : side).cap(poly, y1, true)
      if (y0 > 0.01) side.cap(poly, y0, false)
    }
    const f = e.room.wallFinish, finish = e.a && (e.room.corners[e.i].wall.finish ?? f)
    const uv = uvFor(finish.tex, finish.rot, finish.scale), split = finish.tex ? finish.texHeight ?? H : 0
    const strip = e.room.band, edge = strip ? H - Math.min(strip.h, H) : H // powyżej tej wysokości biegnie pasek
    const at = (u: number, y: number, off: number) => [e.a.x + e.dir.x * u - e.n.x * off, y, e.a.z + e.dir.z * u - e.n.z * off]
    const wall = e.room.corners[e.i].wall, skirt = skirtOf(e.room), prof = skirtProfile(skirt), n = e.room.corners.length
    const skUv = skirt.color.startsWith('tex:') ? uvFor(skirt.color.slice(4)) : (u: number, v: number) => [u / 1.6, v / 0.8]
    const miter = [miterAt(e.room, e.i), miterAt(e.room, (e.i + 1) % n)]
    const inward = [-e.n.x, 0, -e.n.z]
    const rect = (t: Tris, u0: number, u1: number, y0: number, y1: number, off: number) =>
      t.quad(at(u0, y0, off), at(u1, y0, off), at(u1, y1, off), at(u0, y1, off), inward, [[u0, y0], [u1, y0], [u1, y1], [u0, y1]].map(([a, b]) => uv(a, b)))
    if (!plan) for (const b of g.wallBands(e.len, H, [...cuts, ...lower])) for (const [s0, s1] of b.solid) {
      const y0 = s0, y1 = Math.min(s1, top)
      if (y1 - y0 < 0.001) continue
      const yw = Math.min(y1, edge)
      if (Math.min(yw, split) > y0) rect(tiled, b.u0, b.u1, y0, Math.min(yw, split), 0.002)
      if (Math.max(y0, split) < yw) rect(paint, b.u0, b.u1, Math.max(y0, split), yw, 0.002)
      if (y1 - Math.max(y0, edge) > 0.0005) rect(band, b.u0, b.u1, Math.max(y0, edge), y1, 0.002)
      if (hasSkirt(e.room, wall) && y0 === 0 && y1 > skirt.h + 0.01) {
        // w narożnikach listwy schodzą się pod kątem, także na narożnikach wypukłych
        const uAt = (end: 0 | 1, off: number) => (end ? b.u1 - (b.u1 > e.len - 1e-3 ? off * miter[1] : 0) : b.u0 + (b.u0 < 1e-3 ? off * miter[0] : 0))
        for (let i = 1, v = 0; i < prof.length; i++) {
          const [o0, h0] = prof[i - 1], [o1, h1] = prof[i], L = Math.hypot(o1 - o0, h1 - h0)
          if (L < 1e-6) continue
          const pts: [number, number, number, number][] = [[uAt(0, o0), h0, o0, v], [uAt(1, o0), h0, o0, v], [uAt(1, o1), h1, o1, v + L], [uAt(0, o1), h1, o1, v + L]]
          const [p0, p1, p2, p3] = pts.map(([u, y, off]) => at(u, y, off)), k = (h1 - h0) / L
          sk.quad(p0, p1, p2, p3, [inward[0] * k, (o0 - o1) / L, inward[2] * k], pts.map(([u, , , w]) => skUv(u, w)))
          if (h1 - h0 > 1e-6) for (const end of [0, 1] as const) {
            const q = [[0, h0], [o0, h0], [o1, h1], [0, h1]].map(([off, y]) => ({ p: at(uAt(end, off), y, off), uv: skUv(off, y) })), s = end ? 1 : -1, o = end ? [q[1], q[0], q[3], q[2]] : q
            sk.quad(o[0].p, o[1].p, o[2].p, o[3].p, [e.dir.x * s, 0, e.dir.z * s], o.map((x) => x.uv))
          }
          v += L
        }
      }
    }
    return {
      id: e.id, roomId: e.room.id, body: side.build(), cap: cap.build(), paint: paint.build(), tiled: tiled.build(), band: band.build(), bandColor: strip?.color ?? '#ffffff', skirting: sk.build(),
      mid: g.add(e.a, e.dir, e.len / 2), n: e.n, finish, skirtColor: skirt.color, cuts: cuts.map((c) => c.id), low: lower.some((c) => c.u0 < 0.01 && c.u1 > e.len - 0.01 && c.y0 <= 1.4), across: g.sharedWith(edges, e).map((s) => s.edge.room.id),
    }
  })
}

export function floorGeo(room: Room, doors: Vec2[][] = []) {
  const t = new Tris(), uv = uvFor(room.floor.tex, room.floor.rot, room.floor.scale)
  for (const poly of [room.corners, ...doors]) t.cap(poly, 0, true, (v) => uv(v.x, v.z))
  return t.build()
}
export function ceilingGeo(room: Room) {
  const t = new Tris()
  t.cap(room.corners, room.height, false)
  return t.build()
}

const texMats = new Map<string, THREE.MeshStandardMaterial>()
export function texMaterial(id: string) {
  const t = getTexture(id)
  if (!t) return paintMaterial('#cccccc')
  const hit = texMats.get(id)
  if (hit && hit.map === t.map) return hit
  const m = new THREE.MeshStandardMaterial({ map: t.map, roughness: t.rough, bumpMap: t.bumpScale ? t.bump : null, bumpScale: t.bumpScale })
  texMats.set(id, m)
  return m
}
const paints = new Map<string, THREE.MeshStandardMaterial>()
export function paintMaterial(color: string) {
  let m = paints.get(color)
  if (!m) paints.set(color, (m = new THREE.MeshStandardMaterial({ color, roughness: 0.92 })))
  return m
}
