/**
 * CityView Component
 *
 * Draws the world through the active skin (see `skins/`). The skin decides how each layer
 * looks; layout, camera, level of detail and layer visibility are the same for every skin
 * and stay here.
 */

import { useEffect } from 'react'
import { LodController } from '../../components/LodController'
import { useCanvasStore } from '../../store'
import { useSkin } from '../../skins'
import { InteriorHost } from './InteriorHost'
import { XRayOutlines } from './XRayOutlines'
import { useCityLayout } from './useCityLayout'
import { useSavePlacement } from './placementSync'
import { useCameraTiltAssist } from '../../hooks/useCameraTiltAssist'
import { useDerivedViewMode } from '../../hooks/useDerivedViewMode'
import { useEndChosenConnection } from '../../hooks/useEndChosenConnection'
import { useFocusEscape } from '../../hooks/useFocusEscape'
import { computeUndergroundGroundOpacity } from '../../views/heightUtils'

export function CityView() {
  const visibleLayers = useCanvasStore((s) => s.visibleLayers)
  const undergroundVisible = useCanvasStore((s) => s.citySettings.undergroundVisible)

  const { groundWidth, groundDepth, graph, placement, districts } = useCityLayout()
  useSavePlacement(graph, placement)
  const skin = useSkin()

  // What was under the pointer goes away with the skin, without telling that the pointer left
  useEffect(
    () => () => {
      useCanvasStore.getState().setHoveredNode(null)
      document.body.style.cursor = 'auto'
    },
    [skin]
  )

  // Where the camera is (over the city or inside a structure), for the HUD and for flights
  useDerivedViewMode(districts, graph)

  // Tilt camera upward on node selection to reveal sky edges
  useCameraTiltAssist()

  // Escape key clears node selection and closes the radial overlay
  useFocusEscape()

  // A connection chosen in the search ends when another node gets selected
  useEndChosenConnection()

  const groundOpacity = computeUndergroundGroundOpacity(undergroundVisible)

  return (
    <group name="city-view">
      {/* LOD level controller — updates lodLevel based on camera distance */}
      <LodController />

      {/* Ground — semi-transparent when underground pipes are visible */}
      <skin.Ground
        width={Math.max(groundWidth, 20)}
        depth={Math.max(groundDepth, 20)}
        opacity={groundOpacity}
      />

      {/* Above-ground layer */}
      {visibleLayers.aboveGround && (
        <>
          <skin.Structures graph={graph} />
          <skin.Overhead graph={graph} />
          {/* Atmospheric effects sit on the structures, so they go with them */}
          <skin.Atmosphere graph={graph} />
        </>
      )}

      {/* Underground: shown by citySettings.undergroundVisible or a selection */}
      <skin.Underground graph={graph} />

      {/* What is inside the structures near the camera (or all in x-ray mode) */}
      <InteriorHost graph={graph} />
      <XRayOutlines />
    </group>
  )
}
