/**
 * Shape of a stored placement: where the plots and folders of a city are.
 * The UI defines what the numbers mean (packages/ui/src/features/canvas/layout/placementMemory.ts).
 */

import { z } from 'zod'

/** The city of a repository with this many files is larger than the body limit anyway */
const MAX_ROWS = 20_000

const name = z.string().max(4096)
const number = z.number().finite()

export const placementSchema = z
  .object({
    version: z.number().int().positive(),
    /** [relative path, x, z, size] */
    plots: z.array(z.tuple([name, number, number, number])).max(MAX_ROWS),
    /** [folder, arcStart, arcEnd, innerRadius, outerRadius] */
    districts: z.array(z.tuple([name, number, number, number, number])).max(MAX_ROWS),
    /** [library, x, z] */
    libraries: z.array(z.tuple([name, number, number])).max(MAX_ROWS),
  })
  .strict()

export type StoredPlacement = z.infer<typeof placementSchema>
