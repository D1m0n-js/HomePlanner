import * as THREE from 'three'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js'
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { buildModel } from '../catalog/build'
import { itemParams, resolve } from '../catalog/items'
import type { CustomItem, Item } from '../model/types'

const built = new Map<string, THREE.Group>()

/** Model wbudowany; geometria współdzielona między identycznymi meblami. */
export function itemModel(it: Pick<Item, 'ref' | 'w' | 'd' | 'h' | 'colors' | 'on' | 'p'>): THREE.Group {
  const r = resolve(it.ref), p = itemParams(it)
  const key = JSON.stringify([r.gen, p, r.slots, it.w, it.d, it.h, it.colors, !!it.on])
  let g = built.get(key)
  if (!g) {
    g = buildModel(r.gen, p, it.w, it.d, it.h, r.slots, it.colors, !!it.on)
    built.set(key, g)
    if (built.size > 400) { const k = built.keys().next().value!; built.get(k)!.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); built.delete(k) }
  }
  const c = g.clone()
  c.userData.lights = g.userData.lights
  return c
}

let gltf: GLTFLoader | null = null
const loader = () => {
  if (!gltf) {
    gltf = new GLTFLoader()
    gltf.setDRACOLoader(new DRACOLoader().setDecoderPath('./draco/'))
    gltf.setMeshoptDecoder(MeshoptDecoder)
  }
  return gltf
}

export async function parseModel(format: 'glb' | 'obj' | 'stl', data: ArrayBuffer): Promise<THREE.Object3D> {
  let o: THREE.Object3D
  if (format === 'glb') o = (await loader().parseAsync(data, '')).scene
  else if (format === 'obj') o = new OBJLoader().parse(new TextDecoder().decode(data))
  else o = new THREE.Mesh(new STLLoader().parse(data), new THREE.MeshStandardMaterial({ color: '#d5d3cd', roughness: 0.7 })).rotateX(-Math.PI / 2)
  o.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh) { m.castShadow = m.receiveShadow = true; if (format === 'obj') m.material = new THREE.MeshStandardMaterial({ color: '#d5d3cd', roughness: 0.7 }) } })
  return o
}

export function sizeOf(o: THREE.Object3D) {
  o.updateMatrixWorld(true)
  const b = new THREE.Box3().setFromObject(o)
  return { b, s: b.getSize(new THREE.Vector3()), c: b.getCenter(new THREE.Vector3()) }
}

const loaded = new Map<string, Promise<THREE.Object3D>>()
/** Wczytany model użytkownika w skali 1×1×1, środek podstawy w początku układu. */
export function customModel(c: CustomItem): Promise<THREE.Object3D> {
  let p = loaded.get(c.id)
  if (!p) {
    p = fetch(c.model!.data).then((r) => r.arrayBuffer()).then((d) => parseModel(c.model!.format, d)).then((o) => {
      const { s, c: mid, b } = sizeOf(o), root = new THREE.Group(), inner = new THREE.Group()
      inner.position.set(-mid.x, -b.min.y, -mid.z)
      inner.add(o)
      root.add(inner)
      root.scale.set(1 / (s.x || 1), 1 / (s.y || 1), 1 / (s.z || 1))
      const wrap = new THREE.Group()
      wrap.add(root)
      return wrap
    })
    loaded.set(c.id, p)
  }
  return p
}
