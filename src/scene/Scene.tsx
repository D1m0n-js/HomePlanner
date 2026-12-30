import { Grid, OrbitControls, OrthographicCamera, PerspectiveCamera } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import * as g from '../model/geometry'
import { useStore } from '../model/store'
import { sunAt } from '../model/sun'
import type { Vec2 } from '../model/types'
import { Backdrop, useGround } from './Backdrop'
import { Interaction } from './Interaction'
import { Items } from './Items'
import { Overlay } from './Overlay'
import { Rooms } from './Rooms'
import { UnderlayPlane } from './UnderlayPlane'
import { stage } from './stage'

export function Scene() {
  const view = useStore((s) => s.view), ground = useGround()
  return (
    <Canvas shadows={{ type: THREE.PCFShadowMap }} dpr={[1, 2]} frameloop={view === 'walk' ? 'always' : 'demand'} gl={{ antialias: true, toneMapping: THREE.NeutralToneMapping }}>
      <Sky />
      <Light />
      <Cameras key={view} />
      <Rooms />
      <Items />
      <Overlay />
      {view !== 'walk' && <UnderlayPlane plan={view === '2d'} />}
      {view === 'walk' ? <Walk /> : <Interaction />}
      <mesh rotation-x={-Math.PI / 2} position-y={ground.y} visible={!ground.hidden} receiveShadow userData={{ pick: { kind: 'ground', id: '' } }}>
        <planeGeometry args={[400, 400]} />
        {view === '2d' ? <meshBasicMaterial color="#e9edf0" toneMapped={false} /> : <meshStandardMaterial color={ground.color} roughness={1} />}
      </mesh>
      {view !== 'walk' && <Grid position-y={-0.02} infiniteGrid cellSize={0.5} sectionSize={1} cellThickness={0.5} sectionThickness={0.9} cellColor="#c5ced5" sectionColor="#a9b6c0" fadeDistance={view === '2d' ? 200 : 45} fadeStrength={view === '2d' ? 0 : 2} raycast={() => null} />}
    </Canvas>
  )
}

/** Pora dnia steruje kolorem nieba, słońcem i światłem rozproszonym. */
function useDaylight() {
  const hour = useStore((s) => s.hour), north = useStore((s) => s.project.north), view = useStore((s) => s.view)
  return useMemo(() => {
    if (view === '2d') return { sky: '#e9edf0', sun: 0.9, amb: 1.5, env: 0.35, pos: [3, 30, -4] as const, color: '#ffffff', shadow: false, day: 1, low: 0 }
    const sun = sunAt(hour, north), el = sun.el, day = THREE.MathUtils.smoothstep(el, -0.1, 0.35), in_ = view === 'walk' ? 2.4 : 1, low = 1 - THREE.MathUtils.smoothstep(el, 0.05, 0.6)
    const sky = new THREE.Color('#141c2b').lerp(new THREE.Color('#d5e2ea'), day)
    if (el > -0.15) sky.lerp(new THREE.Color('#edc39c'), low * day * 0.55)
    return {
      sky: `#${sky.getHexString()}`, sun: 2.1 * day, amb: 0.1 + 0.6 * day * in_, env: 0.07 + 0.25 * day * in_,
      pos: [sun.x, sun.y, sun.z] as const, day, low, color: `#${new THREE.Color('#fff6ea').lerp(new THREE.Color('#ffb377'), low).getHexString()}`, shadow: day > 0.02,
    }
  }, [hour, view, north])
}

function Sky() {
  const { sky, env, day, low } = useDaylight(), view = useStore((s) => s.view), { gl, scene, invalidate } = useThree()
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl), rt = pm.fromScene(new RoomEnvironment(), 0.04)
    scene.environment = rt.texture
    invalidate()
    return () => { scene.environment = null; rt.dispose(); pm.dispose() }
  }, [gl, scene, invalidate])
  useEffect(() => { scene.environmentIntensity = env; invalidate() }, [env, scene, invalidate])
  return <><color attach="background" args={[sky]} />{view !== '2d' && <Backdrop day={day} low={low} />}</>
}

