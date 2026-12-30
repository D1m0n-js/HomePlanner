import old from './fixtures/projekt-1.0.0.rzut.json?raw'
import { beforeEach, describe, expect, it } from 'vitest'
import { CATALOG, hingeOf, resolve, setCustomItems } from '../catalog/items'
import { surfaceById } from '../catalog/textures'
import { findIssues } from './checks'
import { materials, shopping, wallFinishes } from './cost'
import { demoProject } from './demo'
import * as g from './geometry'
import { compass, facing, sunAt } from './sun'
import { arms, autoLayout, autoRow, defaultKitchen, dropUpper, kitchenItems, kitchenWarnings, resizeUpper, runs, stretch, sumW } from './kitchen'
import { hasLedge, ledgeOf, OPENING_TYPES, openingType } from './openings'
import { buildWalls } from '../scene/geo'
import { SKIRT_PROFILES, skirtOf } from './skirting'
import { decodeProject, encodeProject } from './share'
import { deserialize, serialize } from './storage'
import { editRoomFinish, emptyProject, makeRoom, pickItems, useStore } from './store'
import type { Item, Project } from './types'

const lib = { items: [], textures: [] }
const item = (ref: string, x: number, z: number, o: Partial<Item> = {}): Item => { const r = resolve(ref), [w, d, h] = r.sizes[0]; return { id: ref + x + z, ref, x, z, y: r.elev / 100, rot: 0, w: w / 100, d: d / 100, h: h / 100, ...o } }
const oneRoom = (w = 4, d = 3): Project => ({ ...emptyProject(), rooms: [makeRoom('kitchen', 'Kuchnia', g.rectCorners(0, 0, w, d, [0.12, 0.12, 0.12, 0.12]), 2.6)] })

describe('projekt z wersji 1.0.0', () => {
  const raw = JSON.parse(old), { project, library } = deserialize(old)
  it('zachowuje całą zawartość bez zmian', () => {
    for (const k of ['name', 'rooms', 'openings', 'items', 'measures', 'exterior'] as const) expect(project[k]).toEqual(raw.project[k])
    expect(library).toEqual(raw.library)
  })
  it('zna wszystkie użyte meble, otwory i tekstury', () => {
    const own = new Set([...library.items, ...library.textures].map((x) => x.id)), known = new Set(CATALOG.map((c) => c.id)), types = new Set(OPENING_TYPES.map((o) => o.id))
    for (const i of project.items) expect(known.has(i.ref) || own.has(i.ref), i.ref).toBe(true)
    for (const o of project.openings) expect(types.has(o.type), o.type).toBe(true)
    for (const r of project.rooms) for (const t of [r.floor.tex, r.wallFinish.tex, ...r.corners.map((c) => c.wall.finish?.tex)]) if (t) expect(surfaceById.has(t) || own.has(t), t).toBe(true)
  })
  it('działa z nowymi funkcjami i przechodzi ponowny zapis', () => {
    setCustomItems(library.items)
    expect(() => findIssues(project)).not.toThrow()
    expect(materials(project, library).length).toBeGreaterThan(3)
    expect(shopping(project).length).toBeGreaterThan(3)
    expect(deserialize(serialize(project, library)).project.rooms).toEqual(project.rooms)
    setCustomItems([])
  })
  it('stare okna mają parapet jak dotąd', () => {
    for (const o of project.openings.filter((x) => openingType(x.type).kind === 'window' && x.sill > 0.3)) { expect(o.ledge).toBeUndefined(); expect(hasLedge(o)).toBe(true); expect(ledgeOf(o).color).toBe(o.color) }
  })
})

