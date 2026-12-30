import type { Outside } from '../model/types'

/*
 * Rysowane widoki za oknem. Obraz obejmuje pół okręgu i powtarza się dwa razy, więc lewa i prawa krawędź muszą się schodzić.
 * Niebo zostaje przezroczyste – jego kolor zależy od pory dnia.
 */

export const R = 110, SPAN = Math.PI * R, TALL = 60
const W = 4096, H = 720, K = W / SPAN, KY = H / TALL

type Ctx = CanvasRenderingContext2D
const rng = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
export const GROUND: Record<Outside['bg'], string> = { none: '#c3cbc9', photo: '#c3cbc9', city: '#b4bab7', estate: '#a9bb8f', forest: '#9caf83', mountains: '#a6b98d', sea: '#dacdab' }

/** Ziemia oglądana z okna: plamy zieleni, a w mieście także ulice i chodniki. */
export function land(bg: Outside['bg']): HTMLCanvasElement {
  const N = 1024, c = document.createElement('canvas'), x = c.getContext('2d')!, r = rng(bg.length * 131 + 5)
  c.width = c.height = N
  x.fillStyle = GROUND[bg]; x.fillRect(0, 0, N, N)
  const tones = bg === 'sea' ? ['#e6dbbd', '#cfc19c'] : bg === 'city' ? ['#a7b48f', '#b7c0a4', '#bfc3c0'] : ['#8fa572', '#a9bb88', '#7f9767', '#b5c394']
  for (let i = 0; i < 420; i++) { const s = 14 + r() * 70; x.globalAlpha = 0.14 + r() * 0.18; x.fillStyle = tones[Math.floor(r() * tones.length)]; x.beginPath(); x.ellipse(r() * N, r() * N, s, s * (0.4 + r() * 0.5), r() * 3, 0, 6.3); x.fill() }
  x.globalAlpha = 1
  if (bg === 'city' || bg === 'estate') {
    const k = N / (2 * R), road = (at: number, w: number) => { // pierścień ulicy wokół budynku
      x.lineWidth = (w + 4) * k; x.strokeStyle = '#cfd0cc'; x.beginPath(); x.arc(N / 2, N / 2, at * k, 0, 6.3); x.stroke()
      x.lineWidth = w * k; x.strokeStyle = '#83888b'; x.stroke()
      x.lineWidth = Math.max(1, 0.2 * k); x.strokeStyle = '#eef0ee'; x.setLineDash([3 * k, 4 * k]); x.stroke(); x.setLineDash([])
    }
    road(46, 7); if (bg === 'city') road(88, 9)
  }
  return c
}