function Light() {
  const L = useDaylight(), rooms = useStore((s) => s.project.rooms), ref = useRef<THREE.DirectionalLight>(null)
  const { cx, cz, R } = useMemo(() => {
    const pts = rooms.flatMap((r) => r.corners), b = pts.length ? g.bounds(pts) : { x0: -4, x1: 4, z0: -4, z1: 4 }
    return { cx: (b.x0 + b.x1) / 2, cz: (b.z0 + b.z1) / 2, R: Math.min(40, Math.hypot(b.x1 - b.x0, b.z1 - b.z0) / 2 + 2) }
  }, [rooms])
  useEffect(() => {
    const l = ref.current!, c = l.shadow.camera
    l.target.position.set(cx, 0, cz); l.target.updateMatrixWorld()
    c.left = c.bottom = -R; c.right = c.top = R; c.near = 1; c.far = 90
    c.updateProjectionMatrix()
  }, [cx, cz, R])
  return (
    <>
      <hemisphereLight args={['#ffffff', '#b9b1a5', L.amb]} />
      <directionalLight ref={ref} position={[cx + L.pos[0], L.pos[1], cz + L.pos[2]]} color={L.color} intensity={L.sun} castShadow={L.shadow} shadow-mapSize={[4096, 4096]} shadow-bias={-0.0003} shadow-normalBias={0.02} shadow-radius={3} />
    </>
  )
}

function Cameras() {
  const view = useStore((s) => s.view), id = useStore((s) => s.project.id)
  const { size, camera, controls, invalidate, setFrameloop } = useThree()
  const target = useRef(new THREE.Vector3())
  const fit = () => {
    const p = useStore.getState().project, u = p.underlay, b = p.rooms.length || !u?.visible ? g.projectBounds(p) : { x0: u.x - u.w / 2, x1: u.x + u.w / 2, z0: u.z - (u.w * u.ratio) / 2, z1: u.z + (u.w * u.ratio) / 2 }, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, w = Math.max(4, b.x1 - b.x0), d = Math.max(4, b.z1 - b.z0)
    target.current.set(cx, 0, cz)
    if (view === '2d') {
      camera.position.set(cx, 60, cz)
      ;(camera as THREE.OrthographicCamera).zoom = Math.min(size.width / (w + 2.2), size.height / (d + 2.2))
      camera.updateProjectionMatrix()
    } else if (view === '3d') {
      const c = camera as THREE.PerspectiveCamera, R = Math.max(d * 1.1, w / Math.min(1.7, size.width / size.height)) * 1.25 + 2
      c.position.set(cx + R * 0.45, R * 0.92, cz + R * 0.82)
    }
    const o = controls as any
    if (o?.target) { o.target.copy(target.current); o.update() }
    invalidate()
  }
  stage.fit = fit
  stage.invalidate = invalidate
  stage.pause = (on) => setFrameloop(on ? 'never' : view === 'walk' ? 'always' : 'demand')
  useEffect(() => { if (controls && view !== 'walk') fit() }, [controls, id, camera])
  return (
    <>
      {view === '2d' ? <OrthographicCamera makeDefault position={[0, 60, 0]} near={0.1} far={120} zoom={60} /> : <PerspectiveCamera makeDefault fov={view === 'walk' ? 68 : 42} near={0.05} far={300} position={[6, 8, 9]} />}
      {view !== 'walk' && (
        <OrbitControls
          makeDefault enableDamping={false} screenSpacePanning={view === '2d'} enableRotate={view === '3d'} maxPolarAngle={view === '2d' ? 0 : Math.PI / 2 - 0.03} minPolarAngle={0} minDistance={1} maxDistance={80} minZoom={12} maxZoom={500} zoomToCursor
          mouseButtons={{ LEFT: view === '2d' ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN }}
          touches={{ ONE: view === '2d' ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }}
        />
      )}
    </>
  )
}

