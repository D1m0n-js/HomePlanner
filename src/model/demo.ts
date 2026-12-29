import { resolve } from '../catalog/items'
import { rectCorners } from './geometry'
import { emptyProject, newOpening } from './store'
import type { Item, Opening, Project, Room, RoomType } from './types'
import { ROOM_TYPES, uid } from './types'

/** Przykładowe mieszkanie pokazywane przy pierwszym uruchomieniu. */
export function demoProject(): Project {
  const p = emptyProject('Przykładowe mieszkanie 60 m²')
  const room = (type: RoomType, name: string, x: number, z: number, w: number, d: number, t: number[], over: Partial<Room> = {}) => {
    const k = ROOM_TYPES[type]
    const r: Room = { id: uid(), name, type, corners: rectCorners(x, z, w, d, t), height: 2.6, wallFinish: { color: k.color, tex: k.tiles, texHeight: k.tiles ? 1.2 : undefined }, floor: { tex: k.floor, rot: 0, scale: 1 }, skirting: !k.tiles, ...over }
    p.rooms.push(r)
    return r
  }
  const E = 0.3, N = 0.12
  const living = room('living', 'Salon', 0, 0, 5.2, 4.4, [E, N, N, E], { floor: { tex: 'herring-oak', rot: 0, scale: 1 } })
  const kitchen = room('kitchen', 'Kuchnia', 5.32, 0, 3.2, 2.9, [E, E, N, N])
  const hall = room('hall', 'Przedpokój', 5.32, 3.02, 3.2, 1.38, [N, E, N, N])
  const bath = room('bathroom', 'Łazienka', 5.32, 4.52, 3.2, 2.38, [N, E, E, N], { floor: { tex: 'hex-mix', rot: 0, scale: 1 } })
  const bed = room('bedroom', 'Sypialnia', 0, 4.52, 5.2, 3.28, [N, N, E, E], { floor: { tex: 'oak-natural', rot: 0, scale: 1 } })
  bed.corners[3].wall.finish = { color: '#4e6a68' }
  kitchen.corners[0].wall.finish = { color: '#f4f4f1', tex: 'metro-white', texHeight: 1.5 }

  const op = (r: Room, wall: number, type: string, offset: number, over: Partial<Opening> = {}) => p.openings.push({ ...newOpening(type, r.corners[wall].wall.id, offset), ...over })
  op(living, 0, 'win-3', 3.75)
  op(living, 3, 'win-terrace', 2.2)
  op(living, 1, 'pass', 1.6, { w: 1.4 })
  op(living, 1, 'door-glass', 3.72, { hinge: 'r' })
  op(living, 2, 'door', 0.75, { swing: 'out', hinge: 'r' })
  op(kitchen, 1, 'win-2', 1.75, { w: 1.2, h: 1.2, sill: 1.05 })
  op(hall, 1, 'door-entry', 0.7)
  op(hall, 2, 'door', 2.6, { hinge: 'r', swing: 'out' })
  op(bed, 2, 'win-3', 2.6)
  op(bath, 1, 'win-small', 0.55)

  const put = (ref: string, x: number, z: number, rot = 0, o: Partial<Item> & { size?: number } = {}) => {
    const { size = 0, ...rest } = o, r = resolve(ref), [w, d, h] = r.sizes[size]
    const y = r.mount === 'ceiling' ? 2.6 - h / 100 : r.elev / 100
    p.items.push({ id: uid(), ref, x, z, y, rot: (rot * Math.PI) / 180, w: w / 100, d: d / 100, h: h / 100, ...rest })
  }
  // salon
  put('ikea-kivik', 1.75, 3.92, 180); put('ikea-stoense', 1.75, 2.55, 90, { size: 1, colors: { fabric: '#c9c2b4', front: '#c9c2b4' } }); put('std-coffee-round', 1.75, 2.45)
  put('ikea-besta-tv', 1.35, 0.21); put('std-tv55', 1.35, 0.2, 0, { y: 0.38 }); put('std-plant', 0.42, 3.95)
  put('ikea-lisabo', 3.95, 1.75, 90); for (const [dx, r] of [[-0.62, 90], [0.62, -90]]) for (const dz of [-0.32, 0.32]) put('std-shell', 3.95 + dx, 1.75 + dz, r)
  put('std-l-dome', 3.95, 1.75, 0, { on: true }); put('ikea-billy', 3.5, 4.26, 180); put('std-l-arc', 0.75, 3.15, 0, { on: true, x: 0.72 }); put('std-picture-w', 1.75, 4.385, 180, { y: 1.35 })
  // kuchnia
  const front = { front: '#4e6a68' }
  put('ikea-metod-tallf', 8.22, 0.31, 0, { colors: front }); put('ikea-metod-sink', 7.62, 0.315, 0, { colors: front }); put('ikea-metod-dish', 7.02, 0.315, 0, { colors: front })
  put('ikea-metod-hob', 6.42, 0.315); put('ikea-metod-draw', 5.92, 0.315, 0, { size: 1, colors: front }); put('ikea-almaren', 7.62, 0.12, 0, { y: 0.92 })
  put('ikea-metod-wall', 7.62, 0.195); put('ikea-metod-wall', 7.02, 0.195); put('std-hood', 6.42, 0.24); put('ikea-metod-wall1', 5.92, 0.195)
  put('std-kettle', 5.9, 0.3, 0, { y: 0.92 }); put('std-l-spots', 6.9, 1.6, 0, { on: true })
  // przedpokój
  put('ikea-hemnes-shoe', 7.2, 3.17); put('std-hooks', 6.2, 3.07); put('std-l-ceil', 6.9, 3.7, 0, { on: true })
  // łazienka
  put('std-tub', 7.67, 6.525, 180); put('std-b-tapw', 8.42, 6.52, -90); put('std-flush', 6.05, 6.81, 180); put('std-wc-h', 6.05, 6.45, 180)
  put('ikea-tannforsen', 8.275, 5.75, -90, { colors: { front: '#4e6a68', body: '#4e6a68' }, z: 5.6 }); put('ikea-brogrund', 8.42, 5.6, -90, { y: 0.87 }); put('ikea-lindbyn', 8.5, 5.6, -90, { size: 2 })
  put('std-towel', 5.36, 5.6, 90); put('std-l-ceil', 6.9, 5.6, 0, { on: true })
  // sypialnia
  put('ikea-malm-bed', 1.05, 6.2, 90, { colors: { front: '#d9d2c4', body: 'wood:#c9a477' } }); put('std-night', 0.22, 5.05, 90); put('std-night', 0.22, 7.35, 90); put('std-l-table', 0.22, 5.05, 0, { y: 0.5, on: true })
  put('ikea-pax', 4.9, 6.79, -90, { size: 4 }); put('ikea-malm-6', 2.2, 4.76); put('std-curtain', 2.6, 7.72, 180, { w: 2.7 }); put('ikea-regolit', 2.6, 6.2, 0, { on: true }); put('ikea-stoense', 1.6, 6.2, 0, { size: 1, z: 6.2 })
  return p
}
