import * as THREE from 'three'
import type { CustomTexture } from '../model/types'

/*
 * Wbudowana baza wykończeń. Każda tekstura jest rysowana na płótnie w metrach rzeczywistych
 * (`size` to rozmiar powtarzalnego kafla), więc deska 14 cm ma na podłodze faktycznie 14 cm.
 */

type Ctx = CanvasRenderingContext2D
interface Pen { c: Ctx; b: Ctx; rnd: () => number }
export interface Surface {
  id: string
  name: string
  group: 'Drewno i panele' | 'Jodełka i wzory' | 'Mozaika parkietowa' | 'Gres i płytki podłogowe' | 'Płytki ścienne' | 'Mozaiki' | 'Płytki wzorzyste' | 'Kamień i beton' | 'Wykładziny' | 'Ściany'
  use: 'floor' | 'wall' | 'both'
  size: [number, number]
  rough: number
  bump: number
  rot?: number
  draw: (p: Pen) => void
}

function rng(seed: string) {
  let h = 1779033703
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 3432918353)
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909)
    return ((h ^= h >>> 16) >>> 0) / 4294967296
  }
}
const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
const shade = (c: string, k: number, warm = 0) => {
  const [r, g, b] = hex(c)
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v)))
  return `rgb(${f(r * (1 + k) + warm)},${f(g * (1 + k))},${f(b * (1 + k) - warm)})`
}

function path(c: Ctx, pts: [number, number][]) {
  c.beginPath()
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
  c.closePath()
}

/** Deska wzdłuż lokalnej osi x, z usłojeniem; `skew` zamienia ją w równoległobok (szewron). */
function plank(p: Pen, x: number, y: number, len: number, w: number, angle: number, color: string, vary: number, gap = 0.0016, skew = 0) {
  const { c, b, rnd } = p
  const pts: [number, number][] = [[skew, 0], [len + skew, 0], [len, w], [0, w]]
  const tone = (rnd() - 0.5) * 2 * vary, warm = (rnd() - 0.5) * 14 * vary * 4
  for (const k of [c, b]) { k.save(); k.translate(x, y); k.rotate(angle); path(k, pts); k.clip() }
  c.fillStyle = shade(color, tone, warm)
  c.fillRect(-w, -0.01, len + 2 * w + 1, w + 0.02)
  b.fillStyle = '#fff'
  b.fillRect(-w, -0.01, len + 2 * w + 1, w + 0.02)
  const lines = Math.round(w / 0.0045), amp = w * (0.03 + rnd() * 0.1), f = 1.5 + rnd() * 3, ph = rnd() * 9
  const knot = rnd() < 0.4 ? { u: rnd() * len, v: w * (0.3 + rnd() * 0.4) } : null
  for (let i = 0; i < lines; i++) {
    const v = ((i + rnd()) / lines) * w, dark = rnd() > 0.25
    c.strokeStyle = shade(color, tone + (dark ? -0.22 : 0.16), warm)
    c.globalAlpha = 0.08 + rnd() * 0.26
    c.lineWidth = 0.0006 + rnd() * 0.0016
    c.beginPath()
    for (let u = -w; u <= len + w; u += 0.03) {
      let yy = v + Math.sin(u * f + ph) * amp + Math.sin(u * f * 2.7 + ph * 2) * amp * 0.3
      if (knot) { const du = (u - knot.u) / 0.12, dv = yy - knot.v; yy += Math.sign(dv || 1) * 0.016 * Math.exp(-du * du) * Math.exp(-Math.abs(dv) / (w * 0.3)) }
      u === -w ? c.moveTo(u, yy) : c.lineTo(u, yy)
    }
    c.stroke()
  }
  if (knot) {
    c.globalAlpha = 0.45; c.fillStyle = shade(color, -0.45)
    c.beginPath(); c.ellipse(knot.u, knot.v, 0.009, 0.004, 0, 0, 7); c.fill()
  }
  c.globalAlpha = 0.55; c.strokeStyle = shade(color, -0.62); c.lineWidth = gap * 2; path(c, pts); c.stroke()
  b.globalAlpha = 1; b.strokeStyle = '#333'; b.lineWidth = gap * 2.4; path(b, pts); b.stroke()
  c.restore(); b.restore()
}

const planks = (color: string, w = 0.19, rows = 8, len = 1.5, vary = 0.09): Pick<Surface, 'size' | 'draw'> => ({
  size: [len * 2, rows * w],
  draw: (p) => {
    let last = 0
    for (let r = 0; r < rows; r++) {
      const off = (last = (last + 0.3 + p.rnd() * 0.4) % 1) * len
      for (let k = -1; k < 3; k++) {
        // deska przecinająca krawędź kafla musi wyglądać tak samo po obu stronach
        const seeded = { ...p, rnd: rng(`${color}${r}${(k + 2) % 2}`) }
        plank(seeded, k * len + off - (off > 0 ? len : 0), r * w, len, w, 0, color, vary)
      }
    }
  },
})

const herring = (color: string, w = 0.09, n = 6, vary = 0.1): Pick<Surface, 'size' | 'draw'> => ({
  size: [2 * n * w, 2 * n * w],
  draw: (p) => {
    const N = 2 * n, L = n * w
    for (let k = -N; k < 2 * N; k++) for (let m = -2; m < 3; m++) {
      const id = ((k % N) + N) % N
      plank({ ...p, rnd: rng(`h${color}${id}`) }, (k + m * N) * w, k * w, L, w, 0, color, vary)
      plank({ ...p, rnd: rng(`v${color}${id}`) }, (k + n + 1 + m * N) * w, (k - n + 1) * w, L, w, Math.PI / 2, color, vary)
    }
  },
})

const chevron = (color: string, w = 0.1, col = 0.42, vary = 0.09): Pick<Surface, 'size' | 'draw'> => {
  const rows = 8, h = w * Math.SQRT2
  return {
    size: [col * 2, rows * h],
    draw: (p) => {
      const { c, b } = p
      for (let side = 0; side < 2; side++) for (let k = -6; k < rows + 6; k++) {
        const s = side ? -1 : 1
        for (const q of [c, b]) { q.save(); q.beginPath(); q.rect(side * col, 0, col, rows * h); q.clip() }
        const y = k * h + (side ? col : 0)
        plank({ ...p, rnd: rng(`c${color}${side}${((k % rows) + rows) % rows}`) }, side * col - w, y - s * w, col * Math.SQRT2 + w * 3, w, (s * Math.PI) / 4, color, vary)
        c.restore(); b.restore()
      }
      c.strokeStyle = shade(color, -0.6); c.globalAlpha = 0.5; c.lineWidth = 0.002
      for (const x of [0, col, col * 2]) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, rows * h); c.stroke() }
      c.globalAlpha = 1
    },
  }
}

/** Klepka mozaikowa – kwadraty z pasków układanych na przemian. */
const basket = (color: string, s = 0.24, n = 4): Pick<Surface, 'size' | 'draw'> => ({
  size: [s * 4, s * 4],
  draw: (p) => {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < n; k++)
      (i + j) % 2 ? plank(p, i * s, j * s + (k * s) / n, s, s / n, 0, color, 0.12) : plank(p, i * s + ((k + 1) * s) / n, j * s, s, s / n, Math.PI / 2, color, 0.12)
  },
})

