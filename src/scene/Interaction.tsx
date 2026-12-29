import { useThree } from '@react-three/fiber'
import { current, produce } from 'immer'
import { useEffect } from 'react'
import * as THREE from 'three'
import { resolve } from '../catalog/items'
import * as g from '../model/geometry'
import { hasLedge, LEDGE_TOP, ledgeOf, openingType } from '../model/openings'
import { moveRoomTo, newOpening, pickItems, reshape, selItems, useStore, type Sel } from '../model/store'
import type { Item, P3, Project, Vec2 } from '../model/types'
import { uid } from '../model/types'
import { openingFrame } from './Rooms'
import { clearDraft, flat, stage, useDraft } from './stage'

type PickKind = 'item' | 'opening' | 'wall' | 'room' | 'corner' | 'ground'
interface Hit { kind: PickKind; id: string; point: THREE.Vector3 }

const S = useStore.getState
const round = (v: number, step: number) => Math.round(v / step) * step

/** Wysokość powierzchni pod punktem – blat, szafka, stół. */
/** Montaż przy ustawianiu; mała roślina staje na parapecie lub meblu, a bez nich na podłodze. */
function mountOf(it: Item) {
  const r = resolve(it.ref)
  return r.gen === 'plant' && it.h <= 0.9 && it.w <= 0.35 ? 'surface' : r.mount
}

function surfaceBelow(p: Project, q: Vec2, self: string) {
  let top = 0
  for (const i of p.items) {
    if (i.id === self || i.y + i.h > 1.7) continue
    const m = resolve(i.ref).mount
    if (m === 'ceiling' || m === 'surface') continue
    if (g.pointInPoly(q, g.itemCorners(i))) top = Math.max(top, i.y + i.h)
  }
  for (const o of p.openings) if (hasLedge(o)) { // parapet też jest półką
    const f = openingFrame(p.rooms, o), l = ledgeOf(o)
    if (!f) continue
    const rel = g.sub(q, f), u = Math.abs(g.dot(rel, f.e.dir)), v = -g.dot(rel, f.e.n)
    if (v > 0 && v < f.t / 2 + l.out && u < o.w / 2 + (v > f.t / 2 ? l.side : 0)) top = Math.max(top, o.sill + LEDGE_TOP)
  }
  return top
}

/** Docelowe położenie mebla pod kursorem, zależnie od sposobu montażu. */
export function placeItem(p: Project, it: Item, q: Vec2, free: boolean): Item {
  const mount = mountOf(it), room = g.roomAt(p.rooms, q)
  if (mount === 'ceiling') return { ...it, x: q.x, z: q.z, y: Math.max(0, (room?.height ?? 2.6) - it.h) }
  if (mount === 'surface') return { ...it, x: q.x, z: q.z, y: surfaceBelow(p, q, it.id) }
  if (mount === 'wall' && !free) {
    let best: { e: g.Edge; d: number } | null = null
    for (const e of room ? g.roomEdges(room) : g.allEdges(p)) {
      const d = g.distToSegment(q, e.a, e.b)
      if (!best || d < best.d) best = { e, d }
    }
    if (best && best.d < 2.5) {
      const { e } = best, u = Math.max(Math.min(it.w / 2, e.len / 2), Math.min(e.len - Math.min(it.w / 2, e.len / 2), g.dot(g.sub(q, e.a), e.dir)))
      const on = g.add(g.add(e.a, e.dir, u), e.n, -it.d / 2 - 0.003)
      const s = g.snapItem(p, { ...it, rot: g.rotFacing({ x: -e.n.x, z: -e.n.z }) }, on, { rotate: false })
      return { ...it, x: s.x, z: s.z, rot: g.rotFacing({ x: -e.n.x, z: -e.n.z }) }
    }
  }
  if (free) return { ...it, x: q.x, z: q.z }
  return { ...it, ...g.snapItem(p, it, q, { rotate: resolve(it.ref).gen !== 'rug' }) }
}

