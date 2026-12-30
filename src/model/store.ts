import { current, produce } from 'immer'
import { create } from 'zustand'
import { resolve, setCustomItems } from '../catalog/items'
import { forgetTexture, setCustomTextures } from '../catalog/textures'
import * as g from './geometry'
import { hallItems } from './hall'
import { kitchenItems } from './kitchen'
import { openingType } from './openings'
import * as storage from './storage'
import type { CustomItem, CustomTexture, Finish, Hall, Item, Kitchen, Library, Opening, Project, Room, RoomType, VariantData, Vec2 } from './types'
import { ROOM_TYPES, uid } from './types'

/** `more` – pozostałe meble przy zaznaczeniu kilku naraz. */
export type Sel = { kind: 'room' | 'wall' | 'opening' | 'item' | 'measure'; id: string; more?: string[] } | null
export const selItems = (s: Sel): string[] => (s?.kind === 'item' ? [s.id, ...(s.more ?? [])] : [])
export const pickItems = (ids: string[]): Sel => (ids.length ? { kind: 'item', id: ids[0], ...(ids.length > 1 ? { more: ids.slice(1) } : {}) } : null)
export type Tool = 'select' | 'measure' | 'rect' | 'poly' | 'attach' | 'area' | 'scale' | 'plan'
export type View = '2d' | '3d' | 'walk'
export type WallMode = 'auto' | 'full' | 'low'
export type Placing = { kind: 'item'; item: Item } | { kind: 'opening'; type: string } | null

export interface NewRoom {
  name: string; type: RoomType; w: number; d: number; height: number
  thickness: [number, number, number, number]
  target?: { wallId: string; align: g.Align | number; gap: number }
}

interface State {
  project: Project
  library: Library
  past: Project[]
  future: Project[]
  sel: Sel
  tool: Tool
  view: View
  wallMode: WallMode
  placing: Placing
  dims: boolean
  snap: boolean
  checks: boolean
  /** punkty instalacji widoczne na scenie */
  inst: boolean
  /** odcinek wskazany przy skalowaniu podkładu */
  calib: [Vec2, Vec2] | null
  hour: number
  toast: { text: string; bad?: boolean; n: number } | null
  ready: boolean
  set: (p: Partial<Pick<State, 'sel' | 'tool' | 'view' | 'wallMode' | 'placing' | 'dims' | 'snap' | 'hour' | 'checks' | 'inst' | 'calib'>>) => void
  say: (text: string, bad?: boolean) => void
  /** Zmiana z zapisem w historii cofania. */
  commit: (fn: (p: Project) => void) => void
  /** Zmiana w trakcie przeciągania – poprzedzona jednym `checkpoint`. */
  live: (fn: (p: Project) => void) => void
  checkpoint: () => void
  cancelLive: () => void
  undo: () => void
  redo: () => void
  open: (p: Project) => void
  addRoom: (r: NewRoom) => string
  addRoomShape: (pts: Vec2[]) => void
  attachRoom: (roomId: string, wallId: string, align?: g.Align) => void
  setThickness: (wallId: string, t: number) => void
  setWallHeight: (wallId: string, h: number) => void
  setWallLength: (wallId: string, len: number) => void
  splitWall: (wallId: string) => void
  rotateRoom: (id: string, angle: number) => void
  duplicate: () => void
  rotateItems: (ids: string[], angle: number) => void
  alignItems: (ids: string[], how: 'x0' | 'x' | 'x1' | 'z0' | 'z' | 'z1' | 'dx' | 'dz') => void
  calibrate: (real: number) => void
  remove: () => void
  startItem: (ref: string) => void
  /** Buduje zabudowę od nowa; `group` zastępuje istniejącą. */
  buildKitchen: (k: Kitchen, group?: string) => void
  buildHall: (k: Hall, group?: string) => void
  addVariant: (name: string) => void
  switchVariant: (id: string) => void
  removeVariant: (id: string) => void
  addCustomItem: (c: CustomItem) => void
  addTexture: (t: CustomTexture) => void
  removeFromLibrary: (id: string) => void
  mergeLibrary: (l: Library) => void
}