/** Drobna mozaika z listewek; `dark` daje szachownicę z dwóch gatunków drewna. */
const mosaic = (color: string, s = 0.12, n = 5, dark = color, cells = 8): Pick<Surface, 'size' | 'draw'> => ({
  size: [s * cells, s * cells],
  draw: (p) => {
    for (let i = 0; i < cells; i++) for (let j = 0; j < cells; j++) for (let k = 0; k < n; k++)
      (i + j) % 2 ? plank(p, i * s, j * s + (k * s) / n, s, s / n, 0, color, 0.13, 0.0008) : plank(p, i * s + ((k + 1) * s) / n, j * s, s, s / n, Math.PI / 2, dark, 0.13, 0.0008)
  },
})

/** Splot listew o szerokości `bw` co `q`, z kwadratami wypełnionymi klepką. */
function weave(p: Pen, q: number, bw: number, from: number, to: number, color: string, infill: string) {
  const n = 3, a = q - bw
  for (let i = from; i <= to; i++) for (let j = from; j <= to; j++) {
    for (let k = 0; k < n; k++) (i + j) % 2 ? plank(p, i * q + bw, j * q + bw + (k * a) / n, a, a / n, 0, infill, 0.1, 0.001) : plank(p, i * q + bw + ((k + 1) * a) / n, j * q + bw, a, a / n, Math.PI / 2, infill, 0.1, 0.001)
    ;(i + j) % 2 ? plank(p, i * q + bw, (j - 1) * q + bw, 2 * q - bw, bw, Math.PI / 2, color, 0.08) : plank(p, (i - 1) * q + bw, j * q, 2 * q - bw, bw, 0, color, 0.08)
  }
}

/** Panel pałacowy: rama z desek, a w środku splot – ukośny (Wersal) albo prosty (Chantilly). */
const palace = (color: string, slanted: boolean, infill = color): Pick<Surface, 'size' | 'draw'> => {
  const S = 0.96, f = 0.09, inner = S - 2 * f, bw = 0.075, q = slanted ? (inner * Math.SQRT2) / 4 : (inner - bw) / 2
  return {
    size: [S, S],
    draw: (p) => {
      for (const k of [p.c, p.b]) { k.save(); k.beginPath(); k.rect(f, f, inner, inner); k.clip(); k.translate(S / 2, S / 2); if (slanted) k.rotate(Math.PI / 4); k.translate(-bw / 2, -bw / 2) }
      weave(p, q, bw, -4, 4, color, infill)
      p.c.restore(); p.b.restore()
      plank(p, 0, 0, S - f, f, 0, color, 0.06); plank(p, S, 0, S - f, f, Math.PI / 2, color, 0.06)
      plank(p, f, S - f, S - f, f, 0, color, 0.06); plank(p, f, f, S - f, f, Math.PI / 2, color, 0.06)
    },
  }
}

/** Kwadraty z klepki rozdzielone listwami, z ciemną wstawką na każdym skrzyżowaniu. */
const inlay = (color: string, dot: string, q = 0.24, bw = 0.05): Pick<Surface, 'size' | 'draw'> => ({
  size: [q * 4, q * 4],
  draw: (p) => {
    const a = q - bw, n = 4
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const x = i * q, y = j * q
      for (let k = 0; k < n; k++) (i + j) % 2 ? plank(p, x + bw, y + bw + (k * a) / n, a, a / n, 0, color, 0.1, 0.001) : plank(p, x + bw + ((k + 1) * a) / n, y + bw, a, a / n, Math.PI / 2, color, 0.1, 0.001)
      plank(p, x + bw, y, a, bw, 0, color, 0.08); plank(p, x + bw, y + bw, a, bw, Math.PI / 2, color, 0.08); plank(p, x, y, bw, bw, 0, dot, 0.08)
    }
  },
})

/** Romby w trzech odcieniach, układające się w kostki. */
const cubes = (tones: [string, string, string], a = 0.12): Pick<Surface, 'size' | 'draw'> => {
  const W = a * Math.sqrt(3), nx = 4, ny = 4, w = (a * Math.sqrt(3)) / 2
  return {
    size: [W * nx, 1.5 * a * ny],
    draw: (p) => {
      for (let j = -1; j <= ny; j++) for (let i = -1; i <= nx; i++) for (let k = 0; k < 3; k++) {
        const row = (j + ny) % ny, x = (i + (row % 2) / 2) * W, y = j * 1.5 * a, f = (k * 2 * Math.PI) / 3, t = f - Math.PI / 6, ax = x - Math.sin(f) * a, ay = y + Math.cos(f) * a
        plank({ ...p, rnd: rng(`q${tones[k]}${(i + nx) % nx}${row}`) }, ax + w * Math.sin(t), ay - w * Math.cos(t), a, w, t, tones[k], 0.06, 0.001, a / 2)
      }
    },
  }
}

/** Jodełka, w której każdy krok to `m` klepek obok siebie. */
const herringMulti = (color: string, m: number, w = 0.07, n = 4): Pick<Surface, 'size' | 'draw'> => ({
  size: [2 * n * w * m, 2 * n * w * m],
  draw: (p) => {
    const N = 2 * n, g = w * m, L = n * g
    for (let k = -N; k < 2 * N; k++) for (let c = -2; c < 3; c++) for (let s = 0; s < m; s++) {
      const id = `${((k % N) + N) % N}.${s}`
      plank({ ...p, rnd: rng(`h${color}${id}`) }, (k + c * N) * g, k * g + s * w, L, w, 0, color, 0.1)
      plank({ ...p, rnd: rng(`v${color}${id}`) }, (k + n + 1 + c * N) * g - s * w, (k - n + 1) * g, L, w, Math.PI / 2, color, 0.1)
    }
  },
})

/** Drabinka: krótkie klepki między długimi listwami. */
const ladder = (color: string, rail = 0.07, rung = 0.35): Pick<Surface, 'size' | 'draw'> => ({
  size: [2 * (rail + rung), 12 * rail],
  draw: (p) => { for (let i = 0; i < 2; i++) { const x = i * (rail + rung); plank(p, x + rail, 0, 12 * rail, rail, Math.PI / 2, color, 0.08); for (let j = 0; j < 12; j++) plank(p, x + rail, j * rail, rung, rail, 0, color, 0.1) } },
})

/** Szum o okresie równym rozmiarowi kafla. */
function noise(p: Pen, size: [number, number], x: number, y: number, w: number, h: number, color: string, amt: number, cell: number, oct = 3) {
  const { c, rnd } = p
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip()
  for (let o = 0; o < oct; o++) {
    const r = cell / 2 ** o, count = Math.min(900, Math.round((w * h) / (r * r)) * 3)
    for (let i = 0; i < count; i++) {
      const cx = x + rnd() * w, cy = y + rnd() * h, d = rnd() > 0.5
      for (const dx of w === size[0] ? [-size[0], 0, size[0]] : [0]) for (const dy of h === size[1] ? [-size[1], 0, size[1]] : [0]) {
        if (cx + dx + r < x || cx + dx - r > x + w || cy + dy + r < y || cy + dy - r > y + h) continue
        const g = c.createRadialGradient(cx + dx, cy + dy, 0, cx + dx, cy + dy, r)
        const [R, G, B] = hex(color).map((v) => (d ? v * 0.72 : Math.min(255, v * 1.2 + 8)))
        g.addColorStop(0, `rgba(${R},${G},${B},${amt})`); g.addColorStop(1, `rgba(${R},${G},${B},0)`)
        c.fillStyle = g; c.fillRect(cx + dx - r, cy + dy - r, 2 * r, 2 * r)
      }
    }
  }
  c.restore()
}

