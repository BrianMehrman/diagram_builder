/**
 * Shape of a stored placement: where the plots and folders of a city are.
 * The UI defines what the numbers mean (packages/ui/src/features/canvas/layout/placementMemory.ts);
 * both use the limits of `@diagram-builder/core`.
 */

import { findPlacementProblem, PLACEMENT_LIMITS } from '@diagram-builder/core'
import { z } from 'zod'

/** The city of a repository with this many files is larger than the body limit anyway */
const MAX_ROWS = 20_000

const name = z.string().max(4096)
const { distance, angle } = PLACEMENT_LIMITS
// Everyone in the workspace loads what one person stores, so absurd numbers must not get in
const coordinate = z.number().min(-distance).max(distance)
const length = z.number().min(0).max(distance)
const arc = z.number().min(0).max(angle)

export const placementSchema = z
  .object({
    /** The check below needs it to be the current one */
    version: z.number().int().positive(),
    /** [relative path, x, z, size] */
    plots: z.array(z.tuple([name, coordinate, coordinate, length.positive()])).max(MAX_ROWS),
    /** [folder, arcStart, arcEnd, innerRadius, outerRadius] */
    districts: z.array(z.tuple([name, arc, arc, length, length])).max(MAX_ROWS),
    /** [library, x, z] */
    libraries: z.array(z.tuple([name, coordinate, coordinate])).max(MAX_ROWS),
  })
  .strict()
  // What the UI accepts, said by the same check (version, center district, number ranges)
  .superRefine((value, ctx) => {
    const problem = findPlacementProblem(value)
    if (problem) ctx.addIssue({ code: 'custom', path: problem.path, message: problem.message })
  })

export type StoredPlacement = z.infer<typeof placementSchema>
