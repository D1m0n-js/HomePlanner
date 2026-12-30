import { describe, expect, it } from 'vitest'
import * as g from './geometry'
import type { Item, Project, Room } from './types'

const room = (id: string, x: number, z: number, w: number, d: number, t = 0.12): Room => ({
  id, name: id, type: 'other', height: 2.6, wallFinish: { color: '#fff' }, floor: { tex: 'x', rot: 0, scale: 1 }, skirting: true,
  corners: g.rectCorners(x, z, w, d, t),
})
const project = (...rooms: Room[]): Project => ({ id: 'p', name: 'p', updatedAt: 0, exterior: '#fff', rooms, openings: [], items: [], measures: [] })
const item = (o: Partial<Item>): Item => ({ id: 'i', ref: 'r', x: 0, y: 0, z: 0, rot: 0, w: 1, d: 0.5, h: 1, ...o })
const vol = (ps: g.Piece[]) => ps.reduce((s, p) => s + g.area(p.poly) * (p.y1 - p.y0), 0)
const wallsVol = (p: Project) => { const e = g.allEdges(p); return e.reduce((s, x) => s + vol(g.wallPieces(p.rooms, p.openings, e, x)), 0) }

describe('ściany', () => {
  it('normalna wskazuje na zewnątrz, a złącza na ucios dają pełną objętość', () => {
    const p = project(room('a', 0, 0, 4, 3, 0.2))
    for (const e of g.allEdges(p)) expect(g.pointInPoly(g.add(g.add(e.a, e.dir, e.len / 2), e.n, 0.1), e.room.corners)).toBe(false)
    expect(wallsVol(p)).toBeCloseTo((4.4 * 3.4 - 12) * 2.6, 3)
  })
  it('każda ściana może mieć inną grubość', () => {
    const p = project({ ...room('a', 0, 0, 4, 3), corners: g.rectCorners(0, 0, 4, 3, [0.1, 0.2, 0.3, 0.4]) })
    expect(wallsVol(p)).toBeCloseTo((4.6 * 3.4 - 12) * 2.6, 3)
  })
  it('pojedynczą ścianę można obniżyć, a narożniki zostają przy wyższych sąsiadach', () => {
    const p = project(room('a', 0, 0, 4, 3, 0.2))
    // materiał powyżej 1 m; poniżej bryły w narożniku celowo się pokrywają
    const above = () => { const e = g.allEdges(p); return e.reduce((s, x) => s + vol(g.wallPieces(p.rooms, [], e, x).filter((q) => q.y1 > 1).map((q) => ({ ...q, y0: Math.max(1, q.y0) }))), 0) }
    const full = above()
    p.rooms[0].corners[0].wall.height = 1
    expect(full - above()).toBeCloseTo(4 * 0.2 * 1.6, 3)
    const e = g.allEdges(p)
    expect(g.wallTop(e, e[0])).toBe(1)
    expect(g.wallTop(e, e[1])).toBe(2.6)
    expect(g.wallArea([], e, e[0])).toBeCloseTo(4)
  })
  it('obniżenie ściany wspólnej działa po obu stronach, tylko na wspólnym odcinku', () => {
    const p = project(room('a', 0, 0, 4, 3), room('b', 4.12, 1, 3, 4))
    p.rooms[0].corners[1].wall.height = 1.1
    const e = g.allEdges(p), other = g.sharedWith(e, e[1])[0].edge
    expect(g.wallTop(e, other, other.len - 0.5)).toBe(1.1)
    expect(g.wallTop(e, other, 0.5)).toBe(2.6)
    expect(g.wallArea([], e, other)).toBeCloseTo(2 * 1.1 + 2 * 2.6)
  })
  it('wykrywa ścianę wspólną i jej faktyczną grubość', () => {
    const p = project(room('a', 0, 0, 4, 3), room('b', 4.12, 1, 3, 4))
    const e = g.allEdges(p), s = g.sharedWith(e, e[1])
    expect(s).toHaveLength(1)
    expect(s[0].gap).toBeCloseTo(0.12)
    expect([s[0].u0, s[0].u1]).toEqual([1, 3])
  })
  it('gruba ściana nie wchodzi do wnętrza sąsiada', () => {
    const a = room('a', 0, 0, 4, 3, 0.4), b = room('b', 4.12, 0, 3, 3, 0.12)
    const p = project(a, b), e = g.allEdges(p)
    for (const x of e) for (const pc of g.wallPieces(p.rooms, [], e, x))
      for (const r of p.rooms) if (r.id !== x.room.id) expect(g.intersectionArea(pc.poly, r.corners)).toBeLessThan(1e-6)
  })
  it('drzwi w ścianie wspólnej wycinają otwór po obu stronach', () => {
    const p = project(room('a', 0, 0, 4, 3), room('b', 4.12, 1, 3, 4))
    const e = g.allEdges(p)
    p.openings.push({ id: 'o', wallId: e[1].id, type: 'd', offset: 2, w: 0.9, h: 2, sill: 0, color: '', hinge: 'l', swing: 'in', open: 0 })
    const other = g.cutsOn(p.openings, e, g.sharedWith(e, e[1])[0].edge)
    expect(other).toHaveLength(1)
    expect((other[0].u0 + other[0].u1) / 2).toBeCloseTo(3) // z=2 na ścianie biegnącej od z=5 do z=1
    expect(g.wallBands(4, 2.6, [{ id: 'o', u0: 1, u1: 2, y0: 0.9, y1: 2.1 }])[1].solid).toEqual([[0, 0.9], [2.1, 2.6]])
  })
})

