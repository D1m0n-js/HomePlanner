import { Line } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import * as g from '../model/geometry'
import { pickItems, useStore } from '../model/store'
import type { P3 } from '../model/types'
import { useIssues } from '../ui/useIssues'
import { cm, len3, m2, useDraft } from './stage'

const TAPE = '#ffb300', BLUE = '#2f6bff'

const v = new THREE.Vector3()
/** Etykieta HTML przypięta do punktu sceny; zwykły element DOM przesuwany w pętli rysowania. */
function Label({ at, text, title, cls = '', onClick }: { at: P3; text: string; title?: string; cls?: string; onClick?: () => void }) {
  const { gl, invalidate } = useThree(), ref = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    const el = document.createElement(onClick ? 'button' : 'div')
    el.style.visibility = 'hidden'
    gl.domElement.parentElement!.appendChild(el)
    ref.current = el
    return () => { el.remove(); ref.current = null }
  }, [gl, !!onClick])
  useLayoutEffect(() => {
    const el = ref.current!
    el.className = 'tag ' + cls
    el.replaceChildren(...(title ? [Object.assign(document.createElement('b'), { textContent: title })] : []), text)
    el.onclick = onClick ?? null
    invalidate()
  })
  useFrame(({ camera, size }) => {
    const el = ref.current
    if (!el) return
    v.set(...at).project(camera)
    el.style.visibility = v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1 ? 'hidden' : 'visible'
    el.style.transform = `translate(${((v.x + 1) * size.width) / 2}px, ${((1 - v.y) * size.height) / 2}px) translate(-50%, -50%)`
  })
  return null
}

