import { Color } from 'three'
import type { BatchInstance } from '../../components/InstancedBatch'
import type { Position3D } from '../../../../shared/types'
import type { PlantLook } from './plantKinds'
import type { Clump, Plant } from './treeGeometry'

/** One plant, ready to be drawn together with all others */
export interface PlantItem {
  id: string
  position: Position3D
  opacity: number
  limbs: BatchInstance[]
  clumps: BatchInstance[]
}

const BLOSSOM_COLORS: PlantLook['clumps'] = ['#f472b6', '#fbcfe8']

export function toPlantItem(
  id: string,
  position: Position3D,
  look: PlantLook,
  { limbs, clumps }: Plant,
  blossoms: Clump[] = []
): PlantItem {
  const place = ([x, y, z]: readonly [number, number, number]): BatchInstance['position'] => [
    position.x + x,
    position.y + y,
    position.z + z,
  ]
  const toInstance =
    ([dark, bright]: PlantLook['clumps']) =>
    ({ center, scale, shade }: Clump): BatchInstance => ({
      id,
      position: place(center),
      scale,
      color: `#${new Color(dark).lerp(new Color(bright), shade).getHexString()}`,
    })
  return {
    id,
    position,
    opacity: look.opacity,
    limbs: limbs.map(({ center, scale, rotation }) => ({
      id,
      position: place(center),
      scale,
      rotation,
      color: look.wood,
    })),
    clumps: [...clumps.map(toInstance(look.clumps)), ...blossoms.map(toInstance(BLOSSOM_COLORS))],
  }
}
