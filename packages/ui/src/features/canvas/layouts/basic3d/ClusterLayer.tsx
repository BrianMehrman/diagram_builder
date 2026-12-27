/**
 * ClusterLayer.tsx
 *
 * Renders cluster proxies at LOD 1–2. Each cluster is a translucent sphere
 * at the group centroid with a text label showing the cluster name and count.
 *
 * Clicking a cluster flies the camera to its centroid (into LOD 3 range).
 */

import { Billboard } from '@react-three/drei'
import { useCanvasStore } from '../../store'
import type { ClusterData } from './clusterBuilder'
import { MIN_CLUSTER_RADIUS } from './folderLayout'
import { LabelText } from '../../components/labels/LabelText'

// Colour per dominant node type — mirrors basic3dShapes.ts palette
const TYPE_COLORS: Record<string, string> = {
  file: '#27AE60',
  directory: '#27AE60',
  class: '#E67E22',
  interface: '#95A5A6',
  type: '#95A5A6',
  function: '#4A90D9',
  method: '#4A90D9',
  variable: '#9B59B6',
  enum: '#F39C12',
  namespace: '#ECEFF1',
  package: '#ECEFF1',
  repository: '#ECEFF1',
}

function clusterColor(dominantType: string): string {
  return TYPE_COLORS[dominantType] ?? '#4A90D9'
}

/** A name is about as wide as its sphere, so names of neighbors do not run into each other */
function labelSize(label: string, radius: number): number {
  const widthPerLetter = 0.55
  return Math.min(Math.max((2 * radius) / (label.length * widthPerLetter), 1.2), 8)
}

interface ClusterProxyProps {
  cluster: ClusterData
}

function ClusterProxy({ cluster }: ClusterProxyProps) {
  const setCameraPosition = useCanvasStore((s) => s.setCameraPosition)
  const setCameraTarget = useCanvasStore((s) => s.setCameraTarget)
  const color = clusterColor(cluster.dominantType)
  const radius = Math.max(cluster.radius, MIN_CLUSTER_RADIUS)
  const { centroid } = cluster

  function handleClick() {
    // Fly to cluster: position camera so we cross into LOD 3 range (<60 units from centroid)
    setCameraTarget(centroid)
    setCameraPosition({
      x: centroid.x,
      y: centroid.y + 50,
      z: centroid.z + 50,
    })
  }

  return (
    <group position={[centroid.x, centroid.y, centroid.z]}>
      {/* Translucent bounding sphere */}
      <mesh onClick={handleClick} data-testid="cluster-sphere">
        <sphereGeometry args={[radius, 16, 16]} />
        <meshStandardMaterial color={color} transparent opacity={0.25} depthWrite={false} />
      </mesh>

      {/* Label */}
      <Billboard>
        <LabelText
          position={[0, radius + 1, 0]}
          fontSize={labelSize(cluster.label, radius)}
          color="#FFFFFF"
          anchorX="center"
          anchorY="bottom"
          data-testid="cluster-label"
        >
          {cluster.label}
        </LabelText>
      </Billboard>
    </group>
  )
}

export function ClusterLayer() {
  const clusters = useCanvasStore((s) => s.clusters)

  return (
    <group name="cluster-layer" data-testid="cluster-layer">
      {Array.from(clusters.values()).map((cluster) => (
        <ClusterProxy key={cluster.id} cluster={cluster} />
      ))}
    </group>
  )
}