function veins(p: Pen, x: number, y: number, w: number, h: number, color: string, n: number) {
  const { c, rnd } = p
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip()
  for (let i = 0; i < n; i++) {
    let px = x + rnd() * w, py = y + rnd() * h, a = 0.5 + rnd() * 0.6 + (rnd() > 0.8 ? 1.4 : 0)
    c.strokeStyle = color; c.globalAlpha = 0.08 + rnd() * 0.35; c.lineWidth = 0.001 + rnd() * rnd() * 0.007
    c.beginPath(); c.moveTo(px, py)
    for (let k = 0; k < 40; k++) { a += (rnd() - 0.5) * 0.7; px += Math.cos(a) * 0.03; py += Math.sin(a) * 0.03; c.lineTo(px, py) }
    c.stroke()
  }
  c.restore()
}

type Fill = 'plain' | 'stone' | 'marble' | 'glaze' | 'terrazzo'
function tileFill(p: Pen, size: [number, number], x: number, y: number, w: number, h: number, color: string, fill: Fill, vein: string) {
  const { c, rnd } = p
  c.fillStyle = shade(color, (rnd() - 0.5) * (fill === 'glaze' ? 0.13 : 0.035)); c.fillRect(x, y, w, h)
  if (fill === 'stone') noise(p, size, x, y, w, h, color, 0.1, Math.min(w, h) * 0.3)
  if (fill === 'marble') { noise(p, size, x, y, w, h, color, 0.06, Math.min(w, h) * 0.5, 2); veins(p, x, y, w, h, vein, Math.round(5 + w * h * 14)) }
  if (fill === 'glaze') noise(p, size, x, y, w, h, color, 0.09, Math.min(w, h) * 0.7, 1)
  if (fill === 'terrazzo') {
    const pal = vein.split(',')
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip()
    for (let i = 0; i < w * h * 2600; i++) {
      const s = 0.003 + rnd() * rnd() * 0.013, cx = x + rnd() * w, cy = y + rnd() * h, a0 = rnd() * 6
      c.fillStyle = pal[Math.floor(rnd() * pal.length)]
      path(c, [0, 1, 2, 3, 4].map((k) => { const a = a0 + k * 1.257, r = s * (0.6 + rnd() * 0.5); return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as [number, number] })); c.fill()
    }
    c.restore()
  }
}

const tiles = (tw: number, th: number, color: string | string[], o: { grout?: string; g?: number; fill?: Fill; vein?: string; shift?: number; nx?: number; ny?: number } = {}): Pick<Surface, 'size' | 'draw'> => {
  const nx = o.nx ?? Math.max(2, Math.round(1.2 / tw)), ny0 = o.ny ?? Math.max(2, Math.round(1.2 / th)), ny = o.shift ? ny0 + (ny0 % 2) : ny0
  const size: [number, number] = [nx * tw, ny * th], g = o.g ?? 0.003
  return {
    size,
    draw: (p) => {
      const { c, b } = p
      c.fillStyle = o.grout ?? '#b9b8b4'; c.fillRect(0, 0, ...size)
      b.fillStyle = '#222'; b.fillRect(0, 0, ...size)
      for (let j = 0; j < ny; j++) for (let i = -1; i < nx; i++) {
        const sh = j % 2 ? (o.shift ?? 0) * tw : 0
        if (i < 0 && !sh) continue
        const q = { ...p, rnd: rng(`${tw}${color}${j}_${(i + nx) % nx}`) }
        const x = i * tw + sh + g / 2, y = j * th + g / 2
        const col = Array.isArray(color) ? color[(i + nx + j) % color.length] : color
        tileFill(q, size, x, y, tw - g, th - g, col, o.fill ?? 'plain', o.vein ?? '#8b8f92')
        b.fillStyle = '#ddd'; b.fillRect(x, y, tw - g, th - g)
        b.fillStyle = '#fff'; b.fillRect(x + g, y + g, tw - 3 * g, th - 3 * g)
      }
    },
  }
}

const hexes = (r: number, colors: string[], grout: string, g = 0.003): Pick<Surface, 'size' | 'draw'> => {
  const w = Math.sqrt(3) * r, nx = 2 * Math.max(1, Math.round(0.45 / w)), ny = 2 * Math.max(1, Math.round(0.45 / r / 1.5))
  const size: [number, number] = [nx * w, ny * 1.5 * r]
  return {
    size,
    draw: ({ c, b }) => {
      c.fillStyle = grout; c.fillRect(0, 0, ...size); b.fillStyle = '#222'; b.fillRect(0, 0, ...size)
      for (let j = -1; j <= ny; j++) for (let i = -1; i <= nx; i++) {
        const q = rng(`x${(i + nx) % nx}_${(j + ny) % ny}`)
        const cx = i * w + (((j % 2) + 2) % 2) * (w / 2), cy = j * 1.5 * r
        const pts = [0, 1, 2, 3, 4, 5].map((k) => { const a = Math.PI / 6 + (k * Math.PI) / 3; return [cx + Math.cos(a) * (r - g / 1.7), cy + Math.sin(a) * (r - g / 1.7)] as [number, number] })
        c.fillStyle = shade(colors[Math.floor(q() * colors.length)], (q() - 0.5) * 0.06); path(c, pts); c.fill()
        b.fillStyle = '#fff'; path(b, pts); b.fill()
      }
    },
  }
}

/** Płytka wzorzysta: motyw rysowany w kwadracie 0–1, z obrotem ćwiartkowym dla wzorów łączących się na 4 płytkach. */
const motif = (s: number, bg: string, draw: (c: Ctx, i: number, j: number) => void, o: { grout?: string; turn?: boolean; n?: number } = {}): Pick<Surface, 'size' | 'draw'> => {
  const n = o.n ?? Math.max(2, 2 * Math.round(0.5 / s)), g = 0.002, size: [number, number] = [n * s, n * s]
  return {
    size,
    draw: (p) => {
      const { c, b } = p
      c.fillStyle = o.grout ?? '#c9c7c1'; c.fillRect(0, 0, ...size); b.fillStyle = '#222'; b.fillRect(0, 0, ...size)
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        c.save(); c.beginPath(); c.rect(i * s + g / 2, j * s + g / 2, s - g, s - g); c.clip()
        c.fillStyle = shade(bg, (p.rnd() - 0.5) * 0.04); c.fillRect(i * s, j * s, s, s)
        c.translate((i + 0.5) * s, (j + 0.5) * s)
        if (o.turn) c.rotate((((i % 2) + 2 * (j % 2) === 3 ? 2 : (i % 2) + 3 * (j % 2)) * Math.PI) / 2)
        c.scale(s, s); c.translate(-0.5, -0.5); draw(c, i, j)
        c.restore()
        b.fillStyle = '#fff'; b.fillRect(i * s + g, j * s + g, s - 2 * g, s - 2 * g)
      }
    },
  }
}
const disc = (c: Ctx, x: number, y: number, r: number, color: string) => { c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill() }
const poly = (c: Ctx, color: string, ...pts: [number, number][]) => { c.fillStyle = color; path(c, pts); c.fill() }

