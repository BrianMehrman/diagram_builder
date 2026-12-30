/**
 * Root files without room in the center (14-13)
 *
 * The center has a fixed size and cannot grow without moving every ring. A root file that does
 * not fit goes to an extra district of the root on the outermost ring (`ROOT_OVERFLOW`, then
 * `ROOT_OVERFLOW` + 2, ...). Known files stay where they are.
 *
 * A stored city has no folder for a plot, and the next import says "root" for these files again.
 * So a remembered root file is in the extra district when it lies outside the center.
 */

import { angleIn } from './engines/cityDensity'
import {
  placeFolder,
  type DistrictArea,
  type PlacedPlot,
  type PlotInput,
} from './engines/districtPlacement'
import type { Coupling } from './engines/couplingOrder'
import { isRootOverflow, ROOT_OVERFLOW } from './engines/layoutKeys'

/** Stored positions are rounded */
const TOLERANCE = 0.05

/** True when the middle of a plot is on the ring and arc of the district */
function isOnGround(area: DistrictArea, point: { x: number; z: number }): boolean {
  const radius = Math.hypot(point.x, point.z)
  const angle = angleIn(area, { ...point, size: 0, district: '' })
  return (
    radius >= area.innerRadius - TOLERANCE &&
    radius <= area.outerRadius + TOLERANCE &&
    angle <= area.arcEnd - area.arcStart + TOLERANCE / area.innerRadius
  )
}

/**
 * The root files, split by where they are remembered: in the center (`stay`), or in one of the
 * extra districts (by its id). A file without a place stays with the center.
 */
export function splitRootFiles(
  rootFiles: PlotInput[],
  remembered: ReadonlyMap<string, { x: number; z: number }>,
  areas: ReadonlyMap<string, DistrictArea>
): { stay: PlotInput[]; overflow: Map<string, PlotInput[]> } {
  const extra = [...areas].filter(([id]) => isRootOverflow(id))
  const stay: PlotInput[] = []
  const overflow = new Map<string, PlotInput[]>()
  for (const file of rootFiles) {
    const at = remembered.get(file.key)
    const home = at && extra.find(([, area]) => isOnGround(area, at))
    if (!home) {
      stay.push(file)
      continue
    }
    overflow.set(home[0], [...(overflow.get(home[0]) ?? []), file])
  }
  return { stay, overflow }
}

type RingFor = (
  files: PlotInput[],
  coupling: Coupling,
  districts: Map<string, DistrictArea>
) => { ring: { innerRadius: number; width: number }; arcStart: number }

/**
 * Puts files in a new extra district behind everything else; adds its ground to `districts`.
 * Nothing that is placed already moves.
 */
export function placeInNewOverflow(
  files: PlotInput[],
  coupling: Coupling,
  districts: Map<string, DistrictArea>,
  ringFor: RingFor
): Map<string, PlacedPlot> {
  if (files.length === 0) return new Map()
  let [count, id] = [1, ROOT_OVERFLOW]
  while (districts.has(id)) id = `${ROOT_OVERFLOW}${++count}`
  const members = files.map((file) => ({ ...file, district: id }))
  const { ring, arcStart } = ringFor(members, coupling, districts)
  const { plots, area } = placeFolder(members, coupling, { ...ring, arcStart })
  districts.set(id, area)
  return plots
}
