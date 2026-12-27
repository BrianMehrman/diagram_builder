/**
 * BuildingFactory
 *
 * Provides factory functions that map a IVMNode's type to the appropriate
 * typed building component. Extracted from CityBlocks to eliminate the
 * duplicated switch(node.type) pattern.
 *
 * Extracted as part of the visualization renderer abstraction plan (Task 8).
 */

import React from 'react'
import {
  ClassBuilding,
  BaseClassBuilding,
  FunctionShop,
  InterfaceBuilding,
  AbstractBuilding,
  VariableCrate,
  EnumCrate,
  RooftopGarden,
} from '../components/buildings'
import { getBuildingConfig } from '../components/buildingGeometry'
import { Building } from './Building'
import type { IVMGraph, IVMNode } from '../../../shared/types'
import type { EncodedHeightOptions } from './heightUtils'

/** Types that can contain nested type definitions */
const CONTAINER_TYPES = new Set(['class', 'file'])

/**
 * Renders just the building mesh at origin (used inside a positioned group
 * when there is a RooftopGarden). Mirrors the logic of renderTypedBuildingInner
 * from CityBlocks.tsx.
 */
export function createBuildingElementAtOrigin(
  node: IVMNode,
  methodsByClass: Map<string, IVMNode[]>,
  lodLevel: number,
  graph: IVMGraph,
  encodingOptions?: EncodedHeightOptions,
  baseClassIds?: Set<string>
): React.JSX.Element {
  const origin = { x: 0, y: 0, z: 0 }
  const props = { node, position: origin }
  const classMethods = methodsByClass.get(node.id)
  const classExtras = encodingOptions ? { encodingOptions } : {}
  const nodeIsBase = baseClassIds?.has(node.id) ?? false
  const methodProps = classMethods
    ? { methods: classMethods, lodLevel, isBaseClass: nodeIsBase, ...classExtras }
    : { lodLevel, isBaseClass: nodeIsBase, ...classExtras }
  const isAbstract = node.metadata.properties?.isAbstract === true
  switch (node.type) {
    case 'class':
      if (isAbstract)
        return (
          <AbstractBuilding key={`inner-${node.id}`} {...props} {...methodProps} graph={graph} />
        )
      return nodeIsBase ? (
        <BaseClassBuilding key={`inner-${node.id}`} {...props} {...methodProps} graph={graph} />
      ) : (
        <ClassBuilding key={`inner-${node.id}`} {...props} {...methodProps} graph={graph} />
      )
    default:
      return (
        <Building
          key={`inner-${node.id}`}
          node={node}
          position={origin}
          graph={graph}
          {...(encodingOptions ? { encodingOptions } : {})}
        />
      )
  }
}

/**
 * Renders the appropriate typed building component based on node.type.
 * Falls back to the generic Building component for unrecognized types.
 * Adds RooftopGarden for container types with nested children.
 * Routes base classes to BaseClassBuilding for distinct visual treatment (Story 11-6).
 *
 * Mirrors the logic of renderTypedBuilding from CityBlocks.tsx.
 */
export function createBuildingElement(
  node: IVMNode,
  position: { x: number; y: number; z: number },
  nestedMap: Map<string, IVMNode[]>,
  methodsByClass: Map<string, IVMNode[]>,
  lodLevel: number,
  graph: IVMGraph,
  encodingOptions?: EncodedHeightOptions,
  baseClassIds?: Set<string>
): React.JSX.Element {
  const props = { node, position }
  const hasNested = CONTAINER_TYPES.has(node.type) && nestedMap.has(node.id)
  const classMethods = methodsByClass.get(node.id)
  const classExtras = encodingOptions ? { encodingOptions } : {}
  const nodeIsBase = baseClassIds?.has(node.id) ?? false
  const methodProps = classMethods
    ? { methods: classMethods, lodLevel, isBaseClass: nodeIsBase, ...classExtras }
    : { lodLevel, isBaseClass: nodeIsBase, ...classExtras }

  const isAbstractNode = node.metadata.properties?.isAbstract === true
  let building: React.JSX.Element
  switch (node.type) {
    case 'class':
      if (isAbstractNode) {
        building = <AbstractBuilding key={node.id} {...props} {...methodProps} graph={graph} />
      } else {
        building = nodeIsBase ? (
          <BaseClassBuilding key={node.id} {...props} {...methodProps} graph={graph} />
        ) : (
          <ClassBuilding key={node.id} {...props} {...methodProps} graph={graph} />
        )
      }
      break
    case 'function':
      building = <FunctionShop key={node.id} {...props} {...classExtras} graph={graph} />
      break
    case 'interface':
      building = <InterfaceBuilding key={node.id} {...props} {...methodProps} graph={graph} />
      break
    case 'variable':
      building = <VariableCrate key={node.id} {...props} graph={graph} />
      break
    case 'enum':
      building = <EnumCrate key={node.id} {...props} graph={graph} />
      break
    default:
      building = (
        <Building
          key={node.id}
          node={node}
          position={position}
          graph={graph}
          {...(encodingOptions ? { encodingOptions } : {})}
        />
      )
      break
  }

  if (!hasNested) return building

  const config = getBuildingConfig(node, encodingOptions)
  return (
    <group key={node.id} position={[position.x, position.y, position.z]}>
      {/* Re-render building at origin since group handles position */}
      {createBuildingElementAtOrigin(
        node,
        methodsByClass,
        lodLevel,
        graph,
        encodingOptions,
        baseClassIds
      )}
      <RooftopGarden
        parentNode={node}
        parentWidth={config.geometry.width}
        parentHeight={config.geometry.height}
        nestedMap={nestedMap}
      />
    </group>
  )
}
