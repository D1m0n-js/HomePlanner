import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { bakeHinge, OPEN_CELLS, parseLayout } from '../model/layout'
import { LEDGE_TOP, type OpeningType } from '../model/openings'
import type { Ledge } from '../model/types'
import { getTexture, woodGrain } from './textures'

/*
 * Parametryczne modele mebli. Generator dostaje rzeczywiste wymiary w metrach i buduje bryłę
 * od zera, więc zmiana szerokości nie rozciąga uchwytów ani grubości płyt.
 * Początek układu: środek podstawy, przód w stronę +z, plecy w stronę -z.
 */

export type Kind = 'matte' | 'gloss' | 'fabric' | 'leather' | 'metal' | 'glass' | 'shade' | 'mirror'
export type Slots = Record<string, [label: string, value: string, kind: Kind]>
export type Params = Record<string, any>

const mats = new Map<string, THREE.MeshStandardMaterial>()
export function material(kind: Kind, value: string, on = false): THREE.MeshStandardMaterial {
  const key = `${kind}|${value}|${on}`
  const hit = mats.get(key)
  if (hit) return hit
  const isWood = value.startsWith('wood:'), slab = value.startsWith('tex:') ? getTexture(value.slice(4)) : null
  const color = isWood ? value.slice(5) : value.startsWith('tex:') ? (slab ? '#ffffff' : '#cccccc') : value
  const m = new THREE.MeshStandardMaterial({ color })
  m.roughness = { matte: 0.6, gloss: 0.14, fabric: 0.95, leather: 0.45, metal: 0.25, glass: 0.05, shade: 0.9, mirror: 0.02 }[kind]
  m.metalness = kind === 'metal' ? 0.85 : kind === 'mirror' ? 1 : 0
  if (isWood) { m.map = woodGrain(); m.color.multiplyScalar(1.25); m.roughness = 0.55; m.metalness = 0 }
  if (slab) { // kamień, konglomerat: uv brył liczone są jak dla słojów 1,6 × 0,8 m
    m.map = slab.map.clone(); m.map.repeat.set(1.6 / slab.size[0], 0.8 / slab.size[1]); m.map.needsUpdate = true
    m.roughness = slab.rough; m.metalness = 0
  }
  if (kind === 'glass') { m.transparent = true; m.opacity = 0.22; m.depthWrite = false; m.side = THREE.DoubleSide }
  if (kind === 'shade') { m.side = THREE.DoubleSide; if (on) { m.emissive.set('#ffdca8'); m.emissiveIntensity = 1.1 } }
  mats.set(key, m)
  return m
}

export interface LightSpec { p: [number, number, number]; power: number }

class B {
  geos = new Map<string, THREE.BufferGeometry[]>()
  lights: LightSpec[] = []

  add(slot: string, g: THREE.BufferGeometry, m?: THREE.Matrix4) {
    let q = g.index ? g.toNonIndexed() : g
    if (m) q = q.applyMatrix4(m)
    for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k)
    q.clearGroups()
    ;(this.geos.get(slot) ?? this.geos.set(slot, []).get(slot)!).push(q)
  }
  /** Prostopadłościan; x,z = środek, y = spód. Usłojenie biegnie wzdłuż najdłuższej krawędzi. */
  box(slot: string, w: number, h: number, d: number, x = 0, y = 0, z = 0, r = 0, rot: [number, number, number] = [0, 0, 0]) {
    w = Math.max(0.001, w); h = Math.max(0.001, h); d = Math.max(0.001, d)
    const rad = Math.min(r, w / 2.01, h / 2.01, d / 2.01)
    const g = (rad > 0.002 ? new RoundedBoxGeometry(w, h, d, 3, rad) : new THREE.BoxGeometry(w, h, d).toNonIndexed()) as THREE.BufferGeometry
    const P = g.attributes.position, N = g.attributes.normal, uv = g.attributes.uv as THREE.BufferAttribute
    const long = w >= h && w >= d ? 0 : h >= d ? 1 : 2
    const seed = (Math.abs(x * 7.3 + y * 3.1 + z * 5.7) % 1) * 1.6
    for (let i = 0; i < P.count; i++) {
      const p = [P.getX(i), P.getY(i), P.getZ(i)], n = [Math.abs(N.getX(i)), Math.abs(N.getY(i)), Math.abs(N.getZ(i))]
      const ax = n[0] > n[1] && n[0] > n[2] ? 0 : n[1] > n[2] ? 1 : 2
      const [a, b] = [0, 1, 2].filter((k) => k !== ax)
      const u = long === b ? b : a, v = u === a ? b : a
      uv.setXY(i, p[u] / 1.6 + seed, p[v] / 0.8 + seed * 2)
    }
    this.add(slot, g, new THREE.Matrix4().compose(new THREE.Vector3(x, y + h / 2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1)))
  }
  cyl(slot: string, r: number, h: number, x = 0, y = 0, z = 0, r2 = r, rot: [number, number, number] = [0, 0, 0], open = false) {
    const g = new THREE.CylinderGeometry(r2, r, h, r > 0.08 ? 40 : 16, 1, open)
    this.add(slot, g, new THREE.Matrix4().compose(new THREE.Vector3(x, y + h / 2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1)))
  }
  ball(slot: string, r: number, x: number, y: number, z: number, s: [number, number, number] = [1, 1, 1]) {
    this.add(slot, new THREE.SphereGeometry(r, 24, 16), new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(...s)))
  }
  lathe(slot: string, pts: [number, number][], x = 0, y = 0, z = 0, s: [number, number, number] = [1, 1, 1]) {
    this.add(slot, new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), 40), new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(...s)))
  }
  tube(slot: string, pts: [number, number, number][], r: number, tension = 0.5) {
    const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', tension)
    this.add(slot, new THREE.TubeGeometry(c, pts.length * 8, r, 10))
    for (const p of [pts[0], pts[pts.length - 1]]) this.ball(slot, r, ...p)
  }
  /** Pręt między dwoma punktami. */
  rod(slot: string, a: [number, number, number], b: [number, number, number], r: number, r2 = r) {
    const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), L = D.length()
    const m = new THREE.Matrix4().compose(A.addScaledVector(D, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.clone().normalize()), new THREE.Vector3(1, 1, 1))
    this.add(slot, new THREE.CylinderGeometry(r2, r, L, 14), m)
  }
  /** Zaokrąglony prostokąt z otworem, wyciągnięty w górę (wanny, zlewy, brodziki, blaty z wycięciem). */
  ring(slot: string, w: number, d: number, iw: number, id: number, h: number, x = 0, y = 0, z = 0, ro = 0.02, ri = 0.04, ix = 0, iz = 0, holes?: [number, number, number, number][]) {
    const rr = (q: THREE.Path, cx: number, cy: number, W: number, H: number, r: number) => {
      const a = cx - W / 2, b = cy - H / 2
      r = Math.min(r, W / 2.02, H / 2.02)
      q.moveTo(a + r, b); q.lineTo(a + W - r, b); q.absarc(a + W - r, b + r, r, -Math.PI / 2, 0, false)
      q.lineTo(a + W, b + H - r); q.absarc(a + W - r, b + H - r, r, 0, Math.PI / 2, false)
      q.lineTo(a + r, b + H); q.absarc(a + r, b + H - r, r, Math.PI / 2, Math.PI, false)
      q.lineTo(a, b + r); q.absarc(a + r, b + r, r, Math.PI, Math.PI * 1.5, false)
    }
    const s = new THREE.Shape()
    rr(s, 0, 0, w, d, ro)
    for (const [hx, hz, hw, hd] of holes ?? [[ix, iz, iw, id]]) { const p = new THREE.Path(); rr(p, hx, -hz, hw, hd, ri); s.holes.push(p) }
    const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 10 })
    this.add(slot, g, new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(x, y, z))
  }
  group(slots: Slots, colors: Record<string, string> | undefined, on: boolean) {
    const g = new THREE.Group()
    for (const [slot, list] of this.geos) {
      const def = slots[slot] ?? FIXED[slot]
      const mesh = new THREE.Mesh(mergeGeometries(list)!, material(def[2], colors?.[slot] ?? def[1], on))
      list.forEach((x) => x.dispose())
      mesh.castShadow = def[2] !== 'glass' && !(def[2] === 'shade' && on)
      mesh.receiveShadow = def[2] !== 'glass'
      g.add(mesh)
    }
    g.userData.lights = this.lights
    return g
  }
}

/** Materiały techniczne, których użytkownik nie zmienia. */
const FIXED: Slots = {
  steel: ['', '#c9ccd0', 'metal'], dark: ['', '#1b1d1f', 'matte'], black: ['', '#101113', 'gloss'], glass: ['', '#cfe3e6', 'glass'],
  white: ['', '#f7f7f5', 'gloss'], bulb: ['', '#fff3dc', 'shade'], leaf: ['', '#4d7248', 'matte'], leaf2: ['', '#6c8f55', 'matte'], soil: ['', '#3d2f26', 'matte'],
  linen: ['', '#f3f1ec', 'fabric'], mirror: ['', '#e9eef0', 'mirror'], plinth: ['', '#2a2c2e', 'matte'], ember: ['', '#a33b2a', 'gloss'],
}

/** Druga strona cienkiej powierzchni: odwrócone trójkąty i normalne, opcjonalnie odsunięte o grubość. */
function flip(src: THREE.BufferGeometry, off = 0) {
  const g = src.clone().toNonIndexed(), P = g.attributes.position, N = g.attributes.normal
  const p = P.array.slice(), n = N.array.slice()
  for (let i = 0; i < P.count; i++) {
    const j = i % 3 === 0 ? i + 1 : i % 3 === 1 ? i - 1 : i, [x, y, z] = [n[3 * j], n[3 * j + 1], n[3 * j + 2]]
    P.setXYZ(i, p[3 * j] - x * off, p[3 * j + 1] - y * off, p[3 * j + 2] - z * off)
    N.setXYZ(i, -x, -y, -z)
  }
  return g
}

/** Pusty model do sprawdzania samej geometrii. */
export const newBuilder = () => new B()

type Gen = { label: string; slots: Slots; build: (b: B, w: number, d: number, h: number, p: Params) => void }

/* ---------- korpusy ---------- */

function frontPanel(b: B, k: string, x: number, y: number, w: number, h: number, z: number, p: Params) {
  const g = 0.0018, fw = w - 2 * g, fh = h - 2 * g, t = 0.018, zc = z + t / 2, yb = y + g
  const drawer = k === 'd' || k === 'u', handle = p.handle ?? 'bar' // u: klapa uchylna, uchwyt u dołu
  if (k === 'v' || k === 'm') { // piekarnik, mikrofala
    b.box('black', fw, fh, t, x, yb, zc, 0.003)
    b.box('steel', fw, Math.min(0.09, fh * 0.2), 0.002, x, yb + fh - Math.min(0.09, fh * 0.2), z + t)
    b.box('dark', 0.09, 0.03, 0.001, x, yb + fh - 0.06, z + t + 0.002)
    if (k === 'v') { b.rod('steel', [x - fw * 0.42, yb + fh - 0.13, z + t + 0.035], [x + fw * 0.42, yb + fh - 0.13, z + t + 0.035], 0.007); for (const s of [-1, 1]) { b.cyl('steel', 0.016, 0.02, x + s * fw * 0.3, yb + fh - 0.055, z + t + 0.01, 0.016, [Math.PI / 2, 0, 0]); b.box('steel', 0.01, 0.012, 0.035, x + s * fw * 0.4, yb + fh - 0.136, z + t + 0.017) } }
    return
  }
  if (k === 'g') {
    const f = 0.055
    for (const s of [-1, 1]) b.box('front', f, fh, t, x + (s * (fw - f)) / 2, yb, zc)
    for (const yy of [yb, yb + fh - f]) b.box('front', fw - 2 * f, f, t, x, yy, zc)
    b.box('glass', fw - 2 * f, fh - 2 * f, 0.004, x, yb + f, zc)
  } else if (p.style === 'shaker' && k !== 'z' && fh > 0.16 && fw > 0.16) {
    const f = Math.min(0.065, fh * 0.28)
    b.box('front', fw, fh, t * 0.55, x, yb, z + t * 0.28)
    for (const s of [-1, 1]) b.box('front', f, fh, t, x + (s * (fw - f)) / 2, yb, zc)
    for (const yy of [yb, yb + fh - f]) b.box('front', fw - 2 * f, f, t, x, yy, zc)
  } else b.box(k === 'z' ? 'mirror' : 'front', fw, fh, t, x, yb, zc, k === 'z' ? 0 : 0.002)
  if (handle === 'none' || p.handle === 'groove') { if (p.handle === 'groove') b.box('dark', fw * 0.9, 0.006, 0.001, x, yb + fh - 0.012, z + t + 0.0005); return }
  const left = k === 'l' || (k === 'g' && p.gl) // drzwi z zawiasem po lewej mają uchwyt po prawej
  const hx = drawer ? x : x + (left ? 1 : -1) * (fw / 2 - 0.04)
  const L = Math.min(0.16, (drawer ? fw : fh) * 0.4)
  const hy = k === 'u' ? yb + 0.05 : drawer ? yb + fh * (fh > 0.3 ? 0.85 : 0.55) : p.handleLow ? yb + 0.05 + L / 2 : p.handleMid ? Math.max(yb + 0.05 + L / 2, Math.min(yb + fh - 0.1, 1.05)) : yb + fh - 0.06 - L / 2
  if (handle === 'knob') for (const o of drawer && fw > 0.6 ? [-fw * 0.28, fw * 0.28] : [0]) { b.cyl('handle', 0.007, 0.02, hx + o, hy - 0.01, z + t + 0.008, 0.007, [Math.PI / 2, 0, 0]); b.ball('handle', 0.016, hx + o, hy, z + t + 0.024) }
  else if (drawer) { b.rod('handle', [hx - L / 2, hy, z + t + 0.028], [hx + L / 2, hy, z + t + 0.028], 0.005); for (const s of [-1, 1]) b.box('handle', 0.008, 0.008, 0.028, hx + s * L * 0.42, hy - 0.004, z + t + 0.014) }
  else { b.rod('handle', [hx, hy - L / 2, z + t + 0.028], [hx, hy + L / 2, z + t + 0.028], 0.005); for (const s of [-1, 1]) b.box('handle', 0.008, 0.008, 0.028, hx, hy + s * L * 0.42 - 0.004, z + t + 0.014) }
}

/**
 * Uniwersalny korpus. `layout`: kolumny rozdzielone „|”, a w kolumnie rzędy od góry „,”.
 * Pełna lista symboli jest w model/layout.
 * Symbole: d szuflada, u klapa, l/r drzwi, D para drzwi, g witryna, z drzwi lustrzane, o półka otwarta, v piekarnik, m mikrofala, s wnęka.
 * Po gwiazdce waga wysokości (rząd) lub – na początku kolumny z „=” – szerokości.
 */
