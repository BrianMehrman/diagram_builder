import { useCanvasStore } from '../store'
import { CityBlocks } from '../layouts/city/CityBlocks'
import { CitySky } from '../layouts/city/CitySky'
import { CityAtmosphere } from '../layouts/city/CityAtmosphere'
import { CityUnderground } from '../components/CityUnderground'
import { GroundPlane } from '../views/GroundPlane'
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

/** `gardener` points to the architect skin until the real one exists (story 13-9). */
export const skins: Record<SkinId, SceneSkin> = {
  architect: architectSkin,
  gardener: architectSkin,
}

/** The active skin. Selects the primitive id, then looks the skin up. */
export function useSkin(): SceneSkin {
  const activeSkin = useCanvasStore((s) => s.activeSkin)
  return skins[activeSkin]
}
