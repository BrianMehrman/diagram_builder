/**
 * The outline of every structure in x-ray mode, at its real place and size
 *
 * The walls are see-through then, so the outlines are what shows where each structure stands.
 * One object for the whole city, built when x-ray is turned on. It follows nothing but the
 * x-ray switch and the boxes, so the camera moving draws nothing again. It takes no clicks.
 */

import { useEffect, useMemo } from 'react'
import { useCanvasStore } from '../../store'
import type { EnvelopeIndex } from '../../hooks/structureEnvelopes'
import { buildOutlineGeometry } from './xrayOutlineGeometry'

const OUTLINE_COLOR = '#64748b'
const NO_HIT = (): void => undefined

export function XRayOutlines() {
  const isXRayMode = useCanvasStore((s) => s.isXRayMode)
  const envelopes = useCanvasStore((s) => s.envelopes)
  return isXRayMode ? <Outlines envelopes={envelopes} /> : null
}

function Outlines({ envelopes }: { envelopes: EnvelopeIndex }) {
  const geometry = useMemo(() => buildOutlineGeometry(envelopes.byId.values()), [envelopes])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <lineSegments name="xray-outlines" geometry={geometry} raycast={NO_HIT} frustumCulled={false}>
      <lineBasicMaterial color={OUTLINE_COLOR} />
    </lineSegments>
  )
}