/** Azulejo: rozeta na środku i ćwierćrozety w narożnikach. */
const azulejo = (a: string, a2: string, bg = '#f2f0ea', s = 0.2) => motif(s, bg, (c) => {
  for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { disc(c, x, y, 0.36, a); disc(c, x, y, 0.28, bg); disc(c, x, y, 0.2, a2); disc(c, x, y, 0.09, bg) }
  for (let k = 0; k < 8; k++) { c.save(); c.translate(0.5, 0.5); c.rotate((k * Math.PI) / 4); c.fillStyle = k % 2 ? a2 : a; c.beginPath(); c.ellipse(0, -0.2, 0.06, k % 2 ? 0.12 : 0.2, 0, 0, 7); c.fill(); c.restore() }
  disc(c, 0.5, 0.5, 0.085, bg); disc(c, 0.5, 0.5, 0.05, a)
})
/** Płytka cementowa z gwiazdą. */
const star = (a: string, bg: string, s = 0.2) => motif(s, bg, (c) => {
  for (let k = 0; k < 4; k++) { c.save(); c.translate(0.5, 0.5); c.rotate((k * Math.PI) / 2); poly(c, a, [0, 0], [0.13, -0.13], [0, -0.5], [-0.13, -0.13]); poly(c, shade(a, 0.35), [0, 0], [0.11, -0.11], [0.33, -0.33], [0.05, -0.2]); c.restore() }
  for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) disc(c, x, y, 0.16, a)
})

/** Rybia łuska: rzędy półkoli zachodzących na siebie. */
const scales = (colors: string[], grout: string, r = 0.05): Pick<Surface, 'size' | 'draw'> => {
  const n = 8, m = 12, size: [number, number] = [n * 2 * r, m * r]
  return { size, draw: ({ c, b }) => {
    c.fillStyle = grout; c.fillRect(0, 0, ...size); b.fillStyle = '#222'; b.fillRect(0, 0, ...size)
    for (let j = -2; j <= m; j++) for (let i = -1; i <= n; i++) { // kolejny rząd przykrywa poprzedni
      const jj = ((j % m) + m) % m, q = rng(`s${(i + n) % n}_${jj}`), x = i * 2 * r + (jj % 2 ? r : 0) + r, y = j * r
      for (const [k, f, e] of [[c, grout, r], [b, '#222', r]] as const) { k.fillStyle = f; k.beginPath(); k.arc(x, y, e, 0, 7); k.fill() }
      c.fillStyle = shade(colors[Math.floor(q() * colors.length)], (q() - 0.5) * 0.14); c.beginPath(); c.arc(x, y, r - 0.0018, 0, 7); c.fill()
      b.fillStyle = '#fff'; b.beginPath(); b.arc(x, y, r - 0.0024, 0, 7); b.fill()
    }
  } }
}
/** Mozaika z krążków. */
const pennies = (colors: string[], grout: string, r = 0.012): Pick<Surface, 'size' | 'draw'> => {
  const n = 16, m = 18, w = 2 * r + 0.002, h = (w * Math.sqrt(3)) / 2, size: [number, number] = [n * w, m * h]
  return { size, draw: ({ c, b, rnd }) => {
    c.fillStyle = grout; c.fillRect(0, 0, ...size); b.fillStyle = '#222'; b.fillRect(0, 0, ...size)
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const col = shade(colors[Math.floor(rnd() * colors.length)], (rnd() - 0.5) * 0.08)
      for (const dx of [-n, 0, n]) for (const dy of [-m, 0, m]) { const x = (i + dx + (j % 2 ? 1 : 0.5)) * w, y = (j + dy + 0.5) * h; disc(c, x, y, r, col); disc(b, x, y, r - 0.0006, '#fff') }
    }
  } }
}
/** Płytki prostokątne w jodełkę; wymiary jak w parkiecie: długość = n × szerokość. */
const tileHerring = (color: string, w: number, n: number, grout: string, fill: Fill = 'glaze', reps = 2): Pick<Surface, 'size' | 'draw'> => {
  const N = 2 * n * reps, L = n * w, g = 0.0024, size: [number, number] = [N * w, N * w]
  return { size, draw: (p) => {
    const { c, b } = p
    c.fillStyle = grout; c.fillRect(0, 0, ...size); b.fillStyle = '#222'; b.fillRect(0, 0, ...size)
    const one = (id: string, x: number, y: number, tw: number, th: number) => {
      if (x > size[0] || y > size[1] || x + tw < 0 || y + th < 0) return
      tileFill({ ...p, rnd: rng(id) }, [9, 9], x + g / 2, y + g / 2, tw - g, th - g, color, fill, '#8b8f92')
      b.fillStyle = '#fff'; b.fillRect(x + g, y + g, tw - 2 * g, th - 2 * g)
    }
    for (let k = -N; k < 2 * N; k++) for (let m = -2 * reps; m < 3 * reps; m++) {
      const kk = ((k % N) + N) % N, mm = ((m % reps) + reps) % reps
      one(`h${kk}_${mm}`, (k + m * 2 * n) * w, k * w, L, w)
      one(`v${kk}_${mm}`, (k + n + m * 2 * n) * w, (k - n + 1) * w, w, L)
    }
  } }
}

const plain = (color: string, amt: number, cell: number, size: [number, number] = [2, 2], extra?: (p: Pen) => void): Pick<Surface, 'size' | 'draw'> => ({
  size,
  draw: (p) => {
    p.c.fillStyle = color; p.c.fillRect(0, 0, ...size); p.b.fillStyle = '#fff'; p.b.fillRect(0, 0, ...size)
    noise(p, size, 0, 0, ...size, color, amt, cell, 3)
    extra?.(p)
  },
})

const pile = (color: string): Pick<Surface, 'size' | 'draw'> => ({
  size: [0.6, 0.6],
  draw: ({ c, b, rnd }) => {
    c.fillStyle = color; c.fillRect(0, 0, 0.6, 0.6); b.fillStyle = '#999'; b.fillRect(0, 0, 0.6, 0.6)
    for (let i = 0; i < 16000; i++) {
      const x = rnd() * 0.6, y = rnd() * 0.6, k = (rnd() - 0.5) * 0.36
      c.fillStyle = shade(color, k); c.fillRect(x, y, 0.004, 0.004)
      b.fillStyle = k > 0 ? '#fff' : '#333'; b.fillRect(x, y, 0.004, 0.004)
    }
  },
})

const slats = (color: string): Pick<Surface, 'size' | 'draw'> => ({
  size: [0.4, 1.2],
  draw: (p) => {
    p.c.fillStyle = '#1d1c1b'; p.c.fillRect(0, 0, 0.4, 1.2); p.b.fillStyle = '#000'; p.b.fillRect(0, 0, 0.4, 1.2)
    for (let i = 0; i < 10; i++) plank(p, i * 0.04 + 0.027, 0, 1.2, 0.027, Math.PI / 2, color, 0.05, 0.0004)
  },
})

const stripes = (a: string, b2: string, w: number): Pick<Surface, 'size' | 'draw'> => ({
  size: [w * 4, w * 4],
  draw: ({ c, b }) => {
    b.fillStyle = '#fff'; b.fillRect(0, 0, w * 4, w * 4)
    for (let i = 0; i < 4; i++) { c.fillStyle = i % 2 ? a : b2; c.fillRect(i * w, 0, w, w * 4) }
  },
})

const wood = { group: 'Drewno i panele', use: 'floor', rough: 0.55, bump: 0.6 } as const
const patt = { group: 'Jodełka i wzory', use: 'floor', rough: 0.5, bump: 0.6 } as const
const parq = { group: 'Mozaika parkietowa', use: 'floor', rough: 0.5, bump: 0.6 } as const
const tile = { group: 'Gres i płytki podłogowe', use: 'both', rough: 0.35, bump: 1 } as const
const wtile = { group: 'Płytki ścienne', use: 'both', rough: 0.13, bump: 1 } as const
const mosa = { group: 'Mozaiki', use: 'both', rough: 0.2, bump: 1 } as const
const deco = { group: 'Płytki wzorzyste', use: 'both', rough: 0.45, bump: 0.8 } as const
const stone = { group: 'Kamień i beton', use: 'both', rough: 0.6, bump: 0.6 } as const
const carpet = { group: 'Wykładziny', use: 'floor', rough: 1, bump: 2 } as const
const wall = { group: 'Ściany', use: 'wall', rough: 0.85, bump: 1.5 } as const