export const emptyProject = (name = 'Nowe mieszkanie'): Project => ({ id: uid(), name, updatedAt: Date.now(), exterior: '#e9e8e4', rooms: [], openings: [], items: [], measures: [] })

export const makeRoom = (type: RoomType, name: string, corners: Room['corners'], height = 2.6): Room => {
  const t = ROOM_TYPES[type]
  return { id: uid(), name, type, corners, height, wallFinish: { color: t.color, tex: t.tiles, texHeight: t.tiles ? 1.2 : undefined }, floor: { tex: t.floor, rot: 0, scale: 1 }, skirting: !t.tiles }
}

const variantData = (p: Project): VariantData => ({ rooms: p.rooms, openings: p.openings, items: p.items, measures: p.measures, exterior: p.exterior, kitchens: p.kitchens, halls: p.halls })

const itemsIn = (p: Project, room: Room) => p.items.filter((i) => g.roomAt(p.rooms, i)?.id === room.id)
const setWall = (p: Project, wallId: string, t: number) => { for (const r of p.rooms) for (const c of r.corners) if (c.wall.id === wallId) c.wall.thickness = t }

export function moveRoomTo(p: Project, room: Room, corners: Room['corners'], move: (v: Vec2) => Vec2, angle = 0) {
  for (const it of itemsIn(p, room)) { Object.assign(it, move(it)); it.rot += angle }
  room.corners = corners
}

/** Zmiana wykończenia całego pomieszczenia obejmuje też ściany pomalowane osobno. */
export function editRoomFinish(room: Room, fn: (f: Finish) => void) {
  const key = (f: Finish) => JSON.stringify([f.color, f.tex, f.texHeight, f.rot ?? 0, f.scale ?? 1])
  fn(room.wallFinish)
  for (const { wall } of room.corners) if (wall.finish) { fn(wall.finish); if (key(wall.finish) === key(room.wallFinish)) delete wall.finish }
}

/** Podmienia obrys, pilnując otworów (te na usuniętych ścianach znikają). */
export function reshape(p: Project, room: Room, corners: Room['corners']) {
  const before = { ...current(room) }
  room.corners = corners
  g.reanchorOpenings(p.openings, before, room)
}

