import { beforeEach, describe, expect, it } from 'vitest'
import { itemModel } from '../scene/models'
import { findIssues } from './checks'
import * as g from './geometry'
import { defaultHall, defaultLevels, depthOf, hallHinge, hiEdge, levelEdges, tierCells, tiers, goodDepth, HALL_MODS, hallEnd, hallItems, hallLayout, hallLevels, hallSpan, hallStretch, hallSum, hallWarnings, roomDepth, type HallOpts } from './hall'
import { deserialize, serialize } from './storage'
import { emptyProject, makeRoom, useStore } from './store'
import type { Hall, HallKind, Opening, Project } from './types'

const none: HallOpts = { ward: false, slide: false, seat: false, shoe: false, chest: false, shelf: false }
const hallway = (w = 4, d = 1.8, h = 2.6): Project => ({ ...emptyProject(), rooms: [makeRoom('hall', 'Przedpokój', g.rectCorners(0, 0, w, d, [0.12, 0.12, 0.12, 0.12]), h)] })
const edges = (p: Project) => g.roomEdges(p.rooms[0])
const long = (p: Project) => edges(p)[0]
const door = (wallId: string, offset: number, type = 'door'): Opening => ({ id: 'o' + offset, wallId, type, offset, w: 0.9, h: 2.05, sill: 0, flip: false, swing: 1, color: '#fff' }) as unknown as Opening

