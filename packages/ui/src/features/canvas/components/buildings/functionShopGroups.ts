import { getNodeFocusOpacity } from '../../views/focusUtils'
import type { Position3D } from '../../../../shared/types'

export interface FunctionShopItem {
  id: string
  position: Position3D
}

export interface FunctionShopGroup<T extends FunctionShopItem = FunctionShopItem> {
  opacity: number
  isSelected: boolean
  shops: T[]
}

/** Group shops, or other small buildings, that share a material: each group is drawn in one go */
export function groupFunctionShops<T extends FunctionShopItem>(
  shops: T[],
  selectedNodeId: string | null,
  directNodeIds: Set<string>,
  secondHopNodeIds: Set<string>,
  defaultOpacity: number
): FunctionShopGroup<T>[] {
  const groups = new Map<string, FunctionShopGroup<T>>()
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