describe('listwy przypodłogowe', () => {
  const area = (b: { attributes: any }) => { const a = b.attributes.position, v = (i: number) => [a.getX(i), a.getY(i), a.getZ(i)]; let s = 0; for (let i = 0; i < a.count; i += 3) { const [p, q, r] = [v(i), v(i + 1), v(i + 2)], x = q.map((n, k) => n - p[k]), y = r.map((n, k) => n - p[k]); s += Math.hypot(x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]) / 2 } return s }
  const withSkirt = () => { const p = oneRoom(); p.rooms[0].skirting = true; return p }
  it('stary projekt ma listwy jak dotąd', () => { expect(skirtOf(deserialize(old).project.rooms[0])).toEqual({ color: '#f7f7f5', h: 0.07, t: 0.014, profile: 'flat' }) })
  it('każdy kształt mieści się w wymiarach i nie ma odwróconych trójkątów', () => {
    for (const [profile] of SKIRT_PROFILES) {
      const p = withSkirt()
      p.rooms[0].skirt = { color: '#000000', h: 0.12, t: 0.02, profile }
      for (const w of buildWalls(p.rooms, [], 99, false)) {
        const P = w.skirting.attributes.position, N = w.skirting.attributes.normal
        expect(P.count).toBeGreaterThan(0)
        for (let i = 0; i < P.count; i++) { expect(P.getY(i)).toBeLessThanOrEqual(0.12001); expect(Math.min(P.getX(i), P.getZ(i), 4 - P.getX(i), 3 - P.getZ(i))).toBeGreaterThan(-1e-6) }
        for (let i = 0; i < P.count; i += 3) {
          const v = (k: number) => [P.getX(k), P.getY(k), P.getZ(k)], [a, b, c] = [v(i), v(i + 1), v(i + 2)], x = b.map((n, k) => n - a[k]), y = c.map((n, k) => n - a[k])
          const n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]
          expect(n[0] * N.getX(i) + n[1] * N.getY(i) + n[2] * N.getZ(i)).toBeGreaterThan(-1e-9)
        }
      }
    }
  })
  it('ściana może mieć własne ustawienie, a kosztorys to liczy', () => {
    const p = withSkirt(), sum = () => materials(p, lib).filter((r) => r.key.startsWith('skirting')).reduce((s, r) => s + r.qty, 0)
    expect(sum()).toBeCloseTo(14 * 1.1)
    p.rooms[0].corners[0].wall.skirting = false
    expect(sum()).toBeCloseTo(10 * 1.1)
    expect(buildWalls(p.rooms, [], 99, false).map((w) => area(w.skirting) > 0)).toEqual([false, true, true, true])
  })
  it('zapis zachowuje listwy razem z własną teksturą', () => {
    const p = withSkirt(), own = { items: [], textures: [{ id: 'moja', name: 'Moja', data: 'data:image/png;base64,AA', w: 1, h: 1 }] }
    p.rooms[0].skirt = { color: 'tex:moja', h: 0.1, t: 0.02, profile: 'classic' }
    const f = deserialize(serialize(p, own))
    expect(f.project.rooms[0].skirt).toEqual(p.rooms[0].skirt)
    expect(f.library.textures).toHaveLength(1)
  })
})

describe('wczytywanie niepewnych danych', () => {
  const wrap = (p: object, library: object = lib) => JSON.stringify({ format: 'home-arrange', version: 1, project: { ...oneRoom(), ...p }, library })
  it('odrzuca obce adresy obrazów i modeli', () => {
    const f = deserialize(wrap({ underlay: { data: 'https://example.com/a.png', x: 0, z: 0, w: 5, ratio: 1, rot: 0, opacity: 1 } }, { items: [{ id: 'a', name: 'a', w: 1, d: 1, h: 1, url: 'javascript:alert(1)' }, { id: 'b', name: 'b', w: 1, d: 1, h: 1, model: { format: 'glb', data: 'https://example.com/b.glb' } }], textures: [{ id: 't', data: 'https://example.com/t.png', w: 1, h: 1 }] }))
    expect(f.project.underlay).toBeUndefined()
    expect(f.library.items.map((i) => [i.id, i.url])).toEqual([['a', undefined]])
    expect(f.library.textures).toEqual([])
  })
  it('pomija uszkodzone warianty, ale otwiera projekt', () => expect(deserialize(wrap({ variant: 'x', variants: [{ id: 'x', name: 'A' }, { id: 'y', name: 'B', data: { rooms: 1 } }] })).project.variants).toHaveLength(1))
  it('zgłasza błąd przy braku ścian', () => expect(() => deserialize(wrap({ rooms: [{}] }))).toThrow())
})