describe('kreator przedpokoju', () => {
  it('układ wypełnia dostępny odcinek i trzyma się wymiarów modułów', () => {
    for (const o of [{ ...none, ward: true, seat: true, shoe: true }, { ...none, slide: true, seat: true }, { ward: true, slide: true, seat: true, shoe: true, chest: true, shelf: true }])
      for (let len = 0.3; len < 7; len += 0.13) {
        const mods = hallLayout(len, o)
        expect(hallSum(mods)).toBeLessThanOrEqual(len + 1e-6)
        for (const m of mods) { expect(m.w).toBeGreaterThanOrEqual(HALL_MODS[m.t].min - 1e-6); expect(m.w).toBeLessThanOrEqual(HALL_MODS[m.t].max + 1e-6) }
        if (mods.length && len > 4) expect(hallSum(mods)).toBeGreaterThan(len - 0.01)
      }
  })
  it('odbicie zamienia strony', () => {
    const o = { ...none, ward: true, seat: true }
    expect(hallLayout(2, o).map((m) => m.t)).toEqual(['ward', 'seat'])
    expect(hallLayout(2, o, true).map((m) => m.t)).toEqual(['seat', 'ward'])
  })
  it('mierzy szerokość przedpokoju i dobiera głębokość', () => {
    for (const e of edges(hallway(4, 1.8))) expect(roomDepth(e, e.len / 2)).toBeCloseTo(e.len > 3 ? 1.8 : 4, 2)
    expect(goodDepth(long(hallway(4, 1.8)))).toBeCloseTo(0.6)
    expect(goodDepth(long(hallway(4, 1.3)))).toBeCloseTo(0.4)
    expect(goodDepth(long(hallway(4, 1)))).toBeCloseTo(0.35)
  })
  it('omija drzwi i meble, ale nie własną zabudowę', () => {
    const p = hallway(), e = long(p), k = { h: 2.1, d: 0.6 }
    expect(hallSpan(p, e, k)).toEqual({ u0: 0, u1: e.len })
    p.openings.push(door(e.id, 1))
    const s = hallSpan(p, e, k), c = g.cutsOn(p.openings, g.allEdges(p), e)[0]
    expect(s.u0).toBeGreaterThan(c.u1); expect(s.u1).toBeCloseTo(e.len)
    p.items.push(...hallItems(p, { ...defaultHall(e.id), from: s.u0, mods: [{ t: 'ward', w: 1 }] }, 'grupa'))
    expect(hallSpan(p, e, k).u0).toBeGreaterThanOrEqual(s.u0 + 1 - 1e-6); expect(hallSpan(p, e, k).u0).toBeLessThan(s.u0 + 1.02)
    expect(hallSpan(p, e, k, 'grupa')).toEqual(s)
  })
  it('nie zastawia drzwi na sąsiedniej ścianie', () => {
    const p = hallway(4, 1.8), [a, b, , d] = edges(p), k = { h: 2.1, d: 0.6 }
    p.openings.push(door(b.id, 0.7, 'door-entry'))
    expect(hallSpan(p, a, k).u1).toBeLessThan(a.len - 0.5)
    expect(hallSpan(p, a, k).u0).toBe(0)
    const full = { ...defaultHall(a.id), mods: [{ t: 'slide' as const, w: 3.6 }] }
    expect(hallWarnings(p, { ...full, from: 0.4 }).join()).toContain('przed drzwiami')
    expect(hallWarnings(p, { ...full, mods: [{ t: 'slide', w: 2 }] }).join()).not.toContain('przed drzwiami')
    // drzwi w dalszej części ściany nie przeszkadzają
    const q = hallway(4, 4), e = edges(q); q.openings.push(door(e[3].id, 0.8), door(e[1].id, 3.2))
    const s = hallSpan(q, e[0], k); expect(s).toEqual({ u0: 0, u1: e[0].len }); expect(d.len).toBeCloseTo(1.8)
  })
  it('każdy rodzaj i wariant daje meble w obrysie pokoju, z niepustym modelem', () => {
    const p = hallway(), e = long(p)
    for (const [t, M] of Object.entries(HALL_MODS)) for (const look of M.looks?.map((x) => x[0]) ?? [undefined]) for (const over of M.overs ?? [undefined]) for (const top of ['door', 'lift', 'open', 'none'] as const) {
      const k: Hall = { ...defaultHall(e.id), top, mods: [{ t: t as HallKind, w: M.w, look, over }], led: true, panel: '#c9a477' }
      for (const it of hallItems(p, k, 'x')) {
        const xs = g.itemCorners(it)
        expect(it.y + it.h).toBeLessThanOrEqual(2.6)
        for (const q of xs) { expect(q.x).toBeGreaterThan(-0.001); expect(q.z).toBeGreaterThan(-0.001); expect(q.x).toBeLessThan(4.001); expect(q.z).toBeLessThan(1.801) }
        let n = 0; itemModel(it).traverse(() => { n++ }); expect(n, it.ref).toBeGreaterThan(1)
      }
    }
  })
  it('stoi przy każdej ścianie bez zgłoszeń kolizji', () => {
    const p = hallway(4, 4)
    for (const e of edges(p)) {
      const mods = hallLayout(e.len, { ...none, ward: true, seat: true, shoe: true, chest: true }), k = { ...defaultHall(e.id), mods }
      expect(hallWarnings(p, k)).toEqual([])
      expect(findIssues({ ...p, items: hallItems(p, k, 'x') }).filter((i) => i.bad)).toEqual([])
    }
  })
  it('nadstawki sięgają sufitu i znikają, gdy brakuje miejsca', () => {
    const k = defaultHall('x')
    expect(hallLevels(k, 2.6)).toMatchObject({ h: 2.1, top: true }); expect(hallLevels(k, 2.6).topH).toBeCloseTo(0.49)
    expect(hallLevels(k, 2.2).top).toBe(false); expect(hallLevels({ ...k, h: 3 }, 2.6).h).toBeCloseTo(2.58)
  })
  it('ostrzega o drzwiach, długości i wąskim przejściu', () => {
    const p = hallway(4, 1.3), e = long(p), k = { ...defaultHall(e.id), mods: [{ t: 'ward' as const, w: 1.2 }, { t: 'slide' as const, w: 3 }] }
    p.openings.push(door(e.id, 1))
    const w = hallWarnings(p, k).join(' ')
    expect(w).toContain('za długa'); expect(w).toContain('zasłania drzwi'); expect(w).toContain('zostaje tylko 70 cm')
    expect(hallWarnings(p, { ...k, wallId: 'brak' })).toHaveLength(1)
  })
  it('dopasowanie kończy się przed drzwiami, a z przerwą idzie do końca ściany', () => {
    const p = hallway(), e = long(p), k = { ...defaultHall(e.id), mods: [{ t: 'ward' as const, w: 0.5 }] }
    p.openings.push(door(e.id, 3))
    expect(hallEnd(p, e, k)).toBeLessThan(2.6); expect(hallEnd(p, e, k)).toBeGreaterThan(2.3)
    expect(hallEnd(p, e, { ...k, mods: [...k.mods, { t: 'gap', w: 1 }] })).toBe(e.len)
  })
  it('dopasowanie szerokości wypełnia ścianę', () => {
    expect(hallSum(hallStretch([{ t: 'ward', w: 0.5 }, { t: 'seat', w: 0.8 }], 3))).toBeCloseTo(3)
    expect(hallSum(hallStretch([{ t: 'slide', w: 3 }, { t: 'ward', w: 1 }], 3))).toBeCloseTo(3)
  })
  it('trzy poziomy szafy i nadstawka dają cztery segmenty', () => {
    const p = hallway(), e = long(p), k: Hall = { ...defaultHall(e.id), levels: defaultLevels(3, 2.1), mods: [{ t: 'ward', w: 1 }] }
    expect(levelEdges(k, 2.1)).toHaveLength(4); expect(tiers(k, k.mods[0], 2.1).map((x) => x.f)).toEqual(['drawer', 'door', 'door'])
    const cells = tierCells(k, k.mods[0], 2.1); expect(cells.map((c) => c.k).join('')).toBe('DDdd'); expect(cells.reduce((s, c) => s + c.v, 0)).toBeCloseTo(2.04)
    const [ward, top] = hallItems(p, k, 'x'); expect(ward.p!.layout.split(',')).toHaveLength(4); expect(ward.h + top.h).toBeCloseTo(2.59); expect(top.y).toBeCloseTo(ward.h)
    expect(hallWarnings(p, k)).toEqual([])
  })
  it('poziomy można łączyć, a za wysokie znikają z ostrzeżeniem', () => {
    const p = hallway(), e = long(p), m = { t: 'ward' as const, w: 0.5, lv: [undefined, 'rail' as const, 'join' as const] }, k: Hall = { ...defaultHall(e.id), levels: [0.5, 1.1], mods: [m] }
    expect(tiers(k, m, 2.1).map((x) => [x.f, +(x.y1 - x.y0).toFixed(2)])).toEqual([['drawer', 0.5], ['rail', 1.6]])
    expect(hallHinge(m, k)).toBe(false); expect(hallHinge({ t: 'ward', w: 0.5 }, k)).toBe(true)
    expect(hallWarnings(p, { ...k, levels: [1.5, 1.2] }).join()).toContain('Poziomy')
  })
  it('szafka nad siedziskiem trzyma się górnego poziomu, a bez poziomów nic się nie zmienia', () => {
    const p = hallway(), e = long(p), m = { t: 'seat' as const, w: 1, hi: 'door' as const }, k: Hall = { ...defaultHall(e.id), levels: [0.5, 1.2], mods: [m] }
    expect(hiEdge(k, m, 2.1)).toBeCloseTo(1.7)
    const items = hallItems(p, k, 'x'), panel = items.find((i) => i.ref === 'std-h-panel')!, cab = items.filter((i) => i.ref === 'std-h-top')
    expect(panel.y + panel.h).toBeCloseTo(1.7); expect(cab.map((c) => +c.y.toFixed(2))).toEqual([1.7, 2.1])
    expect(hiEdge({ ...k, levels: undefined }, m, 2.1)).toBeNull()
    expect(hallItems(p, { ...k, levels: undefined, mods: [{ t: 'ward', w: 0.9 }] }, 'x')[0].p!.layout).toBe('D')
  })
  it('szafka na buty jest płytsza, ale daje się pogłębić', () => {
    const k = defaultHall('x')
    expect(depthOf(k, { t: 'shoe', w: 0.7 })).toBe(0.3); expect(depthOf(k, { t: 'shoe', w: 0.7, d: 0.2 })).toBe(0.2)
  })
})

