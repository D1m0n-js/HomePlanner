import { deserialize, serialize } from './storage'
import type { Library, Project } from './types'

/* Projekt zakodowany w adresie strony (po znaku #, więc nie trafia na żaden serwer). */

const pipe = async (data: BlobPart, t: CompressionStream | DecompressionStream, max = Infinity) => {
  const rd = new Blob([data]).stream().pipeThrough(t as unknown as ReadableWritablePair<Uint8Array, Uint8Array>).getReader(), parts: Uint8Array[] = []
  let n = 0
  for (;;) {
    const { done, value } = await rd.read()
    if (done) break
    if ((n += value.length) > max) { void rd.cancel(); throw new Error('Projekt w linku jest za duży.') }
    parts.push(value)
  }
  const out = new Uint8Array(n)
  let at = 0
  for (const p of parts) { out.set(p, at); at += p.length }
  return out
}
const toB64 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') }
const fromB64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

export interface Link { code: string; dropped: string[] }

/** `media: false` pomija podkład, zdjęcia tekstur i wczytane modele, żeby link był krótki. */
export async function encodeProject(p: Project, lib: Library, media: boolean): Promise<Link> {
  const dropped: string[] = []
  let q = p, l = lib
  if (!media) {
    const json = JSON.stringify(p), used = (id: string) => json.includes(`"${id}"`) || json.includes(`tex:${id}`)
    if (p.underlay) { q = { ...p, underlay: undefined }; dropped.push('podkład z planu') }
    if (q.outside?.image) { q = { ...q, outside: { ...q.outside, bg: 'none', image: undefined } }; dropped.push('zdjęcie za oknem') }
    if (lib.textures.some((t) => used(t.id))) dropped.push('własne tekstury')
    if (lib.items.some((i) => i.model && used(i.id))) dropped.push('wczytane modele 3D')
    l = { textures: [], items: lib.items.filter((i) => !i.model) }
  }
  const text = JSON.stringify(JSON.parse(serialize(q, l)), (_, v) => (typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : v))
  return { code: toB64(await pipe(text, new CompressionStream('deflate-raw'))), dropped }
}

export async function decodeProject(code: string) {
  let text: string
  try { text = new TextDecoder().decode(await pipe(fromB64(code), new DecompressionStream('deflate-raw'), 60e6)) } catch (e) { throw e instanceof Error && e.message.startsWith('Projekt') ? e : new Error('Link do projektu jest niepełny lub uszkodzony.') }
  return deserialize(text)
}