function carcass(b: B, w: number, d: number, y0: number, h: number, p: Params, x0 = 0, z0 = 0) {
  // strona zawiasów wybrana przez użytkownika dotyczy wszystkich pojedynczych drzwi
  if (p.hinge && p.layout) p = { ...p, layout: bakeHinge(String(p.layout), p.hinge), gl: false }
  const t = p.t ?? 0.018, ft = 0.018, D = d - ft, zc = z0 - ft / 2, zf = z0 + d / 2 - ft
  for (const s of [-1, 1]) b.box('body', t, h, D, x0 + s * (w / 2 - t / 2), y0, zc)
  b.box('body', w - 2 * t, t, D, x0, y0, zc); if (!p.openTop) b.box('body', w - 2 * t, t, D, x0, y0 + h - t, zc)
  if (p.back !== false) b.box('body', w - 2 * t, h - 2 * t, 0.006, x0, y0 + t, zc - D / 2 + 0.006)
  const cols = String(p.layout ?? 'D').split('|').map((c) => { const [a, wt] = c.split('='); return { rows: a.split(',').map((r) => { const [k, v] = r.split('*'); return { k, v: Number(v ?? 1) } }), w: Number(wt ?? 1) } })
  const sum = cols.reduce((s, c) => s + c.w, 0)
  let x = x0 - w / 2
  cols.forEach((c, i) => {
    const cw = (w * c.w) / sum, cx = x + cw / 2
    x += cw
    if (i < cols.length - 1) b.box('body', t, h - 2 * t, D, x, y0 + t, zc)
    const rs = c.rows.reduce((s, r) => s + r.v, 0)
    let y = y0 + h
    c.rows.forEach((r, j) => {
      const rh = (h * r.v) / rs
      y -= rh
      if (r.k === 'D') { frontPanel(b, 'l', cx - cw / 4, y, cw / 2, rh, zf, p); frontPanel(b, 'r', cx + cw / 4, y, cw / 2, rh, zf, p) }
      else if (r.k === 'G') { frontPanel(b, 'g', cx - cw / 4, y, cw / 2, rh, zf, { ...p, gl: true }); frontPanel(b, 'g', cx + cw / 4, y, cw / 2, rh, zf, p) }
      else if (r.k === 'Z') for (const s of [-1, 1]) frontPanel(b, 'z', cx + (s * cw) / 4, y, cw / 2, rh, zf, p)
      else if (r.k === 'q') for (const s of [-1, 1]) frontPanel(b, 'd', cx + (s * cw) / 4, y, cw / 2, rh, zf, p)
      else if (r.k === 'j') frontPanel(b, 'g', cx, y, cw, rh, zf, { ...p, gl: true })
      else if (r.k === 'p') { const q = Math.max(1, Math.round(rh / 0.34)); for (let i = 1; i < q; i++) b.box('body', cw - t, 0.018, D - 0.01, cx, y + (i * rh) / q - 0.009, zc) }
      else if (r.k === 'w') {
        const yr = y + rh - 0.09, H = Math.min(rh - 0.16, 1.05), m = Math.max(2, Math.floor((cw - 0.12) / 0.09))
        b.rod('steel', [cx - cw / 2 + t / 2, yr, zc], [cx + cw / 2 - t / 2, yr, zc], 0.012)
        if (H > 0.3) for (let i = 0; i < m; i++) { const hh = H * (0.72 + ((i * 7) % 5) * 0.07); b.box(i % 3 ? 'linen' : 'dark', 0.035, hh, Math.min(0.44, D * 0.8), cx - ((m - 1) * 0.09) / 2 + i * 0.09, yr - 0.03 - hh, zc, 0.012) }
      }
      else if (r.k !== 'o') frontPanel(b, r.k, cx, y, cw, rh, zf, p)
      if ('gGj'.includes(r.k) && rh > 0.5) for (let q = 1; q < Math.round(rh / 0.33); q++) b.box('body', cw - t, 0.016, D * 0.9, cx, y + (q * rh) / Math.round(rh / 0.33), zc)
      if (j < c.rows.length - 1 && (OPEN_CELLS.includes(r.k) || OPEN_CELLS.includes(c.rows[j + 1].k))) b.box('body', cw - t, t, D, cx, y - t / 2, zc)
    })
  })
}

function legs(b: B, slot: string, w: number, d: number, h: number, r: number, inset = 0.05, taper = 1, square = false) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (w / 2 - inset), z = sz * (d / 2 - inset)
    square ? b.box(slot, r * 2, h, r * 2, x, 0, z) : b.cyl(slot, r * taper, h, x, 0, z, r)
  }
}

const HANDLE: Slots[string] = ['Uchwyty', '#9a9da0', 'metal']
const WHITE = '#f4f4f1', OAK = 'wood:#c9a477', FAB = '#8d9296'

/* ---------- zlewy, umywalki ---------- */

function basin(b: B, slot: string, x: number, z: number, w: number, d: number, top: number, depth: number, wall = 0.012) {
  b.ring(slot, w, d, w - 2 * wall, d - 2 * wall, depth, x, top - depth, z, 0.05, 0.045)
  b.box(slot, w - wall, 0.01, d - wall, x, top - depth, z, 0.004)
  b.cyl('steel', 0.025, 0.004, x, top - depth + 0.01, z)
}

function tap(b: B, slot: string, x: number, y: number, z: number, kind: string, H = 0.3, reach = 0.2) {
  b.cyl(slot, 0.026, 0.008, x, y, z)
  if (kind === 'low') {
    b.cyl(slot, 0.022, H * 0.72, x, y, z)
    b.tube(slot, [[x, y + H * 0.6, z], [x, y + H * 0.66, z + reach * 0.6], [x, y + H * 0.56, z + reach]], 0.012)
    b.box(slot, 0.018, 0.008, 0.09, x, y + H * 0.78, z + 0.02, 0.003, [-0.25, 0, 0]); b.cyl(slot, 0.02, H * 0.1, x, y + H * 0.72, z)
  } else {
    const r = reach / 2
    b.tube(slot, [[x, y, z], [x, y + H - r, z], [x, y + H - r * 0.3, z + r * 0.3], [x, y + H, z + r], [x, y + H - r * 0.3, z + reach - r * 0.3], [x, y + H - r, z + reach]], 0.012)
    b.cyl(slot, 0.021, 0.07, x, y, z); if (kind !== 'arc3') b.rod(slot, [x + 0.018, y + 0.05, z], [x + 0.08, y + 0.08, z], 0.006)
  }
}

