/* Układ frontów mebla: kolumny rozdzielone „|” (szerokość po „=”), w kolumnie rzędy od góry rozdzielone „,” (wysokość po „*”). */

export interface Cell { k: string; v: number }
export interface Col { w: number; rows: Cell[] }

/** Rodzaje pól; litery rozumie `carcass` w catalog/build. */
export const CELLS: Record<string, string> = {
  l: 'Drzwi, zawiasy z lewej', r: 'Drzwi, zawiasy z prawej', D: 'Para drzwi', j: 'Szklane, zawiasy z lewej', g: 'Szklane, zawiasy z prawej', G: 'Para szklanych drzwi',
  z: 'Drzwi z lustrem', Z: 'Para drzwi z lustrem', d: 'Szuflada', q: 'Dwie szuflady obok siebie', e: 'Wkład z 2 szufladami', u: 'Klapa', p: 'Otwarte półki', o: 'Otwarta wnęka', i: 'Wkład z półką', w: 'Drążek na ubrania',
  b: 'Pudełko', v: 'Piekarnik', m: 'Mikrofala',
}
export const OPEN_CELLS = 'opwi'
const PAIR: Record<string, string> = { l: 'D', r: 'D', j: 'G', g: 'G', z: 'Z' }, SINGLE: Record<string, string> = { D: 'l', G: 'j', Z: 'z' }

export const parseLayout = (s: string): Col[] =>
  s.split('|').map((c) => { const [a, w] = c.split('='); return { w: Number(w ?? 1) || 1, rows: a.split(',').map((r) => { const [k, v] = r.split('*'); return { k, v: Number(v ?? 1) || 1 } }) } })

const n = (v: number) => String(Math.round(v * 1000) / 1000)
export const formatLayout = (cols: Col[]) => cols.map((c) => `${c.rows.map((r) => (c.rows.length > 1 ? `${r.k}*${n(r.v)}` : r.k)).join(',')}=${n(c.w)}`).join('|')

/** Drzwi dopasowane do szerokości w cm: do 50 cm jedno skrzydło, powyżej 62 cm para, a pomiędzy jak kto woli. */
export const fitCell = (k: string, w: number) => (w > 62 ? PAIR[k] ?? k : w <= 50 ? SINGLE[k] ?? k : k)
export const cellFits = (k: string, w: number) => fitCell(k, w) === k
export const fitCol = (c: Col, w: number): Col => ({ w, rows: c.rows.map((r) => ({ ...r, k: fitCell(r.k, w) })) })

/** Wysokości rzędów przeliczone na podaną sumę. */
export const scaleRows = (c: Col, total: number): Col => { const s = c.rows.reduce((a, r) => a + r.v, 0); return { ...c, rows: c.rows.map((r) => ({ ...r, v: (r.v * total) / s })) } }

/** Zmienia wysokość rzędu kosztem sąsiada z dołu, a w ostatnim – z góry. */
export function resizeRow(c: Col, i: number, v: number, min: number): Col {
  const j = i < c.rows.length - 1 ? i + 1 : i - 1
  if (j < 0) return c
  const both = c.rows[i].v + c.rows[j].v, a = Math.max(Math.min(min, both / 2), Math.min(both - Math.min(min, both / 2), v))
  return { ...c, rows: c.rows.map((r, q) => (q === i ? { ...r, v: a } : q === j ? { ...r, v: both - a } : r)) }
}
export const splitRow = (c: Col, i: number): Col => ({ ...c, rows: c.rows.flatMap((r, q) => (q === i ? [{ ...r, v: r.v / 2 }, { ...r, v: r.v / 2 }] : [r])) })
/** Usuwa rząd, a jego wysokość oddaje sąsiadowi. */
export function dropRow(c: Col, i: number): Col {
  if (c.rows.length < 2) return c
  const j = i < c.rows.length - 1 ? i + 1 : i - 1
  return { ...c, rows: c.rows.map((r, q) => (q === j ? { ...r, v: r.v + c.rows[i].v } : r)).filter((_, q) => q !== i) }
}
/** Przenosi wybraną dla całego mebla stronę zawiasów na poszczególne pola. */
export const bakeHinge = (s: string, hinge?: string, gl?: boolean) => (hinge ? s.replace(/[lr]/g, hinge).replace(/[jg]/g, hinge === 'l' ? 'j' : 'g') : gl ? s.replace(/g/g, 'j') : s)
