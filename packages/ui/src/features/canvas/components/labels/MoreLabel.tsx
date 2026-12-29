/**
 * MoreLabel
 *
 * Says how many things are there that are not drawn: the methods of a very large class, or the
 * children of a very large file. Always faces the camera, and never takes a click.
 */

import { Billboard } from '@react-three/drei'
import { LabelText } from './LabelText'

/** Drawn after everything translucent, as the names of the methods are */
const LABEL_ORDER = 5

interface MoreLabelProps {
  /** How many are not drawn; nothing is shown for 0 */
  count: number
  /** What they are, for example "methods" */
  what: string
  position: [number, number, number]
  fontSize: number
  opacity?: number
}

export function MoreLabel({ count, what, position, fontSize, opacity = 1 }: MoreLabelProps) {
  if (count <= 0) return null
  return (
    <Billboard position={position}>
      <LabelText
        fontSize={fontSize}
        renderOrder={LABEL_ORDER}
        color="#fde68a"
        anchorX="center"
        anchorY="bottom"
        outlineWidth={fontSize / 6}
        outlineColor="#000000"
        fillOpacity={opacity}
        outlineOpacity={opacity}
        raycast={() => null}
      >
        {`+${count.toLocaleString('en-US')} ${what}`}
      </LabelText>
    </Billboard>
  )
}
