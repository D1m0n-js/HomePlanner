import { useThree } from '@react-three/fiber'
import { useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { useStore } from '../model/store'

/**
 * Plan mieszkania pod rysunkiem. W rzucie 2D obraz jest mnożony przez to, co już narysowano,
 * więc linie planu widać także na gotowych podłogach i ścianach.
 */
export function UnderlayPlane({ plan }: { plan: boolean }) {
  const u = useStore((s) => s.project.underlay), { invalidate } = useThree(), [tex, setTex] = useState<THREE.Texture | null>(null)
  useEffect(() => {
    if (!u?.data) return setTex(null)
    let live = true
    const t = new THREE.TextureLoader().load(u.data, () => { if (live) { setTex(t); invalidate() } })
    t.anisotropy = 8
    return () => { live = false; t.dispose() }
  }, [u?.data, invalidate])
  const mat = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, k: { value: 0.6 } }, transparent: true, depthTest: !plan, depthWrite: false, toneMapped: false,
    blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor,
    vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D map; uniform float k; varying vec2 v; void main(){ vec4 t = texture2D(map, v); gl_FragColor = vec4(mix(vec3(1.0), t.rgb, k * t.a), 1.0); }',
  }), [plan])
  useEffect(() => () => mat.dispose(), [mat])
  if (!u?.visible || !tex) return null
  mat.uniforms.map.value = tex
  mat.uniforms.k.value = u.opacity
  mat.depthTest = !plan
  return <mesh position={[u.x, -0.012, u.z]} rotation={[-Math.PI / 2, 0, (u.rot * Math.PI) / 180]} renderOrder={5} raycast={() => null} material={mat}><planeGeometry args={[u.w, u.w * u.ratio]} /></mesh>
}