describe('kontrola układu', () => {
  it('przykładowy projekt nie ma kolizji', () => expect(findIssues(demoProject()).filter((i) => i.bad).map((i) => i.text)).toEqual([]))
  it('wykrywa meble na sobie, ale nie krzesło pod stołem', () => {
    const p = oneRoom(6, 5)
    p.items = [item('std-k-base', 1, 1), item('std-k-base', 1.3, 1)]
    expect(findIssues(p).some((i) => i.bad && i.items.length === 2)).toBe(true)
    p.items = [item('std-k-base', 1, 1), item('std-k-base', 1.6, 1)]
    expect(findIssues(p).filter((i) => i.bad)).toEqual([])
    const table = CATALOG.find((c) => c.gen === 'table')!.id, chair = CATALOG.find((c) => c.gen === 'chair')!.id
    p.items = [item(table, 3, 2.5), item(chair, 3, 2.9)]
    expect(findIssues(p).filter((i) => i.bad)).toEqual([])
  })
  it('wykrywa mebel w ścianie i zastawione drzwi', () => {
    const p = oneRoom()
    p.items = [item('std-k-base', 0.1, 1.5)]
    expect(findIssues(p).some((i) => i.id.startsWith('w'))).toBe(true)
    const e = g.roomEdges(p.rooms[0])[0], t = openingType('door')
    p.openings = [{ id: 'o', wallId: e.id, type: 'door', offset: 2, w: t.w, h: t.h, sill: 0, color: '#fff', hinge: 'l', swing: 'in', open: 0 }]
    p.items = [item('std-k-base', 2, 0.5)]
    expect(findIssues(p).some((i) => i.opening === 'o' && i.bad)).toBe(true)
    p.openings[0].swing = 'out'
    expect(findIssues(p).some((i) => i.opening === 'o')).toBe(false)
  })
})

describe('kreator kuchni', () => {
  it.each([1.2, 1.8, 2.4, 3, 3.6, 4.5, 6])('ciąg %s m wypełnia ścianę i ma zlew z płytą', (len) => {
    const m = autoLayout(len, { fridge: true, oven: true, pantry: true, dish: true, washer: false })
    expect(sumW(m)).toBeCloseTo(len, 2)
    expect(m.filter((x) => x.t === 'sink' || x.t === 'hob')).toHaveLength(2)
    expect(m.every((x) => x.w > 0.015)).toBe(true)
  })
  it('zabudowa U nie nachodzi na siebie ani na ściany', () => {
    const p = oneRoom(4, 3.2), e = g.roomEdges(p.rooms[0])[0], a = arms(p, e.id)
    expect(a.left && a.right).toBeTruthy()
    const k = { ...defaultKitchen(e.id), left: autoLayout(1.6, {} as never, true), right: autoLayout(1.6, {} as never, true) }
    k.main = autoLayout(runs(p, k)!.main.room, { fridge: false, oven: false, pantry: false, dish: true, washer: false })
    expect(kitchenWarnings(p, k)).toEqual([])
    // bez wspólnej grupy kontrola kolizji sprawdza też szafki między sobą
    p.items = kitchenItems(p, k, 'g').map((i) => ({ ...i, group: undefined }))
    expect(p.items.filter((i) => i.ref === 'std-k-corner')).toHaveLength(2)
    const hit = findIssues(p).filter((i) => i.bad && !p.items.some((q) => i.items.includes(q.id) && ['std-k-top', 'std-k-tap'].includes(q.ref)))
    expect(hit.map((i) => i.text)).toEqual([])
  })
  it('dopasowuje szerokości do ściany', () => expect(sumW(stretch([{ t: 'draw', w: 0.6 }, { t: 'sink', w: 0.6 }], 1.55))).toBeCloseTo(1.55))
  it('jeden blat na ciąg, a wysoki słupek go dzieli', () => {
    const p = oneRoom(5, 3), k = { ...defaultKitchen(g.roomEdges(p.rooms[0])[0].id), main: (['draw', 'sink', 'oven', 'hob'] as const).map((t) => ({ t, w: 0.6 })) }
    const tops = kitchenItems(p, k, 'g').filter((i) => i.ref === 'std-k-top')
    expect(tops.map((t) => Math.round(t.w * 100))).toEqual([120, 60])
    expect(tops[0].p!.cuts[0].x).toBeCloseTo(0.3)
  })
})

