import type { LayoutEngine, LayoutConfig, HierarchicalLayoutResult, DistrictLayout } from '../types'
import type { IVMGraph, IVMNode, Position3D } from '../../../../shared/types'
import { boundsFromPositions } from '../bounds'
import {
  calculateBlockFootprint,
  chooseDrawnChildren,
  placeChildrenInGrid,
  buildFileBlockHierarchy,
} from './blockLayoutUtils'
import { withDensity } from './cityDensity'
import { buildCoupling } from './couplingOrder'
import { planCity, type CityPlan, type PlotInput } from './districtPlacement'
import { layoutExternalZones, planLibraries } from './externalZones'
import { planFromMemory, toPlacement, type Placement } from '../placementMemory'
import {
  compareKeys,
  depthOf,
  folderOf,
  nodePath,
  relativeId,
  sortNodesForLayout,
  TOP_FOLDER,
} from './layoutKeys'

export type { InfrastructureZoneMetadata } from './externalZones'

/**
 * Metadata for a single district arc in the radial layout.
 * Consumed by DistrictGround component for rendering ground planes.
 */
export interface DistrictArcMetadata {
  /** District identifier (folder path relative to the repository) */
  id: string
  /** Start angle of the arc in radians */
  arcStart: number
  /** End angle of the arc in radians */
  arcEnd: number
  /** Inner radius of the arc segment */
  innerRadius: number
  /** Outer radius of the arc segment */
  outerRadius: number
  /** Depth ring this arc sits on */
  ringDepth: number
  /** Number of nodes in this district segment */
  nodeCount: number
}

/** Id of the district holding the files of the top-most folder */
export const ENTRY_DISTRICT_ID = TOP_FOLDER

/**
 * Configuration for the radial city layout engine.
 */
export interface RadialCityLayoutConfig extends LayoutConfig {
  /** Below 1 the city is tighter, above 1 wider (default 1). Plots never overlap. */
  density?: number
  /** An earlier city of this repository: files that are still there keep their place */
  memory?: Placement | null
}

/** A plot, and the node it stands for with what stands on it */
interface PlotContent extends PlotInput {
  fileId: string
  children: IVMNode[]
}

/**
 * Radial city layout engine.
 *
 * Every file gets a plot, with its classes and functions in a grid on it. `planCity` decides
 * where the plots go: the top folder in the center, every other folder on the ring of its depth,
 * and files that use each other close together. External libraries stand outside the last ring.
 *
 * The same repository gives the same city, whatever the order of the nodes and wherever it was
 * imported from (see layoutKeys.ts).
 */
export class RadialCityLayoutEngine implements LayoutEngine {
  readonly type = 'radial-city'

