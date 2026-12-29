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
  group: 'Drewno i panele' | 'Jodełka i wzory' | 'Płytki' | 'Kamień i beton' | 'Wykładziny' | 'Ściany'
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
const tile = { group: 'Płytki', use: 'both', rough: 0.35, bump: 1 } as const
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
  { id: 'mosaic-oak', name: 'Mozaika parkietowa', ...patt, ...basket('#b98a57') },
  { id: 'gres-grey', name: 'Gres jasnoszary 60×60', ...tile, ...tiles(0.6, 0.6, '#c6c5c1', { fill: 'stone', grout: '#a9a8a4' }) },
  { id: 'gres-graphite', name: 'Gres grafitowy 60×60', ...tile, ...tiles(0.6, 0.6, '#54575a', { fill: 'stone', grout: '#3c3e40' }) },
  { id: 'gres-beige', name: 'Gres beżowy 60×60', ...tile, ...tiles(0.6, 0.6, '#d5c7b1', { fill: 'stone', grout: '#b5a893' }) },
  { id: 'gres-large', name: 'Gres 120×60', ...tile, ...tiles(1.2, 0.6, '#b4b2ad', { fill: 'stone', grout: '#918f8a', nx: 2, ny: 4, shift: 0.5 }) },
  { id: 'marble-white', name: 'Marmur biały 60×60', ...tile, rough: 0.15, ...tiles(0.6, 0.6, '#eeeeec', { fill: 'marble', grout: '#d4d4d1', g: 0.002 }) },
  { id: 'marble-black', name: 'Marmur czarny 60×60', ...tile, rough: 0.15, ...tiles(0.6, 0.6, '#26272a', { fill: 'marble', vein: '#d8d3c8', grout: '#17181a', g: 0.002 }) },
  { id: 'marble-green', name: 'Marmur zielony 30×30', ...tile, rough: 0.2, ...tiles(0.3, 0.3, '#2f5a4a', { fill: 'marble', vein: '#b9d6c5', grout: '#24453a', g: 0.002 }) },
  { id: 'checker', name: 'Szachownica 30×30', ...tile, ...tiles(0.3, 0.3, ['#efeeea', '#2b2d30'], { fill: 'stone', grout: '#8c8c8a' }) },
  { id: 'terracotta', name: 'Terakota 20×20', ...tile, rough: 0.7, ...tiles(0.2, 0.2, '#b8694a', { fill: 'glaze', grout: '#c9b8a4', g: 0.005 }) },
  { id: 'hex-white', name: 'Heksagon biały', ...tile, ...hexes(0.1, ['#f0efec'], '#b3b3b0') },
  { id: 'hex-mix', name: 'Heksagon mix', ...tile, ...hexes(0.1, ['#dfe3e2', '#8fa3a5', '#c3cccc', '#3e5559'], '#c9cbca') },
  { id: 'hex-small', name: 'Mozaika heksagonalna', ...tile, ...hexes(0.028, ['#f4f4f2', '#f4f4f2', '#f4f4f2', '#2d3033'], '#a5a5a2', 0.002) },
  { id: 'metro-white', name: 'Metro białe', ...tile, rough: 0.12, ...tiles(0.2, 0.1, '#f3f3f0', { fill: 'glaze', grout: '#c4c4c0', shift: 0.5 }) },
  { id: 'metro-green', name: 'Metro butelkowe', ...tile, rough: 0.12, ...tiles(0.2, 0.1, '#1f5145', { fill: 'glaze', grout: '#cfd3cf', shift: 0.5 }) },
  { id: 'metro-blue', name: 'Metro granatowe', ...tile, rough: 0.12, ...tiles(0.2, 0.1, '#24405f', { fill: 'glaze', grout: '#ccd1d6', shift: 0.5 }) },
  { id: 'kitkat-sand', name: 'Kit-kat piaskowe', ...tile, rough: 0.2, ...tiles(0.024, 0.15, '#dccdb4', { fill: 'glaze', grout: '#efe9dc', nx: 40, ny: 6 }) },
  { id: 'zellige', name: 'Zellige perłowe', ...tile, rough: 0.12, ...tiles(0.1, 0.1, '#e5dfd2', { fill: 'glaze', grout: '#cfc8b9', g: 0.002 }) },
  { id: 'mosaic-blue', name: 'Mozaika morska', ...tile, rough: 0.12, ...tiles(0.025, 0.025, ['#5b93a6', '#8dbac5', '#3d7186', '#b8d6d9', '#6ba3b0'], { grout: '#dfe7e7', g: 0.002, nx: 25, ny: 25 }) },
  { id: 'wall-white-large', name: 'Biała 30×60', ...tile, rough: 0.15, ...tiles(0.6, 0.3, '#f5f5f3', { grout: '#d2d2cf', nx: 2, ny: 4 }) },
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