export const SURFACES: Surface[] = [
  { id: 'oak-natural', name: 'Dąb naturalny', ...wood, ...planks('#c39a6b') },
  { id: 'oak-light', name: 'Dąb bielony', ...wood, ...planks('#d9c4a5') },
  { id: 'oak-smoked', name: 'Dąb wędzony', ...wood, ...planks('#8a6442') },
  { id: 'oak-grey', name: 'Dąb szary', ...wood, ...planks('#a69c8e') },
  { id: 'ash-light', name: 'Jesion jasny', ...wood, ...planks('#dcc9a9', 0.14, 10) },
  { id: 'walnut', name: 'Orzech', ...wood, ...planks('#6d4a33', 0.16, 8) },
  { id: 'merbau', name: 'Merbau', ...wood, ...planks('#84452c', 0.12, 10, 1.2) },
  { id: 'pine', name: 'Sosna lakierowana', ...wood, ...planks('#d9a866', 0.12, 10, 2) },
  { id: 'wenge', name: 'Wenge', ...wood, ...planks('#453229', 0.14, 10) },
  { id: 'panel-white', name: 'Panel biały', ...wood, ...planks('#e6e3dc', 0.19, 8, 1.3, 0.04) },
  { id: 'panel-rustic', name: 'Panel rustykalny', ...wood, ...planks('#a77b50', 0.24, 6, 2, 0.2) },
  { id: 'herring-oak', name: 'Jodełka dębowa', ...patt, rot: 45, ...herring('#c0976a') },
  { id: 'herring-light', name: 'Jodełka bielona', ...patt, rot: 45, ...herring('#dac8ab') },
  { id: 'herring-smoked', name: 'Jodełka wędzona', ...patt, rot: 45, ...herring('#7e5a3c') },
  { id: 'herring-walnut', name: 'Jodełka orzech', ...patt, rot: 45, ...herring('#64432f', 0.12, 5) },
  { id: 'chevron-oak', name: 'Szewron dębowy', ...patt, ...chevron('#c49c6f') },
  { id: 'chevron-grey', name: 'Szewron szary', ...patt, ...chevron('#a89f93') },
  { id: 'herring-double-oak', name: 'Jodełka podwójna dąb', ...patt, rot: 45, ...herringMulti('#c0976a', 2) },
  { id: 'herring-double-smoked', name: 'Jodełka podwójna wędzona', ...patt, rot: 45, ...herringMulti('#7e5a3c', 2) },
  { id: 'herring-triple-light', name: 'Jodełka potrójna bielona', ...patt, rot: 45, ...herringMulti('#dac8ab', 3, 0.05) },
  { id: 'mosaic-oak', name: 'Mozaika klasyczna dąb', ...parq, ...basket('#b98a57') },
  { id: 'mosaic-light', name: 'Mozaika klasyczna bielona', ...parq, ...basket('#dac8ab') },
  { id: 'mosaic-walnut', name: 'Mozaika klasyczna orzech', ...parq, ...basket('#6b4832') },
  { id: 'mosaic-fine-oak', name: 'Mozaika drobna dąb 12×12', ...parq, ...mosaic('#c0935f') },
  { id: 'mosaic-fine-light', name: 'Mozaika drobna jesion 12×12', ...parq, ...mosaic('#dcc9a9') },
  { id: 'mosaic-fine-smoked', name: 'Mozaika drobna wędzona 12×12', ...parq, ...mosaic('#7e5a3c') },
  { id: 'mosaic-fine-grey', name: 'Mozaika drobna szara 12×12', ...parq, ...mosaic('#a69c8e') },
  { id: 'mosaic-diag-oak', name: 'Mozaika ukośna dąb', ...parq, rot: 45, ...mosaic('#bd8f5c', 0.16, 7, undefined, 6) },
  { id: 'mosaic-duo', name: 'Mozaika dąb i orzech', ...parq, ...mosaic('#cda574', 0.16, 7, '#76503a', 6) },
  { id: 'mosaic-inlay', name: 'Mozaika z ciemną wstawką', ...parq, ...inlay('#c39a6b', '#4a3225') },
  { id: 'mosaic-inlay-diag', name: 'Mozaika ukośna z wstawką', ...parq, rot: 45, ...inlay('#d2b48a', '#6b4832') },
  { id: 'versailles-oak', name: 'Wersal dębowy', ...parq, ...palace('#bb8f5f', true) },
  { id: 'versailles-light', name: 'Wersal bielony', ...parq, ...palace('#d8c5a6', true) },
  { id: 'versailles-smoked', name: 'Wersal wędzony', ...parq, ...palace('#79563a', true) },
  { id: 'chantilly-oak', name: 'Chantilly dębowy', ...parq, ...palace('#c0976a', false) },
  { id: 'chantilly-duo', name: 'Chantilly orzech i dąb', ...parq, ...palace('#6d4a33', false, '#c39a6b') },
  { id: 'cubes-wood', name: 'Kostki 3D, trzy gatunki', ...parq, ...cubes(['#d6b585', '#a9794c', '#5e4030']) },
  { id: 'ladder-oak', name: 'Drabinka dębowa', ...parq, ...ladder('#bf9364') },
  { id: 'industrial-oak', name: 'Parkiet przemysłowy dąb', ...parq, ...planks('#c1986a', 0.022, 40, 0.32, 0.16) },
  { id: 'gres-grey', name: 'Gres jasnoszary 60×60', ...tile, ...tiles(0.6, 0.6, '#c6c5c1', { fill: 'stone', grout: '#a9a8a4' }) },
  { id: 'gres-graphite', name: 'Gres grafitowy 60×60', ...tile, ...tiles(0.6, 0.6, '#54575a', { fill: 'stone', grout: '#3c3e40' }) },
  { id: 'gres-beige', name: 'Gres beżowy 60×60', ...tile, ...tiles(0.6, 0.6, '#d5c7b1', { fill: 'stone', grout: '#b5a893' }) },
  { id: 'gres-large', name: 'Gres 120×60', ...tile, ...tiles(1.2, 0.6, '#b4b2ad', { fill: 'stone', grout: '#918f8a', nx: 2, ny: 4, shift: 0.5 }) },
  { id: 'marble-white', name: 'Marmur biały 60×60', ...tile, rough: 0.15, ...tiles(0.6, 0.6, '#eeeeec', { fill: 'marble', grout: '#d4d4d1', g: 0.002 }) },
  { id: 'marble-black', name: 'Marmur czarny 60×60', ...tile, rough: 0.15, ...tiles(0.6, 0.6, '#26272a', { fill: 'marble', vein: '#d8d3c8', grout: '#17181a', g: 0.002 }) },
  { id: 'marble-green', name: 'Marmur zielony 30×30', ...tile, rough: 0.2, ...tiles(0.3, 0.3, '#2f5a4a', { fill: 'marble', vein: '#b9d6c5', grout: '#24453a', g: 0.002 }) },
  { id: 'checker', name: 'Szachownica 30×30', ...deco, ...tiles(0.3, 0.3, ['#efeeea', '#2b2d30'], { fill: 'stone', grout: '#8c8c8a' }) },
  { id: 'terracotta', name: 'Terakota 20×20', ...tile, rough: 0.7, ...tiles(0.2, 0.2, '#b8694a', { fill: 'glaze', grout: '#c9b8a4', g: 0.005 }) },
  { id: 'hex-white', name: 'Heksagon biały', ...tile, ...hexes(0.1, ['#f0efec'], '#b3b3b0') },
  { id: 'hex-mix', name: 'Heksagon mix', ...tile, ...hexes(0.1, ['#dfe3e2', '#8fa3a5', '#c3cccc', '#3e5559'], '#c9cbca') },
  { id: 'hex-small', name: 'Mozaika heksagonalna', ...mosa, ...hexes(0.028, ['#f4f4f2', '#f4f4f2', '#f4f4f2', '#2d3033'], '#a5a5a2', 0.002) },
  { id: 'metro-white', name: 'Metro białe', ...wtile, rough: 0.12, ...tiles(0.2, 0.1, '#f3f3f0', { fill: 'glaze', grout: '#c4c4c0', shift: 0.5 }) },
  { id: 'metro-green', name: 'Metro butelkowe', ...wtile, rough: 0.12, ...tiles(0.2, 0.1, '#1f5145', { fill: 'glaze', grout: '#cfd3cf', shift: 0.5 }) },
  { id: 'metro-blue', name: 'Metro granatowe', ...wtile, rough: 0.12, ...tiles(0.2, 0.1, '#24405f', { fill: 'glaze', grout: '#ccd1d6', shift: 0.5 }) },
  { id: 'kitkat-sand', name: 'Kit-kat piaskowe', ...wtile, rough: 0.2, ...tiles(0.024, 0.15, '#dccdb4', { fill: 'glaze', grout: '#efe9dc', nx: 40, ny: 6 }) },
  { id: 'zellige', name: 'Zellige perłowe', ...wtile, rough: 0.12, ...tiles(0.1, 0.1, '#e5dfd2', { fill: 'glaze', grout: '#cfc8b9', g: 0.002 }) },
  { id: 'mosaic-blue', name: 'Mozaika morska', ...mosa, rough: 0.12, ...tiles(0.025, 0.025, ['#5b93a6', '#8dbac5', '#3d7186', '#b8d6d9', '#6ba3b0'], { grout: '#dfe7e7', g: 0.002, nx: 25, ny: 25 }) },
  { id: 'wall-white-large', name: 'Biała 30×60', ...wtile, rough: 0.15, ...tiles(0.6, 0.3, '#f5f5f3', { grout: '#d2d2cf', nx: 2, ny: 4 }) },
  // gres
  { id: 'gres-white', name: 'Gres biały 60×60', ...tile, ...tiles(0.6, 0.6, '#e9e8e4', { fill: 'stone', grout: '#c9c8c3' }) },
  { id: 'gres-black', name: 'Gres czarny 60×60', ...tile, ...tiles(0.6, 0.6, '#2c2e30', { fill: 'stone', grout: '#1e1f21' }) },
  { id: 'gres-concrete-xl', name: 'Gres betonowy 120×120', ...tile, ...tiles(1.2, 1.2, '#a7a7a3', { fill: 'stone', grout: '#8b8b87', nx: 1, ny: 1 }) },
  { id: 'gres-sand-xl', name: 'Gres piaskowy 120×60', ...tile, ...tiles(1.2, 0.6, '#cfc0a8', { fill: 'stone', grout: '#b2a48d', nx: 1, ny: 2 }) },
  { id: 'gres-graphite-xl', name: 'Gres grafitowy 120×60', ...tile, ...tiles(1.2, 0.6, '#4b4e51', { fill: 'stone', grout: '#383a3c', nx: 1, ny: 2 }) },
  { id: 'gres-small', name: 'Gres jasny 30×30', ...tile, ...tiles(0.3, 0.3, '#cfcdc7', { fill: 'stone', grout: '#a9a7a1' }) },
  { id: 'gres-wood-oak', name: 'Gres drewnopodobny dąb', ...tile, rough: 0.5, bump: 0.5, ...planks('#bf9a70', 0.2, 6, 1.2, 0.08) },
  { id: 'gres-wood-grey', name: 'Gres drewnopodobny szary', ...tile, rough: 0.5, bump: 0.5, ...planks('#a39c92', 0.2, 6, 1.2, 0.08) },
  { id: 'gres-slate', name: 'Łupek 60×30', ...tile, rough: 0.75, ...tiles(0.6, 0.3, ['#50565a', '#5b6063', '#474d51'], { fill: 'stone', grout: '#3a3e40', shift: 0.5, nx: 3, ny: 4 }) },
  { id: 'travertine', name: 'Trawertyn 60×60', ...tile, ...tiles(0.6, 0.6, '#d9c9ae', { fill: 'marble', vein: '#b39a74', grout: '#c2b08f', g: 0.002 }) },
  { id: 'marble-xl', name: 'Marmur Carrara 120×60', ...tile, rough: 0.12, ...tiles(1.2, 0.6, '#ececea', { fill: 'marble', grout: '#d2d2cf', g: 0.0015, nx: 1, ny: 2 }) },
  { id: 'marble-gold', name: 'Marmur Calacatta 120×60', ...tile, rough: 0.12, ...tiles(1.2, 0.6, '#f2efe8', { fill: 'marble', vein: '#b08d57', grout: '#d9d4c8', g: 0.0015, nx: 1, ny: 2 }) },
  { id: 'marble-grey', name: 'Marmur szary 60×60', ...tile, rough: 0.15, ...tiles(0.6, 0.6, '#8f9294', { fill: 'marble', vein: '#e4e4e2', grout: '#77797b', g: 0.002 }) },
  { id: 'hex-black', name: 'Heksagon czarny', ...tile, ...hexes(0.1, ['#2b2d30'], '#6b6d6f') },
  { id: 'hex-terracotta', name: 'Heksagon terakota', ...tile, rough: 0.7, ...hexes(0.1, ['#b8694a', '#a95d41', '#c4785a'], '#cbb9a5', 0.004) },
  // ścienne
  { id: 'metro-black', name: 'Metro czarne', ...wtile, ...tiles(0.2, 0.1, '#1f2123', { fill: 'glaze', grout: '#5d5f61', shift: 0.5 }) },
  { id: 'metro-grey', name: 'Metro szare', ...wtile, ...tiles(0.2, 0.1, '#a9aeb0', { fill: 'glaze', grout: '#d6d8d8', shift: 0.5 }) },
  { id: 'metro-sage', name: 'Metro szałwiowe', ...wtile, ...tiles(0.2, 0.1, '#a7b79f', { fill: 'glaze', grout: '#e3e6df', shift: 0.5 }) },
  { id: 'metro-pink', name: 'Metro pudrowe', ...wtile, ...tiles(0.2, 0.1, '#dbb5aa', { fill: 'glaze', grout: '#f0e6e1', shift: 0.5 }) },
  { id: 'metro-stack', name: 'Metro białe, fuga w linii', ...wtile, ...tiles(0.2, 0.1, '#f3f3f0', { fill: 'glaze', grout: '#bdbdb9' }) },
  { id: 'metro-vertical', name: 'Metro pionowe oliwkowe', ...wtile, ...tiles(0.075, 0.3, '#7d8566', { fill: 'glaze', grout: '#d3d6c9', nx: 16, ny: 4 }) },
  { id: 'herring-tile-white', name: 'Jodełka biała 7,5×30', ...wtile, rot: 45, ...tileHerring('#f1f1ee', 0.075, 4, '#bfbfbb') },
  { id: 'herring-tile-green', name: 'Jodełka zielona 7,5×30', ...wtile, rot: 45, ...tileHerring('#2a5c4e', 0.075, 4, '#cdd3cf') },
  { id: 'kitkat-white', name: 'Kit-kat białe', ...wtile, ...tiles(0.024, 0.15, '#f2f2ef', { fill: 'glaze', grout: '#c9c9c5', nx: 40, ny: 6 }) },
  { id: 'kitkat-green', name: 'Kit-kat zielone', ...wtile, ...tiles(0.024, 0.15, '#4d6e60', { fill: 'glaze', grout: '#c5cec8', nx: 40, ny: 6 }) },
  { id: 'kitkat-blue', name: 'Kit-kat niebieskie', ...wtile, ...tiles(0.024, 0.15, '#4a6f8c', { fill: 'glaze', grout: '#d3dbe1', nx: 40, ny: 6 }) },
  { id: 'zellige-green', name: 'Zellige zielone', ...wtile, ...tiles(0.1, 0.1, '#3d6b56', { fill: 'glaze', grout: '#a9b8ae', g: 0.002 }) },
  { id: 'zellige-terra', name: 'Zellige terakota', ...wtile, ...tiles(0.1, 0.1, '#bb6b4b', { fill: 'glaze', grout: '#dfc7b6', g: 0.002 }) },
  { id: 'zellige-blue', name: 'Zellige błękitne', ...wtile, ...tiles(0.1, 0.1, '#7fa3b8', { fill: 'glaze', grout: '#d5dfe5', g: 0.002 }) },
  { id: 'square-white', name: 'Biała 15×15', ...wtile, ...tiles(0.15, 0.15, '#f4f4f1', { fill: 'glaze', grout: '#c2c2be' }) },
  { id: 'square-black-grout', name: 'Biała 15×15, czarna fuga', ...wtile, ...tiles(0.15, 0.15, '#f4f4f1', { fill: 'glaze', grout: '#2c2e30' }) },
  { id: 'wall-beige-large', name: 'Beżowa 30×90', ...wtile, rough: 0.35, ...tiles(0.9, 0.3, '#ddd0ba', { fill: 'stone', grout: '#c4b69e', nx: 1, ny: 3 }) },
  { id: 'wall-grey-large', name: 'Szara 30×90', ...wtile, rough: 0.35, ...tiles(0.9, 0.3, '#b7b8b6', { fill: 'stone', grout: '#9c9d9b', nx: 1, ny: 3 }) },
  { id: 'wall-marble-large', name: 'Marmurowa 30×90', ...wtile, ...tiles(0.9, 0.3, '#f0f0ee', { fill: 'marble', grout: '#d6d6d3', g: 0.0015, nx: 1, ny: 3 }) },
  // mozaiki
  { id: 'mosaic-white', name: 'Mozaika biała', ...mosa, ...tiles(0.025, 0.025, ['#f4f4f2', '#ececea', '#f8f8f6'], { grout: '#c6c6c2', g: 0.002, nx: 24, ny: 24 }) },
  { id: 'mosaic-black', name: 'Mozaika czarna', ...mosa, ...tiles(0.025, 0.025, ['#26282a', '#33363a', '#1d1f21'], { grout: '#6a6c6e', g: 0.002, nx: 25, ny: 25 }) },
  { id: 'mosaic-green', name: 'Mozaika zielona', ...mosa, ...tiles(0.025, 0.025, ['#3e6b58', '#5a8872', '#2d5445', '#7ea48f', '#4a7a65'], { grout: '#cfd8d2', g: 0.002, nx: 25, ny: 25 }) },
  { id: 'mosaic-stone', name: 'Mozaika kamienna', ...mosa, rough: 0.5, ...tiles(0.048, 0.048, ['#cdbfa8', '#b9a98f', '#ddd1bd', '#c4b49a', '#a9997f'], { grout: '#d9d0c0', g: 0.003, nx: 15, ny: 15 }) },
  { id: 'mosaic-gold', name: 'Mozaika złota', ...mosa, ...tiles(0.025, 0.025, ['#b8935a', '#d0b27a', '#e6dcc6', '#a67f48', '#c9a86c'], { grout: '#e6dfd0', g: 0.002, nx: 25, ny: 25 }) },
  { id: 'penny-white', name: 'Krążki białe', ...mosa, ...pennies(['#f4f4f2'], '#a9a9a5') },
  { id: 'penny-black', name: 'Krążki czarne', ...mosa, ...pennies(['#26282a'], '#8c8e90') },
  { id: 'penny-green', name: 'Krążki zielone', ...mosa, ...pennies(['#3f6b5a', '#4c7a67', '#35604f'], '#d2d9d4') },
  { id: 'hex-marble', name: 'Heksagony marmurowe', ...mosa, ...hexes(0.03, ['#eeeeec', '#e2e3e2', '#d3d5d5', '#f4f4f2'], '#b9bab9', 0.002) },
  { id: 'scales-green', name: 'Rybia łuska zielona', ...mosa, ...scales(['#2f6656', '#3b7564', '#28594b'], '#cdd5d0') },
  { id: 'scales-blue', name: 'Rybia łuska morska', ...mosa, ...scales(['#4b8398', '#5f97aa', '#3b7186'], '#d5dfe3') },
  { id: 'scales-white', name: 'Rybia łuska biała', ...mosa, ...scales(['#f3f3f0', '#eaeae6'], '#b7b7b3') },
  // wzorzyste
  { id: 'azulejo-blue', name: 'Azulejo niebieskie', ...deco, ...azulejo('#2d5c8f', '#6d9cc3') },
  { id: 'azulejo-green', name: 'Azulejo zielone', ...deco, ...azulejo('#3a6a55', '#9bb89a') },
  { id: 'azulejo-grey', name: 'Azulejo szare', ...deco, ...azulejo('#55595c', '#a5a9ab', '#eceae5') },
  { id: 'cement-star', name: 'Cementowa gwiazda czarna', ...deco, ...star('#33373a', '#dcd9d2') },
  { id: 'cement-star-blue', name: 'Cementowa gwiazda niebieska', ...deco, ...star('#4a7187', '#e6e2d8') },
  { id: 'cement-arc', name: 'Cementowe łuki', ...deco, ...motif(0.2, '#e8e2d5', (c) => { for (const [r, k] of [[0.95, '#b8694a'], [0.75, '#e8e2d5'], [0.55, '#3f5f63'], [0.32, '#e8e2d5']] as const) disc(c, 0, 0, r, k) }, { turn: true }) },
  { id: 'triangles', name: 'Trójkąty szare', ...deco, ...motif(0.2, '#e9e8e4', (c, i, j) => poly(c, ['#8d9395', '#c4c8c9', '#5d6366'][(i * 2 + j) % 3], [0, 0], [1, 0], [0, 1]), { turn: true, n: 6 }) },
  { id: 'checker-small', name: 'Szachownica 15×15', ...deco, ...tiles(0.15, 0.15, ['#efeeea', '#2b2d30'], { grout: '#8c8c8a' }) },
  { id: 'checker-green', name: 'Szachownica zielona 20×20', ...deco, ...tiles(0.2, 0.2, ['#eeebe2', '#4d6e60'], { grout: '#b7bdb6' }) },
  { id: 'checker-beige', name: 'Szachownica beżowa 30×30', ...deco, ...tiles(0.3, 0.3, ['#eee8dc', '#c3ad8d'], { fill: 'stone', grout: '#cbbfa9' }) },
  // jednolite płyty: blaty, parapety, duże spieki
  { id: 'slab-carrara', name: 'Płyta: marmur Carrara', ...stone, rough: 0.15, bump: 0, ...tiles(1.6, 1.6, '#ececea', { fill: 'marble', nx: 1, ny: 1, g: 0.0001, grout: '#ececea' }) },
  { id: 'slab-calacatta', name: 'Płyta: marmur Calacatta', ...stone, rough: 0.15, bump: 0, ...tiles(1.6, 1.6, '#f3f0ea', { fill: 'marble', vein: '#b08d57', nx: 1, ny: 1, g: 0.0001, grout: '#f3f0ea' }) },
  { id: 'slab-conglomerate', name: 'Płyta: konglomerat jasny', ...stone, rough: 0.2, bump: 0, ...tiles(0.8, 0.8, '#e9e7e1', { fill: 'terrazzo', vein: '#d3cfc5,#c2bdb1,#f5f4f0,#aeaaa0', nx: 1, ny: 1, g: 0.0001, grout: '#e9e7e1' }) },
  { id: 'slab-granite', name: 'Płyta: granit szary', ...stone, rough: 0.25, bump: 0, ...tiles(0.5, 0.5, '#9b9c9c', { fill: 'terrazzo', vein: '#5f6163,#c9c9c7,#3f4143,#e0dfdb,#85878a', nx: 1, ny: 1, g: 0.0001, grout: '#9b9c9c' }) },
  { id: 'slab-granite-black', name: 'Płyta: granit czarny', ...stone, rough: 0.2, bump: 0, ...tiles(0.5, 0.5, '#26282a', { fill: 'terrazzo', vein: '#3a3d40,#17181a,#4d5154,#2e3133', nx: 1, ny: 1, g: 0.0001, grout: '#26282a' }) },
  { id: 'slab-travertine', name: 'Płyta: trawertyn', ...stone, rough: 0.4, bump: 0, ...tiles(1.6, 1.6, '#d9c9ae', { fill: 'marble', vein: '#b39a74', nx: 1, ny: 1, g: 0.0001, grout: '#d9c9ae' }) },
  { id: 'concrete', name: 'Beton', ...stone, ...plain('#a5a5a2', 0.07, 0.5) },
  { id: 'microcement', name: 'Mikrocement ciepły', ...stone, ...plain('#c9beb0', 0.05, 0.7) },
  { id: 'terrazzo-light', name: 'Lastryko jasne', ...stone, rough: 0.3, ...tiles(1, 1, '#e8e5de', { fill: 'terrazzo', vein: '#b9a58c,#7c8683,#c98f6e,#4b4f50,#d6cdbd', nx: 1, ny: 1, g: 0.0001, grout: '#e0ddd5' }) },
  { id: 'terrazzo-dark', name: 'Lastryko ciemne', ...stone, rough: 0.3, ...tiles(1, 1, '#3a3d3f', { fill: 'terrazzo', vein: '#d9d4ca,#8d9391,#b98a6c,#6b7071', nx: 1, ny: 1, g: 0.0001, grout: '#3a3d3f' }) },
  { id: 'carpet-grey', name: 'Wykładzina szara', ...carpet, ...pile('#8f9193') },
  { id: 'carpet-beige', name: 'Wykładzina beżowa', ...carpet, ...pile('#c8b99f') },
  { id: 'carpet-navy', name: 'Wykładzina granatowa', ...carpet, ...pile('#3a4a63') },
  { id: 'brick-red', name: 'Cegła czerwona', ...wall, ...tiles(0.25, 0.075, ['#a2553d', '#8f4a37', '#b0644a', '#99503b', '#a95e48'], { fill: 'stone', grout: '#b9aea2', g: 0.01, shift: 0.5, nx: 5, ny: 16 }) },
  { id: 'brick-white', name: 'Cegła bielona', ...wall, ...tiles(0.25, 0.075, ['#e9e6e0', '#dedad3', '#efece7'], { fill: 'stone', grout: '#cbc6bd', g: 0.01, shift: 0.5, nx: 4, ny: 16 }) },
  { id: 'slats-oak', name: 'Lamele dąb', ...wall, ...slats('#b98d5f') },
  { id: 'slats-walnut', name: 'Lamele orzech', ...wall, ...slats('#6d4a33') },
  { id: 'stripes', name: 'Tapeta w pasy', ...wall, bump: 0, ...stripes('#dfe4e1', '#f3f3ef', 0.08) },
]