/** `eye` – wysokość wzroku nad ziemią; `lights` – osobna warstwa okien świecących nocą. */
export function panorama(bg: Exclude<Outside['bg'], 'none' | 'photo'>, eye: number): { land: HTMLCanvasElement; lights: HTMLCanvasElement | null } {
  const make = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')!; x.setTransform(K, 0, 0, -KY, 0, H); return [c, x] as const }
  const [land, x] = make(), [glow, l] = make(), r = rng(bg.length * 7919 + 17), between = (a: number, b: number) => a + r() * (b - a)
  // wszystko, co wystaje poza krawędź, wraca z drugiej strony
  const wrap = (at: number, w: number, draw: (x: number) => void) => { draw(at); if (at + w > SPAN) draw(at - SPAN); if (at - w < 0) draw(at + SPAN) }
  const box = (c: Ctx, a: number, b: number, w: number, h: number, fill: string) => { c.fillStyle = fill; c.fillRect(a, b, w, h) }
  let lit = false

  const ridge = (base: number, amp: number, fill: string, seed: number, snow = 0) => {
    const f = [2, 5, 9, 17, 31].map((k, i) => ({ k, a: amp / (i + 1.4), p: rng(seed + i * 31)() * 6.28 })), y = (u: number) => base + f.reduce((s, q) => s + q.a * Math.abs(Math.sin((u / SPAN) * Math.PI * q.k + q.p)), 0)
    const path = (off: (u: number) => number) => { x.beginPath(); x.moveTo(0, 0); for (let u = 0; u <= SPAN + 0.5; u += 0.8) x.lineTo(u, off(u)); x.lineTo(SPAN + 1, 0); x.closePath() }
    path(y); x.fillStyle = fill; x.fill()
    if (snow) { x.save(); path(y); x.clip(); x.beginPath(); x.moveTo(0, TALL); for (let u = 0; u <= SPAN + 0.5; u += 0.8) x.lineTo(u, snow + 2.2 * Math.sin(u * 1.9) + 1.6 * Math.sin(u * 0.71)); x.lineTo(SPAN, TALL); x.closePath(); x.fillStyle = '#f2f5f8'; x.fill(); x.restore() }
  }
  const tree = (at: number, h: number, tone: string, conifer: boolean) => wrap(at, h, (u) => {
    if (conifer) { box(x, u - 0.15, 0, 0.3, h * 0.2, '#6a5644'); x.fillStyle = tone; for (let i = 0; i < 5; i++) { const b = h * (0.1 + i * 0.17), w = h * 0.23 * (1 - i * 0.17); x.beginPath(); x.moveTo(u - w, b); x.lineTo(u + w, b); x.lineTo(u, b + h * 0.3); x.fill() } return }
    box(x, u - 0.2, 0, 0.4, h * 0.4, '#6e5a47')
    const q = rng(Math.round(at * 100)); x.fillStyle = tone
    for (let i = 0; i < 9; i++) { const a = i * 2.4, d = h * 0.17 * Math.sqrt(i / 2); x.beginPath(); x.arc(u + Math.cos(a) * d, h * 0.62 + Math.sin(a) * d * 0.9, h * (0.15 + q() * 0.06), 0, 6.3); x.fill() }
  })
  const trees = (n: number, lo: number, hi: number, tones: string[], conifer: number) => { for (let i = 0; i < n; i++) tree(((i + r()) / n) * SPAN, between(lo, hi), tones[Math.floor(r() * tones.length)], r() < conifer) }
  const blocks = (lo: number, hi: number, wLo: number, wHi: number, tones: string[], windows: number) => {
    for (let u = 0; u < SPAN - wLo;) {
      const w = Math.min(between(wLo, wHi), SPAN - u), h = between(lo, hi), tone = tones[Math.floor(r() * tones.length)]
      box(x, u, 0, w, h, tone)
      if (windows) {
        box(x, u, h - 0.5, w, 0.5, '#00000022'); box(x, u + w - 0.6, 0, 0.6, h, '#00000014')
        for (let b = 1.4; b + 1.6 < h - 0.6; b += 3) for (let a = u + 1; a + 1.3 < u + w - 0.7; a += 2.4) {
          box(x, a, b, 1.3, 1.5, r() < 0.5 ? '#6f8496' : '#8299a9'); box(x, a, b, 1.3, 0.12, '#ffffff66')
          if (r() < windows) { lit = true; box(l, a, b, 1.3, 1.5, ['#ffd591', '#ffe6b8', '#ffc471'][Math.floor(r() * 3)]) }
        }
      }
      u += w + (r() < 0.3 ? between(1, 7) : 0)
    }
  }
  const house = (at: number) => {
    const w = between(9, 13), h = between(3.2, 5.6), top = h + between(2.6, 3.8), wall = ['#efe9dd', '#e4dccb', '#f4f2ec', '#d9d3c6', '#e8d8bd'][Math.floor(r() * 5)], roof = ['#8a4b3a', '#6d4a40', '#4c5054', '#9a5a43'][Math.floor(r() * 4)], on = [r(), r(), r()]
    wrap(at, w + 2, (u) => {
      box(x, u + w * 0.7, h, 0.9, top - h + 0.4, '#93695a'); box(x, u, 0, w, h, wall)
      x.fillStyle = roof; x.beginPath(); x.moveTo(u - 0.7, h - 0.1); x.lineTo(u + w + 0.7, h - 0.1); x.lineTo(u + w - 2, top); x.lineTo(u + 2, top); x.fill()
      ;[0.12, 0.42, 0.74].forEach((k, i) => { const a = u + w * k, d = i === 1; box(x, a, d ? 0 : 1, 1.4, d ? 2.2 : 1.4, d ? '#6a5140' : '#7b92a3'); if (!d && on[i] < 0.7) { lit = true; box(l, a, 1, 1.4, 1.4, '#ffdc9c') } })
    })
  }

  if (bg === 'city') {
    blocks(16, 44, 9, 20, ['#b9c4ce', '#c2ccd4', '#b1bdc8'], 0)
    blocks(12, 30, 12, 24, ['#a9aca9', '#b9b2a6', '#9da6ad', '#c4bcad'], 0.3)
    blocks(7, 17, 14, 30, ['#cbbfa9', '#b98f78', '#d6d1c5', '#a7a29a', '#c9a98c'], 0.42)
    trees(70, 4, 8, ['#6f8a5c', '#7d9766', '#5f7b52'], 0)
  } else if (bg === 'estate') {
    ridge(5, 5, '#b8c6c4', 5); ridge(3, 3.5, '#9db39c', 11)
    trees(120, 6, 11, ['#7f9a72', '#8ca67c', '#718d66'], 0.25)
    for (let i = 0; i < 17; i++) house((i + r() * 0.35) * (SPAN / 17))
    trees(60, 2.5, 6, ['#6a8a55', '#5c7b4a', '#7b9a62'], 0.2)
  } else if (bg === 'forest') {
    ridge(12, 6, '#b3c4bf', 3)
    trees(210, 16, 23, ['#8ea596', '#849d8c'], 0.7); trees(190, 12, 19, ['#5f7f5f', '#6c8b64', '#557556'], 0.6); trees(130, 7, 15, ['#446440', '#527347', '#3a5838', '#668650'], 0.5)
  } else if (bg === 'mountains') {
    ridge(17, 13, '#a3b3c4', 21, 33); ridge(12, 9, '#8197a6', 45); ridge(6, 6, '#6f8c7a', 77)
    trees(200, 5, 10, ['#4f6f55', '#5c7c5c', '#446349'], 0.95)
  } else {
    const top = Math.min(TALL - 4, eye), sea = x.createLinearGradient(0, 0, 0, top)
    ridge(top - 3, 1.6, '#a9bcc6', 9)
    sea.addColorStop(0, '#4f8a9c'); sea.addColorStop(1, '#7fadbb'); x.fillStyle = sea; x.fillRect(0, 0, SPAN, top)
    for (let i = 0; i < 260; i++) { const b = r() * top; box(x, r() * SPAN, b, between(1, 7), 0.09, '#ffffff40') }
    for (let i = 0; i < 6; i++) { const h = between(2.4, 4.4); wrap((i + r()) * (SPAN / 6), 4, (u) => { x.fillStyle = '#fbfaf6'; x.beginPath(); x.moveTo(u, top - 0.3); x.lineTo(u, top - 0.3 + h); x.lineTo(u + h * 0.45, top - 0.3); x.fill(); box(x, u - h * 0.25, top - 0.7, h * 0.8, 0.35, '#5b4a3e') }) }
  }
  return { land, lights: lit ? glow : null }
}