describe('szafki wiszące', () => {
  const base = () => { const p = oneRoom(5, 3), k = { ...defaultKitchen(g.roomEdges(p.rooms[0])[0].id), main: (['fridge', 'draw', 'sink', 'hob', 'draw'] as const).map((t) => ({ t, w: 0.6 })) }; return { p, k } }
  const of = (p: Project, k: Parameters<typeof kitchenItems>[1], ref: string) => kitchenItems(p, k, 'g').filter((i) => i.ref === ref)
  it('układ automatyczny: przerwa przy lodówce, okap nad płytą', () => {
    const { p, k } = base()
    expect(autoRow(p, k, 'main', 1).map((m) => m.t)).toEqual(['gap', 'door', 'door', 'hood', 'door'])
    expect(of(p, k, 'std-k-wall').map((i) => i.x.toFixed(2))).toEqual(['0.90', '1.50', '2.70'])
  })
  it('drugi rząd wisi nad pierwszym i nad lodówką, bez kolizji i pod sufitem', () => {
    const { p, k } = base(), q = { ...k, second: true }, all = of(p, q, 'std-k-wall'), top = all.filter((i) => i.y > 2)
    expect(top.map((i) => [+i.x.toFixed(2), i.d])).toEqual([[0.3, 0.6], [0.9, 0.35], [1.5, 0.35], [2.7, 0.35]])
    for (const i of top) { expect(i.y).toBeCloseTo(2.17); expect(i.y + i.h).toBeLessThan(2.6) }
    expect(kitchenWarnings(p, q)).toEqual([])
    p.items = kitchenItems(p, q, 'g').map((i) => ({ ...i, group: undefined }))
    expect(findIssues(p).filter((i) => i.bad && !p.items.some((x) => i.items.includes(x.id) && ['std-k-top', 'std-k-tap'].includes(x.ref))).map((i) => i.text)).toEqual([])
  })
  it('ostrzega o braku miejsca pod sufitem i o wejściu w słupek', () => {
    const { p, k } = base()
    expect(kitchenWarnings(p, { ...k, second: true, upperH: 1.1 }).join()).toContain('pod sufitem')
    expect(kitchenWarnings(p, { ...k, up: { main: [{ t: 'door', w: 0.6 }] } }).join()).toContain('wysoką')
  })
  it('zmiana szerokości i usunięcie nie ruszają pozostałych szafek', () => {
    const list = [{ t: 'door' as const, w: 0.6 }, { t: 'gap' as const, w: 0.5 }, { t: 'glass' as const, w: 0.4 }]
    expect(sumW(resizeUpper(list, 0, 0.8).slice(0, 2))).toBeCloseTo(1.1)
    expect(dropUpper(list, 0)).toEqual([{ t: 'gap', w: 1.1 }, { t: 'glass', w: 0.4 }])
  })
  it('strona zawiasów trafia do lodówki i szafek', () => {
    const { p, k } = base()
    expect(hingeOf(of(p, k, 'std-k-tallf')[0])).toBe('l')
    k.main[0] = { ...k.main[0], hinge: 'r' } as never
    expect(hingeOf(of(p, k, 'std-k-tallf')[0])).toBe('r')
    expect(hingeOf({ ref: 'std-fridge' })).toBe('r'); expect(hingeOf({ ref: 'std-fridge2' })).toBeNull(); expect(hingeOf({ ref: 'std-k-draw' })).toBeNull()
  })
  it('panel nad blatem omija okno', () => {
    const { p, k } = base()
    p.openings = [{ id: 'o', wallId: k.wallId, type: 'win-1', offset: 1.5, w: 0.6, h: 1, sill: 1.1, color: '#fff', hinge: 'l', swing: 'in', open: 0 }]
    const s = of(p, { ...k, splash: '#ffffff' }, 'std-k-splash')
    expect(s.map((i) => +i.h.toFixed(2))).toEqual([0.55, 0.2, 0.7, 0.55])
  })
})

