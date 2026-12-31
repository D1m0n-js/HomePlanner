import { beforeEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import * as g from '../model/geometry'
import { dropRow, formatLayout, parseLayout, resizeRow, scaleRows, splitRow } from '../model/layout'
import { deserialize, serialize } from '../model/storage'
import { emptyProject, makeRoom, useStore } from '../model/store'
import type { Item, Project } from '../model/types'
import { GENS, newBuilder, type Params } from './build'
import { CATALOG, itemName, resolve } from './items'
import { applyOption, draftOf, framesOf, isChosen, placeResized, saveDraft, VARIANTS, variantsOf, withFrames, type Draft } from './variants'

const ikea = CATALOG.filter((c) => c.ikea)
const item = (ref: string, o: Partial<Item> = {}): Item => { const r = resolve(ref), [w, d, h] = r.sizes[0]; return { id: ref, ref, x: 2, z: 2, y: r.elev / 100, rot: 0, w: w / 100, d: d / 100, h: h / 100, ...o } }
/** Buduje samą geometrię i zwraca jej obrys (bez materiałów, które wymagają przeglądarki). */
const shape = (d: Draft) => {
  const box = new THREE.Box3()
  const b = newBuilder(); GENS[resolve(d.ref).gen].build(b, d.w, d.d, d.h, d.p)
  const geos = [...b.geos.values()].flat()
  for (const q of geos) { q.computeBoundingBox(); box.union(q.boundingBox!) }
  return { n: geos.length, s: box.getSize(new THREE.Vector3()) }
}

describe('warianty mebli IKEA', () => {
  it('każdy mebel IKEA ma warianty, a każdy wpis wskazuje istniejący mebel', () => {
    expect(ikea.filter((c) => !variantsOf(c.id)).map((c) => c.id)).toEqual([])
    expect(Object.keys(VARIANTS).filter((id) => !ikea.some((c) => c.id === id))).toEqual([])
  })
  it('każda opcja daje poprawny mebel, pozostaje wybrana i zmienia tylko istniejące materiały', () => {
    for (const c of ikea) for (const ch of VARIANTS[c.id].choices) for (const o of ch.options) {
      const d = applyOption(draftOf(item(c.id)), o), at = `${c.id} / ${ch.label} / ${o.label}`
      expect(isChosen(d, o), at).toBe(true)
      expect(Object.keys(d.colors).filter((k) => !(k in resolve(c.id).slots)), at).toEqual([])
      const m = shape(d)
      expect(m.n, at).toBeGreaterThan(0); expect(Number.isFinite(m.s.x + m.s.y + m.s.z), at).toBe(true)
      if (resolve(c.id).gen !== 'plant') expect(m.s.y, at).toBeLessThan(d.h + 0.12); expect(m.s.x, at).toBeLessThan(d.w + 0.12)
    }
  })
  it('mebel prosto z katalogu ma zaznaczoną opcję w każdym wyborze', () => {
    for (const c of ikea) { const d = draftOf(item(c.id)); for (const ch of VARIANTS[c.id].choices) if (!ch.when || ch.when(d)) expect(ch.options.some((o) => (!o.when || o.when(d)) && isChosen(d, o)), `${c.id} / ${ch.label}`).toBe(true) }
  })
  it('każdy korpus i każdy gotowy układ da się zbudować', () => {
    for (const c of ikea) {
      const f = VARIANTS[c.id].frames
      if (!f) continue
      for (const [w, dd, h] of c.sizes) {
        const d = draftOf(item(c.id, { w: w / 100, d: dd / 100, h: h / 100 })), cols = framesOf(d, f), same = withFrames(d, f, cols)
        expect(Math.abs(same.w - d.w), `${c.id} ${w}`).toBeLessThan(0.06)
        for (const k of f.cells) expect(shape(withFrames(d, f, cols.map((x) => ({ ...x, rows: x.rows.map((r) => ({ ...r, k })) })))).n, `${c.id} ${k}`).toBeGreaterThan(3)
        for (const [, s] of f.presets ?? []) { const q = withFrames(d, f, [{ ...scaleRows(parseLayout(s)[0], h), w: f.widths[0] }]); expect(framesOf(q, f)[0].rows.length).toBe(parseLayout(s)[0].rows.length); expect(shape(q).n).toBeGreaterThan(3) }
      }
    }
  })
  it('PAX składa się z korpusów różnej szerokości', () => {
    const f = VARIANTS['ikea-pax'].frames!, d = withFrames(draftOf(item('ikea-pax')), f, [{ w: 100, rows: [{ k: 'D', v: 1 }] }, { w: 75, rows: [{ k: 'w', v: 140 }, { k: 'd', v: 30 }, { k: 'd', v: 31 }] }, { w: 50, rows: [{ k: 'z', v: 1 }] }])
    expect(d.w).toBeCloseTo(2.25); expect(d.p.desc).toContain('100 + 75 + 50')
    expect(framesOf(d, f).map((c) => [c.w, c.rows.map((r) => r.k).join('')])).toEqual([[100, 'D'], [75, 'wdd'], [50, 'z']])
  })
  it('KALLAX zachowuje wkłady przy zmianie wielkości', () => {
    const f = VARIANTS['ikea-kallax-2x2'].frames!, big = VARIANTS['ikea-kallax-2x2'].choices[0].options.find((o) => o.label === '4 × 4')!
    let d = draftOf(item('ikea-kallax-2x2')); const c = framesOf(d, f); c[0].rows[1].k = 'l'
    d = applyOption(withFrames(d, f, c), big)
    const cols = framesOf(d, f); expect(cols).toHaveLength(4); expect(cols[0].rows.map((r) => r.k).join('')).toBe('oloo'); expect(d.w).toBeCloseTo(1.47)
  })
})

describe('układ kolumn i rzędów', () => {
  it('zapis i odczyt są zgodne', () => { const s = 'D*140,d*30.5=100|p=50'; expect(formatLayout(parseLayout(s))).toBe(s) })
  it('podział, usuwanie i zmiana wysokości zachowują sumę', () => {
    const c = scaleRows(parseLayout('D*2,d,d')[0], 200), sum = (x: typeof c) => x.rows.reduce((s, r) => s + r.v, 0)
    expect(sum(c)).toBeCloseTo(200); expect(sum(splitRow(c, 0))).toBeCloseTo(200); expect(splitRow(c, 0).rows).toHaveLength(4)
    expect(sum(dropRow(c, 2))).toBeCloseTo(200); expect(dropRow(dropRow(dropRow(c, 0), 0), 0).rows).toHaveLength(1)
    const r = resizeRow(c, 0, 500, 10); expect(sum(r)).toBeCloseTo(200); expect(Math.min(...r.rows.map((x) => x.v))).toBeCloseTo(10)
  })
})

describe('wariant w projekcie', () => {
  const S = useStore.getState, room = (): Project => ({ ...emptyProject(), rooms: [makeRoom('hall', 'Pokój', g.rectCorners(0, 0, 5, 4, [0.12, 0.12, 0.12, 0.12]), 2.6)] })
  beforeEach(() => useStore.setState({ project: room(), sel: null } as never))
  it('zapisuje tylko różnice, wraca do katalogu i przetrwa zapis pliku', () => {
    const it0 = item('ikea-malm-4'), [three, four] = [1, 2].map((i) => VARIANTS['ikea-malm-4'].choices[0].options[i])
    S().commit((p) => { p.items.push(it0) })
    S().commit((p) => saveDraft(p, p.items[0], applyOption(draftOf(p.items[0]), three)))
    let q = S().project.items[0]
    expect(itemName(q)).toBe('MALM komoda, 3 szuflady'); expect(q.h).toBeCloseTo(0.78); expect(Object.keys(q.p as Params).sort()).toEqual(['desc', 'layout'])
    expect(deserialize(serialize(S().project, { items: [], textures: [] })).project.items).toEqual(JSON.parse(JSON.stringify(S().project.items)))
    S().commit((p) => saveDraft(p, p.items[0], applyOption(draftOf(p.items[0]), four)))
    q = S().project.items[0]; expect(q.p?.layout).toBeUndefined(); expect(q.h).toBeCloseTo(1)
  })
  it('mebel w rogu zostaje w rogu po zmianie wymiarów', () => {
    const p = room(), a = item('ikea-pax', { x: 0.5, z: 0.3 }) // plecami do ściany z = 0, lewym bokiem przy x = 0
    const b = placeResized(p, a, 2, 0.37, 2.01); expect(b.x).toBeCloseTo(1); expect(b.z).toBeCloseTo(0.185)
    const c = placeResized(p, { ...a, x: 4.5 }, 2, 0.6, 2.01); expect(c.x).toBeCloseTo(4)
    const free = placeResized(p, { ...a, x: 2.5, z: 2 }, 2, 1, 2.01); expect([free.x, free.z]).toEqual([2.5, 2])
    const lamp = placeResized(p, item('ikea-hektar', { y: 1.7 }), 0.22, 0.22, 0.7); expect(lamp.y + 0.7).toBeCloseTo(2.6)
  })
})
