import { Line } from '@react-three/drei'
import { useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { resolve } from '../catalog/items'
import { selItems, useStore } from '../model/store'
import { useIssues } from '../ui/useIssues'
import type { Item, P3 } from '../model/types'
import { customModel, itemModel } from './models'
import { stage } from './stage'

const MAX_LIGHTS = 10

const symbols = new Map<string, THREE.MeshBasicMaterial>()
/** Znak punktu instalacji na rzucie: kolor grupy i skrót. */
function symbol(sym: string, col: string) {
  const key = sym + col
  let m = symbols.get(key)
  if (!m) {
    const c = document.createElement('canvas'), x = c.getContext('2d')!
    c.width = c.height = 128
    x.beginPath(); x.arc(64, 64, 58, 0, 7); x.fillStyle = '#fff'; x.fill(); x.lineWidth = 9; x.strokeStyle = col; x.stroke()
    x.fillStyle = '#17212b'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `600 ${[0, 72, 58, 44, 36][sym.length] ?? 30}px Barlow, sans-serif`; x.fillText(sym, 64, 69)
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
    symbols.set(key, (m = new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false })))
  }
  return m
}

export function Items() {
  const items = useStore((s) => s.project.items), sel = useStore((s) => (s.view === 'walk' ? null : s.sel)), placing = useStore((s) => s.placing), hour = useStore((s) => s.hour), library = useStore((s) => s.library)
  const picked = useMemo(() => new Set(selItems(sel)), [sel]), issues = useIssues((s) => s.list), show = useStore((s) => s.view !== 'walk')
  const bad = useMemo(() => new Set(issues.filter((i) => i.bad).flatMap((i) => i.items)), [issues])
  const inst = useStore((s) => s.inst), plan = useStore((s) => s.view === '2d')
  const cut = useStore((s) => s.view === '3d' && s.wallMode === 'low')
  const dark = hour < 7.5 || hour > 17.5
  const lit = useMemo(() => new Set(items.filter((i) => i.on && resolve(i.ref).gen).slice(0, MAX_LIGHTS).map((i) => i.id)), [items])
  return (
    <>
      {items.filter((it) => inst || picked.has(it.id) || resolve(it.ref).gen !== 'inst').filter((it) => !cut || it.y < 1 || resolve(it.ref).mount !== 'wall' || picked.has(it.id)).map((it) => <ItemMesh key={it.id} it={it} lib={library} selected={picked.has(it.id)} plan={plan} many={picked.size > 1} bad={show && bad.has(it.id)} light={lit.has(it.id) ? (dark ? 0.8 : 0.12) : 0} />)}
      {placing?.kind === 'item' && placing.item.x < 1e3 && <ItemMesh it={placing.item} lib={library} selected plan={plan} light={0} ghost />}
    </>
  )
}

function ItemMesh({ it, selected, bad, many, plan, light, ghost }: { it: Item; lib: unknown; selected: boolean; bad?: boolean; many?: boolean; plan: boolean; light: number; ghost?: boolean }) {
  const r = resolve(it.ref), custom = r.custom?.model ? r.custom : undefined
  const [ext, setExt] = useState<THREE.Object3D | null>(null)
  useEffect(() => {
    if (!custom) return setExt(null)
    let live = true
    customModel(custom).then((o) => { if (live) { setExt(o.clone()); stage.invalidate?.() } }).catch(() => useStore.getState().say(`Nie udało się wczytać modelu „${custom.name}”.`, true))
    return () => { live = false }
  }, [custom])
  const own = useMemo(() => (custom ? null : itemModel(it)), [custom, it.ref, it.w, it.d, it.h, it.colors, it.on, it.p, r.custom])
  return (
    <group position={[it.x, it.y, it.z]} rotation-y={it.rot} userData={ghost ? {} : { pick: { kind: 'item', id: it.id } }}>
      {custom ? ext && <primitive object={ext} scale={[it.w, it.h, it.d]} /> : <primitive object={own!} />}
      {plan && r.gen === 'inst' && (
        <mesh position={[0, 7 - it.y, r.mount === 'wall' ? 0.15 : 0]} rotation={[-Math.PI / 2, 0, -it.rot]} material={symbol(r.p.sym, r.p.col)}><planeGeometry args={[0.24, 0.24]} /></mesh>
      )}
      {(selected || bad) && <Bounds w={it.w} h={it.h} d={it.d} color={selected ? '#2f6bff' : '#d93a2f'} many={many && !bad} />}
      {light > 0 && own?.userData.lights?.map((l: { p: P3; power: number }, i: number) => <pointLight key={i} position={l.p} color="#ffd9a3" intensity={l.power * light * 1.7} distance={9} decay={1.6} />)}
    </group>
  )
}

/** Ramka zaznaczenia ze strzałką wskazującą przód mebla. */
function Bounds({ w, h, d, color, many }: { w: number; h: number; d: number; color: string; many?: boolean }) {
  const [x, y, z] = [w / 2 + 0.006, h + 0.006, d / 2 + 0.006]
  const pts: P3[] = [[-x, 0, -z], [x, 0, -z], [x, 0, z], [-x, 0, z], [-x, 0, -z], [-x, y, -z], [x, y, -z], [x, y, z], [-x, y, z], [-x, y, -z]]
  const seg: P3[][] = many ? [[[-x, y, -z], [x, y, -z], [x, y, z], [-x, y, z], [-x, y, -z]]] : [pts, [[x, 0, -z], [x, y, -z]], [[x, 0, z], [x, y, z]], [[-x, 0, z], [-x, y, z]], [[-0.07, y, z + 0.05], [0, y, z + 0.13], [0.07, y, z + 0.05]]]
  return <>{seg.map((p, i) => <Line key={i} points={p} color={color} lineWidth={2} depthTest={false} renderOrder={10} transparent raycast={() => null} />)}</>
}