describe('przylegające pomieszczenia', () => {
  it.each([0, 1, 2, 3])('dosuwa do ściany nr %i bez nakładania', (k) => {
    const a = room('a', 0, 0, 4, 3), t = g.edgeAt(a, k)
    for (const own of [0, 1, 2, 3]) for (const al of ['start', 'center', 'end', 0.5] as const) {
      const b = { ...room('b', 0, 0, 2, 1.5), corners: g.attachCorners(g.rectCorners(0, 0, 2, 1.5, 0.12), own, t, 0.12, al).corners }
      expect(g.intersectionArea(a.corners, b.corners)).toBeLessThan(1e-6)
      expect(g.signedArea(b.corners)).toBeCloseTo(3)
      const e = g.allEdges(project(a, b)), s = g.sharedWith(e, e[k])
      expect(s).toHaveLength(1)
      expect(s[0].gap).toBeCloseTo(0.12)
      if (al === 'start') expect(s[0].u0).toBeCloseTo(0)
      if (al === 'end') expect(s[0].u1).toBeCloseTo(t.len)
    }
  })
  it('przeciągane pomieszczenie przyciąga się do sąsiada i wyrównuje', () => {
    const p = project(room('a', 0, 0, 4, 3), room('b', 4.3, 0.1, 3, 3))
    const { delta } = g.snapRoom(p.rooms, 'b', p.rooms[1].corners)
    expect(delta.x).toBeCloseTo(-0.18)
    expect(delta.z).toBeCloseTo(-0.1)
  })
  it('pogrubienie ściany rozsuwa pomieszczenia za nią wraz z meblami', () => {
    const p = project(room('a', 0, 0, 4, 3), room('b', 4.12, 0, 3, 3), room('c', 0, 3.12, 4, 2), room('d', 4.12, 3.12, 3, 2))
    p.items.push(item({ x: 5, z: 1 }))
    g.pushBeyond(p, g.edgeAt(p.rooms[0], 1), 0.1)
    expect(p.rooms[1].corners[0].x).toBeCloseTo(4.22)
    expect(p.rooms[3].corners[0].x).toBeCloseTo(4.22)
    expect(p.rooms[2].corners[0].x).toBe(0)
    expect(p.items[0].x).toBeCloseTo(5.1)
    expect(p.rooms[2].corners[1].wall.thickness).toBeCloseTo(0.22)
  })
})

describe('edycja obrysu', () => {
  it('przesuwa ścianę prostokąta', () => {
    const c = g.moveEdge(g.rectCorners(0, 0, 4, 3, 0.1), 1, 0.5)!
    expect(g.area(c)).toBeCloseTo(13.5)
    expect(c).toHaveLength(4)
  })
  it('odrzuca zgniecenie pomieszczenia', () => expect(g.moveEdge(g.rectCorners(0, 0, 4, 3, 0.1), 1, -4.5)).toBeNull())
  it('z podzielonej ściany robi kształt L', () => {
    const r = g.rectCorners(0, 0, 4, 3, 0.1)
    r.splice(1, 0, { x: 2, z: 0, wall: { id: 'half', thickness: 0.1 } })
    const c = g.moveEdge(r, 1, 1)!
    expect(c).toHaveLength(6)
    expect(g.area(c)).toBeCloseTo(14)
  })
  it('zachowuje położenie okna w świecie', () => {
    const a = room('a', 0, 0, 4, 3)
    const o = [{ id: 'o', wallId: a.corners[0].wall.id, type: 'w', offset: 2, w: 1, h: 1, sill: 1, color: '', hinge: 'l', swing: 'in', open: 0 } as const].map((x) => ({ ...x }))
    g.reanchorOpenings(o, a, { ...a, corners: g.moveEdge(a.corners, 3, 1)! })
    expect(o[0].offset).toBeCloseTo(3)
  })
})

