import { ABSTRACT_OPACITY } from '../../views/heightUtils'
import type { IVMNode } from '../../../../shared/types'
import { pickColor } from '../../components/districtGroundUtils'

export type PlantKind =
  | 'tree'
  | 'oldGrowth'
  | 'abstract'
  | 'birch'
  | 'sapling'
  | 'mound'
  | 'stones'
  | 'standingStone'

export interface PlantLook {
  wood: string
  /** The darkest and the brightest color of the clumps */
  clumps: readonly [string, string]
  opacity: number
}

export const PLANT_LOOKS: Record<PlantKind, PlantLook> = {
  tree: { wood: '#6b4f3a', clumps: ['#357a48', '#5cb36f'], opacity: 1 },
  oldGrowth: { wood: '#a0673a', clumps: ['#2c6b3a', '#7fa844'], opacity: 1 },
  abstract: { wood: '#8b8fa8', clumps: ['#7f8fc4', '#b1bdea'], opacity: ABSTRACT_OPACITY },
  birch: { wood: '#e8e4d8', clumps: ['#a9cfa0', '#dcefc8'], opacity: 1 },
  sapling: { wood: '#7a6242', clumps: ['#7cc242', '#b5e36b'], opacity: 1 },
  mound: { wood: '#6b4f3a', clumps: ['#6e4f2c', '#94703f'], opacity: 1 },
  stones: { wood: '#6b4f3a', clumps: ['#77708f', '#a7a1bd'], opacity: 1 },
  standingStone: { wood: '#6b4f3a', clumps: ['#7c8894', '#a3aeb9'], opacity: 1 },
}

/** The same size as the city's buildings for external libraries */
export const STANDING_STONE = { width: 1.2, height: 2 }

/** Standing stones of a known kind of service have its color */
const SERVICE_COLORS: Record<string, string> = {
  database: '#4f86b8',
  api: '#4fa7a0',
  queue: '#c08a3e',
  cache: '#b8604f',
  auth: '#a7893f',
  logging: '#8a78b0',
  filesystem: '#8a78b0',
}

export function plantKind(node: IVMNode, isBaseClass: boolean): PlantKind {
  if (node.metadata.properties?.isExternal === true) return 'standingStone'
  if (node.metadata.properties?.isAbstract === true) return 'abstract'
  switch (node.type) {
    case 'interface':
      return 'birch'
    case 'function':
      return 'sapling'
    case 'variable':
      return 'mound'
    case 'enum':
      return 'stones'
    default:
      return isBaseClass ? 'oldGrowth' : 'tree'
  }
}

/** Kinds with leaves: the indicators mark these, as the city marks the same nodes' buildings */
const LEAFY: ReadonlySet<PlantKind> = new Set(['tree', 'oldGrowth', 'abstract', 'birch', 'sapling'])
export const isLeafy = (kind: PlantKind) => LEAFY.has(kind)

export function plantLook(node: IVMNode, kind: PlantKind): PlantLook {
  const look = PLANT_LOOKS[kind]
  const service = SERVICE_COLORS[String(node.metadata.properties?.infrastructureType)]
  return kind === 'standingStone' && service ? { ...look, clumps: [service, service] } : look
}

export const SOILS = ['#4f6b3a', '#5d6b34', '#3f6b45', '#6b5c36', '#466b52', '#70663a'] as const

/** Soil of a folder. Like the city's district colors it depends on the name only. */
export const getSoilColor = (districtId: string): string => pickColor(districtId, SOILS)

/** Soil of a file: dug earth, so that the bed stands out from the folder around it */
export const BED_COLOR = '#a07a4c'

/** By edge type */
export const VINE_COLORS = { calls: '#a3d65c', composes: '#d8a3e8' }