export const useStore = create<State>((set, get) => {
  // dosuwanie dotyczy zaznaczonego pomieszczenia, więc bez zaznaczenia nie ma sensu
  const idle = (): Partial<State> => (get().tool === 'attach' ? { tool: 'select' } : {})
  const update = (fn: (p: Project) => void) => produce(get().project, (d) => { fn(d); d.updatedAt = Date.now() })
  return {
    project: emptyProject(),
    library: { items: [], textures: [] },
    past: [], future: [], sel: null, tool: 'select', view: '3d', wallMode: 'auto', placing: null, dims: true, snap: true, checks: true, inst: true, calib: null, hour: 13, toast: null, ready: false,
    set: (p) => set(p),
    say: (text, bad) => set({ toast: { text, bad, n: Date.now() } }),
    commit: (fn) => {
      const before = get().project, project = update(fn)
      set({ project, past: [...get().past.slice(-99), before], future: [] })
    },
    live: (fn) => set({ project: update(fn) }),
    checkpoint: () => set({ past: [...get().past.slice(-99), get().project], future: [] }),
    cancelLive: () => { const past = get().past; if (past.length) set({ project: past[past.length - 1], past: past.slice(0, -1) }) },
    undo: () => { const { past, project, future } = get(); if (past.length) set({ project: past[past.length - 1], past: past.slice(0, -1), future: [project, ...future], sel: null, placing: null, ...idle() }) },
    redo: () => { const { past, project, future } = get(); if (future.length) set({ project: future[0], past: [...past, project], future: future.slice(1), sel: null, placing: null, ...idle() }) },
    open: (project) => set({ project, past: [], future: [], sel: null, placing: null, tool: 'select', calib: null }),

    addRoom: (r) => {
      const p = get().project
      let corners = g.rectCorners(0, 0, r.w, r.d, r.thickness)
      const target = r.target && g.findEdge(p, r.target.wallId)
      if (target) {
        // przylega ściana „dolna” (indeks 2) – po obrocie szerokość biegnie wzdłuż wybranej ściany
        corners = g.attachCorners(corners, 2, target, r.target!.gap, r.target!.align).corners
        corners[2].wall.thickness = r.target!.gap
      } else {
        const b = g.projectBounds(p)
        corners = p.rooms.length ? g.translate(corners, { x: b.x1 + 0.8, z: b.z0 }) : g.translate(corners, { x: -r.w / 2, z: -r.d / 2 })
      }
      const room = makeRoom(r.type, r.name, corners, r.height)
      get().commit((d) => {
        if (target) setWall(d, target.id, r.target!.gap)
        d.rooms.push(room)
      })
      set({ sel: { kind: 'room', id: room.id }, tool: 'select' })
      if (g.overlappingRooms(get().project.rooms, room).length) get().say('Pomieszczenie nachodzi na inne – przesuń je lub zmień wymiary.', true)
      return room.id
    },
    addRoomShape: (pts) => {
      const room = makeRoom('other', `Pomieszczenie ${get().project.rooms.length + 1}`, g.polyCorners(pts, 0.12))
      const { delta } = g.snapRoom([...get().project.rooms, room], room.id, room.corners)
      room.corners = g.translate(room.corners, delta)
      get().commit((d) => { d.rooms.push(room) })
      set({ sel: { kind: 'room', id: room.id }, tool: 'select' })
    },
    attachRoom: (roomId, wallId, align = 'start') => {
      const p = get().project, room = p.rooms.find((r) => r.id === roomId), target = g.findEdge(p, wallId)
      if (!room || !target || target.room.id === roomId) return get().say('Wybierz ścianę innego pomieszczenia.', true)
      // ściana, która wymaga najmniejszego obrotu
      const own = g.roomEdges(room).reduce((a, e) => (g.dot(e.dir, target.dir) < g.dot(a.dir, target.dir) ? e : a))
      const gap = Math.max(target.t, own.t)
      get().commit((d) => {
        const r = d.rooms.find((x) => x.id === roomId)!
        const { corners, move, angle } = g.attachCorners(current(r).corners, own.i, target, gap, align)
        corners[own.i] = { ...corners[own.i], wall: { ...corners[own.i].wall, thickness: gap } }
        moveRoomTo(d, r, corners, move, angle)
        setWall(d, wallId, gap)
      })
      set({ tool: 'select', sel: { kind: 'room', id: roomId } })
      const now = get().project
      if (g.overlappingRooms(now.rooms, now.rooms.find((r) => r.id === roomId)!).length) get().say('Po dosunięciu pomieszczenie nachodzi na inne – przesuń je wzdłuż ściany.', true)
    },
    setThickness: (wallId, t) => {
      t = Math.max(0.03, Math.min(1, t))
      get().commit((d) => {
        const edges = g.allEdges(d), e = g.findEdge(d, wallId)
        if (!e) return
        const sh = g.sharedWith(edges, e)
        const ids = [wallId, ...sh.map((s) => s.edge.id)]
        if (sh.length) g.pushBeyond(d, e, t - Math.min(...sh.map((s) => s.gap)))
        for (const id of ids) setWall(d, id, t)
      })
    },
    setWallHeight: (wallId, h) => {
      get().commit((d) => {
        const edges = g.allEdges(d), e = g.findEdge(d, wallId)
        if (!e) return
        const need = Math.max(0.1, ...d.openings.flatMap((o) => (g.cutsOn([o], edges, e).length ? [o.sill + o.h] : [])))
        if (h < need - 1e-3) get().say(need > 0.1 ? 'Ściana nie może być niższa niż drzwi lub okno, które w niej są.' : 'Najniższa ścianka ma 10 cm.', true)
        const v = Math.max(need, h), full = v >= e.room.height - 1e-3
        const set = (x: g.Edge) => { const w = current(d.rooms.find((r) => r.id === x.room.id)!).corners[x.i].wall; for (const r of d.rooms) for (const c of r.corners) if (c.wall.id === w.id) { if (full) delete c.wall.height; else c.wall.height = v } }
        set(e)
        // sąsiad mógł mieć własne obniżenie tej samej ściany – wygrywa ostatnia zmiana
        for (const s of g.sharedWith(edges, e)) if (s.edge.room.corners[s.edge.i].wall.height !== undefined) set(s.edge)
      })
    },
    setWallLength: (wallId, len) => {
      get().commit((d) => {
        const e = g.findEdge(d, wallId)
        if (!e) return
        const next = g.edgeAt(e.room, e.i + 1), k = g.dot(e.dir, next.n)
        if (Math.abs(k) < 0.02) return get().say('Sąsiednia ściana biegnie w tej samej linii – przesuń ją w rzucie 2D.', true)
        const delta = (Math.max(0.3, len) - e.len) * k
        const room = d.rooms.find((r) => r.id === e.room.id)!
        const corners = g.moveEdge(current(room).corners, next.i, delta)
        if (!corners) return get().say('Przy tej długości pomieszczenie by się zapadło.', true)
        g.pushBeyond(d, { ...next, a: { x: next.a.x, z: next.a.z } }, delta, false)
        reshape(d, room, corners)
      })
      const now = get().project, me = now.rooms.find((r) => r.corners.some((c) => c.wall.id === wallId)), hit = me && g.overlappingRooms(now.rooms, me)
      if (hit?.length) get().say(`Pomieszczenie nachodzi teraz na: ${hit.map((r) => r.name).join(', ')}. Odsuń je albo zmniejsz wymiar.`, true)
    },
    splitWall: (wallId) => {
      get().commit((d) => {
        const e = g.findEdge(d, wallId)
        if (!e) return
        const half = e.len / 2, mid = g.add(e.a, e.dir, half), src = current(e.room).corners[e.i]
        const id = uid()
        d.rooms.find((r) => r.id === e.room.id)!.corners.splice(e.i + 1, 0, { ...mid, wall: { ...src.wall, id } })
        for (const o of d.openings) if (o.wallId === wallId && o.offset > half) { o.wallId = id; o.offset -= half }
      })
      get().say('Ściana podzielona. Przeciągnij jedną z połówek w rzucie 2D, aby zrobić wnękę lub kształt L.')
    },
    rotateRoom: (id, angle) => get().commit((d) => {
      const r = d.rooms.find((x) => x.id === id)!, c = g.centroid(r.corners), move = (v: Vec2) => g.rotatePt(v, c, angle)
      moveRoomTo(d, r, current(r).corners.map((q) => ({ ...q, ...move(q) })), move, angle)
    }),
    duplicate: () => {
      const { sel, project: p } = get()
      if (sel?.kind === 'item' && sel.more?.length) {
        const ids = selItems(sel), list = p.items.filter((i) => ids.includes(i.id)), b = g.bounds(list.flatMap(g.itemCorners)), dx = b.x1 - b.x0 + 0.1
        const groups = new Map<string, string>(), copies = list.map((i) => ({ ...i, id: uid(), x: i.x + dx, ...(i.group ? { group: groups.get(i.group) ?? groups.set(i.group, uid()).get(i.group)! } : {}) }))
        get().commit((d) => { d.items.push(...copies) })
        set({ sel: pickItems(copies.map((c) => c.id)) })
      } else if (sel?.kind === 'item') {
        const it = p.items.find((i) => i.id === sel.id)!, side = g.front(it.rot + Math.PI / 2)
        const copy = { ...it, id: uid(), group: undefined, x: it.x + side.x * it.w, z: it.z + side.z * it.w }
        get().commit((d) => { d.items.push(copy) })
        set({ sel: { kind: 'item', id: copy.id } })
      } else if (sel?.kind === 'room') {
        const r = p.rooms.find((x) => x.id === sel.id)!, b = g.projectBounds(p), rb = g.bounds(r.corners), dx = { x: b.x1 - rb.x0 + 0.8, z: 0 }
        const map = new Map(r.corners.map((c) => [c.wall.id, uid()]))
        const room: Room = { ...r, id: uid(), name: r.name + ' (kopia)', corners: r.corners.map((c) => ({ x: c.x + dx.x, z: c.z, wall: { ...c.wall, id: map.get(c.wall.id)! } })) }
        get().commit((d) => {
          d.items.push(...itemsIn(p, r).map(({ group: _, ...i }) => ({ ...i, id: uid(), x: i.x + dx.x })))
          d.openings.push(...p.openings.filter((o) => map.has(o.wallId)).map((o) => ({ ...o, id: uid(), wallId: map.get(o.wallId)! })))
          d.rooms.push(room)
        })
        set({ sel: { kind: 'room', id: room.id } })
      }
    },
    rotateItems: (ids, a) => get().commit((d) => {
      const list = d.items.filter((i) => ids.includes(i.id)), b = g.bounds(list.flatMap(g.itemCorners)), c = list.length > 1 ? { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 } : list[0]
      if (!c) return
      const o = { x: c.x, z: c.z }
      for (const i of list) { Object.assign(i, g.rotatePt(i, o, a)); i.rot += a }
    }),
    alignItems: (ids, how) => get().commit((d) => {
      const list = d.items.filter((i) => ids.includes(i.id)).map((i) => ({ i, b: g.bounds(g.itemCorners(i)) })), k = how.includes('x') ? 'x' : 'z', lo = (k + '0') as 'x0', hi = (k + '1') as 'x1'
      if (how[0] === 'd') { // równe odstępy między skrajnymi meblami
        list.sort((a, b) => a.b[lo] + a.b[hi] - b.b[lo] - b.b[hi])
        const from = list[0].b[lo], to = Math.max(...list.map((q) => q.b[hi])), gap = (to - from - list.reduce((s, q) => s + q.b[hi] - q.b[lo], 0)) / (list.length - 1)
        let at = from
        for (const q of list) { q.i[k] += at - q.b[lo]; at += q.b[hi] - q.b[lo] + gap }
        return
      }
      const min = Math.min(...list.map((q) => q.b[lo])), max = Math.max(...list.map((q) => q.b[hi]))
      for (const q of list) q.i[k] += how.endsWith('0') ? min - q.b[lo] : how.endsWith('1') ? max - q.b[hi] : (min + max - q.b[lo] - q.b[hi]) / 2
    }),
    calibrate: (real) => {
      const c = get().calib
      if (!c) return
      const now = g.dist(c[0], c[1])
      if (now > 0.01 && real > 0) get().commit((d) => { const u = d.underlay; if (!u) return; const k = real / now; u.w *= k; u.x = c[0].x + (u.x - c[0].x) * k; u.z = c[0].z + (u.z - c[0].z) * k })
      set({ calib: null, tool: 'select' })
      get().say('Skala podkładu ustawiona. Teraz obrysuj pomieszczenia po wewnętrznej stronie ścian.')
    },
    remove: () => {
      const s = get().sel
      if (!s) return
      if (s.kind === 'wall') return get().say('Pojedynczej ściany nie da się usunąć – możesz wstawić w nią przejście albo usunąć całe pomieszczenie.', true)
      get().commit((d) => {
        if (s.kind === 'item') { const ids = new Set(selItems(s)); d.items = d.items.filter((i) => !ids.has(i.id)) }
        if (s.kind === 'opening') d.openings = d.openings.filter((i) => i.id !== s.id)
        if (s.kind === 'measure') d.measures = d.measures.filter((i) => i.id !== s.id)
        if (s.kind === 'room') {
          const r = d.rooms.find((x) => x.id === s.id)
          if (!r) return
          const inside = new Set(itemsIn(d, r).map((i) => i.id)), walls = new Set(r.corners.map((c) => c.wall.id))
          d.items = d.items.filter((i) => !inside.has(i.id))
          d.openings = d.openings.filter((o) => !walls.has(o.wallId))
          d.rooms = d.rooms.filter((x) => x.id !== s.id)
        }
      })
      set({ sel: null })
    },
    buildKitchen: (k, old) => {
      const group = old ?? uid(), items = kitchenItems(get().project, k, group)
      get().commit((d) => { if (old) d.items = d.items.filter((i) => i.group !== old); d.items.push(...items); d.kitchens = { ...d.kitchens, [group]: k } })
      set({ sel: pickItems(items.map((i) => i.id)), tool: 'select', placing: null })
    },
    buildHall: (k, old) => {
      const group = old ?? uid(), items = hallItems(get().project, k, group)
      get().commit((d) => { if (old) d.items = d.items.filter((i) => i.group !== old); d.items.push(...items); d.halls = { ...d.halls, [group]: k } })
      set({ sel: pickItems(items.map((i) => i.id)), tool: 'select', placing: null })
    },
    addVariant: (name) => {
      get().commit((d) => {
        if (!d.variants?.length || !d.variant) { const id = uid(); d.variants = [{ id, name: 'Wariant 1' }]; d.variant = id }
        // bieżący układ zostaje w dotychczasowym wariancie, a praca toczy się dalej na kopii
        const id = uid()
        d.variants.find((v) => v.id === d.variant)!.data = variantData(current(d))
        d.variants.push({ id, name: name || `Wariant ${d.variants.length + 1}` })
        d.variant = id
      })
    },
    switchVariant: (id) => {
      if (get().project.variant === id) return
      get().commit((d) => {
        const to = d.variants?.find((v) => v.id === id), from = d.variants?.find((v) => v.id === d.variant)
        if (!to?.data || !from) return
        const next = current(to).data!
        from.data = variantData(current(d))
        Object.assign(d, { ...next, kitchens: next.kitchens, halls: next.halls })
        delete to.data
        d.variant = id
      })
      set({ sel: null, placing: null, tool: 'select' })
    },
    removeVariant: (id) => get().commit((d) => {
      if (id === d.variant || !d.variants) return
      d.variants = d.variants.filter((v) => v.id !== id)
      if (d.variants.length < 2) { delete d.variants; delete d.variant }
    }),
    startItem: (ref) => {
      const r = resolve(ref), [w, d, h] = r.sizes[0]
      set({ placing: { kind: 'item', item: { id: 'ghost', ref, x: 1e4, y: r.elev / 100, z: 1e4, rot: 0, w: w / 100, d: d / 100, h: h / 100, ...(r.gen === 'lamp' ? { on: true } : {}) } }, tool: 'select', sel: null, view: get().view === 'walk' ? '3d' : get().view })
    },
    addCustomItem: (c) => get().mergeLibrary({ items: [c], textures: [] }),
    addTexture: (t) => { forgetTexture(t.id); get().mergeLibrary({ items: [], textures: [t] }) },
    removeFromLibrary: (id) => {
      const l = get().library
      const library = { items: l.items.filter((x) => x.id !== id), textures: l.textures.filter((x) => x.id !== id) }
      setCustomItems(library.items); setCustomTextures(library.textures); set({ library }); void storage.saveLibrary(library)
    },
    mergeLibrary: (add) => {
      const l = get().library
      const merge = <T extends { id: string }>(a: T[], b: T[]) => [...a.filter((x) => !b.some((y) => y.id === x.id)), ...b]
      const library = { items: merge(l.items, add.items), textures: merge(l.textures, add.textures) }
      setCustomItems(library.items); setCustomTextures(library.textures); set({ library })
      storage.saveLibrary(library).catch(() => get().say('Nie udało się zapisać biblioteki – brak miejsca w przeglądarce.', true))
    },
  }
})