describe('malowanie pomieszczenia', () => {
  it('obejmuje ścianę pomalowaną wcześniej osobno', () => {
    const r = makeRoom('living', 'Salon', g.rectCorners(0, 0, 4, 3, 0.12))
    r.corners[1].wall.finish = { ...r.wallFinish, color: '#ff0000' }
    r.corners[2].wall.finish = { ...r.wallFinish, color: '#00ff00', tex: 'metro-white' }
    editRoomFinish(r, (f) => { f.color = '#123456' })
    expect(r.wallFinish.color).toBe('#123456')
    expect(r.corners[1].wall.finish).toBeUndefined()
    expect(r.corners[2].wall.finish).toMatchObject({ color: '#123456', tex: 'metro-white' })
  })
})

describe('pasek pod sufitem', () => {
  it('jest liczony osobno od farby i płytek, a suma się zgadza', () => {
    const p = oneRoom(), r = p.rooms[0], sum = () => { const e = g.allEdges(p); return wallFinishes(p, e, e[0]) }
    r.wallFinish = { color: '#336699' }
    const before = sum()
    r.band = { h: 0.1, color: '#ffffff' }
    const len = g.roomEdges(r)[0].len, after = sum()
    expect(before.band).toBe(0)
    expect(after.band).toBeCloseTo(0.1 * len)
    expect(after.paint + after.band).toBeCloseTo(before.paint)
    r.wallFinish = { color: '#336699', tex: 'metro-white' } // płytki do sufitu kończą się pod paskiem
    expect(sum().tiled).toBeCloseTo((r.height - 0.1) * len); expect(sum().paint).toBeCloseTo(0)
    expect(deserialize(serialize(p, lib)).project.rooms[0].band).toEqual({ h: 0.1, color: '#ffffff' })
  })
})

describe('strony świata', () => {
  it('bez ustawienia słońce świeci tak jak dotąd', () => { for (const h of [6, 9, 13, 18]) { const a = ((h - 6) / 12) * Math.PI, s = sunAt(h); expect(s.x).toBeCloseTo(Math.cos(a) * 26); expect(s.z).toBeCloseTo(13) } })
  it('słońce wschodzi na wschodzie i zachodzi na zachodzie', () => { for (const n of [0, 90, 215]) { const { east } = compass(n); expect(g.dot(sunAt(7, n), east)).toBeGreaterThan(20); expect(g.dot(sunAt(17, n), east)).toBeLessThan(-20) } })
  it('nazywa kierunek okna', () => { expect(facing({ x: 0, z: -1 }).name).toBe('północ'); expect(facing({ x: 0, z: -1 }, 90).name).toBe('zachód'); expect(facing({ x: 1, z: 1 }).name).toBe('południowy wschód') })
  it('odrzuca zdjęcie z obcego adresu', () => {
    const p = { ...oneRoom(), north: 40, outside: { bg: 'photo' as const, rot: 0, level: 0, image: 'https://example.com/x.jpg' } }
    const q = deserialize(serialize(p, lib)).project
    expect([q.outside, q.north]).toEqual([undefined, 40])
  })
})

