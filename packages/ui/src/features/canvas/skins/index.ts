import { useCanvasStore } from '../store'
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
import type { SceneSkin, SkinId } from './types'

export type { SceneSkin, SkinId } from './types'

export const architectSkin: SceneSkin = {
  id: 'architect',
  label: 'Architect',
  Structures: CityBlocks,
  Overhead: CitySky,
  Underground: CityUnderground,
  Atmosphere: CityAtmosphere,
  Ground: GroundPlane,
}

export const gardenerSkin: SceneSkin = {
  id: 'gardener',
  label: 'Gardener',
  Structures: GardenerStructures,
  Overhead: GardenerOverhead,
  Underground: GardenerUnderground,
  Atmosphere: GardenerAtmosphere,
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
