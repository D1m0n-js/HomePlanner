import * as g from './geometry'
import type { Item, Kitchen, KitchenKind, KitchenMod, Project } from './types'
import { uid } from './types'

/* Kreator kuchni: z listy modułów powstają szafki, wspólny blat, szafki górne, okap i bateria. */

export const MODS: Record<KitchenKind, { label: string; w: number; min: number; max: number; tall?: boolean; name?: string; ref: string; p?: Record<string, unknown> }> = {
  draw: { label: 'Szuflady', w: 0.6, min: 0.3, max: 1.2, ref: 'std-k-draw' },
  door: { label: 'Szafka z drzwiami', w: 0.6, min: 0.2, max: 1.2, ref: 'std-k-base' },
  sink: { label: 'Zlewozmywak', w: 0.6, min: 0.45, max: 1.2, ref: 'std-k-sink', name: 'Szafka ze zlewozmywakiem', p: { white: false } },
  dish: { label: 'Zmywarka', w: 0.6, min: 0.45, max: 0.6, ref: 'std-k-base', name: 'Zmywarka w zabudowie', p: { dish: true } },
  hob: { label: 'Płyta z piekarnikiem', w: 0.6, min: 0.6, max: 0.9, ref: 'std-k-gas', name: 'Płyta indukcyjna z piekarnikiem', p: { hob: 'ind' } },
  washer: { label: 'Pralka pod blatem', w: 0.6, min: 0.6, max: 0.65, ref: 'std-washer' },
  fridge: { label: 'Lodówka w zabudowie', w: 0.6, min: 0.55, max: 0.9, tall: true, ref: 'std-k-tallf' },
  oven: { label: 'Słupek z piekarnikiem', w: 0.6, min: 0.6, max: 0.6, tall: true, ref: 'std-k-tallo' },
  pantry: { label: 'Słupek spiżarniany', w: 0.4, min: 0.3, max: 0.6, tall: true, ref: 'std-k-tall' },
  filler: { label: 'Blenda', w: 0.05, min: 0.02, max: 0.3, ref: 'std-k-filler' },
}

export const BASE_H = 0.9, TOP_T = 0.038, DEPTH = 0.6, CORNER = 0.95, UPPER_Y = 1.45, UPPER_D = 0.35
export const sumW = (m: KitchenMod[] = []) => m.reduce((s, x) => s + x.w, 0)
export const defaultKitchen = (wallId: string): Kitchen => ({ wallId, from: 0, main: [], upper: true, upperH: 0.72, hood: true, front: '#f4f4f1', body: '#f4f4f1', top: 'wood:#c9a477', metal: '#9a9da0', handle: 'bar' })

/** Ściany po bokach głównej, jeśli tworzą z nią wewnętrzny kąt prosty. */
export function arms(p: Project, wallId: string) {
  const e = g.findEdge(p, wallId)
  if (!e) return {}
  const l = g.edgeAt(e.room, e.i - 1), r = g.edgeAt(e.room, e.i + 1)
  const ok = (a: g.Edge, b: g.Edge) => Math.abs(g.dot(a.dir, b.dir)) < 0.02 && a.dir.x * b.dir.z - a.dir.z * b.dir.x > 0
  return { left: ok(l, e) && l.len > CORNER ? l : undefined, right: ok(e, r) && r.len > CORNER ? r : undefined }
}

/** Najdłuższy odcinek ściany bez drzwi i niskich okien. */
export function freeSpan(p: Project, e: g.Edge) {
  const cuts = g.cutsOn(p.openings, g.allEdges(p), e).filter((c) => c.y0 < BASE_H - 0.06).sort((a, b) => a.u0 - b.u0)
  let best = { u0: 0, u1: 0 }, u = 0
  for (const c of [...cuts, { u0: e.len, u1: e.len }]) { if (c.u0 - u > best.u1 - best.u0) best = { u0: u, u1: c.u0 }; u = Math.max(u, c.u1) }
  return best
}

/** Miejsce na moduły na każdej ścianie zabudowy: początek i długość. */
export function runs(p: Project, k: Kitchen) {
  const e = g.findEdge(p, k.wallId)
  if (!e) return null
  const a = arms(p, k.wallId), left = k.left && a.left, right = k.right && a.right
  const u0 = left ? CORNER : k.from
  return {
    main: { e, u0, room: e.len - u0 - (right ? CORNER : 0), mods: k.main },
    left: left ? { e: left, u0: left.len - CORNER - sumW(k.left), room: left.len - CORNER, mods: k.left! } : undefined,
    right: right ? { e: right, u0: CORNER, room: right.len - CORNER, mods: k.right! } : undefined,
  }
}

