import { useEffect, useState } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { resolve } from '../catalog/items'
import { customModel, itemModel, sizeOf } from '../scene/models'

/* Miniatury katalogu renderowane z tych samych modeli, które trafiają na scenę. */
let r: THREE.WebGLRenderer | null = null, scene: THREE.Scene, cam: THREE.PerspectiveCamera
const cache = new Map<string, string>(), queue: { id: string; cb: (u: string) => void }[] = []
let busy = false

function setup() {
  r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
  r.setSize(176, 132)
  r.toneMapping = THREE.NeutralToneMapping
  scene = new THREE.Scene()
  scene.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture
  scene.environmentIntensity = 0.4
  const l = new THREE.DirectionalLight('#fff', 1.7)
  l.position.set(-2, 4, 5)
  scene.add(l, new THREE.HemisphereLight('#fff', '#99a', 0.5))
  cam = new THREE.PerspectiveCamera(26, 176 / 132, 0.01, 100)
}

/** Większy podgląd dowolnie skonfigurowanego mebla. */
export function renderPreview(it: Parameters<typeof itemModel>[0]) {
  if (!r) setup()
  r!.setSize(528, 396)
  try { return shoot(itemModel(it), it.h, it.d) } finally { r!.setSize(176, 132) }
}

async function draw(id: string) {
  if (!r) setup()
  const q = resolve(id), [w, d, h] = q.sizes[0].map((v) => v / 100)
  let o: THREE.Object3D
  if (q.custom?.model) { o = (await customModel(q.custom)).clone(); o.scale.set(w, h, d) } else o = itemModel({ ref: id, w, d, h, on: false })
  return shoot(o, h, d)
}

function shoot(o: THREE.Object3D, h: number, d: number) {
  const { b } = sizeOf(o), c = b.getCenter(new THREE.Vector3()), sph = b.getBoundingSphere(new THREE.Sphere())
  const flat = h < 0.05 && d > 0.3
  cam.position.copy(c).add(new THREE.Vector3(-0.55, flat ? 1.1 : 0.42, 1).normalize().multiplyScalar((sph.radius / Math.sin((13 * Math.PI) / 180)) * 0.94))
  cam.lookAt(c)
  scene.add(o)
  r!.render(scene, cam)
  scene.remove(o)
  return r!.domElement.toDataURL('image/png')
}

async function run() {
  if (busy) return
  busy = true
  while (queue.length) {
    const j = queue.shift()!
    try { const u = cache.get(j.id) ?? (await draw(j.id)); cache.set(j.id, u); j.cb(u) } catch { /* brak miniatury nie blokuje katalogu */ }
    await new Promise((ok) => setTimeout(ok, 0))
  }
  busy = false
}

export function useThumb(id: string) {
  const [url, set] = useState(cache.get(id))
  useEffect(() => {
    if (cache.has(id)) return set(cache.get(id))
    const j = { id, cb: set as (u: string) => void }
    queue.push(j)
    void run()
    return () => { const i = queue.indexOf(j); if (i >= 0) queue.splice(i, 1) }
  }, [id])
  return url
}
export const forgetThumb = (id: string) => cache.delete(id)