export const surfaceById = new Map(SURFACES.map((s) => [s.id, s]))

function render(s: Surface, px: number) {
  const [w, h] = s.size, k = px / Math.max(w, h)
  const mk = () => { const c = document.createElement('canvas'); c.width = Math.max(8, Math.round(w * k)); c.height = Math.max(8, Math.round(h * k)); const x = c.getContext('2d')!; x.scale(c.width / w, c.height / h); return x }
  const c = mk(), b = mk()
  s.draw({ c, b, rnd: rng(s.id) })
  return { c: c.canvas, b: b.canvas }
}

export interface Tex { map: THREE.Texture; bump?: THREE.Texture; rough: number; bumpScale: number; size: [number, number]; rot: number }
const cache = new Map<string, Tex>()

let custom: CustomTexture[] = []
export const setCustomTextures = (t: CustomTexture[]) => { custom = t }

const prep = (t: THREE.Texture, color: boolean) => {
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  if (color) t.colorSpace = THREE.SRGBColorSpace
  return t
}

export function getTexture(id: string): Tex | null {
  const hit = cache.get(id)
  if (hit) return hit
  const own = custom.find((t) => t.id === id)
  let tex: Tex
  if (own) {
    const map = prep(new THREE.TextureLoader().load(own.data, () => window.dispatchEvent(new Event('texture-ready'))), true)
    tex = { map, rough: 0.6, bumpScale: 0, size: [own.w, own.h], rot: 0 }
  } else {
    const s = surfaceById.get(id)
    if (!s) return null
    const { c, b } = render(s, 1024)
    tex = { map: prep(new THREE.CanvasTexture(c), true), bump: prep(new THREE.CanvasTexture(b), false), rough: s.rough, bumpScale: s.bump, size: s.size, rot: s.rot ?? 0 }
  }
  cache.set(id, tex)
  return tex
}
export const forgetTexture = (id: string) => cache.delete(id)

