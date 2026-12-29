/**
 * DistrictGrounds Component
 *
 * The ground of every folder with its name on a sign. Skins differ only in the colors.
 */

import { DistrictGround } from '../../components/DistrictGround'
import { getSignVisibility, renderSign } from '../../components/signs'
import { ENTRY_DISTRICT_ID, type DistrictArcMetadata } from '../../layout/engines/radialCityLayout'
import { isRootOverflow, shownDistrictId } from '../../layout/engines/layoutKeys'
import type { DistrictLayout } from '../../layout/types'
import { useCanvasStore } from '../../store'

/** Ground extends this far past the outermost corner of the top-level plots */
const ENTRY_GROUND_MARGIN = 1
const TOP_LEVEL_LABEL = 'top-level files'

interface DistrictGroundsProps {
  districtArcs: DistrictArcMetadata[]
  districts: DistrictLayout[]
  colorOf: (districtId: string) => string
}

export function DistrictGrounds({ districtArcs, districts, colorOf }: DistrictGroundsProps) {
  const lodLevel = useCanvasStore((s) => s.lodLevel)

  return (
    <>
      {/* District ground planes (radial layout) */}
      {districtArcs.map((arc) => (
        <DistrictGround
          key={`${arc.id}-${arc.ringDepth}`}
          arcStart={arc.arcStart}
          arcEnd={arc.arcEnd}
          innerRadius={arc.innerRadius}
          outerRadius={arc.outerRadius}
          color={colorOf(shownDistrictId(arc.id))}
          label={shownDistrictId(arc.id)}
        />
      ))}

      {/* Ground under the plots of the top-most folder, like the districts have */}
      {districts.map((district) =>
        district.id === ENTRY_DISTRICT_ID ? (
          <DistrictGround
            key={`ground-${district.id}`}
            arcStart={district.arc.arcStart}
            arcEnd={district.arc.arcEnd}
            innerRadius={district.arc.innerRadius}
            outerRadius={district.arc.outerRadius + ENTRY_GROUND_MARGIN}
            color={colorOf(district.id)}
            label={TOP_LEVEL_LABEL}
          />
        ) : null
      )}

      {/* District highway signs (LOD-controlled) */}
      {districtArcs.map((arc) => {
        const midAngle = (arc.arcStart + arc.arcEnd) / 2
        const signRadius = arc.outerRadius + 1
        // The extra district of the root is named like the ground of the root
        const districtLabel = isRootOverflow(arc.id)
          ? TOP_LEVEL_LABEL
          : (arc.id ?? '').split('/').pop() || arc.id || 'district'
        return renderSign({
          key: `district-sign-${arc.id}-${arc.ringDepth}`,
          signType: 'highway',
          text: districtLabel,
          position: {
            x: Math.cos(midAngle) * signRadius,
            y: 1.5,
            z: Math.sin(midAngle) * signRadius,
          },
          visible: getSignVisibility('highway', lodLevel),
        })
      })}
    </>
  )
}
