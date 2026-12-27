/**
 * GroundPlane Component
 *
 * Renders a grid at Y=0 representing the city streets.
 */

import { Grid } from '@react-three/drei'
import { Color } from 'three'

interface GroundPlaneProps {
  width: number
  depth: number
  /** Opacity of the ground grid (1 = solid, 0 = invisible). It never covers what is below. */
  opacity?: number
}

/** The background of the canvas, which the grid fades into */
const BACKGROUND = '#111827'

const fade = (color: string, opacity: number) =>
  `#${new Color(BACKGROUND).lerp(new Color(color), opacity).getHexString()}`

export function GroundPlane({ width, depth, opacity = 1 }: GroundPlaneProps) {
  const size = Math.max(width, depth) * 1.5

  return (
    <Grid
      args={[size, size]}
      cellSize={3}
      cellThickness={0.5}
      cellColor={fade('#1e293b', opacity)}
      sectionSize={15}
      sectionThickness={1}
      sectionColor={fade('#334155', opacity)}
      fadeDistance={size}
      fadeStrength={1}
      followCamera={false}
      position={[0, 0, 0]}
    />
  )
}