/** Najbliższe charakterystyczne miejsce dla miarki: narożniki, krawędzie otworów i mebli, linie ścian. */
function measureSnap(p: Project, hit: P3, reach: number, plan: boolean): P3 {
  let best: { d: number; q: P3 } | null = null
  const cand = (x: number, y: number, z: number) => {
    const d = plan ? Math.hypot(x - hit[0], z - hit[2]) : Math.hypot(x - hit[0], y - hit[1], z - hit[2])
    if (d < reach && (!best || d < best.d)) best = { d, q: [x, plan ? 0 : y, z] }
  }
  for (const r of p.rooms) for (const c of r.corners) { cand(c.x, 0, c.z); cand(c.x, r.height, c.z) }
  for (const o of p.openings) {
    const e = g.findEdge(p, o.wallId)
    if (e) for (const u of [o.offset - o.w / 2, o.offset + o.w / 2]) for (const y of [o.sill, o.sill + o.h]) { const q = g.add(e.a, e.dir, u); cand(q.x, y, q.z) }
  }
  for (const i of p.items) for (const c of g.itemCorners(i)) { cand(c.x, i.y, c.z); cand(c.x, i.y + i.h, c.z) }
  if (best) return (best as { q: P3 }).q
  for (const e of g.allEdges(p)) {
    const rel = g.sub({ x: hit[0], z: hit[2] }, e.a), u = g.dot(rel, e.dir), d = Math.abs(g.dot(rel, e.n))
    if (u > 0 && u < e.len && d < reach * 0.8) { const q = g.add(e.a, e.dir, u); return [q.x, hit[1], q.z] }
  }
  return hit
}

const lockAxis = (a: P3, b: P3): P3 => {
  const d = [0, 1, 2].map((i) => Math.abs(b[i] - a[i])), k = d.indexOf(Math.max(...d))
  return a.map((v, i) => (i === k ? b[i] : v)) as P3
}