export const GENS: Record<string, Gen> = {
  /* ---------- przechowywanie ---------- */
  shelf: {
    label: 'Regał', slots: { body: ['Regał', WHITE, 'matte'], front: ['Fronty', WHITE, 'matte'], handle: HANDLE },
    build(b, w, d, h, p) {
      const t = p.t ?? 0.02, it = p.it ?? t, cols = p.cols ?? Math.max(1, Math.round(w / 0.8)), rows = p.rows ?? Math.max(1, Math.round(h / 0.35))
      const y0 = p.plinth ?? 0
      if (p.layout) { // regał z drzwiami albo z kilku korpusów
        if (y0) b.box('body', w - 0.004, y0, d - 0.05, 0, 0, -0.015)
        return carcass(b, w, d, y0, h - y0, { handleMid: h > 1.4, ...p })
      }
      for (const s of [-1, 1]) b.box('body', t, h, d, s * (w / 2 - t / 2), 0, 0)
      b.box('body', w - 2 * t, t, d, 0, y0, 0); b.box('body', w - 2 * t, t, d, 0, h - t, 0)
      if (y0) b.box('body', w - 2 * t, y0, 0.012, 0, 0, d / 2 - 0.03)
      const iw = w - 2 * t, ih = h - 2 * t - y0
      for (let i = 1; i < cols; i++) b.box('body', it, ih, d - 0.004, -iw / 2 + (i * iw) / cols, y0 + t, 0)
      for (let i = 1; i < rows; i++) b.box('body', iw, it, d - 0.008, 0, y0 + t + (i * ih) / rows - it / 2, 0)
      if (p.back !== false) b.box('body', iw, ih, 0.006, 0, y0 + t, -d / 2 + 0.006)
      // wkłady w przegródkach: te same kolumny i rzędy co regał
      if (p.fill) parseLayout(String(p.fill)).slice(0, cols).forEach((c, i) => c.rows.slice(0, rows).forEach(({ k }, j) => {
        const cw = iw / cols - it - 0.002, ch = ih / rows - it - 0.002, x = -iw / 2 + ((i + 0.5) * iw) / cols, y = y0 + t + ((rows - 1 - j) * ih) / rows + it / 2 + 0.001, zf = d / 2 - 0.03
        if (k === 'o') return
        if (k === 'i') return b.box('body', cw, it, d - 0.03, x, y + ch / 2 - it / 2, 0)
        if (k === 'b') { b.box('front', cw - 0.012, ch - 0.02, d - 0.04, x, y, 0, 0.006); b.box('dark', 0.09, 0.028, 0.002, x, y + ch - 0.075, d / 2 - 0.019, 0.001); return }
        b.box('body', cw, ch, 0.006, x, y, -d / 2 + 0.02)
        if (k === 'e') for (const s of [0, 1]) frontPanel(b, 'd', x, y + (s * ch) / 2, cw, ch / 2, zf, p)
        else frontPanel(b, k === 'j' ? 'g' : k, x, y, cw, ch, zf, k === 'j' ? { ...p, gl: true } : p)
      }))
    },
  },
  cabinet: {
    label: 'Szafka / komoda', slots: { body: ['Korpus', WHITE, 'matte'], front: ['Fronty', WHITE, 'matte'], handle: HANDLE },
    build(b, w, d, h, p) {
      const lh = p.legs ?? 0, tp = p.top ?? 0
      const lay = p.layout ?? (h > 1.4 ? Array(Math.max(1, Math.round(w / 0.5))).fill('l').map((_, i) => (i % 2 ? 'r' : 'l')).join('|') : 'd,d,d')
      carcass(b, w - (tp ? 0.02 : 0), d - (tp ? 0.01 : 0), lh, h - lh - tp, { handleMid: h > 1.4, ...p, layout: lay })
      if (tp) b.box('body', w, tp, d, 0, h - tp, 0, 0.003)
      if (lh) p.plinth ? b.box('body', w - 0.02, lh, d - 0.06, 0, 0, -0.01) : legs(b, p.legSlot ?? 'body', w, d, lh, 0.018, 0.04, 0.7, p.squareLegs)
    },
  },
  wallshelf: {
    label: 'Półka ścienna', slots: { body: ['Półka', WHITE, 'matte'], handle: ['Wsporniki', '#2b2d2f', 'metal'] },
    build(b, w, d, h, p) {
      const t = p.brackets ? 0.02 : h
      b.box('body', w, t, d, 0, h - t, 0, 0.002)
      if (p.brackets) for (const s of [-1, 1]) { b.box('handle', 0.02, h - t, 0.006, s * w * 0.32, 0, -d / 2 + 0.003); b.box('handle', 0.02, 0.006, d * 0.85, s * w * 0.32, h - t - 0.006, -d * 0.07) }
    },
  },
  hooks: {
    label: 'Wieszak ścienny', slots: { body: ['Listwa', OAK, 'matte'], handle: ['Haczyki', '#2b2d2f', 'metal'] },
    build(b, w, d, h) {
      b.box('body', w, h, 0.02, 0, 0, -d / 2 + 0.01, 0.003)
      const n = Math.max(2, Math.round(w / 0.14))
      for (let i = 0; i < n; i++) { const x = -w / 2 + ((i + 0.5) * w) / n; b.tube('handle', [[x, h * 0.6, -d / 2 + 0.02], [x, h * 0.35, d / 2 - 0.02], [x, h * 0.7, d / 2 - 0.008]], 0.006) }
    },
  },
  hallseat: {
    label: 'Siedzisko', slots: { body: ['Korpus', WHITE, 'matte'], front: ['Fronty', WHITE, 'matte'], fabric: ['Poduszka', FAB, 'fabric'], handle: HANDLE },
    build(b, w, d, h, p) {
      const pad = 0.055, pl = 0.06, ch = h - pad - pl
      b.box('body', w - 0.01, pl, d - 0.06, 0, 0, -0.01)
      carcass(b, w, d, pl, ch, p)
      const n = Math.max(1, Math.round(w / 1.3)), cw = w / n
      for (let i = 0; i < n; i++) b.box('fabric', cw - 0.012, pad, d - 0.01, -w / 2 + (i + 0.5) * cw, h - pad, 0, 0.022)
    },
  },
  wallpanel: {
    label: 'Panel ścienny', slots: { body: ['Panel', OAK, 'matte'], handle: ['Haczyki', '#2b2d2f', 'metal'] },
    build(b, w, d, h, p) {
      // płyta przy ścianie, a przed nią haczyki; hooks – wysokość listwy z haczykami od dołu panelu
      const z = -d / 2, kind = p.kind ?? 'flat', face = kind === 'flat' ? 0.018 : 0.032
      if (kind === 'slats') { b.box('dark', w, h, 0.01, 0, 0, z + 0.005); const n = Math.max(2, Math.round(w / 0.045)), s = w / n; for (let i = 0; i < n; i++) b.box('body', s * 0.62, h, 0.022, -w / 2 + (i + 0.5) * s, 0, z + 0.021, 0.002) }
      else if (kind === 'soft') { const nx = Math.max(1, Math.round(w / 0.3)), ny = Math.max(1, Math.round(h / 0.3)); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) b.box('body', w / nx - 0.003, h / ny - 0.003, 0.032, -w / 2 + ((i + 0.5) * w) / nx, (j * h) / ny, z + 0.016, 0.012) }
      else b.box('body', w, h, 0.018, 0, 0, z + 0.009, 0.002)
      if (p.hooks) {
        const y = Math.min(p.hooks, h - 0.12), n = Math.max(2, Math.round(w / 0.17))
        b.box('handle', w - 0.1, 0.03, 0.008, 0, y, z + face + 0.004, 0.002)
        for (let i = 0; i < n; i++) { const x = -(w - 0.1) / 2 + ((i + 0.5) * (w - 0.1)) / n; b.tube('handle', [[x, y + 0.01, z + face + 0.006], [x, y - 0.03, d / 2 - 0.022], [x, y + 0.03, d / 2 - 0.008]], 0.006) }
      }
      if (p.lit) { b.box('bulb', w - 0.08, 0.008, 0.012, 0, h - 0.01, z + face + 0.012); b.lights.push({ p: [0, h - 0.08, d / 2 + 0.08], power: 0.7 }) }
    },
  },
  coatrack: {
    label: 'Wieszak stojący', slots: { body: ['Stelaż', '#2b2d2f', 'metal'] },
    build(b, w, d, h) {
      b.cyl('body', 0.016, h, 0, 0, 0); b.cyl('body', w / 2, 0.015, 0, 0, 0)
      for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3, R = w * 0.4, y = h - 0.05 - (i % 2) * 0.22; b.tube('body', [[0, y - 0.08, 0], [Math.cos(a) * R * 0.7, y - 0.06, Math.sin(a) * R * 0.7], [Math.cos(a) * R, y, Math.sin(a) * R]], 0.008) }
    },
  },
  clothesrail: {
    label: 'Stojak na ubrania', slots: { body: ['Stelaż', '#f1f1ee', 'metal'], front: ['Ubrania', '#5f7480', 'fabric'] },
    build(b, w, d, h) {
      for (const s of [-1, 1]) { b.rod('body', [s * w * 0.46, 0.02, 0], [s * w * 0.46, h, 0], 0.012); b.rod('body', [s * w * 0.46, 0.02, -d / 2], [s * w * 0.46, 0.02, d / 2], 0.012) }
      b.rod('body', [-w * 0.46, h - 0.012, 0], [w * 0.46, h - 0.012, 0], 0.012); b.box('body', w * 0.92, 0.015, d * 0.7, 0, 0.16, 0)
      for (let i = 0; i < 5; i++) b.box('front', 0.045, h * (0.4 + (i % 3) * 0.08), d * 0.8, -w * 0.3 + i * 0.075, h - 0.06 - h * (0.4 + (i % 3) * 0.08), 0, 0.02)
    },
  },

  /* ---------- sypialnia ---------- */
  bed: {
    label: 'Łóżko', slots: { body: ['Rama', WHITE, 'matte'], front: ['Narzuta', '#a9b7b3', 'fabric'] },
    build(b, w, d, h, p) {
      const soft = p.soft, r = soft ? 0.03 : 0.002, rail = p.rail ?? 0.28, low = p.legs ?? 0.1, hb = p.hb ?? 0.05
      const zf = d / 2, L = d - hb - 0.03
      b.box('body', w, h, hb, 0, 0, -zf + hb / 2, r)
      for (const s of [-1, 1]) b.box('body', 0.03, rail - low, L, s * (w / 2 - 0.015), low, hb / 2 - 0.015, r)
      b.box('body', w, rail - low + 0.02, 0.03, 0, low, zf - 0.015, r)
      legs(b, 'body', w, d, low + 0.02, 0.025, 0.05)
      b.box('dark', w - 0.06, 0.02, L, 0, rail - 0.1, hb / 2 - 0.015)
      const mw = w - 0.07, my = rail - 0.08
      b.box('linen', mw, 0.24, L - 0.02, 0, my, hb / 2 - 0.015, 0.05)
      b.box('front', mw + 0.03, 0.2, L * 0.66, 0, my + 0.09, zf - 0.04 - L * 0.33, 0.06)
      const n = w > 1.35 ? 2 : 1
      for (let i = 0; i < n; i++) b.box('linen', (mw / n) * 0.84, 0.13, 0.42, n > 1 ? (i ? 1 : -1) * mw * 0.25 : 0, my + 0.21, -zf + hb + 0.25, 0.06, [-0.16, 0, 0])
      if (p.drawers) for (const s of [-1, 1]) for (const k of [-1, 1]) b.box('body', 0.012, rail - low - 0.05, L * 0.45, s * (w / 2 + 0.001), low + 0.02, k * L * 0.24, 0.002)
    },
  },
  bunk: {
    label: 'Łóżko piętrowe', slots: { body: ['Rama', 'wood:#d8b27c', 'matte'], front: ['Pościel', '#7f9fb0', 'fabric'] },
    build(b, w, d, h) {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('body', 0.05, h, 0.05, sx * (w / 2 - 0.025), 0, sz * (d / 2 - 0.025))
      for (const y of [0.22, h - 0.62]) {
        for (const s of [-1, 1]) { b.box('body', 0.025, 0.12, d - 0.1, s * (w / 2 - 0.02), y, 0); b.box('body', w - 0.1, 0.12, 0.025, 0, y, s * (d / 2 - 0.02)); b.box('body', w - 0.1, 0.1, 0.022, 0, y + 0.3, s * (d / 2 - 0.02)) }
        b.box('linen', w - 0.1, 0.16, d - 0.1, 0, y + 0.06, 0, 0.04); b.box('front', w - 0.08, 0.1, d * 0.62, 0, y + 0.15, d * 0.16, 0.04); b.box('linen', w * 0.6, 0.1, 0.35, 0, y + 0.2, -d / 2 + 0.28, 0.05)
      }
      for (const s of [-1, 1]) b.box('body', 0.022, 0.1, d - 0.1 - (s > 0 ? 0.5 : 0), s * (w / 2 - 0.02), h - 0.2, s > 0 ? -0.25 : 0)
      for (let i = 1; i < 6; i++) b.box('body', 0.03, 0.03, 0.36, w / 2 + 0.01, (i * h) / 6.5, d / 2 - 0.28)
      for (const s of [-0.18, 0.18]) b.box('body', 0.03, h * 0.86, 0.03, w / 2 + 0.01, 0, d / 2 - 0.28 + s)
    },
  },
  crib: {
    label: 'Łóżeczko', slots: { body: ['Rama', WHITE, 'matte'], front: ['Kocyk', '#c9d8dd', 'fabric'] },
    build(b, w, d, h) {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('body', 0.04, h, 0.04, sx * (w / 2 - 0.02), 0, sz * (d / 2 - 0.02))
      for (const y of [0.22, h - 0.04]) { for (const s of [-1, 1]) { b.box('body', w - 0.08, 0.04, 0.025, 0, y, s * (d / 2 - 0.02)); b.box('body', 0.025, 0.04, d - 0.08, s * (w / 2 - 0.02), y, 0) } }
      const n = Math.round(w / 0.085)
      for (let i = 1; i < n; i++) for (const s of [-1, 1]) b.cyl('body', 0.008, h - 0.28, -w / 2 + (i * w) / n, 0.24, s * (d / 2 - 0.02))
      const m = Math.round(d / 0.085)
      for (let i = 1; i < m; i++) for (const s of [-1, 1]) b.cyl('body', 0.008, h - 0.28, s * (w / 2 - 0.02), 0.24, -d / 2 + (i * d) / m)
      b.box('linen', w - 0.08, 0.1, d - 0.08, 0, 0.26, 0, 0.03); b.box('front', w * 0.55, 0.04, d - 0.09, w * 0.17, 0.35, 0, 0.02)
    },
  },

  /* ---------- siedziska ---------- */
  sofa: {
    label: 'Sofa', slots: { fabric: ['Tapicerka', FAB, 'fabric'], legs: ['Nogi', '#2b2d2f', 'matte'] },
    build(b, w, d, h, p) {
      const lh = p.legs ?? 0.1, arm = p.arm ?? 0.18, sh = p.seat ?? 0.43, bk = p.back ?? 0.22, n = p.seats ?? Math.max(1, Math.round((w - 2 * arm) / 0.72)), r = p.r ?? 0.05
      const armH = p.armH ?? Math.min(h - 0.05, sh + 0.17), ch = p.chaise as number | undefined // głębokość szezlonga
      const D = ch ? p.main ?? 0.9 : d, z0 = -d / 2 + D / 2, iw = w - 2 * arm, sw = iw / n, side = p.side ?? 1
      b.box('fabric', w - 0.01, sh - 0.16 - lh, D - 0.01, 0, lh, z0, 0.02)
      b.box('fabric', w - 2 * arm + 0.02, h - lh - 0.06, bk * 0.7, 0, lh, -d / 2 + bk * 0.35, r)
      for (const s of [-1, 1]) if (arm > 0.02) b.box('fabric', arm, armH - lh, ch && s === side && !p.chArm ? D : ch && s === side ? d : D, s * (w / 2 - arm / 2), lh, ch && s === side && p.chArm ? 0 : z0, r)
      for (let i = 0; i < n; i++) {
        const x = -iw / 2 + (i + 0.5) * sw, long = ch && (side > 0 ? i === n - 1 : i === 0)
        const sd = (long ? d : D) - bk * 0.75
        b.box('fabric', sw - 0.008, 0.18, sd, x, sh - 0.17, -d / 2 + bk * 0.75 + sd / 2, r)
        if (long) b.box('fabric', sw - 0.01, sh - 0.16 - lh, d - 0.02, x, lh, 0, 0.02)
        b.box('fabric', sw - 0.012, h - sh + 0.03, bk * 0.62, x, sh - 0.02, -d / 2 + bk * 0.86, r * 1.2, [-0.13, 0, 0])
      }
      for (const sx of [-1, 1]) for (const z of [-d / 2 + 0.06, -d / 2 + D - 0.06]) b.cyl('legs', 0.014, lh + 0.02, sx * (w / 2 - 0.07), 0, z, 0.02)
      if (ch) for (const o of [-0.4, 0.4]) b.cyl('legs', 0.014, lh + 0.02, side * (iw / 2 - sw / 2) + o * sw, 0, d / 2 - 0.08, 0.02)
    },
  },
  wingchair: {
    label: 'Fotel uszak', slots: { fabric: ['Tapicerka', '#b8953c', 'fabric'], legs: ['Nogi', 'wood:#5b4030', 'matte'] },
    build(b, w, d, h) {
      const lh = 0.16
      b.box('fabric', w * 0.78, 0.14, d * 0.72, 0, lh, 0.06, 0.03); b.box('fabric', w * 0.62, 0.16, d * 0.68, 0, 0.29, 0.1, 0.06)
      b.box('fabric', w * 0.74, h - lh - 0.02, 0.16, 0, lh, -d / 2 + 0.15, 0.07, [-0.14, 0, 0])
      for (const s of [-1, 1]) { b.box('fabric', 0.13, 0.46, d * 0.68, s * (w / 2 - 0.08), lh, 0.06, 0.055); b.box('fabric', 0.09, h * 0.42, 0.26, s * (w / 2 - 0.1), h * 0.53, -d / 2 + 0.24, 0.045, [-0.14, -s * 0.2, 0]) }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.rod('legs', [sx * w * 0.38, 0, sz * d * 0.36], [sx * w * 0.33, lh + 0.02, sz * d * 0.3 + 0.03], 0.012, 0.02)
    },
  },
  cantilever: {
    label: 'Fotel gięty', slots: { legs: ['Stelaż', 'wood:#dab98a', 'matte'], fabric: ['Poduszka', '#cfc6b4', 'fabric'] },
    build(b, w, d, h) {
      for (const s of [-1, 1]) {
        const x = s * (w / 2 - 0.03), k = (y: number, z: number): [number, number, number] => [x, y, z]
        b.tube('legs', [k(0.02, -d * 0.4), k(0.015, d * 0.25), k(0.06, d * 0.46), k(0.3, d * 0.42), k(0.54, d * 0.26), k(0.6, 0), k(0.56, -d * 0.2)], 0.022)
        b.tube('legs', [k(h * 0.97, -d * 0.44), k(0.5, -d * 0.2), k(0.36, 0), k(0.41, d * 0.36)], 0.018)
      }
      for (const z of [-d * 0.3, d * 0.1]) b.rod('legs', [-w / 2 + 0.03, 0.02, z], [w / 2 - 0.03, 0.02, z], 0.016)
      b.box('fabric', w - 0.13, 0.1, d * 0.62, 0, 0.36, d * 0.13, 0.045, [-0.13, 0, 0]); b.box('fabric', w - 0.13, h * 0.66, 0.1, 0, 0.38, -d * 0.29, 0.045, [-0.36, 0, 0])
    },
  },
  pouf: { label: 'Puf / podnóżek', slots: { fabric: ['Tapicerka', FAB, 'fabric'] }, build(b, w, d, h, p) { p.round ? b.lathe('fabric', [[0, 0], [w * 0.44, 0], [w / 2, h * 0.2], [w / 2, h * 0.8], [w * 0.42, h * 0.98], [0, h]]) : b.box('fabric', w, h, d, 0, 0, 0, 0.05) } },
  chair: {
    label: 'Krzesło', slots: { seat: ['Siedzisko', OAK, 'matte'], legs: ['Nogi', OAK, 'matte'] },
    build(b, w, d, h, p) {
      const sh = p.sh ?? 0.45, r = p.soft ? 0.03 : 0.012, bt = p.soft ? 0.06 : 0.018
      b.box('seat', w * 0.92, bt, d * 0.8, 0, sh - bt, 0.02, r)
      if (h - sh > 0.1) {
        if (p.slatted) for (let i = 0; i < 3; i++) b.box('seat', w * 0.84, 0.05, 0.016, 0, sh + 0.12 + i * (h - sh - 0.19) * 0.45, -d * 0.4 - i * 0.016, 0.004, [-0.12, 0, 0])
        else b.box('seat', w * 0.86, (h - sh) * (p.soft ? 0.95 : 0.55), bt, 0, p.soft ? sh : h - (h - sh) * 0.56, -d * 0.42, r, [-0.13, 0, 0])
      }
      for (const sx of [-1, 1]) {
        b.rod('legs', [sx * w * 0.46, 0, d * 0.42], [sx * w * 0.38, sh - 0.015, d * 0.33], 0.011, 0.016)
        h - sh > 0.1 && !p.soft ? (b.rod('legs', [sx * w * 0.46, 0, -d * 0.44], [sx * w * 0.4, sh, -d * 0.33], 0.011, 0.016), b.rod('legs', [sx * w * 0.4, sh, -d * 0.33], [sx * w * 0.4, h - 0.02, -d * 0.46], 0.016, 0.011)) : b.rod('legs', [sx * w * 0.46, 0, -d * 0.44], [sx * w * 0.38, sh - 0.015, -d * 0.28], 0.011, 0.016)
      }
      if (sh > 0.55) for (const s of [-1, 1]) { b.rod('legs', [-w * 0.43, 0.22, s * d * 0.38], [w * 0.43, 0.22, s * d * 0.38], 0.009); b.rod('legs', [s * w * 0.43, 0.22, -d * 0.38], [s * w * 0.43, 0.22, d * 0.38], 0.009) }
    },
  },
  shell: {
    label: 'Krzesło kubełkowe', slots: { seat: ['Kubełek', '#e9e7e1', 'matte'], legs: ['Nogi', OAK, 'matte'] },
    build(b, w, d, h, p) {
      const g = new THREE.PlaneGeometry(1, 1, 16, 24), P = g.attributes.position
      for (let i = 0; i < P.count; i++) {
        const u = P.getX(i) * 2, v = P.getY(i) + 0.5, wd = (w / 2) * (0.88 + 0.12 * Math.sin(v * Math.PI)) * (v > 0.85 ? 1 - (v - 0.85) * 1.4 : 1)
        const seat = v < 0.45, s = seat ? v / 0.45 : (v - 0.45) / 0.55
        const y = seat ? 0.45 - 0.03 * Math.sin(s * Math.PI) - (s < 0.12 ? (0.12 - s) * 0.12 : 0) : 0.45 + (h - 0.45) * s ** 1.05
        const z = seat ? d * 0.42 - s * d * 0.72 : -d * 0.3 - Math.sin((s * Math.PI) / 2) * d * 0.16
        const curl = Math.abs(u) ** 3
        P.setXYZ(i, u * wd, y + curl * (seat ? 0.07 : 0.02), z + curl * (seat ? 0 : 0.09))
      }
      g.computeVertexNormals()
      const back = flip(g, 0.008)
      b.add('seat', g); b.add('seat', back)
      if (p.office) { b.cyl('legs', 0.025, 0.34, 0, 0.08, 0); for (let i = 0; i < 5; i++) { const a = (i * Math.PI * 2) / 5; b.rod('legs', [0, 0.1, 0], [Math.cos(a) * 0.28, 0.07, Math.sin(a) * 0.28], 0.014); b.ball('dark', 0.028, Math.cos(a) * 0.28, 0.03, Math.sin(a) * 0.28) } }
      else for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.rod('legs', [sx * w * 0.44, 0, sz * d * 0.42], [sx * w * 0.2, 0.42, sz * d * 0.2], 0.01, 0.016)
    },
  },
  officechair: {
    label: 'Fotel biurowy', slots: { fabric: ['Tapicerka', '#3b4046', 'fabric'], legs: ['Podstawa', '#1e2022', 'matte'] },
    build(b, w, d, h) {
      for (let i = 0; i < 5; i++) { const a = (i * Math.PI * 2) / 5 + 0.3, R = w * 0.46; b.rod('legs', [0, 0.11, 0], [Math.cos(a) * R, 0.075, Math.sin(a) * R], 0.02, 0.014); b.ball('dark', 0.03, Math.cos(a) * R, 0.03, Math.sin(a) * R) }
      b.cyl('steel', 0.022, 0.32, 0, 0.1, 0); b.box('legs', 0.22, 0.03, 0.25, 0, 0.41, 0)
      b.box('fabric', w * 0.74, 0.09, d * 0.7, 0, 0.44, 0.03, 0.04); b.box('fabric', w * 0.68, h - 0.62, 0.07, 0, 0.6, -d * 0.33, 0.035, [-0.12, 0, 0]); b.box('legs', 0.06, 0.32, 0.025, 0, 0.43, -d * 0.36, 0.01)
      for (const s of [-1, 1]) { b.box('legs', 0.05, 0.025, d * 0.36, s * w * 0.43, 0.66, 0, 0.01); b.box('legs', 0.03, 0.22, 0.04, s * w * 0.42, 0.45, -0.02) }
    },
  },

  /* ---------- stoły ---------- */
  table: {
    label: 'Stół / stolik', slots: { top: ['Blat', OAK, 'matte'], legs: ['Nogi', OAK, 'matte'] },
    build(b, w, d, h, p) {
      const t = p.t ?? 0.025, s = p.legStyle ?? 'taper'
      if (p.round) b.cyl('top', w / 2, t, 0, h - t, 0, w / 2)
      else b.box('top', w, t, d, 0, h - t, 0, p.r ?? 0.004)
      if (s === 'pedestal') { b.cyl('legs', 0.035, h - t, 0, 0, 0); b.cyl('legs', w * 0.28, 0.02, 0, 0, 0, w * 0.26) }
      else if (s === 'block') { b.box('legs', 0.05, h - t, 0.05, 0, 0, 0); legs(b, 'legs', w, d, h - t, t / 2, t / 2, 1, true) }
      else if (s === 'square') legs(b, 'legs', w, d, h - t, p.lr ?? 0.025, (p.lr ?? 0.025) + 0.002, 1, true)
      else if (s === 'frame') for (const x of [-1, 1]) { for (const z of [-1, 1]) b.box('legs', 0.04, h - t, 0.04, x * (w / 2 - 0.05), 0, z * (d / 2 - 0.05)); b.box('legs', 0.04, 0.04, d - 0.1, x * (w / 2 - 0.05), 0, 0); b.box('legs', 0.04, 0.03, d - 0.1, x * (w / 2 - 0.05), h - t - 0.03, 0) }
      else if (s === 'cross') for (const x of [-1, 1]) for (const z of [-1, 1]) b.rod('legs', [x * w * 0.34, 0, z * d * 0.34], [-x * w * 0.12, h - t, -z * d * 0.12], 0.014)
      else for (const x of [-1, 1]) for (const z of [-1, 1]) { const k = p.round ? 0.3 : 0.5; b.rod('legs', [x * (w * k - 0.04), 0, z * (d * k - 0.04)], [x * (w * k - (p.round ? 0.08 : 0.06)), h - t, z * (d * k - (p.round ? 0.08 : 0.06))], 0.014, 0.024) }
      if (p.shelf) b.box('top', w - 0.08, 0.016, d - 0.08, 0, h * 0.32, 0)
      if (p.apron) { for (const z of [-1, 1]) b.box('legs', w - 0.12, 0.08, 0.02, 0, h - t - 0.08, z * (d / 2 - 0.05)); for (const x of [-1, 1]) b.box('legs', 0.02, 0.08, d - 0.12, x * (w / 2 - 0.05), h - t - 0.08, 0) }
    },
  },
  desk: {
    label: 'Biurko', slots: { top: ['Blat', WHITE, 'matte'], body: ['Szafka', WHITE, 'matte'], front: ['Fronty', WHITE, 'matte'], legs: ['Nogi', '#f1f1ee', 'metal'], handle: HANDLE },
    build(b, w, d, h, p) {
      const t = p.t ?? 0.034
      b.box('top', w, t, d, 0, h - t, 0, 0.003)
      const cab = p.cab ? 0.4 : 0, at = !cab ? [] : p.cab === 2 ? [-1, 1] : [p.cabSide === 'l' ? -1 : 1] // strony z szafką
      for (const s of at) { b.box('body', cab, 0.08, d - 0.1, s * (w / 2 - cab / 2 - 0.02), 0, 0); carcass(b, cab, d - 0.04, 0.08, h - t - 0.08, { layout: 'd,d,d,d*1.4', handle: p.handle }, s * (w / 2 - cab / 2 - 0.02)) }
      for (const sx of [-1, 1].filter((s) => !at.includes(s))) for (const sz of [-1, 1]) p.panel ? b.box('top', 0.02, h - t, d - 0.04, sx * (w / 2 - 0.02), 0, 0) : b.cyl('legs', 0.018, h - t, sx * (w / 2 - 0.07), 0, sz * (d / 2 - 0.07), 0.022)
    },
  },

  /* ---------- kuchnia ---------- */
  kitchen: {
    label: 'Szafka kuchenna', slots: { front: ['Fronty', WHITE, 'matte'], body: ['Korpus', WHITE, 'matte'], top: ['Blat', OAK, 'matte'], handle: HANDLE },
    build(b, w, d, h, p) {
      const pl = 0.08, tt = p.noTop ? 0 : 0.038, ch = h - pl - tt, cd = p.cd ?? Math.min(d, d - (p.noTop ? 0 : 0.015)), z0 = -(d - cd) / 2
      if (p.corner) {
        const a = p.corner - 0.07
        b.box('plinth', w, pl, a, 0, 0, -d / 2 + a / 2); b.box('plinth', a, pl, d - a, -w / 2 + a / 2, 0, a / 2)
      } else b.box('plinth', w, pl, cd - 0.07, 0, 0, z0 - 0.02)
      if (p.filler) { b.box('front', w, ch, 0.018, 0, pl, z0 + cd / 2 - 0.009); return }
      if (p.dish) { b.box('body', w, ch, cd - 0.02, 0, pl, z0 - 0.01); frontPanel(b, 'd', 0, pl, w, ch, z0 + cd / 2 - 0.018, p) }
      else if (p.corner) {
        // szafka narożna w kształcie L: skrzydło boczne wychodzi w stronę +z
        const a = p.corner, wing = w - a
        b.box('body', w, ch, a - 0.02, 0, pl, -d / 2 + a / 2 - 0.01); b.box('body', a - 0.02, ch, d - a, -w / 2 + a / 2 - 0.01, pl, a / 2)
        frontPanel(b, 'r', w / 2 - wing / 2 + 0.01, pl, wing - 0.02, ch, -d / 2 + a - 0.02, p)
        b.box('front', 0.018, ch - 0.004, d - a - 0.022, -w / 2 + a - 0.011, pl + 0.002, a / 2 + 0.01, 0.002)
        if (p.run) return // wspólny blat jest osobnym elementem
        b.box('top', w, tt, a + 0.015, 0, h - tt, -d / 2 + a / 2 + 0.0075, 0.002); b.box('top', a + 0.015, tt, d - a - 0.015, -w / 2 + a / 2 + 0.0075, h - tt, a / 2 + 0.0075, 0.002)
        return
      } else carcass(b, w, cd, pl, ch, { ...p, openTop: !!p.sink }, 0, z0)
      if (!tt || p.run) return
      if (p.sink) {
        const n = p.sink, sw = Math.min(w - 0.08, n > 1 ? 0.74 : 0.5), one = (sw - (n - 1) * 0.02) / n, sd = 0.4
        const hs = Array.from({ length: n }, (_, i) => [-sw / 2 + one / 2 + i * (one + 0.02), 0.03, one, sd] as [number, number, number, number])
        b.ring('top', w, d, 0, 0, tt, 0, h - tt, 0, 0.002, 0.045, 0, 0, hs)
        for (const [x, z, a, c] of hs) { basin(b, p.white ? 'white' : 'steel', x, z, a, c, h + 0.0005, 0.18, 0.008) }
        b.ring(p.white ? 'white' : 'steel', sw + 0.04, sd + 0.04, 0, 0, 0.003, 0, h, 0.03, 0.05, 0.045, 0, 0, hs.map(([x, , a, c]) => [x, 0, a - 0.012, c - 0.012]))
        return
      }
      b.box('top', w, tt, d, 0, h - tt, 0, 0.002)
      if (p.hob) {
        const hw = Math.min(w - 0.02, 0.59), gas = p.hob === 'gas'
        b.box('black', hw, 0.006, 0.51, 0, h, 0.01, 0.002)
        for (const [x, z, r] of [[-0.14, -0.12, 0.075], [0.14, -0.12, 0.09], [-0.14, 0.13, 0.09], [0.14, 0.13, 0.075]]) {
          if (gas) { b.cyl('dark', r * 0.5, 0.018, x, h + 0.006, z + 0.01); for (const a of [0, 1]) b.box('dark', a ? 0.01 : r * 2.4, 0.012, a ? r * 2.4 : 0.01, x, h + 0.03, z + 0.01) }
          else { b.ring('steel', 2 * r, 2 * r, 2 * r - 0.004, 2 * r - 0.004, 0.0006, x, h + 0.006, z + 0.01, r, r) }
        }
      }
    },
  },
  splash: { label: 'Panel ścienny', slots: { top: ['Panel', '#f1f0ec', 'matte'] }, build(b, w, d, h, p) {
    // wzór biegnie zawsze poziomo i jest ciągły między sąsiednimi odcinkami; u – położenie środka wzdłuż ściany
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(), P = g.attributes.position, uv = g.attributes.uv as THREE.BufferAttribute
    for (let i = 0; i < P.count; i++) uv.setXY(i, (P.getX(i) + (p.u ?? 0)) / 1.6, (P.getY(i) + h / 2) / 0.8)
    b.add('top', g, new THREE.Matrix4().makeTranslation(0, h / 2, 0))
  } },
  worktop: { label: 'Blat', slots: { top: ['Blat', OAK, 'matte'] }, build(b, w, d, h, p) {
    // cuts: wycięcia pod zlew i płytę, x liczone od środka blatu
    const cuts = (p.cuts ?? []) as { x: number; k: string; w: number }[], sinks = cuts.filter((c) => c.k === 'sink')
    if (sinks.length) {
      const hs = sinks.map((c) => [c.x, 0.03, Math.min(c.w - 0.08, 0.5), 0.4] as [number, number, number, number])
      b.ring('top', w, d, 0, 0, h, 0, 0, 0, 0.002, 0.045, 0, 0, hs)
      for (const [x, z, a, c] of hs) { basin(b, 'steel', x, z, a, c, h + 0.0005, 0.18, 0.008); b.ring('steel', a + 0.04, c + 0.04, a - 0.012, c - 0.012, 0.003, x, h, z, 0.05, 0.045) }
    } else b.box('top', w, h, d, 0, 0, 0, 0.002)
    for (const c of cuts) if (c.k === 'hob') {
      b.box('black', Math.min(c.w - 0.02, 0.79), 0.006, 0.51, c.x, h, 0.01, 0.002)
      for (const [x, z, r] of [[-0.14, -0.12, 0.075], [0.14, -0.12, 0.09], [-0.14, 0.13, 0.09], [0.14, 0.13, 0.075]]) b.ring('steel', 2 * r, 2 * r, 2 * r - 0.004, 2 * r - 0.004, 0.0006, c.x + x, h + 0.006, z + 0.01, r, r)
    }
  } },
  island: {
    label: 'Wyspa kuchenna', slots: { front: ['Fronty', '#4a5a57', 'matte'], body: ['Korpus', '#4a5a57', 'matte'], top: ['Blat', '#ecebe7', 'gloss'], handle: HANDLE },
    build(b, w, d, h, p) {
      const ov = p.overhang ?? 0.28, cd = d - ov, z0 = ov ? d / 2 - cd / 2 - 0.02 : 0, n = Math.max(1, Math.round(w / 0.6))
      b.box('plinth', w - 0.12, 0.08, cd - 0.1, 0, 0, z0)
      carcass(b, w - 0.06, cd - 0.02, 0.08, h - 0.12, { ...p, layout: Array(n).fill('d,d*2,d*2').join('|') }, 0, z0)
      b.box('front', w - 0.06, h - 0.12, 0.018, 0, 0.08, z0 - cd / 2 + 0.001)
      b.box('top', w, 0.04, d, 0, h - 0.04, 0, 0.003)
    },
  },
  fridge: {
    label: 'Lodówka', slots: { front: ['Obudowa', '#d5d8da', 'metal'] },
    build(b, w, d, h, p) {
      b.box('dark', w - 0.02, 0.04, d - 0.08, 0, 0, -0.02); b.box('front', w, h - 0.04, d - 0.07, 0, 0.04, -0.035, 0.006)
      const door = (x: number, y: number, dw: number, dh: number, side: number) => { b.box('front', dw - 0.006, dh - 0.006, 0.062, x, y + 0.003, d / 2 - 0.034, 0.01); b.rod('steel', [x + side * (dw / 2 - 0.045), y + dh * 0.25, d / 2 + 0.02], [x + side * (dw / 2 - 0.045), y + dh * 0.75, d / 2 + 0.02], 0.008) }
      if (p.double) { door(-w / 4, 0.04, w / 2, h - 0.04, 1); door(w / 4, 0.04, w / 2, h - 0.04, -1) } else { const f = h > 1.2 ? 0.36 : 0, side = p.hinge === 'l' ? 1 : -1; if (f) door(0, 0.04, w, (h - 0.04) * f, side); door(0, 0.04 + (h - 0.04) * f, w, (h - 0.04) * (1 - f), side) }
    },
  },
  cooker: {
    label: 'Kuchnia wolnostojąca', slots: { front: ['Obudowa', '#e9eaea', 'gloss'] },
    build(b, w, d, h) {
      b.box('front', w, h - 0.03, d - 0.03, 0, 0.02, -0.015, 0.004); b.box('dark', w - 0.04, 0.03, d - 0.08, 0, 0, 0); b.box('black', w, 0.012, d, 0, h - 0.012, 0, 0.003)
      b.box('black', w - 0.04, h * 0.5, 0.02, 0, h * 0.24, d / 2 - 0.025, 0.004); b.rod('steel', [-w * 0.4, h * 0.77, d / 2 + 0.02], [w * 0.4, h * 0.77, d / 2 + 0.02], 0.009)
      for (let i = 0; i < 5; i++) b.cyl('dark', 0.018, 0.025, -w * 0.36 + i * w * 0.18, h * 0.86, d / 2 - 0.02, 0.018, [Math.PI / 2, 0, 0])
      for (const [x, z, r] of [[-0.13, -0.12, 0.075], [0.13, -0.12, 0.09], [-0.13, 0.13, 0.09], [0.13, 0.13, 0.075]]) b.ring('steel', 2 * r, 2 * r, 2 * r - 0.004, 2 * r - 0.004, 0.0006, x, h, z, r, r)
    },
  },
  hood: {
    label: 'Okap', slots: { front: ['Obudowa', '#cfd2d4', 'metal'] },
    build(b, w, d, h, p) {
      if (p.flat) { b.box('front', w, h, d, 0, 0, 0, 0.004); b.box('dark', w * 0.8, 0.002, d * 0.6, 0, -0.001, 0) }
      else { b.box('front', w, 0.05, d, 0, 0, 0, 0.003); const g = new THREE.CylinderGeometry(0.16, w * 0.68, 0.2, 4, 1); g.rotateY(Math.PI / 4); g.scale(1, 1, (d / w) * 0.98); b.add('front', g, new THREE.Matrix4().makeTranslation(0, 0.15, 0)); b.box('front', 0.22, h - 0.24, 0.2, 0, 0.24, -d * 0.06) }
      b.box('bulb', 0.05, 0.002, 0.05, w * 0.25, -0.002, d * 0.3); b.box('bulb', 0.05, 0.002, 0.05, -w * 0.25, -0.002, d * 0.3)
      b.lights.push({ p: [0, -0.08, 0.05], power: 1.2 })
    },
  },
  microwave: { label: 'Mikrofalówka', slots: { front: ['Obudowa', '#2a2c2f', 'gloss'] }, build(b, w, d, h) { b.box('front', w, h, d, 0, 0, 0, 0.008); b.box('black', w * 0.68, h * 0.78, 0.004, -w * 0.13, h * 0.11, d / 2); b.rod('steel', [w * 0.25, h * 0.2, d / 2 + 0.02], [w * 0.25, h * 0.8, d / 2 + 0.02], 0.006); b.cyl('steel', 0.02, 0.015, w * 0.38, h * 0.25, d / 2 + 0.005, 0.02, [Math.PI / 2, 0, 0]) } },
  kettle: { label: 'Czajnik', slots: { front: ['Kolor', '#d9dcde', 'metal'] }, build(b, w, _d, h) { b.lathe('front', [[0, 0], [w * 0.36, 0], [w * 0.36, h * 0.1], [w * 0.34, h * 0.6], [w * 0.22, h * 0.86], [0, h * 0.9]]); b.ball('dark', w * 0.06, 0, h * 0.93, 0); b.tube('dark', [[-w * 0.2, h * 0.86, 0], [-w * 0.48, h * 0.8, 0], [-w * 0.46, h * 0.3, 0], [-w * 0.33, h * 0.18, 0]], 0.012); b.rod('front', [w * 0.24, h * 0.55, 0], [w * 0.48, h * 0.78, 0], 0.022, 0.012) } },
  coffee: { label: 'Ekspres do kawy', slots: { front: ['Obudowa', '#26282b', 'gloss'] }, build(b, w, d, h) { b.box('front', w, h, d * 0.55, 0, 0, -d * 0.22, 0.01); b.box('front', w, h * 0.35, d * 0.95, 0, h * 0.65, 0, 0.01); b.box('steel', w * 0.9, 0.03, d * 0.42, 0, 0, d * 0.26, 0.004); b.box('steel', 0.06, 0.07, 0.05, 0, h * 0.45, d * 0.2, 0.004); b.box('black', w * 0.6, h * 0.16, 0.004, 0, h * 0.76, d * 0.476) } },
  faucet: {
    label: 'Bateria', slots: { metal: ['Wykończenie', '#d9dcde', 'metal'] },
    build(b, w, d, h, p) {
      if (p.kind === 'cascade') { // kaskadowa: szeroka, płaska wylewka
        const z = -d / 2 + 0.03
        b.box('metal', w, h, 0.045, 0, 0, z, 0.004); b.box('metal', w, 0.012, d - 0.05, 0, h - 0.05, z + (d - 0.05) / 2, 0.003); b.box('metal', 0.02, 0.008, 0.08, 0, h, z + 0.02, 0.002)
      } else if (p.kind === 'square') { // kanciasta
        const z = -d / 2 + 0.03
        b.box('metal', 0.042, h * 0.86, 0.042, 0, 0, z, 0.003); b.box('metal', 0.034, 0.018, d - 0.05, 0, h * 0.72, z + (d - 0.05) / 2, 0.003); b.box('metal', 0.04, 0.01, 0.1, 0, h * 0.9, z + 0.02, 0.002)
      } else if (p.kind === 'retro') { // dwa kurki, wylewka łabędzia
        const z = -d / 2 + 0.03
        for (const s of [-1, 1]) { const x = s * (w / 2 - 0.03); b.lathe('metal', [[0, 0], [0.026, 0], [0.026, 0.008], [0.013, 0.02], [0.013, 0.045], [0.019, 0.055], [0, 0.06]], x, 0, z); for (const a of [0, 1]) b.rod('metal', a ? [x - 0.03, 0.065, z] : [x, 0.065, z - 0.03], a ? [x + 0.03, 0.065, z] : [x, 0.065, z + 0.03], 0.006); b.ball('white', 0.008, x, 0.072, z) }
        b.lathe('metal', [[0, 0], [0.027, 0], [0.027, 0.01], [0.014, 0.03], [0, 0.03]], 0, 0, z); b.tube('metal', [[0, 0.02, z], [0, h * 0.7, z], [0, h, z + d * 0.3], [0, h * 0.86, z + d * 0.62], [0, h * 0.62, z + d * 0.7]], 0.011)
      } else if (p.kind === 'three') { // trzyotworowa, minimalistyczna
        const z = -d / 2 + 0.03
        for (const s of [-1, 1]) { const x = s * (w / 2 - 0.028); b.cyl('metal', 0.024, 0.045, x, 0, z); b.rod('metal', [x, 0.035, z], [x + s * 0.05, 0.035, z], 0.005) }
        tap(b, 'metal', 0, 0, z, 'arc3', h, d - 0.06)
      } else if (p.kind === 'built') { // podtynkowa umywalkowa: rozeta i wylewka ze ściany
        const z = -d / 2, y = h * 0.5
        if (p.sq) b.box('metal', w, h * 0.9, 0.01, 0, h * 0.05, z + 0.005, 0.003); else for (const x of [0, w * 0.32]) b.cyl('metal', 0.034, 0.01, x, y - 0.005, z + 0.005, 0.034, [Math.PI / 2, 0, 0])
        p.sq ? b.box('metal', 0.034, 0.02, d - 0.01, -w * 0.12, y - 0.01, 0, 0.003) : b.tube('metal', [[0, y, z], [0, y, d / 2 - 0.05], [0, y - 0.012, d / 2 - 0.015], [0, y - 0.035, d / 2 - 0.012]], 0.012, 0.3)
        b.rod('metal', [w * 0.32, y, z], [w * 0.32, y, z + 0.05], 0.016); b.rod('metal', [w * 0.32, y, z + 0.045], [w * 0.32, y + 0.07, z + 0.05], 0.005)
      } else if (p.kind === 'rim') { // na brzeg wanny: wylewka, pokrętła, słuchawka
        const z = -d / 2 + 0.04, xs = [-1, -0.4, 0.3, 1].map((k) => k * (w / 2 - 0.03))
        for (const x of [xs[0], xs[2]]) { b.cyl('metal', 0.024, 0.05, x, 0, z); b.rod('metal', [x, 0.05, z], [x, 0.055, z + 0.05], 0.006) }
        b.tube('metal', [[xs[1], 0, z], [xs[1], h * 0.6, z], [xs[1], h * 0.75, z + 0.04], [xs[1], h * 0.6, z + d * 0.75]], 0.013)
        b.cyl('metal', 0.022, 0.02, xs[3], 0, z); b.rod('metal', [xs[3], 0.01, z], [xs[3], h, z + 0.01], 0.012)
      } else if (p.kind === 'thermo') { // termostat natynkowy
        const z = -d / 2, y = h / 2
        for (const s of [-0.075, 0.075]) b.cyl('metal', 0.032, 0.03, s, y - 0.015, z + 0.015, 0.032, [Math.PI / 2, 0, 0])
        b.rod('metal', [-w / 2 + 0.05, y, z + 0.055], [w / 2 - 0.05, y, z + 0.055], 0.021)
        for (const s of [-1, 1]) { b.rod('metal', [s * (w / 2 - 0.05), y, z + 0.055], [s * w / 2, y, z + 0.055], 0.025); b.rod('dark', [s * (w / 2 - 0.052), y, z + 0.055], [s * (w / 2 - 0.05), y, z + 0.055], 0.0255) }
        b.cyl('metal', 0.012, 0.03, 0, y - 0.05, z + 0.055)
      } else if (p.kind === 'hygienic') { // bidetka
        const z = -d / 2, y = h * 0.8
        b.box('metal', 0.06, 0.06, 0.012, 0, y - 0.03, z + 0.006, 0.003); b.rod('metal', [0, y - 0.1, z + 0.04], [0, y + 0.03, z + 0.035], 0.011); b.cyl('metal', 0.019, 0.02, 0, y + 0.025, z + 0.035)
        b.tube('metal', [[0, y - 0.1, z + 0.04], [0.02, h * 0.15, z + 0.05], [0.06, 0.01, z + 0.05], [0.07, h * 0.3, z + 0.03], [0.05, y, z + 0.02]], 0.006)
      } else if (p.kind === 'wall') { // bateria ścienna wannowa / prysznicowa
        const z = -d / 2
        for (const s of [-0.075, 0.075]) b.cyl('metal', 0.032, 0.05, s, h * 0.55 - 0.025, z + 0.025, 0.024, [Math.PI / 2, 0, 0])
        b.rod('metal', [-0.12, h * 0.55, z + 0.07], [0.12, h * 0.55, z + 0.07], 0.022)
        if (p.spout) b.tube('metal', [[0, h * 0.5, z + 0.07], [0, h * 0.42, z + d * 0.6], [0, h * 0.2, z + d * 0.95]], 0.014)
        b.rod('metal', [0, h * 0.6, z + 0.07], [0, h * 0.95, z + 0.1], 0.007)
      } else if (p.kind === 'floor') { b.cyl('metal', 0.06, 0.012, 0, 0, -d / 2 + 0.06); b.tube('metal', [[0, 0, -d / 2 + 0.06], [0, h - 0.12, -d / 2 + 0.06], [0, h - 0.02, -d / 2 + 0.12], [0, h - 0.04, d / 2 - 0.02]], 0.016); b.rod('metal', [0.02, h * 0.75, -d / 2 + 0.06], [0.1, h * 0.77, -d / 2 + 0.06], 0.007) }
      else tap(b, 'metal', 0, 0, -d / 2 + 0.03, p.kind ?? 'arc', h, d - 0.05)
    },
  },

  /* ---------- łazienka ---------- */
  wc: {
    label: 'Toaleta', slots: { ceramic: ['Ceramika', '#f8f8f6', 'gloss'], handle: ['Przycisk', '#d5d8da', 'metal'] },
    build(b, w, d, h, p) {
      if (p.square) { // forma kanciasta, podwieszana albo przyścienna stojąca
        const y0 = p.hung ? h - 0.33 : 0, H = h - 0.03
        b.box('ceramic', w, H - y0, d, 0, y0, 0, 0.035); b.box('ceramic', w, 0.028, d * 0.9, 0, H, d * 0.05, 0.012); b.box('ceramic', w, 0.05, d * 0.1, 0, H - 0.02, -d * 0.45, 0.008)
        if (p.smart) { b.box('ceramic', w, 0.06, d * 0.26, 0, H, -d * 0.37, 0.015); b.box('dark', 0.06, 0.002, 0.03, w * 0.28, H + 0.06, -d * 0.37) }
        return
      }
      const hung = p.hung, L = hung ? d : d - 0.16, zc = d / 2 - L / 2, sh = hung ? h : 0.41, sy = L / w
      const prof: [number, number][] = hung ? [[0, sh - 0.3], [w * 0.2, sh - 0.29], [w * 0.36, sh - 0.17], [w * 0.47, sh - 0.06], [w * 0.48, sh - 0.03]] : [[0, 0], [w * 0.31, 0], [w * 0.3, 0.1], [w * 0.38, 0.26], [w * 0.48, 0.36], [w * 0.48, sh - 0.03]]
      b.lathe('ceramic', [...prof, [w * 0.36, sh - 0.03], [w * 0.28, sh - 0.14], [0, sh - 0.2]], 0, 0, zc, [1, 1, sy])
      b.lathe('ceramic', [[0, sh], [w * 0.47, sh], [w * 0.49, sh - 0.01], [w * 0.49, sh - 0.028], [0, sh - 0.028]], 0, 0.002, zc, [1, 1, sy])
      b.box('ceramic', w * 0.8, hung ? 0.28 : sh - 0.03, 0.12, 0, hung ? sh - 0.31 : 0, -d / 2 + (hung ? 0.06 : 0.2), 0.03)
      if (hung) return
      b.box('ceramic', w, h - sh + 0.03, 0.17, 0, sh - 0.03, -d / 2 + 0.087, 0.025); b.cyl('handle', 0.025, 0.008, 0, h, -d / 2 + 0.087)
    },
  },
  flush: { label: 'Stelaż z przyciskiem', slots: { body: ['Zabudowa', '#eceeed', 'matte'], handle: ['Przycisk', '#d5d8da', 'metal'] }, build(b, w, d, h) { b.box('body', w, h, d, 0, 0, 0); b.box('handle', 0.24, 0.16, 0.01, 0, h - 0.24, d / 2 + 0.004, 0.004); b.box('dark', 0.002, 0.14, 0.001, 0.02, h - 0.23, d / 2 + 0.0095) } },
  bidet: { label: 'Bidet', slots: { ceramic: ['Ceramika', '#f8f8f6', 'gloss'], metal: ['Bateria', '#d9dcde', 'metal'] }, build(b, w, d, h) { b.lathe('ceramic', [[0, h - 0.3], [w * 0.2, h - 0.29], [w * 0.38, h - 0.16], [w * 0.49, h - 0.02], [w * 0.48, h], [w * 0.38, h], [w * 0.3, h - 0.1], [0, h - 0.14]], 0, 0, 0.02, [1, 1, d / w - 0.05]); b.box('ceramic', w * 0.8, 0.28, 0.12, 0, h - 0.29, -d / 2 + 0.06, 0.03); tap(b, 'metal', 0, h, -d / 2 + 0.07, 'low', 0.13, 0.1) } },
  washbasin: {
    label: 'Umywalka', slots: { ceramic: ['Ceramika', '#f8f8f6', 'gloss'] },
    build(b, w, d, h, p) {
      if (p.bowl) { const s = d / w; b.lathe('ceramic', [[0, 0], [w * 0.28, 0], [w * 0.42, h * 0.45], [w * 0.5, h], [w * 0.475, h], [w * 0.39, h * 0.45], [w * 0.24, 0.02], [0, 0.015]], 0, 0, 0, [1, 1, s]); b.cyl('steel', 0.025, 0.004, 0, 0.016, 0); return }
      if (p.slab) { // prostokątna nablatowa lub wisząca
        b.ring('ceramic', w, d, w - 0.03, d - 0.03, h, 0, 0, 0, 0.02, 0.018); b.box('ceramic', w - 0.02, 0.02, d - 0.02, 0, 0.0, 0, 0.005); b.cyl('steel', 0.025, 0.004, 0, 0.02, 0)
        return
      }
      if (p.column) { // kolumna stojąca na podłodze
        b.lathe('ceramic', [[0, 0], [w * 0.36, 0], [w * 0.4, h * 0.5], [w * 0.5, h - 0.01], [w * 0.49, h], [w * 0.44, h - 0.01], [w * 0.34, h - 0.12], [0, h - 0.14]], 0, 0, 0, [1, 1, d / w]); b.cyl('steel', 0.025, 0.004, 0, h - 0.138, 0)
        return
      }
      const bh = p.pedestal ? 0.17 : h
      b.ring('ceramic', w, d, w * 0.8, d * 0.62, bh * 0.75, 0, h - bh * 0.75, 0, 0.05, 0.08, 0, d * 0.1); b.box('ceramic', w * 0.86, 0.02, d * 0.86, 0, h - bh * 0.75, 0, 0.01); b.cyl('steel', 0.025, 0.004, 0, h - bh * 0.75 + 0.02, d * 0.1)
      if (p.pedestal) b.lathe('ceramic', [[0, 0], [0.11, 0], [0.075, 0.12], [0.08, 0.5], [0.13, h - bh * 0.7]], 0, 0, -d * 0.12)
    },
  },
  vanity: {
    label: 'Szafka z umywalką', slots: { front: ['Fronty', WHITE, 'matte'], body: ['Korpus', WHITE, 'matte'], ceramic: ['Umywalka', '#f8f8f6', 'gloss'], handle: HANDLE },
    build(b, w, d, h, p) {
      const bh = 0.06, lh = p.legs ?? 0, n = p.basins ?? (w > 1.1 ? 2 : 1)
      carcass(b, w - 0.01, d - 0.01, lh, h - bh - lh, { openTop: true, ...p, layout: p.layout ?? 'd,d' })
      if (lh) legs(b, 'body', w, d, lh, 0.018, 0.04)
      const one = w / n, iw = Math.min(one - 0.08, 0.62), hs = Array.from({ length: n }, (_, i) => [-w / 2 + one * (i + 0.5), 0.04, iw, d - 0.17] as [number, number, number, number])
      b.ring('ceramic', w, d, 0, 0, bh, 0, h - bh, 0, 0.012, 0.05, 0, 0, hs)
      for (const [x, z, a, c] of hs) basin(b, 'ceramic', x, z, a + 0.004, c + 0.004, h - 0.012, 0.12, 0.01)
    },
  },
  bathtub: {
    label: 'Wanna', slots: { ceramic: ['Wanna', '#f8f8f6', 'gloss'], front: ['Obudowa', '#f4f4f1', 'gloss'] },
    build(b, w, d, h, p) {
      if (p.free) {
        const s = d / w, R = w / 2
        b.lathe('front', [[0, 0], [R * 0.72, 0], [R * 0.76, 0.03], [R * 0.84, h * 0.5], [R, h]], 0, 0, 0, [1, 1, s])
        b.lathe('ceramic', [[R, h], [R * 0.985, h + 0.008], [R * 0.95, h], [R * 0.79, h * 0.5], [R * 0.66, 0.1], [0, 0.09]], 0, 0, 0, [1, 1, s]); b.cyl('steel', 0.03, 0.004, 0, 0.092, 0)
        return
      }
      if (p.corner) { // asymetryczna: pełna szerokość z tyłu, ścięcie łukiem z przodu
        const s = new THREE.Shape(), m = 0.07, k = p.side ?? 1, X = (v: number) => v * k, out = (q: THREE.Path, e: number) => { const l = w / 2 - e, t0 = d / 2 - e; q.moveTo(X(-l), t0); q.lineTo(X(l), t0); q.lineTo(X(l), -d * 0.02 + e * 0.4); q.bezierCurveTo(X(l), -d * 0.3, X(l * 0.3), -t0, X(-l * 0.35), -t0); q.lineTo(X(-l), -t0); q.closePath() }
        out(s, 0)
        const rim = s.clone(), hole = new THREE.Path(); out(hole, m); rim.holes.push(hole)
        const up = (slot: string, sh: THREE.Shape, y: number, H: number) => b.add(slot, new THREE.ExtrudeGeometry(sh, { depth: H, bevelEnabled: false, curveSegments: 24 }), new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, y, 0))
        up('front', rim, 0, h - 0.03); up('ceramic', rim, h - 0.03, 0.03)
        const inner = new THREE.Shape(); out(inner, m - 0.01); up('ceramic', inner, 0.1, 0.02); const wallS = new THREE.Shape(), wh = new THREE.Path(); out(wallS, m - 0.004); out(wh, m + 0.008); wallS.holes.push(wh); up('ceramic', wallS, 0.1, h - 0.1); b.cyl('steel', 0.03, 0.004, 0, 0.12, -d * 0.15)
        return
      }
      b.ring('front', w, d, w - 0.04, d - 0.04, h - 0.03, 0, 0, 0, 0.004, 0.004)
      b.ring('ceramic', w, d, w - 0.16, d - 0.14, 0.03, 0, h - 0.03, 0, 0.012, 0.16)
      b.ring('ceramic', w - 0.14, d - 0.12, w - 0.16, d - 0.14, h - 0.14, 0, 0.11, 0, 0.16, 0.16); b.box('ceramic', w - 0.15, 0.02, d - 0.13, 0, 0.1, 0, 0.008); b.cyl('steel', 0.03, 0.004, w * 0.36, 0.121, 0)
    },
  },
  shower: {
    label: 'Kabina prysznicowa', slots: { ceramic: ['Brodzik', '#f8f8f6', 'gloss'], metal: ['Profile', '#d5d8da', 'metal'] },
    build(b, w, d, h, p) {
      const t = p.tray ?? 0.04
      if (p.quad) { // półokrągła: narożnik ścian po lewej z tyłu
        const R = Math.min(w, d) * 0.62, s = new THREE.Shape()
        s.moveTo(-w / 2, d / 2); s.lineTo(w / 2, d / 2); s.lineTo(w / 2, -d / 2 + R); s.absarc(w / 2 - R, -d / 2 + R, R, 0, -Math.PI / 2, true); s.lineTo(-w / 2, -d / 2); s.closePath()
        b.add('ceramic', new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 24 }), new THREE.Matrix4().makeRotationX(-Math.PI / 2)); b.cyl('steel', 0.045, 0.004, 0, t, 0)
        const g1 = new THREE.CylinderGeometry(R - 0.015, R - 0.015, h - t, 40, 1, true, 0, Math.PI / 2); b.add('glass', g1, new THREE.Matrix4().makeTranslation(w / 2 - R, t + (h - t) / 2, d / 2 - R))
        for (const y of [t, h - 0.025]) { const q = new THREE.TorusGeometry(R - 0.015, 0.012, 8, 32, Math.PI / 2); b.add('metal', q, new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(w / 2 - R, y + 0.012, d / 2 - R)) }
        for (const [px, pz, W, side] of [[-w / 2 + (w - R) / 2, d / 2 - 0.015, w - R, 0], [w / 2 - 0.015, -d / 2 + (d - R) / 2, d - R, 1]]) { b.box('glass', side ? 0.008 : W, h - t, side ? W : 0.008, px, t, pz); for (const y of [t, h - 0.025]) b.box('metal', side ? 0.02 : W, 0.025, side ? W : 0.02, px, y, pz) }
        for (const [x, z] of [[-w / 2 + 0.01, d / 2 - 0.015], [w / 2 - 0.015, -d / 2 + 0.01], [w / 2 - R, d / 2 - 0.015], [w / 2 - 0.015, d / 2 - R]]) b.box('metal', 0.02, h - t, 0.02, x, t, z)
        return
      }
      if (p.niche || p.trayOnly) { // drzwi we wnęce albo sam brodzik
        b.ring('ceramic', w, d, w - 0.08, d - 0.08, t, 0, 0, 0, 0.01, 0.02); b.box('ceramic', w - 0.06, t * 0.5, d - 0.06, 0, 0, 0); b.box('steel', Math.min(0.6, w * 0.5), 0.004, 0.06, 0, t * 0.5, -d / 2 + 0.12, 0.002)
        if (p.trayOnly) return
        for (const s of [-1, 1]) { b.box('glass', w / 2 + 0.03, h - t - 0.05, 0.008, s * (w / 4 - 0.015), t + 0.02, d / 2 - 0.02 - (s > 0 ? 0 : 0.025)); b.box('metal', 0.03, h - t, 0.045, s * (w / 2 - 0.015), t, d / 2 - 0.03) }
        b.box('metal', w, 0.045, 0.045, 0, h - 0.045, d / 2 - 0.03); b.box('metal', w, 0.02, 0.045, 0, t, d / 2 - 0.03); b.rod('metal', [0.05, 0.95, d / 2 + 0.02], [0.05, 1.25, d / 2 + 0.02], 0.009)
        return
      }
      if (t) { b.ring('ceramic', w, d, w - 0.08, d - 0.08, t, 0, 0, 0, 0.01, 0.02); b.box('ceramic', w - 0.06, t * 0.5, d - 0.06, 0, 0, 0); b.cyl('steel', 0.045, 0.004, 0, t * 0.5, 0) }
      const pane = (W: number, x: number, z: number, side: boolean) => { b.box('glass', side ? 0.008 : W, h - t, side ? W : 0.008, x, t, z); for (const y of [t, h - 0.02]) b.box('metal', side ? 0.018 : W, 0.02, side ? W : 0.018, x, y, z) }
      if (p.walkin) { pane(w, 0, d / 2 - 0.01, false); for (const s of [-1, 1]) b.box('metal', 0.018, h - t, 0.018, s * (w / 2 - 0.009), t, d / 2 - 0.01); b.rod('metal', [w * 0.3, h - 0.01, d / 2], [w * 0.3, h - 0.01, -d / 2], 0.008); return }
      pane(w, 0, d / 2 - 0.01, false); pane(d - 0.02, w / 2 - 0.01, 0, true)
      for (const [x, z] of [[-w / 2 + 0.01, d / 2 - 0.01], [w / 2 - 0.01, d / 2 - 0.01], [w / 2 - 0.01, -d / 2 + 0.01], [0, d / 2 - 0.01]]) b.box('metal', 0.018, h - t, 0.018, x, t, z)
      b.rod('metal', [-0.05, 0.95, d / 2 + 0.03], [-0.05, 1.25, d / 2 + 0.03], 0.008)
    },
  },
  screen: { label: 'Parawan nawannowy', slots: { metal: ['Profile', '#d5d8da', 'metal'] }, build(b, w, d, h) { b.box('glass', w, h, 0.008); b.box('metal', 0.025, h, Math.max(0.02, d), -w / 2 + 0.012, 0, 0); b.box('metal', w, 0.012, 0.014, 0, 0, 0) } },
  showerset: {
    label: 'Zestaw prysznicowy', slots: { metal: ['Wykończenie', '#d9dcde', 'metal'] },
    build(b, w, d, h, p) {
      const z = -d / 2
      const head = (x: number, y: number, zz: number, R: number) => (p.sq ? b.box('metal', 2 * R, 0.01, 2 * R, x, y, zz, 0.002) : b.cyl('metal', R, 0.01, x, y, zz))
      const hand = (x: number, y: number) => { b.cyl('metal', 0.05, 0.02, x, y, z + 0.1, 0.055, [1.1, 0, 0]); b.rod('metal', [x, y - 0.18, z + 0.04], [x, y, z + 0.09], 0.012); b.cyl('metal', 0.022, 0.03, x, y - 0.14, z + 0.015, 0.022, [Math.PI / 2, 0, 0]); b.tube('metal', [[x, y - 0.18, z + 0.04], [x + 0.05, y - 0.55, z + 0.05], [x + 0.02, Math.max(0.04, y - 0.75), z + 0.04], [x - 0.04, Math.max(0.06, y - 0.68), z + 0.01]], 0.006) }
      if (p.kind === 'built') { // podtynkowy: ramię z deszczownicą, płytka z pokrętłami, słuchawka
        const R = w * 0.36
        b.rod('metal', [0, h - 0.03, z], [0, h - 0.03, d / 2 - R], 0.012); head(0, h - 0.05, d / 2 - R, R)
        if (p.sq) b.box('metal', 0.14, 0.2, 0.01, 0, 0.12, z + 0.005, 0.003); else b.cyl('metal', 0.085, 0.01, 0, 0.215, z + 0.005, 0.085, [Math.PI / 2, 0, 0])
        for (const y of [0.17, 0.26]) b.cyl('metal', 0.022, 0.035, 0, y - 0.017, z + 0.025, 0.022, [Math.PI / 2, 0, 0])
        hand(w / 2 - 0.06, h * 0.62)
        return
      }
      if (p.kind === 'ceiling') { b.box('metal', w, 0.012, d, 0, 0.0, 0, 0.003); b.cyl('metal', 0.014, h, 0, 0.01, 0); b.cyl('metal', 0.04, 0.01, 0, h - 0.01, 0); return }
      if (p.kind === 'panel') { // panel z dyszami
        b.box('metal', w, h, 0.03, 0, 0, z + 0.025, 0.006); b.box('metal', w * 0.9, 0.018, d - 0.06, 0, h - 0.03, 0.02, 0.004)
        for (const y of [0.35, 0.5, 0.65]) for (const x of [-0.25, 0.25]) b.cyl('dark', 0.022, 0.012, x * w, h * y, z + 0.044, 0.022, [Math.PI / 2, 0, 0])
        b.cyl('dark', 0.026, 0.03, 0, h * 0.24, z + 0.05, 0.026, [Math.PI / 2, 0, 0]); hand(w / 2 + 0.04, h * 0.62)
        return
      }
      if (p.kind === 'rail') { // drążek ze słuchawką
        b.rod('metal', [0, 0.05, z + 0.05], [0, h - 0.03, z + 0.05], 0.011); for (const y of [0.08, h - 0.06]) b.rod('metal', [0, y, z], [0, y, z + 0.05], 0.013)
        b.box('metal', 0.03, 0.05, 0.05, 0, h * 0.74, z + 0.06, 0.004); b.rod('metal', [0, h * 0.62, z + 0.09], [0, h * 0.82, z + 0.12], 0.012); b.cyl('metal', 0.05, 0.02, 0, h * 0.82, z + 0.13, 0.055, [1.1, 0, 0])
        b.tube('metal', [[0, h * 0.62, z + 0.09], [0.06, h * 0.25, z + 0.09], [0.03, 0.05, z + 0.06], [0, 0.02, z + 0.02]], 0.006); b.cyl('metal', 0.025, 0.012, 0, 0.02, z + 0.006, 0.025, [Math.PI / 2, 0, 0])
        return
      }
      b.rod('metal', [0, 0.02, z + 0.05], [0, h - 0.02, z + 0.05], 0.011); for (const y of [0.12, h * 0.8]) b.rod('metal', [0, y, z], [0, y, z + 0.05], 0.012)
      b.rod('metal', [-0.13, 0.05, z + 0.055], [0.13, 0.05, z + 0.055], 0.024)
      if (p.rain !== false) { b.tube('metal', [[0, h - 0.03, z + 0.05], [0, h, z + 0.09], [0, h, d / 2 - w / 2]], 0.011); head(0, h - 0.05, d / 2 - w / 2, w / 2); b.cyl('metal', 0.015, 0.05, 0, h - 0.045, d / 2 - w / 2) }
      b.cyl('metal', 0.05, 0.02, 0.05, h * 0.55, z + 0.13, 0.055, [1.1, 0, 0]); b.rod('metal', [0.05, h * 0.38, z + 0.07], [0.05, h * 0.55, z + 0.12], 0.012)
      b.tube('metal', [[0.05, h * 0.38, z + 0.07], [0.09, h * 0.16, z + 0.08], [0.06, 0.1, z + 0.09], [0.02, 0.05, z + 0.06]], 0.006)
    },
  },
  towelrad: { label: 'Grzejnik drabinkowy', slots: { metal: ['Kolor', '#f4f4f2', 'gloss'] }, build(b, w, d, h) { for (const s of [-1, 1]) b.rod('metal', [s * (w / 2 - 0.018), 0, 0], [s * (w / 2 - 0.018), h, 0], 0.017); const n = Math.round(h / 0.055); for (let i = 1; i < n; i++) if (i % 7) b.rod('metal', [-w / 2 + 0.018, (i * h) / n, d * 0.2], [w / 2 - 0.018, (i * h) / n, d * 0.2], 0.011) } },
  radiator: { label: 'Grzejnik', slots: { metal: ['Kolor', '#f6f6f4', 'gloss'] }, build(b, w, d, h) { b.box('metal', w, h, d * 0.3, 0, 0, d * 0.3, 0.006); b.box('metal', w - 0.02, h * 0.92, d * 0.5, 0, h * 0.04, -d * 0.12); const n = Math.round(w / 0.04); for (let i = 1; i < n; i++) b.box('metal', 0.012, h * 0.9, 0.006, -w / 2 + (i * w) / n, h * 0.05, d * 0.46, 0.002) } },
  drain: { label: 'Odpływ', slots: { metal: ['Ruszt', '#c9ccd0', 'metal'] }, build(b, w, d, h, p) { b.box('metal', w, h, d, 0, 0, 0, 0.001); const n = p.plain ? 0 : Math.max(3, Math.round(w / 0.05)); for (let i = 0; i < n; i++) b.box('dark', (w / n) * 0.62, 0.001, d * 0.34, -w / 2 + ((i + 0.5) * w) / n, h, 0) } },
  urinal: { label: 'Pisuar', slots: { ceramic: ['Ceramika', '#f8f8f6', 'gloss'], metal: ['Spłuczka', '#d9dcde', 'metal'] }, build(b, w, d, h) { b.box('ceramic', w, h, 0.08, 0, 0, -d / 2 + 0.04, 0.03); b.lathe('ceramic', [[0, 0], [w * 0.22, 0.02], [w * 0.42, h * 0.22], [w * 0.48, h * 0.42], [w * 0.42, h * 0.42], [w * 0.3, h * 0.24], [0, h * 0.12]], 0, 0, -d / 2 + 0.08, [1, 1, (d - 0.09) / (w * 0.48)]); b.box('metal', 0.1, 0.1, 0.01, 0, h + 0.12, -d / 2 + 0.006, 0.003) } },
  bathacc: {
    label: 'Dodatek łazienkowy', slots: { metal: ['Wykończenie', '#d9dcde', 'metal'], front: ['Wstawka', '#f4f4f1', 'gloss'] },
    build(b, w, d, h, p) {
      const z = -d / 2, post = (x: number, y: number, L = d - 0.02) => { b.cyl('metal', 0.024, 0.008, x, y - 0.004, z + 0.004, 0.024, [Math.PI / 2, 0, 0]); b.rod('metal', [x, y, z], [x, y, z + L], 0.008) }
      if (p.kind === 'paper') { post(-w / 2 + 0.02, h * 0.75); b.rod('metal', [-w / 2 + 0.02, h * 0.75, z + d - 0.05], [w / 2 - 0.02, h * 0.75, z + d - 0.05], 0.007); b.rod('white', [-w / 2 + 0.035, h * 0.75, z + d - 0.05], [w / 2 - 0.02, h * 0.75, z + d - 0.05], 0.045); b.box('white', w - 0.06, h * 0.55, 0.001, 0.008, h * 0.2, z + d - 0.006) }
      else if (p.kind === 'brush') { b.cyl('front', w / 2 - 0.01, h * 0.42, 0, 0, 0, w / 2 - 0.004); b.rod('metal', [0, h * 0.4, 0], [0, h, 0], 0.008); b.cyl('metal', w / 2 - 0.012, 0.01, 0, h * 0.42, 0) }
      else if (p.kind === 'hook') { for (const s of w > 0.15 ? [-1, 0, 1] : [0]) { const x = s * (w / 2 - 0.03); b.cyl('metal', 0.022, 0.008, x, h * 0.6, z + 0.004, 0.022, [Math.PI / 2, 0, 0]); b.tube('metal', [[x, h * 0.6, z], [x, h * 0.45, z + d * 0.7], [x, h * 0.75, d / 2 - 0.01]], 0.007) } if (w > 0.15) b.box('metal', w, 0.03, 0.01, 0, h * 0.5, z + 0.005, 0.003) }
      else if (p.kind === 'bar') { for (const s of [-1, 1]) post(s * (w / 2 - 0.025), h / 2, d - 0.015); const n = p.n ?? 1; for (let i = 0; i < n; i++) b.rod('metal', [-w / 2 + 0.01, h / 2, d / 2 - 0.015 - i * 0.05], [w / 2 - 0.01, h / 2, d / 2 - 0.015 - i * 0.05], 0.009); if (p.towel) { b.box('linen', w * 0.6, 0.42, 0.012, 0, h / 2 - 0.41, d / 2 + 0.0, 0.004); b.box('linen', w * 0.6, 0.3, 0.012, 0, h / 2 - 0.29, d / 2 - 0.034, 0.004) } }
      else if (p.kind === 'ring') { post(0, h - 0.03, d * 0.6); b.add('metal', new THREE.TorusGeometry(w / 2 - 0.008, 0.006, 10, 36), new THREE.Matrix4().makeTranslation(0, h - 0.03 - w / 2 + 0.008, z + d * 0.6)) }
      else if (p.kind === 'grab') { b.tube('metal', [[-w / 2 + 0.03, h / 2, z], [-w / 2 + 0.03, h / 2, d / 2 - 0.03], [-w / 2 + 0.07, h / 2, d / 2 - 0.016], [w / 2 - 0.07, h / 2, d / 2 - 0.016], [w / 2 - 0.03, h / 2, d / 2 - 0.03], [w / 2 - 0.03, h / 2, z]], 0.016, 0.2); for (const s of [-1, 1]) b.cyl('metal', 0.035, 0.008, s * (w / 2 - 0.03), h / 2 - 0.004, z + 0.004, 0.035, [Math.PI / 2, 0, 0]) }
      else if (p.kind === 'soap') { b.cyl('front', w / 2, h * 0.68, 0, 0, 0); b.cyl('metal', w * 0.16, h * 0.18, 0, h * 0.68, 0); b.rod('metal', [0, h * 0.92, -0.004], [0, h * 0.92, d / 2 + 0.01], 0.006); b.cyl('metal', w * 0.22, h * 0.05, 0, h * 0.88, 0) }
      else if (p.kind === 'cup') { b.cyl('front', w / 2 - 0.004, h * 0.55, 0, 0, 0, w / 2); b.rod('metal', [0.008, 0.02, 0], [0.028, h, 0.01], 0.004); b.rod('leaf', [-0.01, 0.02, 0.005], [-0.028, h * 0.95, -0.01], 0.004) }
      else if (p.kind === 'shelf') { b.box('glass', w, 0.008, d - 0.01, 0, h * 0.35, 0.005); for (const s of [-1, 1]) b.box('metal', 0.02, h * 0.5, d * 0.5, s * (w / 2 - 0.05), h * 0.1, z + d * 0.25, 0.003); b.rod('metal', [-w / 2 + 0.01, h * 0.8, d / 2 - 0.01], [w / 2 - 0.01, h * 0.8, d / 2 - 0.01], 0.005); for (const s of [-1, 1]) b.rod('metal', [s * (w / 2 - 0.05), h * 0.8, d / 2 - 0.01], [s * (w / 2 - 0.05), h * 0.35, d / 2 - 0.01], 0.004) }
      else if (p.kind === 'basket') { for (const y of [0, h - 0.008]) for (const [W, D, x, zz] of [[w, 0.008, 0, -d / 2 + 0.004], [w, 0.008, 0, d / 2 - 0.004], [0.008, d, -w / 2 + 0.004, 0], [0.008, d, w / 2 - 0.004, 0]]) b.box('metal', W, 0.008, D, x, y, zz); const n = Math.round(w / 0.03); for (let i = 0; i <= n; i++) b.box('metal', 0.004, 0.004, d, -w / 2 + (i * w) / n, 0.002, 0) }
      else if (p.kind === 'laundry') { b.box('front', w, h - 0.03, d, 0, 0, 0, 0.02); for (let i = 1; i < 9; i++) b.box('dark', w * 0.8, 0.004, 0.002, 0, (i * h) / 10, d / 2); b.box('front', w + 0.01, 0.03, d + 0.01, 0, h - 0.03, 0, 0.008) }
      else { b.cyl('front', w / 2, h - 0.02, 0, 0, 0, w / 2); b.cyl('metal', w / 2 + 0.002, 0.02, 0, h - 0.02, 0); b.box('dark', w * 0.3, 0.02, 0.06, 0, 0.0, d / 2 - 0.01, 0.004) }
    },
  },
  washer: {
    label: 'Pralka / suszarka', slots: { front: ['Obudowa', '#f4f5f5', 'gloss'] },
    build(b, w, d, h) {
      b.box('front', w, h - 0.015, d - 0.03, 0, 0.015, -0.015, 0.008); b.box('dark', w * 0.3, 0.05, 0.002, w * 0.05, h - 0.1, d / 2 - 0.029); b.cyl('steel', 0.025, 0.02, w * 0.32, h - 0.085, d / 2 - 0.02, 0.025, [Math.PI / 2, 0, 0])
      const g = new THREE.TorusGeometry(w * 0.27, 0.03, 14, 40); b.add('steel', g, new THREE.Matrix4().makeTranslation(0, h * 0.44, d / 2 - 0.02)); b.cyl('black', w * 0.255, 0.02, 0, h * 0.44 - 0.01, d / 2 - 0.02, w * 0.23, [Math.PI / 2, 0, 0])
    },
  },
  boiler: { label: 'Kocioł / bojler', slots: { front: ['Obudowa', '#f4f5f5', 'gloss'] }, build(b, w, d, h, p) { p.round ? b.cyl('front', w / 2, h, 0, 0, 0) : b.box('front', w, h, d, 0, 0, 0, 0.015); b.box('dark', 0.1, 0.04, 0.004, 0, h * 0.2, d / 2); for (const s of [-0.08, 0, 0.08]) b.cyl('steel', 0.009, 0.08, s, -0.08, 0) } },
  mirror: {
    label: 'Lustro', slots: { handle: ['Rama', '#2b2d2f', 'metal'] },
    build(b, w, d, h, p) {
      if (p.round) { b.cyl('handle', w / 2, d, 0, h / 2 - d / 2, 0, w / 2, [Math.PI / 2, 0, 0]); b.cyl('mirror', w / 2 - 0.012, 0.002, 0, h / 2 - 0.001, d / 2, w / 2 - 0.012, [Math.PI / 2, 0, 0]) }
      else { b.box('handle', w, h, d, 0, 0, 0, 0.002); b.box('mirror', w - 0.02, h - 0.02, 0.002, 0, 0.01, d / 2) }
      if (p.lit) { b.box('bulb', w - 0.06, 0.012, 0.004, 0, h - 0.05, d / 2 + 0.001); b.lights.push({ p: [0, h - 0.05, 0.15], power: 1 }) }
    },
  },

  /* ---------- światło i dodatki ---------- */
  lamp: {
    label: 'Lampa', slots: { shade: ['Klosz', '#f3efe6', 'shade'], legs: ['Oprawa', '#2b2d2f', 'metal'] },
    build(b, w, _d, h, p) {
      const R = w / 2, k = p.kind ?? 'pendant'
      if (k === 'pendant') {
        const sh = p.sh ?? Math.min(h * 0.5, w * 0.75)
        b.cyl('legs', 0.05, 0.025, 0, h - 0.025, 0); b.cyl('legs', 0.003, h - sh, 0, sh, 0)
        if (p.globe) b.ball('shade', R, 0, R, 0); else if (p.dome) b.lathe('shade', [[R, 0], [R * 0.96, sh * 0.35], [R * 0.7, sh * 0.75], [R * 0.2, sh], [0, sh]]); else b.cyl('shade', R, sh, 0, 0, 0, R * (p.taper ?? 0.8), [0, 0, 0], true)
        b.ball('bulb', 0.04, 0, sh * 0.45, 0); b.lights.push({ p: [0, p.globe ? -0.05 : sh * 0.25, 0], power: 3 })
      } else if (k === 'ceiling') { b.cyl('legs', R, 0.02, 0, h - 0.02, 0); b.lathe('shade', [[0, 0], [R * 0.7, 0.004], [R * 0.97, h * 0.4], [R * 0.97, h - 0.02]]); b.lights.push({ p: [0, -0.1, 0], power: 3 }) }
      else if (k === 'spots') { b.box('legs', w, 0.03, 0.05, 0, h - 0.03, 0); const n = Math.max(2, Math.round(w / 0.28)); for (let i = 0; i < n; i++) { const x = -w / 2 + ((i + 0.5) * w) / n; b.cyl('legs', 0.032, h - 0.04, x, 0, 0); b.cyl('bulb', 0.026, 0.002, x, -0.002, 0) } b.lights.push({ p: [0, -0.1, 0], power: 3 }) }
      else if (k === 'wall') { b.cyl('legs', 0.05, 0.02, 0, h * 0.3, -_d / 2 + 0.01, 0.05, [Math.PI / 2, 0, 0]); b.rod('legs', [0, h * 0.35, -_d / 2], [0, h * 0.35, 0], 0.008); b.cyl('shade', R, h * 0.65, 0, h * 0.35, 0, R * 0.75, [0, 0, 0], true); b.lights.push({ p: [0, h * 0.7, 0.08], power: 1.5 }) }
      else if (k === 'arc') { b.cyl('legs', 0.15, 0.03, -w / 2 + 0.15, 0, 0); b.tube('legs', [[-w / 2 + 0.15, 0, 0], [-w / 2 + 0.17, h * 0.7, 0], [-w * 0.1, h * 0.98, 0], [w / 2 - 0.18, h * 0.86, 0]], 0.01); b.lathe('shade', [[0.17, 0], [0.16, 0.08], [0.08, 0.16], [0, 0.17]], w / 2 - 0.18, h * 0.86 - 0.17, 0); b.lights.push({ p: [w / 2 - 0.18, h * 0.76, 0], power: 2.5 }) }
      else { const sh = p.sh ?? (h > 1 ? 0.28 : h * 0.5); b.cyl('legs', R * 0.62, 0.02, 0, 0, 0); b.cyl('legs', 0.01, h - sh, 0, 0.01, 0); b.cyl('shade', R, sh, 0, h - sh, 0, R * 0.78, [0, 0, 0], true); b.ball('bulb', 0.035, 0, h - sh / 2, 0); b.lights.push({ p: [0, h - sh * 0.4, 0], power: h > 1 ? 2.5 : 1.3 }) }
    },
  },
  rug: { label: 'Dywan', slots: { fabric: ['Dywan', '#d6cdbd', 'fabric'], front: ['Obramowanie', '#8a7f70', 'fabric'] }, build(b, w, d, h, p) { if (p.round) { b.cyl('front', w / 2, h * 0.9, 0, 0, 0); b.cyl('fabric', w / 2 - 0.06, h, 0, 0, 0); return } b.box('front', w, h * 0.9, d, 0, 0, 0, 0.004); b.box('fabric', w - 0.12, h, d - 0.12); if (p.lines) for (let i = 1; i < Math.round(d / 0.22); i++) b.box('front', w - 0.24, h + 0.001, 0.03, 0, 0, -d / 2 + i * 0.22) } },
  plant: {
    label: 'Roślina', slots: { pot: ['Doniczka', '#e8e6e0', 'matte'] },
    build(b, w, _d, h, p) {
      const ph = Math.min(h * 0.28, 0.34), R = Math.min(w * 0.28, 0.2)
      b.lathe('pot', [[0, 0], [R * 0.75, 0], [R, ph], [R * 0.9, ph], [R * 0.86, ph * 0.9], [0, ph * 0.9]]); b.cyl('soil', R * 0.86, 0.01, 0, ph * 0.88, 0)
      const leaf = (L: number, W: number) => { const g = new THREE.PlaneGeometry(W, L, 4, 8), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const v = P.getY(i) / L + 0.5; P.setXYZ(i, P.getX(i) * Math.sin(Math.min(1, v * 0.92 + 0.06) * Math.PI) ** 0.7, v * L, -((v - 0.1) ** 2) * L * 0.35 + Math.abs(P.getX(i)) * 0.25) } g.computeVertexNormals(); return g }
      const n = p.kind === 'snake' ? 11 : 22, lh = h - ph
      for (let i = 0; i < n; i++) {
        const a = i * 2.399, t = i / n, snake = p.kind === 'snake', L = snake ? lh * (0.6 + 0.4 * ((i * 7) % 5) / 4) : lh * (0.4 + 0.2 * ((i * 3) % 4) / 3), y = snake ? ph * 0.85 : ph + lh * 0.55 * t
        const tilt = snake ? 0.05 + 0.13 * t : 0.95 - 0.5 * t, rr = snake ? R * 0.5 * Math.sqrt(t) : 0.01
        const m = new THREE.Matrix4().makeRotationY(a).multiply(new THREE.Matrix4().makeTranslation(0, y, rr)).multiply(new THREE.Matrix4().makeRotationX(tilt))
        const g = leaf(L, snake ? 0.055 : Math.min(0.22, w * 0.24)), back = flip(g)
        b.add(i % 3 ? 'leaf' : 'leaf2', g, m); b.add(i % 3 ? 'leaf' : 'leaf2', back, m)
      }
      if (p.kind !== 'snake') b.cyl('soil', 0.014, lh * 0.6, 0, ph * 0.85, 0, 0.008)
    },
  },
  tv: { label: 'Telewizor', slots: { front: ['Obudowa', '#151618', 'gloss'] }, build(b, w, d, h, p) { const s = p.wall ? 0 : 0.07; b.box('black', w, h - s, 0.03, 0, s, p.wall ? d / 2 - 0.015 : 0, 0.004); b.box('front', w * 0.6, h * 0.5, p.wall ? d - 0.02 : 0.05, 0, s + h * 0.2, p.wall ? -0.01 : -0.03); if (s) for (const x of [-1, 1]) { b.box('front', 0.02, s + 0.02, 0.02, x * w * 0.35, 0, 0); b.box('front', 0.025, 0.012, d, x * w * 0.35, 0, 0) } } },
  curtain: {
    label: 'Zasłony', slots: { fabric: ['Tkanina', '#dcd6ca', 'fabric'], legs: ['Karnisz', '#2b2d2f', 'metal'] },
    build(b, w, d, h) {
      b.rod('legs', [-w / 2, h - 0.02, 0], [w / 2, h - 0.02, 0], 0.012); for (const s of [-1, 1]) b.ball('legs', 0.022, s * w / 2, h - 0.02, 0)
      const cw = w * 0.24
      for (const s of [-1, 1]) for (const side of [1, -1]) { const g = new THREE.PlaneGeometry(cw, h - 0.04, 60, 1), P = g.attributes.position; if (side < 0) g.rotateY(Math.PI); for (let i = 0; i < P.count; i++) P.setZ(i, Math.sin((P.getX(i) / cw) * Math.PI * 14) * d * 0.32 + side * 0.002); g.computeVertexNormals(); b.add('fabric', g, new THREE.Matrix4().makeTranslation(s * (w / 2 - cw / 2 - 0.03), h / 2 - 0.02, 0)) }
    },
  },
  blind: { label: 'Roleta', slots: { fabric: ['Tkanina', '#e6e3dc', 'fabric'] }, build(b, w, d, h) { b.rod('fabric', [-w / 2, h - 0.025, 0], [w / 2, h - 0.025, 0], 0.024); b.box('fabric', w - 0.03, h * 0.45, 0.003, 0, h * 0.53, 0); b.box('fabric', w - 0.03, 0.018, 0.012, 0, h * 0.52, 0); void d } },
  picture: { label: 'Obraz', slots: { handle: ['Rama', '#22242a', 'matte'], front: ['Motyw', '#c7735a', 'matte'], body: ['Tło', '#efeae0', 'matte'] }, build(b, w, d, h) { const f = 0.018; b.box('handle', w, h, d, 0, 0, 0, 0.001); b.box('body', w - 2 * f, h - 2 * f, 0.002, 0, f, d / 2); const R = Math.min(w, h) * 0.2; b.cyl('front', R, 0.002, -w * 0.08, h * 0.6 - 0.001, d / 2 + 0.001, R, [Math.PI / 2, 0, 0]); b.box('handle', w * 0.6, h * 0.05, 0.002, w * 0.05, h * 0.26, d / 2 + 0.001); b.box('front', w * 0.4, h * 0.05, 0.002, -w * 0.05, h * 0.18, d / 2 + 0.001) } },
  vase: { label: 'Wazon', slots: { pot: ['Wazon', '#5f7a77', 'gloss'] }, build(b, w, _d, h) { b.lathe('pot', [[0, 0], [w * 0.3, 0], [w * 0.5, h * 0.35], [w * 0.38, h * 0.7], [w * 0.2, h * 0.88], [w * 0.26, h], [w * 0.22, h], [w * 0.16, h * 0.86], [0, h * 0.5]]) } },
  books: { label: 'Książki', slots: { front: ['Kolor główny', '#7a4b3a', 'matte'], body: ['Kolor dodatkowy', '#dcd5c6', 'matte'] }, build(b, w, d, h) { let x = -w / 2, i = 0; while (x < w / 2 - 0.02) { const t = 0.018 + ((i * 7) % 5) * 0.005; b.box(['front', 'body', 'dark'][i % 3], t - 0.001, h * (0.78 + ((i * 3) % 5) * 0.055), d * (0.85 + (i % 3) * 0.05), x + t / 2, 0, 0); x += t; i++ } } },
  fireplace: { label: 'Kominek', slots: { body: ['Obudowa', '#ecebe7', 'matte'] }, build(b, w, d, h) { const o = Math.min(w * 0.6, 0.9), oh = h * 0.5; for (const s of [-1, 1]) b.box('body', (w - o) / 2, h - 0.05, d, s * (o / 2 + (w - o) / 4), 0, 0); b.box('body', o, h - 0.05 - oh - 0.12, d, 0, oh + 0.12, 0); b.box('body', o, 0.12, d, 0, 0, 0); b.box('dark', o, oh, 0.02, 0, 0.12, -d / 2 + 0.01); b.box('body', w + 0.06, 0.05, d + 0.04, 0, h - 0.05, 0.01, 0.004); b.box('glass', o, oh, 0.006, 0, 0.12, d / 2 - 0.02); for (let i = 0; i < 3; i++) b.cyl('soil', 0.035, o * 0.6, 0, 0.16 + (i === 2 ? 0.06 : 0) - o * 0.3 + 0.035, (i - 0.5) * 0.09 * (i === 2 ? 0 : 1), 0.035, [0, 0, Math.PI / 2]); b.box('ember', o * 0.5, 0.03, 0.12, 0, 0.12, 0, 0.01) } },
  ac: { label: 'Klimatyzator', slots: { front: ['Obudowa', '#f6f7f7', 'gloss'] }, build(b, w, d, h) { b.box('front', w, h, d, 0, 0, 0, 0.03); b.box('dark', w * 0.88, 0.03, 0.03, 0, 0.012, d / 2 - 0.02, 0.004); b.box('front', w * 0.88, 0.008, 0.07, 0, 0.01, d / 2 - 0.01, 0.002, [0.5, 0, 0]) } },
  inst: {
    label: 'Punkt instalacji', slots: { front: ['Osprzęt', '#f7f7f5', 'gloss'] },
    build(b, w, d, h, p) {
      const z = -d / 2, face: [number, number, number] = [Math.PI / 2, 0, 0]
      if (p.kind === 'floor') { b.box('steel', w, h, d, 0, 0, 0, 0.002); b.box('dark', w * 0.7, 0.001, d * 0.7, 0, h, 0); return }
      if (p.kind === 'point') { b.cyl('front', w / 2, h, 0, 0, 0, w * 0.46); b.cyl('dark', w * 0.2, 0.003, 0, -0.002, 0); return }
      if (p.kind === 'panel') { b.box('front', w, h, d, 0, 0, 0, 0.004); b.box('dark', w * 0.8, h * 0.7, 0.002, 0, h * 0.15, d / 2); return }
      if (p.kind === 'screen') { b.box('front', w, h, d, 0, 0, 0, 0.004); b.box('black', w * 0.8, h * 0.76, 0.002, -w * 0.05, h * 0.12, d / 2); return }
      if (p.kind === 'box') { b.box('front', w, h, d, 0, 0, 0, 0.006); b.cyl('dark', w * 0.18, 0.004, 0, h / 2 - 0.002, d / 2, w * 0.18, face); return }
      if (p.kind === 'pipe') { b.cyl('dark', w / 2, d, 0, h / 2 - d / 2, 0, w / 2, face); b.cyl('steel', w * 0.4, 0.002, 0, h / 2 - 0.001, d / 2, w * 0.4, face); return }
      if (p.kind === 'grille') { b.box('front', w, h, d, 0, 0, 0, 0.003); for (let i = 1; i < 8; i++) b.box('dark', w * 0.8, h * 0.05, 0.002, 0, h * (0.08 + i * 0.105), d / 2); return }
      if (p.kind === 'valve') { for (let i = 0; i < p.n; i++) { const x = p.n > 1 ? (i - 0.5) * (w - 0.05) : 0; b.cyl('steel', 0.024, 0.006, x, h / 2 - 0.003, z + 0.003, 0.024, face); b.rod('steel', [x, h / 2, z], [x, h / 2, d / 2 - 0.01], 0.011); b.rod(p.n > 1 && i === 0 ? 'ember' : 'steel', [x - 0.014, h / 2, d / 2 - 0.008], [x + 0.014, h / 2, d / 2 - 0.008], 0.012) } return }
      b.box('front', w, h, d * 0.7, 0, 0, z + d * 0.35, 0.003)
      const n = p.n ?? 1
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * 0.072
        if (p.keys) for (let q = 0; q < p.keys; q++) b.box('front', 0.052 / p.keys - 0.002, 0.052, d * 0.4, x + (q - (p.keys - 1) / 2) * (0.052 / p.keys), h / 2 - 0.026, d / 2 - d * 0.2, 0.002)
        else if (p.knob) b.cyl('front', 0.018, d * 0.6, x, h / 2 - d * 0.3, d / 2 - d * 0.1, 0.02, face)
        else if (p.port || (p.usb && i === 1)) for (const s of [-1, 1]) b.box('dark', 0.013, 0.01, 0.002, x + s * 0.012, h / 2 - 0.005, z + d * 0.72)
        else if (p.lid) { b.box('front', 0.06, 0.056, d * 0.4, x, h / 2 - 0.028, d / 2 - d * 0.2, 0.003); b.box('dark', 0.02, 0.004, 0.001, x, h / 2 - 0.02, d / 2) }
        else { b.cyl('dark', 0.021, 0.002, x, h / 2 - 0.001, z + d * 0.7, 0.021, face); b.cyl('front', 0.0195, 0.003, x, h / 2 - 0.0015, z + d * 0.7, 0.0195, face); for (const s of [-1, 1]) b.cyl('black', 0.0026, 0.002, x + s * 0.0095, h / 2 - 0.001, z + d * 0.84, 0.0026, face); b.cyl('steel', 0.0024, 0.006, x, h / 2 + 0.006, z + d * 0.8, 0.0024, face) }
      }
    },
  },
  block: { label: 'Bryła (słup, komin, zabudowa)', slots: { body: ['Powierzchnia', '#eeeeeb', 'matte'] }, build(b, w, d, h, p) { p.round ? b.cyl('body', w / 2, h) : b.box('body', w, h, d) } },
}