describe('ilości materiałów', () => {
  it('odejmuje otwory i dodaje zapas', () => {
    const p = oneRoom(4, 3)
    p.rooms[0].wallFinish = { color: '#ffffff' }
    p.cost = { prices: {}, waste: 0.1, coats: 2, cover: 10 }
    const paint = () => materials(p, lib).find((r) => r.key === 'paint:#ffffff')!.qty
    expect(paint()).toBeCloseTo((14 * 2.6 * 2) / 10)
    expect(materials(p, lib).find((r) => r.key.startsWith('floor:'))!.qty).toBeCloseTo(13.2)
    p.openings = [{ id: 'o', wallId: g.roomEdges(p.rooms[0])[0].id, type: 'door', offset: 2, w: 1, h: 2, sill: 0, color: '#fff', hinge: 'l', swing: 'in', open: 0 }]
    expect(paint()).toBeCloseTo(((14 * 2.6 - 2) * 2) / 10)
    p.rooms[0].wallFinish = { color: '#ffffff', tex: 'metro-white', texHeight: 1.3 }
    expect(materials(p, lib).find((r) => r.key === 'wall:metro-white')!.qty).toBeCloseTo((14 * 1.3 - 1.3) * 1.1)
  })
})

describe('link i warianty', () => {
  it('projekt wraca z linku', async () => {
    const p = demoProject(), { code, dropped } = await encodeProject(p, lib, false), back = await decodeProject(code)
    expect(code).toMatch(/^[\w-]+$/)
    expect(dropped).toEqual([])
    expect(back.project.items.map((i) => i.ref)).toEqual(p.items.map((i) => i.ref))
    expect(back.project.rooms[0].corners[1].x).toBeCloseTo(p.rooms[0].corners[1].x, 3)
  })
  it('ucięty link daje zrozumiały błąd', async () => { const { code } = await encodeProject(demoProject(), lib, false); await expect(decodeProject(code.slice(0, 300))).rejects.toThrow('Link do projektu') })

  const S = () => useStore.getState()
  beforeEach(() => S().open(demoProject()))
  it('przełączanie wariantów zachowuje obie wersje', () => {
    const n = S().project.items.length
    S().addVariant('B')
    const [a, b] = S().project.variants!
    S().commit((d) => { d.items = d.items.slice(0, 3) })
    S().switchVariant(a.id)
    expect(S().project.items).toHaveLength(n)
    S().switchVariant(b.id)
    expect(S().project.items).toHaveLength(3)
    const back = deserialize(serialize(S().project, lib)).project
    expect(back.variants!.find((v) => v.id === a.id)!.data!.items).toHaveLength(n)
    S().removeVariant(a.id)
    expect(S().project.variants).toBeUndefined()
    S().undo()
    expect(S().project.variants).toHaveLength(2)
  })
  it('kilka mebli: obrót, wyrównanie, kopia i usunięcie', () => {
    const ids = S().project.items.slice(0, 3).map((i) => i.id), n = S().project.items.length, get = () => S().project.items.filter((i) => ids.includes(i.id))
    const d0 = g.dist(get()[0], get()[1])
    S().rotateItems(ids, Math.PI / 2)
    expect(g.dist(get()[0], get()[1])).toBeCloseTo(d0)
    S().alignItems(ids, 'x0')
    const left = get().map((i) => g.bounds(g.itemCorners(i)).x0)
    expect(Math.max(...left) - Math.min(...left)).toBeCloseTo(0)
    S().set({ sel: pickItems(ids) })
    S().duplicate()
    expect(S().project.items).toHaveLength(n + 3)
    S().remove()
    expect(S().project.items).toHaveLength(n)
  })
  it('skala podkładu liczy się od wskazanego odcinka', () => {
    S().commit((d) => { d.underlay = { data: 'data:,', ratio: 1, x: 1, z: 1, w: 10, rot: 0, opacity: 1, visible: true, locked: false } })
    S().set({ calib: [{ x: 0, z: 0 }, { x: 2, z: 0 }] })
    S().calibrate(3)
    expect(S().project.underlay).toMatchObject({ w: 15, x: 1.5, z: 1.5 })
  })
})