export function Interaction() {
  const { gl, camera, scene, controls } = useThree()

  useEffect(() => {
    const el = gl.domElement, host = el.parentElement!.parentElement!
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2()
    const orbit = controls as any
    let drag: { move: (e: PointerEvent) => void; end?: (moved: boolean) => void; live: boolean } | null = null
    let down: { x: number; y: number; hit: Hit | null; onCanvas: boolean } | null = null
    let moved = false

    const aim = (e: { clientX: number; clientY: number }) => {
      const r = el.getBoundingClientRect()
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
      ray.setFromCamera(ndc, camera)
    }
    const pick = (e: PointerEvent): Hit | null => {
      aim(e)
      for (const h of ray.intersectObjects(scene.children, true)) {
        if (!(h.object as THREE.Mesh).isMesh) continue
        let o: THREE.Object3D | null = h.object, hit: { kind: PickKind; id: string } | null = null, ok = true
        for (; o; o = o.parent) { if (!o.visible) { ok = false; break } hit ??= o.userData.pick ?? null }
        if (ok && hit) return { ...hit, point: h.point }
      }
      return null
    }
    const onPlane = (e: { clientX: number; clientY: number }, y = 0): Vec2 | null => {
      aim(e)
      const p = new THREE.Vector3()
      return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), p) && Math.abs(p.x) < 500 && Math.abs(p.z) < 500 ? { x: p.x, z: p.z } : null
    }
    const lock = (on: boolean) => { if (orbit) orbit.enabled = !on }

    /** Każdy krok przeciągania liczony jest od stanu początkowego, więc błędy się nie kumulują. */
    const startDrag = (step: (d: Project, e: PointerEvent) => void, end?: () => void) => {
      const base = S().project
      let started = false
      lock(true)
      drag = {
        live: false,
        move: (e) => {
          if (!started) { started = true; S().checkpoint() }
          useStore.setState({ project: produce(base, (d) => { step(d, e); d.updatedAt = Date.now() }) })
        },
        end: () => { useDraft.setState({ hits: [] }); end?.() },
      }
    }

    const dragItem = (id: string, hit: Hit) => {
      const it = S().project.items.find((i) => i.id === id)!, y = hit.point.y, off = { x: it.x - hit.point.x, z: it.z - hit.point.z }
      const base = S().project
      startDrag((d, e) => {
        const q = onPlane(e, y)
        if (!q) return
        const next = placeItem(base, it, g.add(q, off), e.shiftKey || !S().snap)
        if (mountOf(it) === 'floor') next.y = it.y
        Object.assign(d.items.find((i) => i.id === id)!, { x: next.x, y: next.y, z: next.z, rot: next.rot })
      })
    }
    const dragMany = (ids: string[], hit: Hit) => {
      const base = S().project, set = new Set(ids), y = hit.point.y
      startDrag((d, e) => {
        const q = onPlane(e, y)
        if (!q) return
        const step = S().snap && !e.shiftKey ? 0.05 : 0.01, dx = round(q.x - hit.point.x, step), dz = round(q.z - hit.point.z, step)
        for (const i of d.items) if (set.has(i.id)) { const o = base.items.find((k) => k.id === i.id)!; i.x = o.x + dx; i.z = o.z + dz }
      })
    }
    const dragUnderlay = (e0: PointerEvent) => {
      const u = S().project.underlay, from = onPlane(e0)
      if (!u || !from) return
      startDrag((d, e) => { const q = onPlane(e); if (q) { d.underlay!.x = u.x + q.x - from.x; d.underlay!.z = u.z + q.z - from.z } })
    }
    const dragRoom = (id: string, hit: Hit) => {
      const base = S().project, room = base.rooms.find((r) => r.id === id)!
      startDrag((d, e) => {
        const q = onPlane(e, hit.point.y)
        if (!q) return
        let delta = g.sub(q, { x: hit.point.x, z: hit.point.z })
        delta = { x: round(delta.x, 0.01), z: round(delta.z, 0.01) }
        if (S().snap && !e.shiftKey) {
          const s = g.snapRoom(base.rooms, id, g.translate(room.corners, delta))
          delta = g.add(delta, s.delta)
          useDraft.setState({ hits: s.hits })
        } else useDraft.setState({ hits: [] })
        moveRoomTo(d, d.rooms.find((r) => r.id === id)!, g.translate(room.corners, delta), (v) => ({ x: v.x + delta.x, z: v.z + delta.z }))
      }, () => {
        const p = S().project
        if (g.overlappingRooms(p.rooms, p.rooms.find((r) => r.id === id)!).length) S().say('Pomieszczenia nachodzą na siebie.', true)
      })
    }
    const dragWall = (id: string, hit: Hit) => {
      const base = S().project, edges = g.allEdges(base), e0 = g.findEdge(base, id)!, start = { x: hit.point.x, z: hit.point.z }
      startDrag((d, e) => {
        const q = onPlane(e, hit.point.y)
        if (!q) return
        const delta = round(g.dot(g.sub(q, start), e0.n), S().snap && !e.shiftKey ? 0.05 : 0.01)
        const group = e.altKey ? [e0] : g.sharedCluster(edges, e0)
        const next = new Map<string, Project['rooms'][0]['corners']>()
        for (const f of group) {
          const cs = next.get(f.room.id) ?? f.room.corners
          const moved = g.moveEdge(cs, cs.findIndex((c) => c.wall.id === f.id), g.dot(f.n, e0.n) > 0 ? delta : -delta)
          if (!moved) return
          next.set(f.room.id, moved)
        }
        // meble stojące przy przesuwanej ścianie jadą razem z nią
        for (const f of group) for (const it of d.items) {
          const src = base.items.find((i) => i.id === it.id)!
          if (g.roomAt(base.rooms, src)?.id !== f.room.id) continue
          const gap = Math.min(...g.itemCorners(src).map((c) => -g.dot(g.sub(c, f.a), f.n)))
          if (gap < 0.04) { it.x += e0.n.x * delta; it.z += e0.n.z * delta }
        }
        for (const [rid, cs] of next) reshape(d, d.rooms.find((r) => r.id === rid)!, cs)
      })
    }
    const dragCorner = (id: string) => {
      const base = S().project, room = base.rooms.find((r) => r.corners.some((c) => c.wall.id === id))!, i = room.corners.findIndex((c) => c.wall.id === id), n = room.corners.length
      startDrag((d, e) => {
        const q = onPlane(e, 5)
        if (!q) return
        let { x, z } = { x: round(q.x, 0.01), z: round(q.z, 0.01) }
        if (S().snap && !e.shiftKey) for (const c of [room.corners[(i + 1) % n], room.corners[(i - 1 + n) % n]]) { if (Math.abs(c.x - x) < 0.12) x = c.x; if (Math.abs(c.z - z) < 0.12) z = c.z }
        const cs = room.corners.map((c, k) => (k === i ? { ...c, x, z } : c))
        if (g.signedArea(cs) > 0.3) reshape(d, d.rooms.find((r) => r.id === room.id)!, cs)
      })
    }
    const dragOpening = (id: string, hit: Hit) => {
      const base = S().project, o = base.openings.find((x) => x.id === id)!, f = openingFrame(base.rooms, o)!, off = { x: f.x - hit.point.x, z: f.z - hit.point.z }
      startDrag((d, e) => {
        const q0 = onPlane(e, hit.point.y)
        if (!q0) return
        const q = g.add(q0, off), near = g.nearestWall(base, q, 1)
        if (!near) return
        const same = g.findEdge(base, o.wallId)!, ds = g.distToSegment(q, g.add(same.a, same.n, f.t / 2), g.add(same.b, same.n, f.t / 2))
        const edge = ds <= near.d + 0.05 ? same : near.edge
        const cur = d.openings.find((x) => x.id === id)!
        const at = snapOffset(g.dot(g.sub(q, edge.a), edge.dir), o.w, edge.len, e.shiftKey)
        // na zbyt niską ściankę otwór nie wejdzie
        if (g.wallTop(g.allEdges(base), edge, at - o.w / 2, at + o.w / 2) < o.sill + o.h - 1e-3) return
        cur.wallId = edge.id
        cur.offset = at
      })
    }
    const snapOffset = (u: number, w: number, len: number, free: boolean) => {
      if (S().snap && !free) u = Math.abs(u - len / 2) < 0.08 ? len / 2 : round(u - w / 2, 0.05) + w / 2
      return g.clampOffset(u, w, len)
    }

    /* ---------- narzędzia rysowania ---------- */
    const measurePoint = (e: PointerEvent): P3 | null => {
      const plan = S().view === '2d', start = useDraft.getState().pts[0]
      let p: P3 | null
      if (plan) { const q = onPlane(e); p = q && [q.x, 0, q.z] } else { const h = pick(e); p = h && [h.point.x, h.point.y, h.point.z] }
      if (!p) return null
      const cam = camera as THREE.OrthographicCamera
      const reach = plan ? 14 / cam.zoom : Math.min(0.3, camera.position.distanceTo(new THREE.Vector3(...p)) * 0.022)
      const q = S().snap ? measureSnap(S().project, p, reach, plan) : p
      return e.shiftKey && start ? lockAxis(start, q) : q
    }
    const gridPoint = (e: PointerEvent): P3 | null => {
      const q = onPlane(e)
      if (!q) return null
      const step = S().snap ? 0.05 : 0.01, pts = useDraft.getState().pts, last = pts[pts.length - 1]
      let p: P3 = [round(q.x, step), 0, round(q.z, step)]
      if (S().tool === 'poly' && last) {
        const near = pts.length > 2 && Math.hypot(pts[0][0] - q.x, pts[0][2] - q.z) < 0.25
        if (near) return pts[0]
        if (S().snap && !e.shiftKey) { // kąty proste względem poprzedniego i pierwszego punktu
          for (const r of [pts[0], last]) p = [Math.abs(r[0] - q.x) < 0.2 ? r[0] : p[0], 0, Math.abs(r[2] - q.z) < 0.2 ? r[2] : p[2]]
        }
      }
      return p
    }
    const closePoly = () => {
      const pts = useDraft.getState().pts.map(flat).filter((p, i, a) => i === 0 || g.dist(p, a[i - 1]) > 0.05)
      if (pts.length > 2 && g.area(pts) > 0.5) S().addRoomShape(pts)
      clearDraft()
    }

    const wallUnder = (e: PointerEvent): string | null => {
      const h = pick(e)
      if (h?.kind === 'wall') return h.id
      const q = onPlane(e)
      return (q && g.nearestWall(S().project, q, 0.5)?.edge.id) ?? null
    }
    const updatePlacing = (e: PointerEvent) => {
      const { placing, project, snap } = S()
      if (!placing) return
      let q = onPlane(e)
      if (placing.kind === 'item') {
        // w 3D liczy się to, na co wskazuje kursor: blat pod lampką, ściana pod szafką
        const mount = mountOf(placing.item)
        if (S().view === '3d' && (mount === 'surface' || mount === 'wall')) {
          const h = pick(e)
          const o = h?.kind === 'opening' && mount === 'surface' ? project.openings.find((x) => x.id === h.id) : undefined, sill = !!o && hasLedge(o) && Math.abs(h!.point.y - o.sill - LEDGE_TOP) < 0.08
          if (h && (h.kind === 'wall' || h.kind === 'item' || sill)) q = { x: h.point.x, z: h.point.z }
        }
        if (q) S().set({ placing: { kind: 'item', item: placeItem(project, placing.item, q, e.shiftKey || !snap) } })
        return
      }
      if (!q) return
      {
        // celujemy w widoczną ścianę, a gdy jej nie ma – w najbliższą na rzucie
        const h = pick(e), t = openingType(placing.type)
        const pt = h && (h.kind === 'wall' || h.kind === 'opening') ? { x: h.point.x, z: h.point.z } : q
        const direct = h?.kind === 'wall' ? g.findEdge(project, h.id) : undefined
        const near = direct ? { edge: direct, u: g.dot(g.sub(pt, direct.a), direct.dir) } : g.nearestWall(project, pt, 0.8)
        if (!near) return useDraft.setState({ ghost: null, hover: null })
        const o = newOpening(placing.type, near.edge.id, snapOffset(near.u, t.w, near.edge.len, e.shiftKey)), f = openingFrame(project.rooms, o)!
        useDraft.setState({ ghost: { x: f.x, y: S().view === '2d' ? near.edge.room.height : f.y, z: f.z, rot: f.rot, w: o.w, h: S().view === '2d' ? 0.02 : o.h, t: f.t }, hover: near.edge.id, cursor: [near.u, 0, o.offset] })
      }
    }
    const drop = (e: PointerEvent) => {
      const { placing } = S()
      if (!placing) return
      updatePlacing(e)
      if (placing.kind === 'item') {
        const now = S().placing
        if (now?.kind !== 'item' || now.item.x > 1e3) return
        const item = { ...now.item, id: uid() }
        S().commit((d) => { d.items.push(item) })
        S().set(e.shiftKey ? {} : { placing: null, sel: { kind: 'item', id: item.id } })
      } else {
        const { hover, cursor } = useDraft.getState()
        if (!hover || !cursor) return S().say('Wskaż ścianę, w której ma się znaleźć otwór.', true)
        const o = newOpening(placing.type, hover, cursor[2]), e2 = g.findEdge(S().project, hover)!
        const top = g.wallTop(g.allEdges(S().project), e2, o.offset - o.w / 2, o.offset + o.w / 2), max = top < e2.room.height ? top : top - 0.05
        if (max - o.sill < 0.3) return S().say('Ta ściana jest za niska na ten otwór.', true)
        if (o.sill + o.h > max) o.h = Math.max(0.3, max - o.sill)
        if (o.w > e2.len - 0.04) o.w = Math.max(0.3, e2.len - 0.04)
        S().commit((d) => { d.openings.push(o) })
        clearDraft()
        S().set(e.shiftKey ? {} : { placing: null, sel: { kind: 'opening', id: o.id } })
      }
    }

    const onDown = (e: PointerEvent) => {
      if (e.target !== el || S().view === 'walk') return
      ;(document.activeElement as HTMLElement | null)?.blur?.()
      const hit = pick(e)
      down = { x: e.clientX, y: e.clientY, hit, onCanvas: true }
      moved = false
      if (e.button !== 0) return
      const { tool, placing, sel, view } = S()
      if (placing) return
      if (tool === 'rect') {
        const p = gridPoint(e)
        if (!p) return
        lock(true)
        useDraft.setState({ pts: [p], cursor: p })
        drag = { live: true, move: (ev) => useDraft.setState({ cursor: gridPoint(ev) ?? p }), end: () => {
          const { pts, cursor } = useDraft.getState()
          clearDraft()
          if (!cursor) return
          const w = Math.abs(cursor[0] - pts[0][0]), d = Math.abs(cursor[2] - pts[0][2]), x = Math.min(cursor[0], pts[0][0]), z = Math.min(cursor[2], pts[0][2])
          if (w < 0.5 || d < 0.5) return S().say('Przeciągnij po przekątnej, żeby narysować pomieszczenie (min. 50 × 50 cm).', true)
          S().addRoomShape([{ x, z }, { x: x + w, z }, { x: x + w, z: z + d }, { x, z: z + d }])
        } }
        return
      }
      if (tool === 'plan') return dragUnderlay(e)
      if (tool === 'area') {
        const q = onPlane(e)
        if (!q) return
        const p: P3 = [q.x, 0, q.z]
        lock(true)
        useDraft.setState({ pts: [p], cursor: p })
        drag = { live: true, move: (ev) => { const c = onPlane(ev); if (c) useDraft.setState({ cursor: [c.x, 0, c.z] }) }, end: () => {
          const { pts, cursor } = useDraft.getState()
          clearDraft()
          if (!cursor) return
          const b = g.bounds([flat(pts[0]), flat(cursor)]), ids = S().project.items.filter((i) => i.x >= b.x0 && i.x <= b.x1 && i.z >= b.z0 && i.z <= b.z1).map((i) => i.id)
          S().set({ sel: pickItems(ids), ...(ids.length ? { tool: 'select' } : {}) })
          if (!ids.length) S().say('W tym obszarze nie ma mebli.', true)
        } }
        return
      }
      if (tool !== 'select' || !hit) return
      if (hit.kind === 'corner') dragCorner(hit.id)
      else if (hit.kind === 'item') { const ids = selItems(sel); if (ids.length > 1 && ids.includes(hit.id)) dragMany(ids, hit); else if (!e.ctrlKey && !e.metaKey) dragItem(hit.id, hit) }
      else if (hit.kind === 'opening') dragOpening(hit.id, hit)
      else if (hit.kind === 'wall' && (view === '2d' || (sel?.kind === 'wall' && sel.id === hit.id))) dragWall(hit.id, hit)
      else if (hit.kind === 'room' && sel?.kind === 'room' && sel.id === hit.id) dragRoom(hit.id, hit)
    }

    const onMove = (e: PointerEvent) => {
      if (S().view === 'walk') return
      if (down && !moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) moved = true
      if (drag && (moved || drag.live)) return drag.move(e)
      const over = e.target === el
      if (!over || (down && moved)) return
      const { tool, placing } = S()
      if (placing) return updatePlacing(e)
      if (tool === 'measure') useDraft.setState({ cursor: measurePoint(e) })
      else if (tool === 'scale') { const q = onPlane(e); useDraft.setState({ cursor: q && [q.x, 0, q.z] }) }
      else if (tool === 'poly') useDraft.setState({ cursor: gridPoint(e) })
      else if (tool === 'attach') useDraft.setState({ hover: wallUnder(e) })
    }

    const onUp = (e: PointerEvent) => {
      const d = down, dr = drag, click = !!d && !moved
      down = null; drag = null
      lock(false)
      if (S().view === 'walk') return
      if (dr) dr.end?.(moved)
      if (e.button !== 0) return
      const { placing, tool, set } = S()
      if (placing) { if (e.target === el && (click || !d)) drop(e); return }
      if (!click || !d) return
      if (tool === 'measure') {
        const p = measurePoint(e), { pts } = useDraft.getState()
        if (!p) return
        if (!pts.length) return useDraft.setState({ pts: [p] })
        if (Math.hypot(...p.map((v, i) => v - pts[0][i])) > 0.005) { const m = { id: uid(), a: pts[0], b: p }; S().commit((x) => { x.measures.push(m) }); set({ sel: { kind: 'measure', id: m.id } }) }
        return useDraft.setState({ pts: [] })
      }
      if (tool === 'scale') {
        const q = onPlane(e), { pts } = useDraft.getState()
        if (!q) return
        if (!pts.length) return useDraft.setState({ pts: [[q.x, 0, q.z]] })
        if (g.dist(flat(pts[0]), q) < 0.02) return
        set({ calib: [flat(pts[0]), q] })
        return clearDraft()
      }
      if (tool === 'poly') {
        const p = gridPoint(e), { pts } = useDraft.getState()
        if (!p) return
        if (pts.length > 2 && p === pts[0]) return closePoly()
        return useDraft.setState({ pts: [...pts, p] })
      }
      if (tool === 'attach') {
        const hover = wallUnder(e), sel = S().sel
        clearDraft()
        if (hover && sel?.kind === 'room') S().attachRoom(sel.id, hover)
        return
      }
      if (tool === 'select') {
        const h = d.hit
        if (h?.kind === 'corner') return
        if (h?.kind === 'item' && (e.shiftKey || e.ctrlKey || e.metaKey)) { // dokładanie i zdejmowanie z zaznaczenia
          const ids = selItems(S().sel)
          return set({ sel: pickItems(ids.includes(h.id) ? ids.filter((i) => i !== h.id) : [...ids, h.id]) })
        }
        const next: Sel = !h || h.kind === 'ground' ? null : { kind: h.kind as 'item', id: h.id }
        set({ sel: next })
      }
    }

    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.closest('input,textarea,select,dialog')) return
      const { sel, placing, view, tool, set } = S(), mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase()
      if (mod && k === 'z') { e.preventDefault(); clearDraft(); return e.shiftKey ? S().redo() : S().undo() }
      if (mod && k === 'y') { e.preventDefault(); return S().redo() }
      if (mod && k === 'a') { e.preventDefault(); const r = sel?.kind === 'room' ? S().project.rooms.find((x) => x.id === sel.id) : undefined; return set({ sel: pickItems(S().project.items.filter((i) => !r || g.pointInPoly(i, r.corners)).map((i) => i.id)) }) }
      if (mod && k === 'd') { e.preventDefault(); return S().duplicate() }
      if (mod || view === 'walk') { if (e.key === 'Escape') set({ view: '3d' }); return }
      if (e.key === 'Escape') { clearDraft(); return set({ placing: null, tool: 'select', calib: null, ...(placing || tool !== 'select' ? {} : { sel: null }) }) }
      if (e.key === 'Enter' && tool === 'poly') return closePoly()
      if (e.key === 'Delete' || e.key === 'Backspace') return S().remove()
      if (k === 'm') { clearDraft(); return set({ tool: tool === 'measure' ? 'select' : 'measure', placing: null }) }
      if (k === 'r') {
        const a = e.shiftKey ? Math.PI / 12 : Math.PI / 2
        if (placing?.kind === 'item') return set({ placing: { kind: 'item', item: { ...placing.item, rot: placing.item.rot + a } } })
        if (sel?.kind === 'item') return S().rotateItems(selItems(sel), a)
        if (sel?.kind === 'room') return S().rotateRoom(sel.id, a)
        if (sel?.kind === 'opening') return S().commit((d) => { const o = d.openings.find((i) => i.id === sel.id)!; if (o.hinge === 'l') o.hinge = 'r'; else { o.hinge = 'l'; o.swing = o.swing === 'in' ? 'out' : 'in' } })
      }
      const arrow = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k]
      if (arrow && (sel?.kind === 'item' || sel?.kind === 'room')) {
        e.preventDefault()
        const s = e.shiftKey ? 0.1 : 0.01, v = { x: arrow[0] * s, z: arrow[1] * s }
        S().commit((d) => {
          if (sel.kind === 'item') { const ids = selItems(sel); for (const i of d.items) if (ids.includes(i.id)) { i.x += v.x; i.z += v.z } } else { const r = d.rooms.find((x) => x.id === sel.id)!; moveRoomTo(d, r, g.translate(current(r).corners, v), (q) => ({ x: q.x + v.x, z: q.z + v.z })) }
        })
      }
    }
    const onCancel = () => { if (drag) { drag = null; clearDraft() } down = null; lock(false) }

    host.addEventListener('pointerdown', onDown, true)
    addEventListener('pointermove', onMove)
    addEventListener('pointerup', onUp)
    addEventListener('pointercancel', onCancel)
    addEventListener('keydown', onKey)
    Object.assign(stage, { gl, scene, camera, controls })
    return () => {
      host.removeEventListener('pointerdown', onDown, true)
      removeEventListener('pointermove', onMove)
      removeEventListener('pointerup', onUp)
      removeEventListener('pointercancel', onCancel)
      removeEventListener('keydown', onKey)
    }
  }, [gl, camera, scene, controls])
  return null
}
