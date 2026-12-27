/**
 * Room layout
 *
 * Where the method rooms stand inside a structure: one room per floor, the floors the same ones
 * that the colored bands of the building show, public at the bottom. The rooms lean on the back
 * wall and are shallow, so the front of the structure is a corridor: the camera can stand in
 * front of a room and look at it, and not inside it, where its faces would be invisible.
 */

/** Space between the rooms and the walls */
export const WALL_PADDING = 0.15

/** Part of the depth inside the walls that the rooms take, from the back */
export const ROOM_DEPTH_SHARE = 0.35

/** Part of a floor that a room fills; the rest is the gap between two rooms */
const ROOM_FILL = 0.8

export interface Box {
  width: number
  height: number
  depth: number
}

/** A room's place and size, local to the middle of the structure's base */
export interface RoomPlacement {
  position: { x: number; y: number; z: number }
  size: Box
  /** Index into the methods, which are in the order of the floors */
  methodIndex: number
}

export function layoutRooms(count: number, { width, height, depth }: Box): RoomPlacement[] {
  if (count <= 0) return []
  const insideDepth = depth - WALL_PADDING * 2
  const roomDepth = insideDepth * ROOM_DEPTH_SHARE
  const floor = height / count
  return Array.from({ length: count }, (_, methodIndex) => ({
    position: {
      x: 0,
      y: (methodIndex + 0.5) * floor,
      z: -insideDepth / 2 + roomDepth / 2,
    },
    size: { width: width - WALL_PADDING * 2, height: floor * ROOM_FILL, depth: roomDepth },
    methodIndex,
  }))
}

/** Where the corridor in front of the rooms begins, local to the middle of the base */
export const roomFrontZ = ({ depth }: Box): number =>
  -(depth - WALL_PADDING * 2) / 2 + (depth - WALL_PADDING * 2) * ROOM_DEPTH_SHARE
