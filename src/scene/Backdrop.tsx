import { useThree } from '@react-three/fiber'
import { useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import * as g from '../model/geometry'
import { useStore } from '../model/store'
import { OUTSIDE, outsideOf } from '../model/sun'
import { GROUND, land as drawLand, panorama, R, SPAN, TALL } from './panorama'

export const EYE = 1.62, STOREY = 3

/** Kolor i poziom ziemi. W spacerze ziemia opada o tyle pięter, na ilu leży mieszkanie. */
export function useGround() {
  const o = useStore((s) => outsideOf(s.project)), walk = useStore((s) => s.view === 'walk')
  return { color: GROUND[o.bg] ?? GROUND.none, y: -0.03 - (walk ? o.level * STOREY : 0), hidden: walk && o.bg !== 'none' }
}

/** Widok za oknem: walec wokół mieszkania z narysowanym krajobrazem albo zdjęciem użytkownika. */
export function Backdrop({ day, low }: { day: number; low: number }) {
  const o = useStore((s) => s.project.outside) ?? OUTSIDE, walk = useStore((s) => s.view === 'walk'), rooms = useStore((s) => s.project.rooms)
  const { invalidate, gl } = useThree(), ground = useGround()
  const c = useMemo(() => { const p = rooms.flatMap((r) => r.corners), b = p.length ? g.bounds(p) : { x0: 0, x1: 0, z0: 0, z1: 0 }; return { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 } }, [rooms])
  const drawn = o.bg !== 'none' && o.bg !== 'photo' && o.bg in GROUND ? o.bg : null, eye = EYE + (walk ? o.level * STOREY : 0), key = drawn === 'sea' ? eye : 0
  const made = useMemo(() => {
    if (!drawn) return null
    const { land, lights } = panorama(drawn, eye), tex = (cv: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.x = -2; t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy()); return t }
    const ground = new THREE.CanvasTexture(drawLand(drawn)); ground.colorSpace = THREE.SRGBColorSpace; ground.anisotropy = 8
    return { land: tex(land), lights: lights && tex(lights), ground }
  }, [drawn, key, gl])
  useEffect(() => () => { made?.land.dispose(); made?.lights?.dispose(); made?.ground.dispose() }, [made])
  const image = o.bg === 'photo' ? o.image : undefined, [photo, setPhoto] = useState<THREE.Texture | null>(null)
  useEffect(() => {
    if (!image) return
    let t: THREE.Texture | null = null, live = true
    new THREE.TextureLoader().load(image, (x) => { if (!live) return x.dispose(); x.colorSpace = THREE.SRGBColorSpace; t = x; setPhoto(x); invalidate() })
    return () => { live = false; t?.dispose(); setPhoto(null) }
  }, [image, invalidate])
  useEffect(() => { invalidate() }, [made, o, day, invalidate])

  const tint = useMemo(() => new THREE.Color('#1c2536').lerp(new THREE.Color('#ffffff').lerp(new THREE.Color('#ffd9b0'), low * 0.6), day), [day, low])
  const sea = useMemo(() => new THREE.Color('#4f8a9c').multiply(tint), [tint])
  const turn = (-o.rot * Math.PI) / 180, skip = () => null
  if (made) return (
    <group position={[c.x, ground.y, c.z]} rotation-y={turn}>
      <mesh position-y={TALL / 2} renderOrder={-10} raycast={skip}><cylinderGeometry args={[R, R, TALL, 96, 1, true]} /><meshBasicMaterial map={made.land} color={tint} side={THREE.BackSide} transparent depthWrite={false} fog={false} /></mesh>
      {made.lights && day < 0.95 && <mesh position-y={TALL / 2} renderOrder={-9} raycast={skip}><cylinderGeometry args={[R - 0.5, R - 0.5, TALL, 96, 1, true]} /><meshBasicMaterial map={made.lights} opacity={1 - day} side={THREE.BackSide} transparent depthWrite={false} blending={THREE.AdditiveBlending} /></mesh>}
      {walk && <mesh rotation-x={-Math.PI / 2} raycast={skip}><circleGeometry args={[R, 96]} /><meshBasicMaterial map={made.ground} color={tint} /></mesh>}
      {drawn === 'sea' && <mesh rotation-x={-Math.PI / 2} position-y={0.006} raycast={skip}><ringGeometry args={[34, R, 96]} />{walk ? <meshBasicMaterial color={sea} /> : <meshStandardMaterial color="#5f97a6" roughness={0.35} />}</mesh>}
    </group>
  )
  if (!photo || !image) return null
  const img = photo.image as { width: number; height: number }, ratio = img.width / img.height
  // parzysta liczba odbić lustrzanych, żeby zdjęcie łączyło się samo ze sobą bez szwu
  const n = o.full ? 1 : 2 * Math.max(1, Math.round((2 * SPAN) / (90 * ratio) / 2)), h = (2 * SPAN) / n / ratio
  const wrap = n > 1 ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping
  if (photo.wrapS !== wrap) { photo.wrapS = wrap; photo.needsUpdate = true }
  photo.repeat.x = -n
  return (
    <mesh key={n} position={[c.x, EYE, c.z]} rotation-y={turn} renderOrder={-10} raycast={skip}>
      {o.full ? <sphereGeometry args={[R, 64, 40]} /> : <cylinderGeometry args={[R, R, h, 96, 1, true]} />}
      <meshBasicMaterial map={photo} color={tint} side={THREE.BackSide} transparent depthWrite={false} />
    </mesh>
  )
}
