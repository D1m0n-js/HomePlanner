import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useReducer, useRef } from 'react'
import * as THREE from 'three'
import { buildOpening, material } from '../catalog/build'
import * as g from '../model/geometry'
import { hasLedge, ledgeOf, openingType } from '../model/openings'
import { useStore } from '../model/store'
import type { Opening, Room, Vec2 } from '../model/types'
import { buildWalls, ceilingGeo, floorGeo, paintMaterial, texMaterial, type WallGeo } from './geo'
import { useDraft } from './stage'

const capMat = new THREE.MeshStandardMaterial({ color: '#2b343b', roughness: 0.9 })
const partMat = new THREE.MeshStandardMaterial({ color: '#8b98a3', roughness: 0.9 })
const ceilMat = new THREE.MeshStandardMaterial({ color: '#fafafa', roughness: 1 })
const shadeMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
const selMat = new THREE.MeshBasicMaterial({ color: '#2f6bff', transparent: true, opacity: 0.28, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
const hotMat = new THREE.MeshBasicMaterial({ color: '#ffb300', transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })

export function Rooms() {
  const rooms = useStore((s) => s.project.rooms), openings = useStore((s) => s.project.openings), exterior = useStore((s) => s.project.exterior)
  const view = useStore((s) => s.view), wallMode = useStore((s) => s.wallMode), sel = useStore((s) => (s.view === 'walk' ? null : s.sel)), library = useStore((s) => s.library)
  const hover = useDraft((s) => s.hover), hits = useDraft((s) => s.hits)
  const [tick, bump] = useReducer((n: number) => n + 1, 0)
  useEffect(() => { addEventListener('texture-ready', bump); return () => removeEventListener('texture-ready', bump) }, [])

  const plan = view === '2d', low = view === '3d' && wallMode === 'low'
  const walls = useMemo(() => buildWalls(rooms, openings, low ? 1.05 : 99, plan), [rooms, openings, low, plan, library, tick])
  useEffect(() => () => walls.forEach((w) => [w.body, w.cap, w.paint, w.tiled, w.band, w.skirting].forEach((x) => x.dispose())), [walls])

  const doors = useMemo(() => g.doorFloors(rooms, openings), [rooms, openings])

  const refs = useRef(new Map<string, THREE.Group>()), opRefs = useRef(new Map<string, THREE.Group>())
  // pomieszczenie, nad którym trwa praca: odsłaniamy także ściany wspólne z sąsiadami
  const focus = useStore((s) => {
    if (!s.sel || s.view !== '3d') return undefined
    const it = s.sel.kind === 'item' ? s.project.items.find((i) => i.id === s.sel!.id) : undefined
    return it ? g.roomAt(s.project.rooms, it)?.id : s.sel.kind === 'room' ? s.sel.id : undefined
  })
  // widok „domku dla lalek”: ściany zewnętrzne zasłaniające wnętrze znikają
  useFrame(({ camera }) => {
    const auto = view === '3d' && wallMode === 'auto', seen = new Set<string>()
    for (const w of walls) {
      const o = refs.current.get(w.id)
      if (!o) continue
      const side = (camera.position.x - w.mid.x) * w.n.x + (camera.position.z - w.mid.z) * w.n.z
      o.visible = !auto || w.low || (side <= 0.01 && !(focus && w.across.includes(focus)))
      if (o.visible) w.cuts.forEach((c) => seen.add(c))
    }
    for (const [id, o] of opRefs.current) o.visible = !low && seen.has(id)
  })

  return (
    <>
      {rooms.map((r) => <Floor key={r.id} room={r} doors={doors.get(r.id)} selected={sel?.kind === 'room' && sel.id === r.id} tick={tick} ceiling={view === 'walk'} />)}
      {walls.map((w) => (
        <group key={w.id} ref={(o) => { o ? refs.current.set(w.id, o) : refs.current.delete(w.id) }} userData={{ pick: { kind: 'wall', id: w.id } }}>
          <WallMesh w={w} exterior={exterior} mark={hover === w.id || hits.includes(w.id) ? 'hot' : sel?.kind === 'wall' && sel.id === w.id ? 'sel' : null} plan={plan} />
        </group>
      ))}
      {openings.map((o) => (
        <group key={o.id} ref={(x) => { x ? opRefs.current.set(o.id, x) : opRefs.current.delete(o.id) }} userData={{ pick: { kind: 'opening', id: o.id } }}>
          <OpeningMesh o={o} rooms={rooms} plan={plan} selected={sel?.kind === 'opening' && sel.id === o.id} />
        </group>
      ))}
    </>
  )
}

const skirtMaterial = (c: string) => (c.startsWith('tex:') ? texMaterial(c.slice(4)) : c.startsWith('wood:') ? material('matte', c) : paintMaterial(c))

function WallMesh({ w, exterior, mark, plan }: { w: WallGeo; exterior: string; mark: 'hot' | 'sel' | null; plan: boolean }) {
  const has = (b: THREE.BufferGeometry) => b.attributes.position.count > 0
  return (
    <>
      {has(w.body) && <mesh geometry={w.body} material={plan ? partMat : paintMaterial(exterior)} castShadow receiveShadow />}
      {has(w.cap) && <mesh geometry={w.cap} material={capMat} />}
      {has(w.paint) && <mesh geometry={w.paint} material={paintMaterial(w.finish.color)} receiveShadow />}
      {has(w.tiled) && w.finish.tex && <mesh geometry={w.tiled} material={texMaterial(w.finish.tex)} receiveShadow />}
      {has(w.band) && <mesh geometry={w.band} material={paintMaterial(w.bandColor)} receiveShadow />}
      {has(w.skirting) && <mesh geometry={w.skirting} material={skirtMaterial(w.skirtColor)} receiveShadow />}
      {mark && (plan ? [w.cap, w.body] : [w.paint, w.tiled, w.band, w.cap]).map((b, i) => has(b) && <mesh key={i} geometry={b} material={mark === 'hot' ? hotMat : selMat} renderOrder={2} />)}
    </>
  )
}

function Floor({ room, doors, selected, tick, ceiling }: { room: Room; doors?: Vec2[][]; selected: boolean; tick: number; ceiling: boolean }) {
  const library = useStore((s) => s.library)
  const floor = useMemo(() => floorGeo(room, doors), [room.corners, room.floor, doors, tick, library]), ceil = useMemo(() => ceilingGeo(room), [room.corners, room.height])
  useEffect(() => () => floor.dispose(), [floor])
  useEffect(() => () => ceil.dispose(), [ceil])
  return (
    <group userData={{ pick: { kind: 'room', id: room.id } }}>
      <mesh geometry={floor} material={texMaterial(room.floor.tex)} receiveShadow />
      {selected && <mesh geometry={floor} material={selMat} position-y={0.004} renderOrder={2} />}
      {/* sufit jest jednostronny: widać go tylko od środka */}
      <mesh geometry={ceil} material={ceilMat} castShadow={ceiling} visible={ceiling} />
      {/* wyżej położony cień stropu: bez niego tolerancja cieni zostawia pod sufitem jasny pasek */}
      <mesh geometry={ceil} material={shadeMat} position-y={0.2} castShadow visible={ceiling} raycast={() => null} />
    </group>
  )
}

export function openingFrame(rooms: Room[], o: Pick<Opening, 'wallId' | 'offset' | 'sill'>) {
  const e = g.findEdge({ rooms }, o.wallId)
  if (!e) return null
  const t = g.thicknessAt(g.allEdges({ rooms }), e, o.offset)
  const p = g.add(g.add(e.a, e.dir, o.offset), e.n, t / 2)
  return { x: p.x, z: p.z, y: Math.max(0, o.sill), t, rot: Math.atan2(-e.dir.z, e.dir.x), e }
}

function OpeningMesh({ o, rooms, plan, selected }: { o: Opening; rooms: Room[]; plan: boolean; selected: boolean }) {
  const f = openingFrame(rooms, o), type = openingType(o.type)
  const t = f?.t ?? 0.1
  const model = useMemo(() => buildOpening({ ...type, w: o.w, h: o.h, t, color: o.color, hinge: o.hinge, swing: o.swing, open: o.open, sill: o.sill, ledge: hasLedge(o) ? ledgeOf(o) : null }), [type, o.w, o.h, t, o.color, o.hinge, o.swing, o.open, o.sill, o.ledge])
  useEffect(() => () => model.traverse((m) => (m as THREE.Mesh).geometry?.dispose()), [model])
  if (!f) return null
  return (
    <group position={[f.x, 0, f.z]} rotation-y={f.rot}>
      {plan ? <PlanSymbol o={o} t={t} selected={selected} y={f.e.room.height + 0.01} /> : <primitive object={model} position-y={f.y} />}
      {selected && !plan && <mesh position={[0, f.y + o.h / 2, 0]} material={selMat}><boxGeometry args={[o.w + 0.02, o.h + 0.02, t + 0.04]} /></mesh>}
    </group>
  )
}

const ink = new THREE.MeshBasicMaterial({ color: '#17212b' }), inkSel = new THREE.MeshBasicMaterial({ color: '#2f6bff' }), paper = new THREE.MeshBasicMaterial({ color: '#ffffff' }), pane = new THREE.MeshBasicMaterial({ color: '#7fb0d8' })

/** Symbole architektoniczne w rzucie: łuk otwierania drzwi, podwójna linia szyby. */
function PlanSymbol({ o, t, selected, y }: { o: Opening; t: number; selected: boolean; y: number }) {
  const type = openingType(o.type), line = selected ? inkSel : ink
  const arc = useMemo(() => {
    const lw = (o.w - (type.side ?? 0)) / Math.max(1, type.leaves) / (type.fold ? 2 : 1)
    return new THREE.RingGeometry(lw - 0.012, lw + 0.012, 32, 1, 0, Math.PI / 2).rotateX(Math.PI / 2)
  }, [o.w, type])
  const bar = (k: string, x: number, z: number, w: number, d: number, m: THREE.Material, dy = 0) => <mesh key={k} position={[x, y + dy, z]} material={m}><boxGeometry args={[w, 0.004, d]} /></mesh>
  const s = o.swing === 'in' ? 1 : -1
  return (
    <>
      {/* przez drzwi i przejścia widać podłogę, okno zakrywa ścianę bielą; niewidoczne pole służy do klikania */}
      {bar('bg', 0, 0, o.w, t, type.kind === 'window' || o.sill > 0.02 ? paper : shadeMat)}
      {[-1, 1].map((k) => bar('j' + k, k * (o.w / 2 - 0.012), 0, 0.024, t, line, 0.004))}
      {type.kind === 'window' && [-1, 1].map((k) => bar('w' + k, 0, k * (t / 2 - 0.012), o.w, 0.024, line, 0.004))}
      {type.kind === 'window' && bar('g', 0, 0, o.w, 0.03, selected ? inkSel : pane, 0.004)}
      {hasLedge(o) && (() => { const l = ledgeOf(o); return bar('le', 0, t / 2 + l.out / 2, o.w + 2 * l.side, l.out, selected ? inkSel : pane, 0.002) })()}
      {type.side && bar('sd', (o.hinge === 'l' ? 1 : -1) * (o.w / 2 - type.side / 2), 0, type.side, 0.03, pane, 0.004)}
      {type.kind === 'door' && type.slide && type.leaves === 1 && bar('sl', o.w * (type.pocket ? 0.6 : 0.3) * (o.hinge === 'l' ? -1 : 1), type.pocket ? 0 : s * (t / 2 + 0.03), o.w, 0.04, type.pocket ? pane : line, 0.004)}
      {type.kind === 'door' && type.slide && type.leaves === 2 && [-1, 1].map((k) => bar('sl' + k, k * o.w * 0.4, s * (t / 2 + 0.03), o.w / 2, 0.04, line, 0.004))}
      {type.kind === 'door' && !type.slide && Array.from({ length: type.leaves }, (_, i) => {
        const left = type.leaves === 2 ? i === 0 : o.hinge === 'l', d = left ? 1 : -1, lw = (o.w - (type.side ?? 0)) / type.leaves / (type.fold ? 2 : 1)
        return (
          <group key={i} position={[(-d * o.w) / 2, y + 0.004, (s * t) / 2]}>
            <mesh position={[d * 0.018, 0, (s * lw) / 2]} material={line}><boxGeometry args={[0.036, 0.004, lw]} /></mesh>
            <mesh geometry={arc} material={line} scale={[d, 1, s]} material-side={THREE.DoubleSide} />
          </group>
        )
      })}
    </>
  )
}
