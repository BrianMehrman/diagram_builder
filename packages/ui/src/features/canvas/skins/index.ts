import { useCanvasStore } from '../store'
import { ArchitectInterior } from '../components/buildings/ArchitectInterior'
import { CityBlocks } from '../layouts/city/CityBlocks'
import { CitySky } from '../layouts/city/CitySky'
import { CityAtmosphere } from '../layouts/city/CityAtmosphere'
import { CityUnderground } from '../components/CityUnderground'
import { GroundPlane } from '../views/GroundPlane'
import { GardenerAtmosphere } from './gardener/GardenerAtmosphere'
import { GardenerOverhead } from './gardener/GardenerOverhead'
import { GardenerUnderground } from './gardener/GardenerUnderground'
import { Meadow } from './gardener/Meadow'
import { GardenerStructures } from './gardener/GardenerStructures'
import { GardenerInterior } from './gardener/GardenerInterior'
import { VINE_COLORS } from './gardener/plantKinds'
import { WIRE_COLORS } from '../views/wireUtils'
import type { SceneSkin, SkinId } from './types'

export type { SceneSkin, SkinId } from './types'

export const architectSkin: SceneSkin = {
  id: 'architect',
  label: 'Architect',
  icon: '🏙',
  description: 'Show the code as a city',
  texts: {
    world: 'City',
    views: { city: 'City', building: 'Building', cell: 'Cell' },
    levels: [
      'City (clusters)',
      'Region (top containers)',
      'District (all containers)',
      'Block (structural nodes)',
      'Street (all nodes)',
    ],
    structures: 'buildings',
    structure: 'Building',
    indicators: {
      cranes: { label: 'Cranes', description: 'Construction cranes on high-churn buildings' },
      lighting: { label: 'Lighting', description: 'Test coverage lighting (bright = tested)' },
      smog: { label: 'Smog', description: 'Complexity smog over high-complexity districts' },
      deprecated: { label: 'Deprecated', description: 'Striped overlay on deprecated code' },
    },
    overhead: {
      title: 'Overhead Wires',
      calls: WIRE_COLORS.calls ?? '',
      composes: WIRE_COLORS.composes ?? '',
    },
    visibility: {
      title: 'Method Visibility',
      where: 'Floors and rooms',
      constructorLabel: 'Constructor (rooms only)',
    },
  },
  Structures: CityBlocks,
  Overhead: CitySky,
  Underground: CityUnderground,
  Atmosphere: CityAtmosphere,
  Interior: ArchitectInterior,
  Ground: GroundPlane,
}

export const gardenerSkin: SceneSkin = {
  id: 'gardener',
  label: 'Gardener',
  icon: '🌳',
  description: 'Show the code as a garden',
  texts: {
    world: 'Garden',
    views: { city: 'Garden', building: 'Plant', cell: 'Inside plant' },
    levels: [
      'Garden (clusters)',
      'Region (top containers)',
      'Bed (all containers)',
      'Row (structural nodes)',
      'Path (all nodes)',
    ],
    structures: 'plants',
    structure: 'Plant',
    indicators: {
      cranes: { label: 'New growth', description: 'Yellow leaves on code that changes a lot' },
      lighting: { label: 'Fireflies', description: 'Test coverage (more fireflies = tested)' },
      smog: { label: 'Withering', description: 'Brown leaves in high-complexity folders' },
      deprecated: { label: 'Deprecated', description: 'Bare branches on deprecated code' },
    },
    overhead: { title: 'Vines', calls: VINE_COLORS.calls, composes: VINE_COLORS.composes },
    visibility: {
      title: 'Method Visibility',
      where: 'Leaf clusters inside a tree',
      constructorLabel: 'Constructor',
    },
  },
  Structures: GardenerStructures,
  Overhead: GardenerOverhead,
  Underground: GardenerUnderground,
  Atmosphere: GardenerAtmosphere,
  Interior: GardenerInterior,
  Ground: Meadow,
}

export const skins: Record<SkinId, SceneSkin> = {
  architect: architectSkin,
  gardener: gardenerSkin,
}

/** The active skin. Selects the primitive id, then looks the skin up. */
export function useSkin(): SceneSkin {
  const activeSkin = useCanvasStore((s) => s.activeSkin)
  return skins[activeSkin]
}