const split = (len: number, kind: KitchenKind): KitchenMod[] => {
  if (len < 0.02) return []
  if (len < 0.2) return [{ t: 'filler', w: len }]
  const n = Math.ceil(len / 0.8 - 0.01)
  return Array.from({ length: n }, () => ({ t: kind, w: len / n }))
}

export interface AutoOpts { fridge: boolean; oven: boolean; pantry: boolean; dish: boolean; washer: boolean }
/** Układ ciągu: wysoka zabudowa z boku, zlew obok zmywarki, blat roboczy między zlewem a płytą. */
export function autoLayout(len: number, o: AutoOpts, arm = false): KitchenMod[] {
  if (arm) { const d = o.dish && len >= 0.6 - 1e-6 ? 0.6 : o.dish && len >= 0.45 ? 0.45 : 0; return [...(d ? [{ t: 'dish' as const, w: d }] : []), ...split(len - d, 'draw')] }
  const L = Math.floor(len * 1000) / 1000, must: KitchenKind[] = ['sink', 'hob']
  const opt: KitchenKind[] = [...(o.fridge ? ['fridge' as const] : []), ...(o.dish ? ['dish' as const] : []), ...(o.oven ? ['oven' as const] : []), ...(o.washer ? ['washer' as const] : []), ...(o.pantry ? ['pantry' as const] : [])]
  let used = 0
  const has = new Set<KitchenKind>()
  for (const t of [...must, ...opt]) { let w = MODS[t].w; if (t === 'dish' && used + w > L + 1e-6) w = 0.45; if (used + w <= L + 1e-6) { has.add(t); used += w } }
  const mod = (t: KitchenKind): KitchenMod[] => (has.has(t) ? [{ t, w: MODS[t].w }] : [])
  let rest = L - used
  const midW = Math.min(rest, 1.2), endW = rest - midW > 0.35 ? Math.min(rest - midW, 0.8) : 0
  rest -= midW + endW
  return [...mod('fridge'), ...mod('oven'), ...mod('pantry'), ...split(rest, 'door'), ...mod('washer'), ...mod('sink'), ...mod('dish'), ...split(midW, 'draw'), ...mod('hob'), ...split(endW, 'draw')]
}

