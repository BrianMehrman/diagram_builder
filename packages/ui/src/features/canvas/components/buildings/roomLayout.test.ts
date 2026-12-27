import { describe, it, expect } from 'vitest'
import { layoutRooms, roomFrontZ, WALL_PADDING } from './roomLayout'

/** The size of a class building of eight methods (2.5 wide and deep, 2 high for each method) */
const BOX = { width: 2.5, height: 17, depth: 2.5 }

describe('layoutRooms', () => {
  it('has no room for no method', () => {
    expect(layoutRooms(0, BOX)).toEqual([])
    expect(layoutRooms(-1, BOX)).toEqual([])
  })

  it('gives each method a room, in the order of the methods', () => {
    const rooms = layoutRooms(8, BOX)
    expect(rooms.map((room) => room.methodIndex)).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
  })

  it('stacks the rooms one to a floor, the first at the bottom, with a gap between', () => {
    const rooms = layoutRooms(8, BOX)
    for (let i = 1; i < rooms.length; i++) {
      const below = rooms[i - 1]!
      const above = rooms[i]!
      expect(above.position.y).toBeGreaterThan(below.position.y)
      expect(above.position.y - above.size.height / 2).toBeGreaterThan(
        below.position.y + below.size.height / 2
      )
    }
  })

  it('keeps every room inside the walls, whatever the number of methods', () => {
    for (const count of [1, 2, 8, 30]) {
      for (const room of layoutRooms(count, BOX)) {
        const { position: p, size: s } = room
        expect(p.x - s.width / 2).toBeGreaterThanOrEqual(-BOX.width / 2 + WALL_PADDING - 1e-9)
        expect(p.x + s.width / 2).toBeLessThanOrEqual(BOX.width / 2 - WALL_PADDING + 1e-9)
        expect(p.z - s.depth / 2).toBeGreaterThanOrEqual(-BOX.depth / 2 + WALL_PADDING - 1e-9)
        expect(p.z + s.depth / 2).toBeLessThanOrEqual(BOX.depth / 2 - WALL_PADDING + 1e-9)
        expect(p.y - s.height / 2).toBeGreaterThanOrEqual(0)
        expect(p.y + s.height / 2).toBeLessThanOrEqual(BOX.height)
      }
    }
  })

  it('fits the rooms to a building of another height than two for each method', () => {
    const rooms = layoutRooms(5, { ...BOX, height: 3 })
    expect(rooms[4]!.position.y + rooms[4]!.size.height / 2).toBeLessThanOrEqual(3)
  })

  it('leaves a corridor in front of the rooms, also for a class of one method', () => {
    const [only] = layoutRooms(1, { width: 2.5, height: 3, depth: 2.5 })
    const frontOfRoom = only!.position.z + only!.size.depth / 2
    expect(frontOfRoom).toBeCloseTo(roomFrontZ({ width: 2.5, height: 3, depth: 2.5 }))
    // A camera at the middle of the depth is not in the room
    expect(frontOfRoom).toBeLessThan(0)
    expect(2.5 / 2 - WALL_PADDING - frontOfRoom).toBeGreaterThan(0.8)
  })
})