export function buildModel(gen: string, p: Params, w: number, d: number, h: number, slots: Slots, colors?: Record<string, string>, on = false): THREE.Group {
  const b = new B()
  GENS[gen].build(b, w, d, h, p)
  return b.group(slots, colors, on)
}

export const slotsOf = (gen: string, over?: Record<string, string>): Slots =>
  Object.fromEntries(Object.entries(GENS[gen].slots).map(([k, [l, v, kind]]) => [k, [l, over?.[k] ?? v, kind]]))

/* ---------- drzwi i okna ---------- */

export interface OpeningLook extends Omit<OpeningType, 'id' | 'name'> { t: number; hinge: 'l' | 'r'; swing: 'in' | 'out'; ledge?: Ledge | null }

/** Skrzydło drzwi: środek w cx, dół na wysokości 5 mm. */
function doorLeaf(b: B, o: OpeningLook, cx: number, lw: number, lh: number, T: number) {
  const y0 = 0.005
  if (o.full) {
    b.box('glass', lw - 0.006, lh, 0.01, cx, y0, 0)
    for (const y of [y0, lh - 0.045]) b.box('front', lw - 0.006, 0.05, 0.02, cx, y, 0, 0.002)
    return
  }
  if (o.grid) { // stalowa rama ze szprosami
    const q = 0.05, [n, m] = o.grid, k = 0.32, gw = lw - 2 * q, gh = lh - k - q
    for (const s of [-1, 1]) b.box('front', q, lh, T, cx + s * (lw / 2 - q / 2), y0, 0)
    b.box('front', gw, k, T * 0.8, cx, y0, 0); b.box('front', gw, q, T, cx, y0 + lh - q, 0)
    for (let i = 1; i < n; i++) b.box('front', 0.022, gh, T * 0.8, cx - gw / 2 + (i * gw) / n, y0 + k, 0)
    for (let i = 0; i < m; i++) b.box('front', gw, 0.022, T * 0.8, cx, y0 + k + (i * gh) / m, 0)
    b.box('glass', gw, gh, 0.006, cx, y0 + k, 0)
    return
  }
  if (o.glazed) {
    const q = 0.11, low = o.half ? lh * 0.52 : 0.25, bars = o.half ? 0 : 2
    for (const s of [-1, 1]) b.box('front', q, lh, T, cx + s * (lw / 2 - q / 2), y0, 0, 0.002)
    for (const [y, k] of [[y0, low], [lh - q, q]]) b.box('front', lw - 2 * q, k, T, cx, y, 0, 0.002)
    for (let k = 1; k <= bars; k++) b.box('front', lw - 2 * q, 0.025, T * 0.7, cx, low + (k * (lh - low - q)) / 3, 0)
    b.box('glass', lw - 2 * q, lh - low - q, 0.006, cx, low + y0, 0)
    return
  }
  if (o.barn) {
    const n = Math.max(3, Math.round(lw / 0.14))
    for (let i = 0; i < n; i++) b.box('front', lw / n - 0.004, lh, T * 0.6, cx - lw / 2 + ((i + 0.5) * lw) / n, y0, 0, 0.002)
    const D = Math.hypot(lw - 0.2, lh * 0.5 - 0.2)
    for (const s of [-1, 1]) {
      const z = s * T * 0.42
      for (const y of [y0 + 0.06, lh * 0.5 - 0.06, lh - 0.18]) b.box('front', lw - 0.01, 0.12, 0.016, cx, y, z, 0.002)
      for (const y of [lh * 0.27, lh * 0.73]) b.box('front', D, 0.1, 0.014, cx, y - 0.05, z, 0.002, [0, 0, Math.atan2(lh * 0.5 - 0.3, lw - 0.1)])
    }
    return
  }
  b.box('front', lw - 0.004, lh, T, cx, y0, 0, 0.002)
  if (o.vents) for (const s of [-1, 1]) for (let i = -2; i <= 2; i++) b.cyl('handle', 0.024, 0.004, cx + i * 0.085, 0.16, s * (T / 2 + 0.001), 0.024, [Math.PI / 2, 0, 0])
  if (!o.slide && !o.flat) for (const s of [-1, 1]) for (const [y, k] of o.solid ? [[0.2, lh - 0.4]] : [[0.18, 0.62], [0.98, lh - 1.16]]) b.box('front', lw - 0.28, k, 0.008, cx, y, s * (T / 2 + 0.003), 0.003)
}