export function kitchenItems(p: Project, k: Kitchen, group: string): Item[] {
  const r = runs(p, k)
  if (!r) return []
  const out: Item[] = [], colors = { front: k.front, body: k.body, top: k.top, handle: k.metal }, edges = g.allEdges(p), tallH = UPPER_Y + k.upperH
  const place = (ref: string, e: g.Edge, u: number, w: number, d: number, h: number, y = 0, x: Partial<Item> = {}, off = d / 2 + 0.003) => {
    const inward = { x: -e.n.x, z: -e.n.z }, q = g.add(g.add(e.a, e.dir, u), inward, off)
    out.push({ id: uid(), ref, x: q.x, z: q.z, y, rot: g.rotFacing(inward), w, d, h, group, ...x })
  }
  const style = { handle: k.handle }
  type Span = { u0: number; u1: number; cuts: { x: number; k: string; w: number }[] }
  const run = (q: NonNullable<ReturnType<typeof runs>>['main'], topFrom: number | null, topTo: number | null, upFrom: number | null, upTo: number | null) => {
    const { e, mods } = q, spans: Span[] = [], windows = g.cutsOn(p.openings, edges, e).filter((c) => c.y1 > UPPER_Y + 0.02), maxH = e.room.height
    let u = q.u0, open: Span | null = topFrom === null ? null : { u0: topFrom, u1: u, cuts: [] }
    const uppers: [number, number][] = []
    if (upFrom !== null) uppers.push([upFrom, u])
    if (open) spans.push(open)
    for (const m of mods) {
      const M = MODS[m.t], c = u + m.w / 2
      if (M.tall) { place(M.ref, e, c, m.w, DEPTH, Math.min(tallH, maxH - 0.02), 0, { colors, p: { ...M.p, ...style } }); open = null }
      else {
        if (!open) spans.push((open = { u0: u, u1: u, cuts: [] }))
        if (m.t === 'washer') place(M.ref, e, c, 0.6, 0.57, 0.85)
        else place(M.ref, e, c, m.w, DEPTH, BASE_H, 0, { colors, ...(M.name ? { name: M.name } : {}), p: { ...M.p, ...style, run: true } })
        if (m.t === 'sink' || m.t === 'hob') open.cuts.push({ x: c, k: m.t, w: m.w })
        if (m.t === 'sink') place('std-k-tap', e, c, 0.06, 0.24, 0.36, BASE_H, { colors: { metal: k.metal } }, 0.15)
        open.u1 = u + m.w
        if (m.t === 'hob' && k.hood) { if (!windows.some((w) => w.u0 < u + m.w && w.u1 > u)) place('std-hood', e, c, m.w, 0.48, Math.min(0.9, maxH - 1.62), 1.6) }
        else if (m.t === 'filler' && uppers.length && Math.abs(uppers[uppers.length - 1][1] - u) < 1e-6) uppers[uppers.length - 1][1] = u + m.w
        else uppers.push([u, u + m.w])
      }
      u += m.w
    }
    if (topTo !== null) { if (open) open.u1 = topTo; else spans.push({ u0: u, u1: topTo, cuts: [] }) }
    if (upTo !== null) uppers.push([u, upTo])
    for (const s of spans) if (s.u1 - s.u0 > 0.01) { const c = (s.u0 + s.u1) / 2; place('std-k-top', e, c, s.u1 - s.u0, DEPTH, TOP_T, BASE_H - TOP_T, { colors: { top: k.top }, ...(s.cuts.length ? { p: { cuts: s.cuts.map((q) => ({ ...q, x: q.x - c })) } } : {}) }) }
    if (k.upper) for (const [a, b] of uppers) { // okno skraca albo wyklucza szafkę górną
      let s = a, t = b
      for (const w of windows) { if (w.u1 <= s || w.u0 >= t) continue; if (w.u0 - s >= t - w.u1) t = w.u0; else s = w.u1 }
      if (t - s > 0.19) place('std-k-wall', e, (s + t) / 2, t - s, UPPER_D, Math.min(k.upperH, maxH - UPPER_Y - 0.01), UPPER_Y, { colors: { front: k.front, body: k.body, handle: k.metal }, p: { layout: t - s > 0.62 ? 'D' : 'l', ...style } })
    }
  }
  const { main, left, right } = r, L = main.e.len
  run(main, left ? 0 : null, right ? L : null, left ? 0 : null, right ? L : null)
  // blat ramienia zaczyna się za blatem ściany głównej, szafki górne za szafkami narożnymi
  if (left) run(left, null, left.e.len - DEPTH - 0.003, null, left.e.len - UPPER_D - 0.003)
  if (right) run(right, DEPTH + 0.003, null, UPPER_D + 0.003, null)
  const corner = (e: g.Edge) => place('std-k-corner', e, CORNER / 2 + 0.003, CORNER, CORNER, BASE_H, 0, { colors, p: { ...style, run: true } })
  if (left) corner(main.e)
  if (right) corner(right.e)
  return out
}

export function kitchenWarnings(p: Project, k: Kitchen): string[] {
  const r = runs(p, k), out: string[] = []
  if (!r) return ['Wybierz ścianę.']
  const edges = g.allEdges(p)
  for (const [q, name] of [[r.main, 'głównej ścianie'], [r.left, 'lewej ścianie'], [r.right, 'prawej ścianie']] as const) {
    if (!q) continue
    const over = sumW(q.mods) - q.room
    if (over > 0.004) { out.push(`Na ${name} brakuje ${Math.ceil(over * 100)} cm.`); continue }
    let u = q.u0, door = false, win = false
    for (const m of q.mods) { for (const c of g.cutsOn(p.openings, edges, q.e)) if (c.u0 < u + m.w - 0.01 && c.u1 > u + 0.01) { if (c.y0 < 0.1) door = true; else if (c.y0 < BASE_H - 0.06 || (MODS[m.t].tall && c.y0 < 2)) win = true } u += m.w }
    if (door) out.push(`Szafki na ${name} zastawiają drzwi lub przejście.`)
    if (win) out.push(`Szafki na ${name} zasłaniają okno.`)
  }
  return out
}

/** Rozciąga lub zwęża zwykłe szafki tak, żeby ciąg miał zadaną długość; reszta trafia w blendę. */
export function stretch(mods: KitchenMod[], len: number): KitchenMod[] {
  const out = mods.filter((m) => m.t !== 'filler').map((m) => ({ ...m })), flex = out.filter((m) => m.t === 'draw' || m.t === 'door')
  for (let n = 0; n < 6; n++) {
    const diff = len - sumW(out), open = flex.filter((m) => (diff > 0 ? m.w < 1.2 : m.w > MODS[m.t].min))
    if (Math.abs(diff) < 1e-6 || !open.length) break
    for (const m of open) m.w = Math.max(MODS[m.t].min, Math.min(1.2, m.w + diff / open.length))
  }
  const rest = len - sumW(out)
  return rest > 0.02 ? [...out, { t: rest > 0.3 ? 'draw' : 'filler', w: rest }] : out
}
