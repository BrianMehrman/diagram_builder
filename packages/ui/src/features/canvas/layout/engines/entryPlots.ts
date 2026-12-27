import type { IVMNode } from '../../../../shared/types'
import type { BlockLayout } from '../types'
import { calculateBlockFootprint, placeChildrenInGrid } from './blockLayoutUtils'
import { compareKeys } from './layoutKeys'

/** Free ground left between two plots */
const PLOT_GAP = 2

export interface EntryPlotLayout {
  blocks: BlockLayout[]
  /** Distance from the city center to the farthest corner of any plot */
  extent: number
}

/**
 * Lays out the files of the top-most folder as plots in rows around the city center.
 *
 * Plots sit in rows of similar total width, so the group stays roughly square however many
 * files there are. Rows and plots are centered on the origin. Files are sorted by id so the
 * result does not depend on input order.
 */
export function layoutEntryPlots(
  files: IVMNode[],
  childrenByFile: Map<string, IVMNode[]>
): EntryPlotLayout {
  if (files.length === 0) return { blocks: [], extent: 0 }

  const sized = [...files]
    .sort((a, b) => compareKeys(a.id, b.id))
    .map((file) => {
      const children = childrenByFile.get(file.id) ?? []
      const footprint = calculateBlockFootprint(
        children.length,
        children.map((c) => c.type)
      )
      return { file, children, footprint }
    })

  const totalArea = sized.reduce(
    (sum, s) => sum + (s.footprint.width + PLOT_GAP) * (s.footprint.depth + PLOT_GAP),
    0
  )
  const widest = Math.max(...sized.map((s) => s.footprint.width + PLOT_GAP))
  const maxRowWidth = Math.max(widest, Math.sqrt(totalArea))

  // Fill rows left to right
  const rows: (typeof sized)[] = []
  let row: typeof sized = []
  let rowWidth = 0
  for (const item of sized) {
    const width = item.footprint.width + PLOT_GAP
    if (row.length > 0 && rowWidth + width > maxRowWidth) {
      rows.push(row)
      row = []
      rowWidth = 0
    }
    row.push(item)
    rowWidth += width
  }
  rows.push(row)

  const rowDepth = (items: typeof sized) =>
    Math.max(...items.map((s) => s.footprint.depth)) + PLOT_GAP
  const totalDepth = rows.reduce((sum, items) => sum + rowDepth(items), 0)

  const blocks: BlockLayout[] = []
  let extent = 0
  let z = -totalDepth / 2
  for (const items of rows) {
    const depth = rowDepth(items)
    const width = items.reduce((sum, s) => sum + s.footprint.width + PLOT_GAP, 0)
    let x = -width / 2
    for (const { file, children, footprint } of items) {
      const position = { x: x + (footprint.width + PLOT_GAP) / 2, y: 0, z: z + depth / 2 }
      x += footprint.width + PLOT_GAP
      blocks.push({
        fileId: file.id,
        position,
        footprint,
        children: placeChildrenInGrid(children, footprint),
      })
      extent = Math.max(
        extent,
        Math.hypot(
          Math.abs(position.x) + footprint.width / 2,
          Math.abs(position.z) + footprint.depth / 2
        )
      )
    }
    z += depth
  }

  return { blocks, extent }
}
