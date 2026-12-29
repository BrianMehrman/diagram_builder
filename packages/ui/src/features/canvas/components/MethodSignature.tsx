/**
 * MethodSignature
 *
 * The signature of a selected method for the detail panel: tags, name, parameter count and
 * return type, the visibility, and a button to its class.
 */

import { useId } from 'react'
import { isConstructorMethod, methodName } from '../interior/methodLook'
import { VISIBILITY_HEX } from '../visibilityPalette'
import { methodDetails, modifierTags, parameterLabel, VISIBILITY_BADGE } from './methodDetails'
import type { IVMNode } from '../../../shared/types'

interface MethodSignatureProps {
  method: IVMNode
  parent?: IVMNode | undefined
  onNavigateToParent?: () => void
}

const TAG_CLASS = 'text-[10px] bg-gray-700/70 text-gray-300 px-1.5 py-0.5 rounded'
const HEADING_CLASS = 'text-xs font-semibold text-gray-400 uppercase tracking-wide'

export function MethodSignature({ method, parent, onNavigateToParent }: MethodSignatureProps) {
  const headingId = useId()
  const name = methodName(method)
  const constructorMethod = isConstructorMethod(name)
  const details = methodDetails(method)
  const tags = modifierTags(details)
  const params = parameterLabel(details.parameters)
  const badge =
    !constructorMethod && details.visibility ? VISIBILITY_BADGE[details.visibility] : undefined

  return (
    <div>
      <div id={headingId} className={HEADING_CLASS}>
        Signature
      </div>
      <div
        data-testid="method-signature"
        role="group"
        aria-labelledby={headingId}
        className="mt-1 flex flex-wrap items-center gap-1.5 rounded bg-gray-900 px-2 py-1.5 font-mono text-sm"
      >
        {badge && details.visibility && (
          <span
            data-testid="visibility-badge"
            title={details.visibility}
            className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
            style={{ backgroundColor: badge.background, color: badge.color }}
          >
            <span aria-hidden="true">{badge.abbreviation}</span>
            <span className="sr-only">{details.visibility}</span>
          </span>
        )}
        {tags.map((tag) => (
          <span key={tag} className={TAG_CLASS}>
            {tag}
          </span>
        ))}
        <span className="break-all">
          <span style={constructorMethod ? { color: VISIBILITY_HEX.constructor } : undefined}>
            {name}
          </span>
          {params === '' ? (
            <span className="text-gray-400">()</span>
          ) : (
            <span className="text-gray-400"> {params}</span>
          )}
        </span>
        {details.returnType && (
          <span className="text-gray-400 break-all">→ {details.returnType}</span>
        )}
      </div>
      {parent && (
        <div className="mt-3">
          <div className={HEADING_CLASS}>Parent class</div>
          <button
            type="button"
            onClick={onNavigateToParent}
            aria-label={`Go to parent class ${parent.metadata.label}`}
            className="mt-1 text-sm text-blue-300 hover:text-blue-200 underline font-mono break-all text-left"
          >
            {parent.metadata.label}
          </button>
        </div>
      )}
    </div>
  )
}
