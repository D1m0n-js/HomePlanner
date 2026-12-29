import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { stage } from './stage'

/* Dokładny obraz sceny: wiele klatek z przesuniętym światłem i kamerą uśrednionych w jedną. */

/** `inside`: kamera we wnętrzu z sufitem, światło dzienne wchodzi oknami. */
export interface RenderOpts { w: number; h: number; samples: number; inside: boolean; onProgress: (k: number) => void; stopped: () => boolean }

const VERT = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'
const MIX = 'precision highp float; uniform sampler2D a, b; uniform float k; varying vec2 v; void main(){ vec3 s = min(texture2D(b, v).rgb, vec3(24.0)); gl_FragColor = vec4(mix(texture2D(a, v).rgb, s, k), 1.0); }'
// to samo mapowanie tonów co na ekranie (NeutralToneMapping), potem sRGB
const OUT = `precision highp float; uniform sampler2D a; varying vec2 v;
vec3 neutral(vec3 c){ const float S = 0.76; const float D = 0.15; float x = min(c.r, min(c.g, c.b)); float o = x < 0.08 ? x - 6.25 * x * x : 0.04; c -= o; float p = max(c.r, max(c.g, c.b)); if (p < S) return c; float d = 1.0 - S; float n = 1.0 - d * d / (p + d - S); c *= n / p; float g = 1.0 - 1.0 / (D * (p - n) + 1.0); return mix(c, vec3(n), g); }
void main(){ vec3 c = clamp(neutral(texture2D(a, v).rgb), 0.0, 1.0); gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)), 1.0); }`

const halton = (i: number, b: number) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b) } return r }

