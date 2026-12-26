/**
 * LabelText
 *
 * The one text component of the 3D scene: drei's `Text` with the bundled label font, and with
 * characters that font lacks replaced (see labelFont.ts). Use it instead of `Text` from drei;
 * ESLint rejects that import.
 */

import { Children, type ComponentProps, type ReactNode } from 'react'
import { Text } from '@react-three/drei'
import { LABEL_FONT_URL, toRenderableLabel } from './labelFont'

type LabelTextProps = ComponentProps<typeof Text>

const renderable = (children: ReactNode): ReactNode =>
  Children.map(children, (child) =>
    typeof child === 'string' || typeof child === 'number'
      ? toRenderableLabel(String(child))
      : child
  )

export function LabelText({ children, ...props }: LabelTextProps) {
  return (
    <Text font={LABEL_FONT_URL} {...props}>
      {renderable(children)}
    </Text>
  )
}
