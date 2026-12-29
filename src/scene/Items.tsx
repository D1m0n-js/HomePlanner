import { Line } from '@react-three/drei'
import { useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { resolve } from '../catalog/items'
import { useStore } from '../model/store'
import type { Item, P3 } from '../model/types'
import { customModel, itemModel } from './models'
import { stage } from './stage'

const MAX_LIGHTS = 10

export function Items() {
  const items = useStore((s) => s.project.items), sel = useStore((s) => (s.view === 'walk' ? null : s.sel)), placing = useStore((s) => s.placing), hour = useStore((s) => s.hour), library = useStore((s) => s.library)
  const cut = useStore((s) => s.view === '3d' && s.wallMode === 'low')
  const dark = hour < 7.5 || hour > 17.5
  const lit = useMemo(() => new Set(items.filter((i) => i.on && resolve(i.ref).gen).slice(0, MAX_LIGHTS).map((i) => i.id)), [items])
  return (
    <>
      {items.filter((it) => !cut || it.y < 1 || resolve(it.ref).mount !== 'wall' || sel?.id === it.id).map((it) => <ItemMesh key={it.id} it={it} lib={library} selected={sel?.kind === 'item' && sel.id === it.id} light={lit.has(it.id) ? (dark ? 0.8 : 0.12) : 0} />)}
      {placing?.kind === 'item' && placing.item.x < 1e3 && <ItemMesh it={placing.item} lib={library} selected light={0} ghost />}
    </>
  )
}

function ItemMesh({ it, selected, light, ghost }: { it: Item; lib: unknown; selected: boolean; light: number; ghost?: boolean }) {
  const r = resolve(it.ref), custom = r.custom?.model ? r.custom : undefined
  const [ext, setExt] = useState<THREE.Object3D | null>(null)
  useEffect(() => {
    if (!custom) return setExt(null)
    let live = true
    customModel(custom).then((o) => { if (live) { setExt(o.clone()); stage.invalidate?.() } }).catch(() => useStore.getState().say(`Nie udało się wczytać modelu „${custom.name}”.`, true))
    return () => { live = false }
  }, [custom])
  const own = useMemo(() => (custom ? null : itemModel(it)), [custom, it.ref, it.w, it.d, it.h, it.colors, it.on, r.custom])
  return (
    <group position={[it.x, it.y, it.z]} rotation-y={it.rot} userData={ghost ? {} : { pick: { kind: 'item', id: it.id } }}>
      {custom ? ext && <primitive object={ext} scale={[it.w, it.h, it.d]} /> : <primitive object={own!} />}
      {selected && <Bounds w={it.w} h={it.h} d={it.d} />}
      {light > 0 && own?.userData.lights?.map((l: { p: P3; power: number }, i: number) => <pointLight key={i} position={l.p} color="#ffd9a3" intensity={l.power * light * 1.7} distance={9} decay={1.6} />)}
    </group>
  )
}

/** Ramka zaznaczenia ze strzałką wskazującą przód mebla. */
function Bounds({ w, h, d }: { w: number; h: number; d: number }) {
  const [x, y, z] = [w / 2 + 0.006, h + 0.006, d / 2 + 0.006]
  const pts: P3[] = [[-x, 0, -z], [x, 0, -z], [x, 0, z], [-x, 0, z], [-x, 0, -z], [-x, y, -z], [x, y, -z], [x, y, z], [-x, y, z], [-x, y, -z]]
  const seg: P3[][] = [pts, [[x, 0, -z], [x, y, -z]], [[x, 0, z], [x, y, z]], [[-x, 0, z], [-x, y, z]], [[-0.07, y, z + 0.05], [0, y, z + 0.13], [0.07, y, z + 0.05]]]
  return <>{seg.map((p, i) => <Line key={i} points={p} color="#2f6bff" lineWidth={2} depthTest={false} renderOrder={10} transparent raycast={() => null} />)}</>
}