/** Spacer: WASD/strzałki + obracanie głowy przeciąganiem. Ściany zatrzymują, drzwi i przejścia przepuszczają. */
function Walk() {
  const { camera, gl } = useThree()
  const keys = useRef(new Set<string>()), look = useRef({ yaw: 0, pitch: 0 })
  const rooms = useStore((s) => s.project.rooms), openings = useStore((s) => s.project.openings)
  const solids = useMemo(() => {
    const edges = g.allEdges({ rooms })
    return edges.flatMap((e) => g.wallPieces(rooms, openings, edges, e)).filter((p) => p.y0 < 1.2).map((p) => p.poly)
  }, [rooms, openings])

  useEffect(() => {
    const { project, sel } = useStore.getState()
    const room = project.rooms.find((r) => r.id === sel?.id) ?? [...project.rooms].sort((a, b) => g.area(b.corners) - g.area(a.corners))[0]
    const c = room ? g.centroid(room.corners) : { x: 0, z: 0 }, far = room ? room.corners.reduce((a, b) => (g.dist(b, c) > g.dist(a, c) ? b : a)) : { x: 0, z: -1 }
    const at = g.add(c, g.sub(c, far), 0.45)
    camera.position.set(at.x, 1.62, at.z)
    look.current = { yaw: Math.atan2(-(far.x - at.x), -(far.z - at.z)), pitch: -0.12 }
    const el = gl.domElement
    let last: { x: number; y: number } | null = null
    const down = (e: PointerEvent) => { last = { x: e.clientX, y: e.clientY }; el.setPointerCapture(e.pointerId) }
    const move = (e: PointerEvent) => {
      if (!last) return
      look.current.yaw += (e.clientX - last.x) * 0.004
      look.current.pitch = THREE.MathUtils.clamp(look.current.pitch + (e.clientY - last.y) * 0.004, -1.4, 1.4)
      last = { x: e.clientX, y: e.clientY }
    }
    const up = () => { last = null }
    const kd = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,textarea,select,dialog')) return
      if (e.key === 'Escape') return useStore.getState().set({ view: '3d' })
      if (e.key.startsWith('Arrow')) e.preventDefault()
      keys.current.add(e.key.toLowerCase())
    }
    const ku = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase()), blur = () => keys.current.clear()
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up)
    addEventListener('keydown', kd); addEventListener('keyup', ku); addEventListener('blur', blur)
    stage.camera = camera; stage.gl = gl
    return () => {
      el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up)
      removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('blur', blur)
    }
  }, [camera, gl])

  useFrame((_, dt) => {
    const k = keys.current, has = (...x: string[]) => (x.some((q) => k.has(q)) ? 1 : 0)
    const f = has('w', 'arrowup') - has('s', 'arrowdown'), s = has('d') - has('a')
    look.current.yaw += (has('arrowleft', 'q') - has('arrowright', 'e')) * dt * 1.8
    camera.rotation.set(look.current.pitch, look.current.yaw, 0, 'YXZ')
    if (!f && !s) return
    const L = Math.hypot(f, s), v = (Math.min(dt, 0.05) * (k.has('shift') ? 3.2 : 1.7)) / L, { yaw } = look.current
    const d = { x: (-Math.sin(yaw) * f + Math.cos(yaw) * s) * v, z: (-Math.cos(yaw) * f - Math.sin(yaw) * s) * v }
    const free = (q: Vec2) => !solids.some((poly) => g.pointInPoly(q, poly) || poly.some((a, i) => g.distToSegment(q, a, poly[(i + 1) % poly.length]) < 0.2))
    const p = { x: camera.position.x, z: camera.position.z }
    // osobno w obu osiach, żeby ślizgać się wzdłuż ściany
    if (free({ x: p.x + d.x, z: p.z }) || !free(p)) p.x += d.x
    if (free({ x: p.x, z: p.z + d.z }) || !free(p)) p.z += d.z
    camera.position.set(p.x, 1.62, p.z)
  })
  return null
}

