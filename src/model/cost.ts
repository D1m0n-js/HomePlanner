import { itemName, resolve } from '../catalog/items'
import { surfaceById } from '../catalog/textures'
import * as g from './geometry'
import { hasLedge, ledgeOf, openingType } from './openings'
import { hasSkirt, SKIRT, skirtOf } from './skirting'
import type { CostSettings, Library, Project } from './types'

export const costOf = (p: Project): CostSettings => p.cost ?? { prices: {}, waste: 0.1, coats: 2, cover: 10 }

export interface MatRow { key: string; group: string; name: string; note: string; qty: number; unit: string; price: number }
export interface ItemRow { key: string; name: string; ikea: boolean; size: string; room: string; n: number; price: number; url?: string; ids: string[] }

const cm = (v: number) => (Math.round(v * 1000) / 10).toLocaleString('pl-PL')

/** Powierzchnie wykończeń w pomieszczeniu: farba i płytki liczone osobno, bez otworów. */
export function wallFinishes(p: Pick<Project, 'rooms' | 'openings'>, edges: g.Edge[], e: g.Edge) {
  const f = e.room.corners[e.i].wall.finish ?? e.room.wallFinish, H = e.room.height, split = f.tex ? f.texHeight ?? H : 0
  const edge = e.room.band ? H - Math.min(e.room.band.h, H) : H
  let paint = 0, tiled = 0, band = 0
  for (const b of g.wallBands(e.len, H, [...g.cutsOn(p.openings, edges, e), ...g.heightCuts(edges, e)])) for (const [y0, y1] of b.solid) {
    const yw = Math.max(y0, Math.min(y1, edge)), t = Math.max(0, Math.min(yw, split) - y0)
    tiled += t * (b.u1 - b.u0)
    paint += (yw - y0 - t) * (b.u1 - b.u0)
    band += (y1 - yw) * (b.u1 - b.u0)
  }
  return { f, paint, tiled, band }
}

export function materials(p: Project, lib: Library): MatRow[] {
  const c = costOf(p), rows = new Map<string, MatRow & { rooms: Set<string> }>(), edges = g.allEdges(p)
  const add = (key: string, group: string, name: string, qty: number, unit: string, room?: string) => {
    const r = rows.get(key) ?? { key, group, name, note: '', qty: 0, unit, price: c.prices[key] ?? 0, rooms: new Set<string>() }
    r.qty += qty
    if (room) r.rooms.add(room)
    rows.set(key, r)
  }
  const tex = (id: string) => surfaceById.get(id)?.name ?? lib.textures.find((t) => t.id === id)?.name ?? 'Własna tekstura', k = 1 + c.waste
  for (const r of p.rooms) {
    add('floor:' + r.floor.tex, 'Podłogi', tex(r.floor.tex), g.area(r.corners) * k, 'm²', r.name)
    add('ceiling', 'Farby', 'Farba sufitowa', (g.area(r.corners) * c.coats) / c.cover, 'l', r.name)
    const sk = skirtOf(r), plain = (Object.keys(SKIRT) as (keyof typeof SKIRT)[]).every((x) => sk[x] === SKIRT[x])
    // zwykła biała listwa zachowuje klucz z poprzedniej wersji, a z nim wpisaną cenę
    const skKey = plain ? 'skirting' : `skirting:${cm(sk.h)}x${cm(sk.t)}:${sk.profile}:${sk.color}`
    const skColor = plain ? 'biała' : sk.color.startsWith('tex:') ? tex(sk.color.slice(4)) : sk.color.startsWith('wood:') ? `drewno ${sk.color.slice(5)}` : sk.color
    for (const e of g.roomEdges(r)) {
      const { f, paint, tiled, band } = wallFinishes(p, edges, e)
      if (paint > 0.01) add('paint:' + f.color, 'Farby', `Farba ścienna ${f.color}`, (paint * c.coats) / c.cover, 'l', r.name)
      if (band > 0.001) add('paint:' + r.band!.color, 'Farby', `Farba ścienna ${r.band!.color}`, (band * c.coats) / c.cover, 'l', r.name)
      if (tiled > 0.01) add('wall:' + f.tex, 'Okładziny ścian', tex(f.tex!), tiled * k, 'm²', r.name)
      if (hasSkirt(r, r.corners[e.i].wall)) add(skKey, 'Podłogi', `Listwa przypodłogowa ${cm(sk.h)} × ${cm(sk.t)} cm, ${skColor}`, (e.len - g.cutsOn(p.openings, edges, e).filter((q) => q.y0 < sk.h).reduce((s, q) => s + q.u1 - q.u0, 0)) * k, 'mb', r.name)
    }
  }
  for (const o of p.openings) {
    const t = openingType(o.type), e = g.findEdge(p, o.wallId)
    if (!e) continue
    if (t.kind !== 'pass') add(`op:${o.type}:${cm(o.w)}x${cm(o.h)}`, 'Drzwi i okna', `${t.name} ${cm(o.w)} × ${cm(o.h)} cm`, 1, 'szt.', e.room.name)
    if (hasLedge(o)) { const l = ledgeOf(o), d = g.thicknessAt(edges, e, o.offset) / 2 + l.out; add(`ledge:${cm(o.w + 2 * l.side)}x${cm(d)}:${l.color}`, 'Drzwi i okna', `Parapet wewnętrzny ${cm(o.w + 2 * l.side)} × ${cm(d)} cm`, 1, 'szt.', e.room.name) }
  }
  for (const i of p.items) { const r = resolve(i.ref); if (r.gen === 'inst') add('inst:' + i.ref, 'Instalacje', `${r.name} ${r.desc}`, 1, 'szt.', g.roomAt(p.rooms, i)?.name) }
  const order = ['Podłogi', 'Okładziny ścian', 'Farby', 'Drzwi i okna', 'Instalacje']
  return [...rows.values()].map(({ rooms, ...r }) => ({ ...r, note: [...rooms].join(', ') })).sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || a.name.localeCompare(b.name, 'pl'))
}

export function shopping(p: Project): ItemRow[] {
  const m = new Map<string, ItemRow>()
  for (const it of p.items) {
    const r = resolve(it.ref)
    if ((r.gen === 'block' && !r.custom) || r.gen === 'inst') continue
    const size = [it.w, it.d, it.h].map((v) => Math.round(v * 1000) / 10).join(' × '), room = g.roomAt(p.rooms, it)?.name ?? '—', key = [itemName(it), size, room, it.price].join('|')
    const e = m.get(key) ?? { key, name: itemName(it), ikea: r.ikea, size, room, n: 0, price: it.price ?? 0, url: r.url, ids: [] }
    e.n++
    e.ids.push(it.id)
    m.set(key, e)
  }
  return [...m.values()].sort((a, b) => a.room.localeCompare(b.room, 'pl') || a.name.localeCompare(b.name, 'pl'))
}

export const totals = (p: Project, lib: Library) => {
  const mat = materials(p, lib).reduce((s, r) => s + r.qty * r.price, 0), items = p.items.reduce((s, i) => s + (i.price ?? 0), 0)
  return { mat, items, all: mat + items }
}
export const zl = (v: number) => v.toLocaleString('pl-PL', { style: 'currency', currency: 'PLN' })