  layout(
    graph: IVMGraph,
    { density = 1, memory }: RadialCityLayoutConfig = {}
  ): HierarchicalLayoutResult {
    const { rootPath } = graph.metadata
    const nodes = sortNodesForLayout(graph.nodes, rootPath)
    const isExternal = (n: IVMNode) => n.metadata.properties?.isExternal === true
    const externalNodes = nodes.filter(isExternal)
    const contents = plotContents(
      nodes.filter((n) => !isExternal(n)),
      rootPath
    )

    const coupling = buildCoupling(graph)
    const remembered = memory ? planFromMemory(contents.plots, coupling, memory) : null
    const normalPlan = remembered ?? planCity(contents.plots, coupling)
    const plan = withDensity(normalPlan, density)

    const positions = new Map<string, Position3D>()
    const districts = new Map<string, DistrictLayout>()
    for (const { key, fileId, depth, children } of contents.plots) {
      const plot = plan.plots.get(key)
      // The district of the plot: a root file may stand in an extra district of the root (14-13)
      const district = plot?.district ?? ''
      const area = plan.districts.get(district)
      if (!plot || !area) continue

      const position = { x: plot.x, y: 0, z: plot.z }
      const footprint = { width: plot.size, depth: plot.size }
      const { drawn, hidden } = chooseDrawnChildren(children)
      const placed = placeChildrenInGrid(drawn, footprint)
      // Edges, search and the mini map find what is not drawn at its file
      for (const { id } of hidden) positions.set(id, position)
      if (!fileId.endsWith(ORPHANS)) positions.set(fileId, position)
      for (const { nodeId, localPosition } of placed) {
        positions.set(nodeId, {
          x: position.x + localPosition.x,
          y: position.y + localPosition.y,
          z: position.z + localPosition.z,
        })
      }

      const layout: DistrictLayout = districts.get(district) ?? {
        id: district,
        arc: { id: district, ...area, ringDepth: depth, nodeCount: 0 },
        blocks: [],
      }
      layout.blocks.push({
        fileId,
        position,
        footprint,
        children: placed,
        ...(hidden.length > 0 && { hiddenCount: hidden.length }),
      })
      layout.arc.nodeCount = layout.blocks.length
      districts.set(district, layout)
    }
    // Nodes of a folder without files stay in the middle
    for (const { id } of contents.homeless) positions.set(id, { x: 0, y: 0, z: 0 })

    // By ring and name; the center comes last
    const isCenter = ({ id }: DistrictLayout) => (id === ENTRY_DISTRICT_ID ? 1 : 0)
    const orderedDistricts = [...districts.values()].sort(
      (a, b) =>
        isCenter(a) - isCenter(b) || a.arc.ringDepth - b.arc.ringDepth || compareKeys(a.id, b.id)
    )
    const districtArcs = orderedDistricts.filter((d) => !isCenter(d)).map((d) => d.arc)

    const libraries = planLibraries(
      externalNodes,
      rootPath,
      radiusOf(normalPlan),
      new Map(remembered && memory?.libraries.map(([id, x, z]) => [id, { x, z }]))
    )
    const externalZones = layoutExternalZones(
      externalNodes,
      rootPath,
      libraries,
      radiusOf(normalPlan),
      radiusOf(plan),
      density
    )
    for (const { nodeId, position } of externalZones.flatMap((zone) => zone.nodes)) {
      positions.set(nodeId, position)
    }

    return {
      positions,
      bounds: boundsFromPositions([...positions.values()]),
      metadata: {
        districtCount: districtArcs.length,
        ringCount: new Set(orderedDistricts.map((d) => d.arc.ringDepth)).size,
        externalCount: externalNodes.length,
        entryPointCount: districts.get(ENTRY_DISTRICT_ID)?.blocks.length ?? 0,
        districtArcs,
        /** The city at density 1, and the same in the form that is remembered */
        plan: normalPlan,
        placement: toPlacement(normalPlan, libraries),
        infrastructureZones: externalZones.map((zone) => zone.zoneMetadata),
      },
      districts: orderedDistricts,
      externalZones,
    }
  }

  canHandle(graph: IVMGraph): boolean {
    return graph.nodes.length > 0
  }
}

/** How far the city reaches */
const radiusOf = ({ districts }: CityPlan) =>
  Math.max(0, ...[...districts.values()].map((area) => area.outerRadius))

/** Ends the id of the plot for nodes of a folder that belong to none of its files */
const ORPHANS = '/__orphans__'

/** What stands on each plot. `homeless` nodes have no file, and no files in their folder. */
function plotContents(
  nodes: IVMNode[],
  rootPath: string
): { plots: PlotContent[]; homeless: IVMNode[] } {
  const { fileBlocks, orphans } = buildFileBlockHierarchy(nodes)
  const plots = new Map<string, PlotContent>()
  const addPlot = (key: string, path: string, fileId: string, children: IVMNode[]) => {
    const { width } = calculateBlockFootprint(
      children.length,
      children.map((c) => c.type)
    )
    plots.set(key, {
      key,
      district: folderOf(path),
      depth: Math.max(0, depthOf(path)),
      size: width,
      fileId,
      children,
    })
  }

  for (const node of nodes) {
    if (node.type !== 'file') continue
    const path = nodePath(node, rootPath)
    // Two files can only have the same path in a damaged import; both are shown
    const key = plots.has(path) ? `${path}#${relativeId(node.id, rootPath)}` : path
    addPlot(key, path, node.id, fileBlocks.get(node.id) ?? [])
  }

  const folders = new Set([...plots.values()].map((plot) => plot.district))
  const orphansByFolder = new Map<string, IVMNode[]>()
  const homeless: IVMNode[] = []
  for (const orphan of orphans) {
    const folder = folderOf(nodePath(orphan, rootPath))
    if (!folders.has(folder)) homeless.push(orphan)
    else orphansByFolder.set(folder, [...(orphansByFolder.get(folder) ?? []), orphan])
  }
  for (const [folder, members] of orphansByFolder) {
    const id = `${folder}${ORPHANS}`
    addPlot(id, folder === TOP_FOLDER ? ORPHANS.slice(1) : id, id, members)
  }
  return { plots: [...plots.values()], homeless }
}
