import { getNodeFocusOpacity } from '../../views/focusUtils'
import type { Position3D } from '../../../../shared/types'

export interface FunctionShopItem {
  id: string
  position: Position3D
}

export interface FunctionShopGroup {
  opacity: number
  isSelected: boolean
  shops: FunctionShopItem[]
}

/** Group shops that share a material, so each group can be drawn in one go */
export function groupFunctionShops(
  shops: FunctionShopItem[],
  selectedNodeId: string | null,
  directNodeIds: Set<string>,
  secondHopNodeIds: Set<string>,
  defaultOpacity: number
): FunctionShopGroup[] {
  const groups = new Map<string, FunctionShopGroup>()
  for (const shop of shops) {
    const isSelected = shop.id === selectedNodeId
    const opacity =
      selectedNodeId === null
        ? defaultOpacity
        : getNodeFocusOpacity(shop.id, selectedNodeId, directNodeIds, secondHopNodeIds)
    const key = `${opacity}-${isSelected}`
    const group = groups.get(key) ?? { opacity, isSelected, shops: [] }
    group.shops.push(shop)
    groups.set(key, group)
  }
  return [...groups.values()]
}
