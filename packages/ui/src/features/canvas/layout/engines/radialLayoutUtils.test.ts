import { describe, it, expect } from 'vitest'
import { positionNodesInArc } from './radialLayoutUtils'

describe('radialLayoutUtils', () => {
  describe('positionNodesInArc', () => {
    it('should position single node at arc midpoint', () => {
      const nodes = [{ id: 'n1' }]
      const result = positionNodesInArc(nodes, 0, Math.PI / 2, 10, { buildingSpacing: 1 })

      expect(result).toHaveLength(1)
      expect(result[0].id).toBe('n1')
      // Should be at the midpoint angle (PI/4) at radius 10
      const expectedAngle = Math.PI / 4
      expect(result[0].position.x).toBeCloseTo(Math.cos(expectedAngle) * 10, 1)
      expect(result[0].position.z).toBeCloseTo(Math.sin(expectedAngle) * 10, 1)
      expect(result[0].position.y).toBe(0)
    })

    it('should distribute multiple nodes evenly across arc', () => {
      const nodes = [{ id: 'n1' }, { id: 'n2' }, { id: 'n3' }]
      const result = positionNodesInArc(nodes, 0, Math.PI, 10, { buildingSpacing: 1 })

      expect(result).toHaveLength(3)
      // All nodes should be at radius 10 from origin
      for (const r of result) {
        const dist = Math.sqrt(r.position.x ** 2 + r.position.z ** 2)
        expect(dist).toBeCloseTo(10, 1)
      }
    })

    it('should return empty array for no nodes', () => {
      const result = positionNodesInArc([], 0, Math.PI, 10, { buildingSpacing: 1 })
      expect(result).toHaveLength(0)
    })

    it('should set y to 0 for all nodes', () => {
      const nodes = [{ id: 'n1' }, { id: 'n2' }]
      const result = positionNodesInArc(nodes, 0, Math.PI, 20, { buildingSpacing: 1 })

      for (const r of result) {
        expect(r.position.y).toBe(0)
      }
    })
  })
})
