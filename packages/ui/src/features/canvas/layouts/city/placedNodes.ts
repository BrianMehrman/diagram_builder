import type { FilePlot } from '../../components/FilePlots'
import { shownDistrictId } from '../../layout/engines/layoutKeys'
import type { DistrictLayout } from '../../layout/types'
import type { IVMNode, Position3D } from '../../../../shared/types'

export interface PlacedNode {
  node: IVMNode
  position: Position3D
}

/** The plot of every file, and everything that stands on them. The same for every skin. */
export function placeNodes(
  districts: DistrictLayout[],
  nodeMap: Map<string, IVMNode>,
  colorOf: (districtId: string) => string
): { plots: FilePlot[]; placed: PlacedNode[] } {
  const plots: FilePlot[] = []
  const placed: PlacedNode[] = []
  for (const district of districts) {
    const color = colorOf(shownDistrictId(district.id))
    for (const block of district.blocks) {
      plots.push({ block, color })
      for (const { nodeId, localPosition } of block.children) {
        const node = nodeMap.get(nodeId)
        if (!node) continue
        const position = {
          x: block.position.x + localPosition.x,
          y: block.position.y + localPosition.y,
          z: block.position.z + localPosition.z,
        }
        placed.push({ node, position })
      }
    }
  }
  return { plots, placed }
}
