import { createStore, del, get, set } from 'idb-keyval'
import type { Library, Project } from './types'
import { uid } from './types'

/* Projekty i biblioteka własnych elementów żyją w IndexedDB przeglądarki. */
const db = createStore('home-arrange', 'data')

export interface ProjectMeta { id: string; name: string; updatedAt: number }

export const listProjects = async (): Promise<ProjectMeta[]> => ((await get('index', db)) as ProjectMeta[] | undefined) ?? []
export const loadProject = (id: string) => get<Project>('p:' + id, db)
export async function saveProject(p: Project) {
  await set('p:' + p.id, p, db)
  const idx = (await listProjects()).filter((m) => m.id !== p.id)
  await set('index', [{ id: p.id, name: p.name, updatedAt: p.updatedAt }, ...idx], db)
  await set('last', p.id, db)
}
export async function deleteProject(id: string) {
  await del('p:' + id, db)
  await set('index', (await listProjects()).filter((m) => m.id !== id), db)
}
export const lastProjectId = () => get<string>('last', db)
export const loadLibrary = async (): Promise<Library> => (await get<Library>('library', db)) ?? { items: [], textures: [] }
export const saveLibrary = (l: Library) => set('library', l, db)

/* ---------- eksport / import ---------- */

const FORMAT = 'home-arrange'
interface FileV1 { format: typeof FORMAT; version: 1; project: Project; library: Library }

/** Plik zawiera projekt razem z użytymi w nim własnymi meblami i teksturami. */
export function serialize(project: Project, lib: Library): string {
  const json = JSON.stringify(project)
  const used = <T extends { id: string }>(xs: T[]) => xs.filter((x) => json.includes(`"${x.id}"`))
  const file: FileV1 = { format: FORMAT, version: 1, project, library: { items: used(lib.items), textures: used(lib.textures) } }
  return JSON.stringify(file)
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

export function deserialize(text: string): { project: Project; library: Library } {
  let f: any
  try { f = JSON.parse(text) } catch { throw new Error('To nie jest plik projektu – nie udało się odczytać zawartości.') }
  if (f?.format !== FORMAT) throw new Error('To nie jest plik projektu wyeksportowany z tej aplikacji.')
  if (f.version > 1) throw new Error('Plik pochodzi z nowszej wersji aplikacji.')
  const p = f.project
  const ok = p && Array.isArray(p.rooms) && Array.isArray(p.items) && Array.isArray(p.openings) &&
    p.rooms.every((r: any) => isNum(r.height) && r.wallFinish && r.floor && Array.isArray(r.corners) && r.corners.length >= 3 && r.corners.every((c: any) => isNum(c.x) && isNum(c.z) && c.wall?.id && isNum(c.wall.thickness) && (c.wall.height === undefined || isNum(c.wall.height)))) &&
    p.items.every((i: any) => typeof i.ref === 'string' && [i.x, i.y, i.z, i.rot, i.w, i.d, i.h].every(isNum)) &&
    p.openings.every((o: any) => typeof o.wallId === 'string' && [o.offset, o.w, o.h, o.sill].every(isNum))
  if (!ok) throw new Error('Plik projektu jest uszkodzony lub niekompletny.')
  return {
    project: { ...p, id: uid(), name: String(p.name ?? 'Projekt'), exterior: p.exterior ?? '#e9e8e4', measures: Array.isArray(p.measures) ? p.measures : [], updatedAt: Date.now() },
    library: { items: f.library?.items ?? [], textures: f.library?.textures ?? [] },
  }
}

export function download(name: string, data: Blob | string, type = 'application/json') {
  const url = URL.createObjectURL(typeof data === 'string' ? new Blob([data], { type }) : data)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
export const fileName = (s: string) => s.trim().replace(/[\\/:*?"<>|]+/g, '-') || 'projekt'

export const readAsDataURL = (f: Blob) =>
  new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = () => bad(r.error); r.readAsDataURL(f) })