export const newOpening = (type: string, wallId: string, offset: number): Opening => {
  const t = openingType(type)
  return { id: uid(), wallId, type, offset, w: t.w, h: t.h, sill: t.sill, color: t.color, hinge: 'l', swing: 'in', open: t.open }
}

/** Podpina autozapis; uruchamiane raz przy starcie. */
export async function boot(demo: () => Project) {
  const s = useStore.getState()
  try {
    s.mergeLibrary(await storage.loadLibrary())
    const id = await storage.lastProjectId()
    s.open((id && (await storage.loadProject(id))) || demo())
  } catch {
    s.open(demo())
    s.say('Przeglądarka blokuje zapis danych – pamiętaj o eksporcie projektu do pliku.', true)
  }
  useStore.setState({ ready: true })
  let timer: ReturnType<typeof setTimeout> | undefined, saved = useStore.getState().project
  const flush = () => {
    clearTimeout(timer)
    const p = useStore.getState().project
    if (p === saved) return
    saved = p
    storage.saveProject(p).catch(() => useStore.getState().say('Autozapis nie powiódł się – wyeksportuj projekt do pliku.', true))
  }
  useStore.subscribe((st) => { if (st.project !== saved) { clearTimeout(timer); timer = setTimeout(flush, 500) } })
  addEventListener('visibilitychange', () => document.hidden && flush())
}