describe('zabudowa przedpokoju w projekcie', () => {
  const S = useStore.getState
  beforeEach(() => useStore.setState({ project: hallway(), sel: null } as never))
  it('buduje, przebudowuje i przetrwa zapis', () => {
    const e = long(S().project), k = { ...defaultHall(e.id), mods: [{ t: 'ward' as const, w: 0.9 }, { t: 'seat' as const, w: 1 }] }
    S().buildHall(k)
    const [group] = Object.keys(S().project.halls!), n = S().project.items.length
    expect(S().project.items.every((i) => i.group === group)).toBe(true)
    S().buildHall({ ...k, top: 'none' }, group)
    expect(S().project.items.length).toBe(n - 2)
    expect(Object.keys(S().project.halls!)).toEqual([group])
    const back = deserialize(serialize(S().project, { items: [], textures: [] })).project
    expect(back.halls).toEqual(S().project.halls); expect(back.items).toEqual(JSON.parse(JSON.stringify(S().project.items)))
  })
  it('każdy wariant projektu ma własną zabudowę', () => {
    const e = long(S().project)
    S().addVariant('Drugi')
    const first = S().project.variants![0].id, second = S().project.variants![1].id
    if (S().project.variant !== second) S().switchVariant(second)
    S().buildHall({ ...defaultHall(e.id), mods: [{ t: 'ward', w: 0.9 }] })
    S().switchVariant(first); expect(S().project.halls).toBeUndefined()
    S().switchVariant(second); expect(Object.keys(S().project.halls!)).toHaveLength(1)
  })
})