function Dim({ a, b, color, cls, onClick }: { a: P3; b: P3; color: string; cls: string; onClick?: () => void }) {
  return (
    <>
      <Line points={[a, b]} color={color} lineWidth={2.5} depthTest={false} transparent renderOrder={12} raycast={() => null} />
      {[a, b].map((p, i) => <mesh key={i} position={p} renderOrder={13} raycast={() => null}><sphereGeometry args={[0.022, 12, 8]} /><meshBasicMaterial color={color} depthTest={false} transparent /></mesh>)}
      <Label at={[(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]} cls={cls} onClick={onClick} text={cm(len3(a, b))} />
    </>
  )
}

export function Overlay() {
  const p = useStore((s) => s.project), sel = useStore((s) => s.sel), view = useStore((s) => s.view), dims = useStore((s) => s.dims), tool = useStore((s) => s.tool), placing = useStore((s) => s.placing)
  const set = useStore((s) => s.set)
  const { pts, cursor, ghost } = useDraft()
  const plan = view === '2d', top = plan ? 6 : 0.03
  const item = placing?.kind === 'item' && placing.item.x < 1e3 ? placing.item : sel?.kind === 'item' && !sel.more ? p.items.find((i) => i.id === sel.id) : undefined
  const near = useMemo(() => (item ? g.wallDistances(p, item) : []), [p, item])
  const selRoom = sel?.kind === 'room' ? sel.id : sel?.kind === 'wall' ? g.findEdge(p, sel.id)?.room.id : undefined
  const issues = useIssues((s) => s.list), calib = useStore((s) => s.calib)
  const lift = (q: P3): P3 => (plan ? [q[0], 6, q[2]] : q)

  return (
    <>
      {/* nazwy i wymiary pomieszczeń */}
      {view !== 'walk' && p.rooms.map((r) => {
        const c = g.centroid(r.corners)
        return (
          <group key={r.id}>
            {(plan || (dims && !item)) && <Label at={[c.x, top, c.z]} cls="room" title={r.name} text={m2(g.area(r.corners))} />}
            {dims && (plan || r.id === selRoom) && g.roomEdges(r).map((e) => {
              if (e.len < 0.25) return null
              const q = g.add(g.add(e.a, e.dir, e.len / 2), e.n, -0.17)
              return <Label key={e.id} at={[q.x, top, q.z]} cls={'len' + (sel?.id === e.id ? ' on' : '')} text={cm(e.len)} />
            })}
          </group>
        )
      })}

      {/* uchwyty narożników */}
      {plan && selRoom && tool === 'select' && p.rooms.find((r) => r.id === selRoom)?.corners.map((c) => (
        <mesh key={c.wall.id} position={[c.x, 5, c.z]} userData={{ pick: { kind: 'corner', id: c.wall.id } }}>
          <cylinderGeometry args={[0.075, 0.075, 0.01, 20]} /><meshBasicMaterial color={BLUE} />
        </mesh>
      ))}

      {/* odległości mebla od ścian */}
      {dims && item && near.map((d, i) => <Dim key={i} a={[d.from.x, plan ? 6 : item.y + 0.04, d.from.z]} b={[d.to.x, plan ? 6 : item.y + 0.04, d.to.z]} color={BLUE} cls="near" />)}

      {/* miarka */}
      {p.measures.map((m) => <Dim key={m.id} a={lift(m.a)} b={lift(m.b)} color={sel?.id === m.id ? BLUE : TAPE} cls={'tape' + (sel?.id === m.id ? ' on' : '')} onClick={() => set({ sel: { kind: 'measure', id: m.id } })} />)}
      {tool === 'measure' && cursor && (pts[0] ? <Dim a={lift(pts[0])} b={lift(cursor)} color={TAPE} cls="tape" /> : <mesh position={lift(cursor)} renderOrder={13} raycast={() => null}><sphereGeometry args={[0.03, 12, 8]} /><meshBasicMaterial color={TAPE} depthTest={false} transparent /></mesh>)}

      {/* skalowanie podkładu */}
      {calib && <Dim a={[calib[0].x, 6, calib[0].z]} b={[calib[1].x, 6, calib[1].z]} color={TAPE} cls="tape" />}
      {tool === 'scale' && cursor && !calib && (pts[0] ? <Dim a={lift(pts[0])} b={lift(cursor)} color={TAPE} cls="tape" /> : <mesh position={lift(cursor)} renderOrder={13} raycast={() => null}><sphereGeometry args={[0.03, 12, 8]} /><meshBasicMaterial color={TAPE} depthTest={false} transparent /></mesh>)}

      {/* uwagi do układu */}
      {plan && issues.map((i) => <Label key={i.id} at={[i.at.x, 6, i.at.z]} cls={'issue' + (i.bad ? ' bad' : '')} text="!" onClick={() => { if (i.items.length) set({ sel: pickItems(i.items) }); useStore.getState().say(i.text, i.bad) }} />)}

      {/* zaznaczanie obszarem */}
      {tool === 'area' && pts[0] && cursor && <Line points={[[pts[0][0], top, pts[0][2]], [cursor[0], top, pts[0][2]], [cursor[0], top, cursor[2]], [pts[0][0], top, cursor[2]], [pts[0][0], top, pts[0][2]]]} color={BLUE} lineWidth={2} dashed dashSize={0.12} gapSize={0.08} depthTest={false} transparent renderOrder={12} />}

      {/* rysowanie pomieszczeń */}
      {tool === 'rect' && pts[0] && cursor && (() => {
        const [a, b] = [pts[0], cursor], y = plan ? 6 : 0.03
        return (
          <>
            <Line points={[[a[0], y, a[2]], [b[0], y, a[2]], [b[0], y, b[2]], [a[0], y, b[2]], [a[0], y, a[2]]]} color={BLUE} lineWidth={3} depthTest={false} transparent />
            <Label at={[(a[0] + b[0]) / 2, y, a[2]]} cls="len on" text={cm(Math.abs(a[0] - b[0]))} />
            <Label at={[a[0], y, (a[2] + b[2]) / 2]} cls="len on" text={cm(Math.abs(a[2] - b[2]))} />
            <Label at={[(a[0] + b[0]) / 2, y, (a[2] + b[2]) / 2]} cls="room" text={m2(Math.abs((a[0] - b[0]) * (a[2] - b[2])))} />
          </>
        )
      })()}
      {tool === 'poly' && cursor && (
        <>
          {pts.length > 0 && <Line points={[...pts, cursor].map((q): P3 => [q[0], plan ? 6 : 0.03, q[2]])} color={BLUE} lineWidth={3} depthTest={false} transparent />}
          {[...pts, cursor].map((q, i) => <mesh key={i} position={[q[0], plan ? 6 : 0.03, q[2]]}><cylinderGeometry args={[0.06, 0.06, 0.01, 16]} /><meshBasicMaterial color={i === 0 && pts.length > 2 ? TAPE : BLUE} depthTest={false} transparent /></mesh>)}
          {pts.length > 0 && <Label at={[(pts[pts.length - 1][0] + cursor[0]) / 2, plan ? 6 : 0.03, (pts[pts.length - 1][2] + cursor[2]) / 2]} cls="len on" text={cm(len3(pts[pts.length - 1], cursor))} />}
        </>
      )}

      {/* podgląd wstawianego otworu */}
      {ghost && <mesh position={[ghost.x, ghost.y + ghost.h / 2, ghost.z]} rotation-y={ghost.rot} renderOrder={11}><boxGeometry args={[ghost.w, ghost.h, ghost.t + 0.06]} /><meshBasicMaterial color={BLUE} transparent opacity={0.5} depthTest={false} /></mesh>}
    </>
  )
}
