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
const BARE_WOOD = '#9a9a94'
const WITHERED = new Color('#8a6a2f')
const NEW_GROWTH = new Color('#eaff4d')
const FRUIT_COLOR = '#ef4444'
/** `computeSmogOpacity` goes up to this */
const STRONGEST_BLIGHT = 0.45

/** What the indicators change about a plant */
export interface PlantHealth {
  /** Deprecated code: no leaves, whatever else is true */
  isBare: boolean
  /** Code that changes a lot: the upper leaves are fresh */
  hasNewGrowth: boolean
  /** Complex folder: how much it withers, from 0.15 to 0.45. 0 when it is healthy. */
  blight: number
  /** Exported code bears fruit */
  fruits: Clump[]
}

export const HEALTHY: PlantHealth = { isBare: false, hasNewGrowth: false, blight: 0, fruits: [] }

const hex = (color: Color) => `#${color.getHexString()}`

/** The colors of the leaves */
function leafColors(clumps: Clump[], look: PlantLook, health: PlantHealth): string[] {
  const [dark, bright] = look.clumps.map((color) => new Color(color)) as [Color, Color]
  const heights = clumps.map(({ center }) => center[1]).sort((a, b) => a - b)
  const middle = heights[Math.floor(heights.length / 2)] ?? 0
  const withering = health.blight > 0 ? 0.4 + (health.blight / STRONGEST_BLIGHT) * 0.5 : 0
  return clumps.map(({ center, shade }) => {
    const color = dark.clone().lerp(bright, shade).lerp(WITHERED, withering)
    const isFresh = health.hasNewGrowth && center[1] >= middle
    return hex(isFresh ? color.lerp(NEW_GROWTH, 0.7 + shade * 0.3) : color)
  })
}

export function toPlantItem(
  id: string,
  position: Position3D,
  look: PlantLook,
  { limbs, clumps }: Plant,
  blossoms: Clump[] = [],
  health: PlantHealth = HEALTHY
): PlantItem {
  const place = ([x, y, z]: readonly [number, number, number]): BatchInstance['position'] => [
    position.x + x,
    position.y + y,
    position.z + z,
  ]
  const toInstance = ({ center, scale }: Clump, color: string): BatchInstance => ({
    id,
    position: place(center),
    scale,
    color,
  })
  const colors = leafColors(clumps, look, health)
  const blossomColors = leafColors(blossoms, { ...look, clumps: BLOSSOM_COLORS }, HEALTHY)
  return {
    id,
    position,
    opacity: look.opacity,
    limbs: limbs.map(({ center, scale, rotation }) => ({
      id,
      position: place(center),
      scale,
      rotation,
      color: health.isBare ? BARE_WOOD : look.wood,
    })),
    clumps: [
      ...(health.isBare ? [] : clumps.map((clump, i) => toInstance(clump, colors[i] ?? look.wood))),
      ...blossoms.map((blossom, i) => toInstance(blossom, blossomColors[i] ?? look.wood)),
      ...health.fruits.map((fruit) => toInstance(fruit, FRUIT_COLOR)),
    ],
  }
}
