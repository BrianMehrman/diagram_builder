/**
 * CityView Component
 *
 * Thin composition shell that orchestrates the three sub-orchestrators:
 * - CityBlocks: ground-level rendering (buildings, districts, signs, clusters)
 * - CitySky: sky-level rendering (dependency edges)
 * - CityAtmosphere: atmospheric effects (placeholder)
 *
 * Also manages shell concerns: LodController, GroundPlane, UndergroundLayer,
 * and layer visibility conditionals.
 */

import { CityBlocks } from './CityBlocks'
import { CitySky } from './CitySky'
import { CityAtmosphere } from './CityAtmosphere'
import { GroundPlane } from '../../views/GroundPlane'
import { CityUnderground } from '../../components/CityUnderground'
import { LodController } from '../../components/LodController'
import { useCanvasStore } from '../../store'
import { useCityLayout } from './useCityLayout'
import { useCameraTiltAssist } from '../../hooks/useCameraTiltAssist'
import { useFocusEscape } from '../../hooks/useFocusEscape'
import { computeUndergroundGroundOpacity } from '../../views/heightUtils'
export function CityView() {
  const visibleLayers = useCanvasStore((s) => s.visibleLayers)
  const undergroundVisible = useCanvasStore((s) => s.citySettings.undergroundVisible)

  const { groundWidth, groundDepth, graph } = useCityLayout()

  // Tilt camera upward on node selection to reveal sky edges
  useCameraTiltAssist()

  // Escape key clears node selection and closes the radial overlay
  useFocusEscape()

  const groundOpacity = computeUndergroundGroundOpacity(undergroundVisible)

  return (
    <group name="city-view">
      {/* LOD level controller — updates lodLevel based on camera distance */}
      <LodController />

      {/* Ground plane — semi-transparent when underground pipes are visible */}
      <GroundPlane
        width={Math.max(groundWidth, 20)}
        depth={Math.max(groundDepth, 20)}
        opacity={groundOpacity}
      />

      {/* Above-ground layer: buildings, edges */}
      {visibleLayers.aboveGround && (
        <>
          <CityBlocks graph={graph} />
          <CitySky graph={graph} />
          {/* Atmospheric effects sit on the buildings, so they go with them */}
          <CityAtmosphere graph={graph} />
        </>
      )}

      {/* Underground pipes: shown by citySettings.undergroundVisible or a selection */}
      <CityUnderground graph={graph} />
    </group>
  )
}