/** Szyba w ramie z opcjonalnymi szprosami. */
function pane(b: B, cx: number, y: number, w: number, h: number, q: number, z: number, grid?: [number, number]) {
  for (const s of [-1, 1]) b.box('front', q, h, 0.06, cx + s * (w / 2 - q / 2), y, z, 0.004)
  for (const v of [y, y + h - q]) b.box('front', w - 2 * q, q, 0.06, cx, v, z, 0.004)
  b.box('glass', w - 2 * q, h - 2 * q, 0.02, cx, y + q, z - 0.002)
  if (!grid) return
  const gw = w - 2 * q, gh = h - 2 * q
  for (let i = 1; i < grid[0]; i++) b.box('front', 0.022, gh, 0.034, cx - gw / 2 + (i * gw) / grid[0], y + q, z)
  for (let i = 1; i < grid[1]; i++) b.box('front', gw, 0.022, 0.034, cx, y + q + (i * gh) / grid[1] - 0.011, z)
}

/** Lokalnie: x wzdłuż ściany, +z do wnętrza pomieszczenia, y = 0 na dole otworu. */
const unseen = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
export function buildOpening(o: OpeningLook): THREE.Group {
  const root = new THREE.Group(), slots: Slots = { front: ['', o.color, 'matte'], handle: ['', '#8f9295', 'metal'], body: ['', '#9b958b', 'matte'], ledge: ['', o.ledge?.color ?? o.color, 'matte'] }
  const st = new B(), { w, h, t } = o
  const put = (b: B, x = 0, z = 0, ry = 0) => { const g = b.group(slots, undefined, false); g.position.set(x, 0, z); g.rotation.y = ry; root.add(g) }
  if (o.sill < 0.01) { // podłogi obu pomieszczeń schodzą się pod drzwiami; niewidoczna płytka pozwala kliknąć samo przejście
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, t).rotateX(-Math.PI / 2), unseen)
    m.position.y = 0.004
    root.add(m)
  }
  if (o.kind === 'pass') { put(st); return root }
  const z0 = o.swing === 'in' ? 1 : -1
  if (o.kind === 'door') {
    const f = 0.04, D = t + 0.02
    for (const s of [-1, 1]) { st.box('front', f, h, D, s * (w / 2 - f / 2)); for (const z of [-1, 1]) st.box('front', 0.07, h + 0.05, 0.012, s * (w / 2 + 0.015), 0, z * (t / 2 + 0.006), 0.002) }
    st.box('front', w - 2 * f, f, D, 0, h - f, 0); for (const z of [-1, 1]) st.box('front', w + 0.1, 0.07, 0.012, 0, h - 0.02, z * (t / 2 + 0.006), 0.002)
    const sd = o.side ? Math.min(o.side, w * 0.45) : 0, sx = o.hinge === 'l' ? 1 : -1, W = w - sd // doświetle po stronie klamki
    if (sd) { st.box('front', f, h - f, D, sx * (w / 2 - sd), 0, 0); pane(st, sx * (w / 2 - f - (sd - 1.5 * f) / 2), 0, sd - 1.5 * f, h - f, 0.03, 0) }
    put(st)
    const lw = (W - (sd ? 1.5 : 2) * f) / o.leaves, lh = h - f - 0.008, T = 0.04
    for (let i = 0; i < o.leaves; i++) {
      const left = o.leaves === 2 ? i === 0 : o.hinge === 'l', d = left ? 1 : -1 // kierunek skrzydła od zawiasu
      const px = -d * (w / 2 - f), swing = -d * z0 * o.open
      if (o.fold) { // dwa człony składane jak książka
        const half = lw / 2, a = o.open * 1.45, z = z0 * (t / 2 - T / 2 + 0.005)
        const b1 = new B(), b2 = new B()
        doorLeaf(b1, o, (d * half) / 2, half, lh, T * 0.8); doorLeaf(b2, o, (d * half) / 2, half, lh, T * 0.8)
        b2.cyl('handle', 0.016, 0.03, d * (half - 0.06), 1.0, z0 * -0.03, 0.016, [Math.PI / 2, 0, 0])
        put(b1, px, z, -d * z0 * a); put(b2, px + d * half * Math.cos(a), z + z0 * half * Math.sin(a), d * z0 * a)
        continue
      }
      const b = new B(), cx = (d * lw) / 2
      doorLeaf(b, o, cx, lw, lh, T)
      const hx = d * (lw - 0.06)
      for (const s of [-1, 1]) if (o.slide) b.box('handle', 0.02, 0.2, 0.01, hx, 0.95, s * (T / 2 + 0.004), 0.003); else if (o.full) b.rod('handle', [hx, 0.8, s * 0.04], [hx, 1.3, s * 0.04], 0.012); else { b.cyl('handle', 0.025, 0.008, hx, 1.02, s * (T / 2 + 0.004), 0.025, [Math.PI / 2, 0, 0]); b.rod('handle', [hx, 1.024, s * T * 0.5], [hx, 1.024, s * (T / 2 + 0.045)], 0.009); b.rod('handle', [hx, 1.024, s * (T / 2 + 0.045)], [hx - d * 0.11, 1.024, s * (T / 2 + 0.045)], 0.009) }
      if (o.slide) put(b, px - d * o.open * lw, o.pocket ? 0 : z0 * (t / 2 + T / 2 + 0.02))
      else put(b, px, z0 * (t / 2 - T / 2 + 0.005), swing * 1.65)
    }
    if (o.slide && !o.pocket) { const r = new B(); r.box('handle', w * 2, 0.04, 0.03, o.leaves === 2 ? 0 : (o.hinge === 'l' ? -1 : 1) * w * 0.5, h + 0.01, z0 * (t / 2 + 0.02)); put(r) }
    return root
  }
  const f = 0.055, D = 0.07
  for (const s of [-1, 1]) st.box('front', f, h, D, s * (w / 2 - f / 2)); for (const y of [0, h - f]) st.box('front', w - 2 * f, f, D, 0, y, 0)
  if (o.ledge) { const l = o.ledge, dep = t / 2 + l.out; st.box('ledge', w + 2 * l.side, l.t, dep, 0, LEDGE_TOP - l.t, dep / 2, 0.004) }
  if (o.sill > 0.3) st.box('handle', w, 0.012, t / 2 + 0.03, 0, -0.006, -t / 4 - 0.015)
  const tr = o.transom ? Math.min(o.transom, h * 0.45) : 0, H = h - tr
  if (tr) { st.box('front', w - 2 * f, f, D, 0, H - f, 0); pane(st, 0, H, w - 2 * f, tr - f, 0.045, 0.012) }
  if (o.fixed) { pane(st, 0, f, w - 2 * f, h - 2 * f, 0.03, 0, o.grid); put(st); return root }
  put(st)
  const lw = (w - 2 * f) / o.leaves, lh = H - 2 * f
  for (let i = 0; i < o.leaves; i++) {
    const left = o.leaves === 1 ? o.hinge === 'l' : i < o.leaves / 2, d = left ? 1 : -1, b = new B(), cx = (d * lw) / 2, q = 0.06
    pane(b, cx, f, lw, lh, q, o.slide ? 0 : 0.012, o.grid)
    const hx = d * (lw - q / 2), hy = f + lh * (h > 1.8 ? 0.45 : 0.5)
    if (o.slide) { // jedno skrzydło stałe, drugie przesuwa się przed nim
      const moving = o.leaves === 1 || (o.hinge === 'l' ? i === 0 : i === o.leaves - 1), sgn = i === 0 ? 1 : -1
      if (moving) b.rod('handle', [hx, hy - 0.15, 0.06], [hx, hy + 0.15, 0.06], 0.01)
      put(b, (left ? -w / 2 + f + (o.leaves > 1 ? i * lw : 0) : w / 2 - f - (o.leaves - 1 - i) * lw) + (moving ? sgn * o.open * lw * 0.92 : 0), moving ? 0.034 : -0.034)
      continue
    }
    b.box('handle', 0.024, 0.06, 0.012, hx, hy - 0.03, 0.047, 0.003); b.box('handle', 0.016, 0.12, 0.014, hx, hy - 0.12, 0.066, 0.004)
    const still = (o.leaves === 3 && i === 1) || (o.leaves === 4 && (i === 1 || i === 2))
    put(b, left ? -w / 2 + f + (o.leaves > 1 ? i * lw : 0) : w / 2 - f - (o.leaves - 1 - i) * lw, 0, -d * (still ? 0 : o.open) * 1.5)
  }
  return root
}