describe('meble', () => {
  const p = project(room('a', 0, 0, 4, 3))
  it.each([[2, 0.2, 0, 2, 0.25], [3.8, 1.5, -Math.PI / 2, 3.75, 1.5], [2, 2.8, Math.PI, 2, 2.75], [0.2, 1.5, Math.PI / 2, 0.25, 1.5]])(
    'plecami do ściany z punktu (%f, %f)', (x, z, rot, ex, ez) => {
      const s = g.snapItem(p, item({}), { x, z }, { rotate: true })
      expect(Math.cos(s.rot - rot)).toBeCloseTo(1)
      expect(s.x).toBeCloseTo(ex)
      expect(s.z).toBeCloseTo(ez)
    })
  it('dosuwa szafki do siebie', () => {
    const q = { ...p, items: [item({ id: 'x', x: 1, z: 0.25 })] }
    expect(g.snapItem(q, item({}), { x: 2.06, z: 0.25 }, { rotate: true }).x).toBeCloseTo(2)
  })
  it('mierzy odległości od ścian', () => {
    const d = g.wallDistances(p, item({ x: 2, z: 0.25 })).map((x) => +x.d.toFixed(3)).sort()
    expect(d).toEqual([1.5, 1.5, 2.5])
  })
})

describe('zmiana wymiarów a pozostałe pomieszczenia', () => {
  it('nie rusza pokoi stojących osobno, także tuż obok', () => {
    const p = project(room('a', 0, 0, 4, 3), room('b', 4.2, 0, 3, 3), room('c', 9, 0, 3, 3)), before = JSON.stringify(p.rooms.slice(1))
    g.pushBeyond(p, g.edgeAt(p.rooms[0], 1), 0.5, false)
    expect(JSON.stringify(p.rooms.slice(1))).toBe(before)
    expect(g.sharedCluster(g.allEdges(p), g.edgeAt(p.rooms[0], 1))).toHaveLength(1)
  })
  it('odsuwa dołączone razem z tymi, które są dołączone do nich', () => {
    const p = project(room('a', 0, 0, 4, 3), room('b', 4.12, 0, 3, 3), room('c', 7.24, 0, 2, 3), room('d', 12, 0, 2, 3))
    g.pushBeyond(p, g.edgeAt(p.rooms[0], 1), 0.5, false)
    expect(p.rooms.map((r) => r.corners[0].x)).toEqual([0, 4.62, 7.74, 12])
  })
})

describe('podłoga w otworach', () => {
  const door = (wallId: string, sill = 0) => ({ id: 'o', wallId, type: sill ? 'win-2' : 'door', offset: 1.5, w: 0.9, h: 2, sill, color: '#fff', hinge: 'l' as const, swing: 'in' as const, open: 0 })
  it('dwa pokoje dzielą próg na pół, a drzwi zewnętrzne mają podłogę na całą grubość', () => {
    const p = project(room('a', 0, 0, 4, 3), room('b', 4.12, 0, 3, 3)), area = (o: ReturnType<typeof door>) => { const m = g.doorFloors(p.rooms, [o]); return p.rooms.map((r) => (m.get(r.id) ?? []).reduce((s, q) => s + g.area(q), 0)) }
    const inner = area(door(p.rooms[0].corners[1].wall.id))
    expect(inner[0]).toBeCloseTo(0.9 * 0.06); expect(inner[1]).toBeCloseTo(0.9 * 0.06)
    expect(area(door(p.rooms[0].corners[0].wall.id))[0]).toBeCloseTo(0.9 * 0.12)
    expect(area(door(p.rooms[0].corners[0].wall.id, 0.85))).toEqual([0, 0])
  })
})