const thumbs = new Map<string, string>()
/** Miniatura pokazująca zawsze ten sam wycinek (ok. 1,1 m), żeby dało się porównać skalę wzorów. */
export function surfaceThumb(id: string): string {
  const own = custom.find((t) => t.id === id)
  if (own) return own.data
  const hit = thumbs.get(id)
  if (hit) return hit
  const s = surfaceById.get(id)
  if (!s) return ''
  const src = render(s, 420).c, out = document.createElement('canvas')
  out.width = out.height = 120
  const x = out.getContext('2d')!, k = 120 / 1.1, pat = x.createPattern(src, 'repeat')!
  x.translate(60, 60); x.rotate(((s.rot ?? 0) * Math.PI) / 180); x.scale((s.size[0] * k) / src.width, (s.size[1] * k) / src.height)
  x.fillStyle = pat; x.fillRect(-4000, -4000, 8000, 8000)
  const url = out.toDataURL('image/jpeg', 0.85)
  thumbs.set(id, url)
  return url
}

/** Usłojenie do mebli: jasna tekstura mnożona przez kolor materiału. */
let grain: THREE.Texture | null = null
export function woodGrain() {
  if (grain) return grain
  const s: Surface = { id: 'grain', name: '', group: 'Ściany', use: 'wall', size: [1.6, 0.8], rough: 1, bump: 0, draw: (p) => { for (let i = 0; i < 4; i++) plank(p, -0.1, i * 0.2, 1.8, 0.2, 0, '#d8d8d8', 0.03, 0.00001) } }
  return (grain = prep(new THREE.CanvasTexture(render(s, 1024).c), true))
}