export async function renderImage({ w, h, samples, inside, onProgress, stopped }: RenderOpts): Promise<HTMLCanvasElement | null> {
  const { gl, scene, camera } = stage
  if (!gl || !scene || !(camera instanceof THREE.PerspectiveCamera)) throw new Error('Obraz można zrobić w widoku 3D albo podczas spaceru.')
  const cam = camera.clone()
  cam.aspect = w / h; cam.updateProjectionMatrix(); cam.updateMatrixWorld()

  // pomocnicze linie, siatka i podkład nie należą do obrazu
  const hidden: THREE.Object3D[] = [], points: THREE.PointLight[] = []
  let sun: THREE.DirectionalLight | undefined, hemi: THREE.HemisphereLight | undefined
  scene.traverseVisible((o: any) => {
    if (o.isPointLight) points.push(o)
    else if (o.isDirectionalLight) sun = o
    else if (o.isHemisphereLight) hemi = o
    else if (o.isMesh && (o.renderOrder >= 5 || o.material?.uniforms?.cellSize)) hidden.push(o)
  })
  if (!sun || !hemi) throw new Error('Scena nie jest jeszcze gotowa.')
  const sun0 = sun.position.clone(), bias0 = [sun.shadow.bias, sun.shadow.normalBias], hemi0 = hemi.intensity, env0 = scene.environmentIntensity, lamps = points.map((p) => ({ p, i: p.intensity, pos: p.position.clone() }))
  const target = sun.target.position, sc = sun.shadow.camera, dir = sun0.clone().sub(target), dist = dir.length(), side = new THREE.Vector3(0, 1, 0).cross(dir).normalize(), up = dir.clone().normalize().cross(side)

  // część światła rozproszonego zastępuje kopuła nieba z cieniami: stąd miękkie zacienienie w kątach
  const sky = new THREE.DirectionalLight('#f4f8ff', hemi0 * (inside ? 3.4 : 1.5))
  sky.castShadow = true
  sky.shadow.mapSize.set(2048, 2048); sky.shadow.bias = -0.00004; sky.shadow.normalBias = 0.012
  Object.assign(sky.shadow.camera, { left: sc.left, right: sc.right, top: sc.top, bottom: sc.bottom, near: 1, far: 90 })
  sky.target.position.copy(target)

  const F = { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false } as const
  const shot = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 }), acc = [new THREE.WebGLRenderTarget(w, h, F), new THREE.WebGLRenderTarget(w, h, F)], out = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false })
  const mat = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false })
  const mix = mat(MIX, { a: { value: null }, b: { value: shot.texture }, k: { value: 1 } }), fin = mat(OUT, { a: { value: null } }), quad = new FullScreenQuad(mix)

  stage.pause?.(true)
  try {
    for (const o of hidden) o.visible = false
    hemi.intensity = hemi0 * (inside ? 0.42 : 0.45)
    if (inside) scene.environmentIntensity = env0 * 0.55
    // mniejsza tolerancja cieni niż na ekranie; ziarno znika w uśrednianiu, a światło nie przecieka pod sufitem
    sun.shadow.bias = -0.00004; sun.shadow.normalBias = 0.008
    scene.add(sky, sky.target)
    sky.target.updateMatrixWorld()
    for (const l of lamps) { l.p.shadow.mapSize.set(512, 512); l.p.shadow.camera.near = 0.35; l.p.shadow.bias = -0.002; l.p.shadow.normalBias = 0.03 }
    let last = performance.now()
    for (let i = 0; i < samples; i++) {
      const [a, b, c, d] = [halton(i + 1, 2), halton(i + 1, 3), halton(i + 1, 5), halton(i + 1, 7)]
      cam.setViewOffset(w, h, a - 0.5, b - 0.5, w, h)
      const r = Math.sqrt(a) * dist * 0.02, t = b * Math.PI * 2
      sun.position.copy(sun0).addScaledVector(side, Math.cos(t) * r).addScaledVector(up, Math.sin(t) * r)
      const y = inside ? 0.08 + c * 0.62 : Math.max(0.12, Math.sqrt(1 - c)), s = Math.sqrt(1 - y * y), f = d * Math.PI * 2
      sky.position.set(target.x + Math.cos(f) * s * 40, y * 40, target.z + Math.sin(f) * s * 40)
      // w każdej klatce świeci jedna lampa, za to z cieniem i mocą wszystkich
      lamps.forEach((l, k) => {
        l.p.visible = k === i % lamps.length
        l.p.castShadow = true
        l.p.intensity = l.i * lamps.length
        l.p.position.set(l.pos.x + (a - 0.5) * 0.08, l.pos.y + (d - 0.5) * 0.08, l.pos.z + (c - 0.5) * 0.08)
      })
      gl.setRenderTarget(shot)
      gl.render(scene, cam)
      mix.uniforms.a.value = acc[i % 2].texture
      mix.uniforms.k.value = 1 / (i + 1)
      gl.setRenderTarget(acc[(i + 1) % 2])
      quad.render(gl)
      if (performance.now() - last > 60 || i === 0) {
        onProgress((i + 1) / samples)
        gl.setRenderTarget(null)
        await new Promise((ok) => setTimeout(ok, 0))
        if (stopped()) return null
        last = performance.now()
      }
    }
    fin.uniforms.a.value = acc[samples % 2].texture
    quad.material = fin
    gl.setRenderTarget(out)
    quad.render(gl)
    const px = new Uint8Array(w * h * 4), cv = document.createElement('canvas'), x = cv.getContext('2d')!
    gl.readRenderTargetPixels(out, 0, 0, w, h, px)
    cv.width = w; cv.height = h
    const img = x.createImageData(w, h)
    for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4)
    x.putImageData(img, 0, 0)
    return cv
  } finally {
    gl.setRenderTarget(null)
    for (const o of hidden) o.visible = true
    hemi.intensity = hemi0
    scene.environmentIntensity = env0
    sun.position.copy(sun0)
    ;[sun.shadow.bias, sun.shadow.normalBias] = bias0
    for (const l of lamps) { l.p.visible = true; l.p.castShadow = false; l.p.intensity = l.i; l.p.position.copy(l.pos); l.p.shadow.map?.dispose(); l.p.shadow.map = null }
    scene.remove(sky, sky.target)
    sky.dispose()
    for (const x of [shot, ...acc, out, mix, fin, quad]) x.dispose()
    stage.pause?.(false)
    stage.invalidate?.()
  }
}
