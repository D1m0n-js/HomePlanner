import * as THREE from 'three'
import { create } from 'zustand'
import type { P3, Vec2 } from '../model/types'

/** Uchwyty do bieżącej sceny dla kodu spoza <Canvas> (zrzut ekranu, dopasowanie widoku). */
export const stage: { gl?: THREE.WebGLRenderer; scene?: THREE.Scene; camera?: THREE.Camera; controls?: any; fit?: () => void; invalidate?: () => void; pause?: (on: boolean) => void } = {}

/** Stan narzędzi w trakcie rysowania – nie trafia do projektu ani historii. */
interface Draft {
  pts: P3[]
  cursor: P3 | null
  ghost: { x: number; y: number; z: number; rot: number; w: number; h: number; t: number } | null
  hover: string | null
  hits: string[]
}
export const useDraft = create<Draft>(() => ({ pts: [], cursor: null, ghost: null, hover: null, hits: [] }))
export const clearDraft = () => useDraft.setState({ pts: [], cursor: null, ghost: null, hover: null, hits: [] })

export const cm = (m: number) => `${(Math.round(m * 1000) / 10).toLocaleString('pl-PL')} cm`
export const m2 = (a: number) => `${a.toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m²`
export const len3 = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
export const flat = (p: P3): Vec2 => ({ x: p[0], z: p[2] })

export function screenshot(): Promise<Blob | null> {
  const { gl, scene, camera } = stage
  if (!gl || !scene || !camera) return Promise.resolve(null)
  gl.render(scene, camera)
  return new Promise((r) => gl.domElement.toBlob(r, 'image/png'))
}
