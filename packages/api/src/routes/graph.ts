/**
 * Graph Query Endpoints
 *
 * Implements REST API endpoints for graph data retrieval:
 * - GET /api/graph/:repoId - Get full graph
 * - GET /api/graph/:repoId/node/:nodeId - Get node details
 * - GET /api/graph/:repoId/dependencies/:nodeId - Get dependencies
 * - GET, PUT /api/graph/:repoId/placement - Where the files stand in the city
 */

import { Router, Request, Response } from 'express'
import { logger } from '../logger'
import { authenticate } from '../middleware/auth'
import {
  getFullGraph,
  getNodeDetails,
  getNodeDependencies,
  getParseResult,
} from '../services/graph-service'
import { getPlacement, savePlacement } from '../services/placement-service'
import { placementSchema } from '../validation/placement-schema'
import { ValidationError, NotFoundError } from '../errors'
import { assertRepositoryAccess, assertRepositoryRole } from '../services/access-control'
import { asyncHandler } from '../utils/async-handler'
import { createViewResolver } from '@diagram-builder/core'
import type { SemanticTier } from '@diagram-builder/core'

const graphRouter = Router()

/**
 * GET /api/graph/:repoId
 * Get complete graph for a repository
 */
graphRouter.get(
  '/:repoId',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const { repoId } = req.params

    if (!repoId) {
      throw new ValidationError('Invalid request', 'Repository ID is required')
    }

    const start = Date.now()
    logger.info('Graph query request', { repoId, route: 'GET /:repoId' })

    await assertRepositoryAccess(repoId, req.user?.userId)

    const graph = await getFullGraph(repoId)

    if (!graph) {
      logger.warn('Graph query returned no data', { repoId })
      throw new NotFoundError(
        'Repository not found',
        `Repository with ID ${repoId} does not exist or has no graph data`
      )
    }

    logger.info('Graph query complete', {
      repoId,
      nodeCount: graph.nodes.length,
      edgeCount: graph.edges.length,
      durationMs: Date.now() - start,
    })
    res.json(graph)
  })
)

/**
 * GET /api/graph/:repoId/node/:nodeId
 * Get details for a specific node
 */
graphRouter.get(
  '/:repoId/node/:nodeId',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const { repoId, nodeId } = req.params

    if (!repoId || !nodeId) {
      throw new ValidationError('Invalid request', 'Repository ID and Node ID are required')
    }

    const start = Date.now()
    logger.info('Graph query request', { repoId, route: 'GET /:repoId/node/:nodeId', nodeId })

    await assertRepositoryAccess(repoId, req.user?.userId)

    const node = await getNodeDetails(repoId, nodeId)

    if (!node) {
      logger.warn('Node not found', { repoId, nodeId })
      throw new NotFoundError(
        'Node not found',
        `Node with ID ${nodeId} does not exist in repository ${repoId}`
      )
    }

    logger.info('Graph query complete', {
      repoId,
      route: 'GET /:repoId/node/:nodeId',
      nodeId,
      durationMs: Date.now() - start,
    })
    res.json(node)
  })
)

/**
 * GET /api/graph/:repoId/dependencies/:nodeId
 * Get all dependencies for a specific node
 */
graphRouter.get(
  '/:repoId/dependencies/:nodeId',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const { repoId, nodeId } = req.params

    if (!repoId || !nodeId) {
      throw new ValidationError('Invalid request', 'Repository ID and Node ID are required')
    }

    const start = Date.now()
    logger.info('Graph query request', {
      repoId,
      route: 'GET /:repoId/dependencies/:nodeId',
      nodeId,
    })

    await assertRepositoryAccess(repoId, req.user?.userId)

    const dependencies = await getNodeDependencies(repoId, nodeId)

    logger.info('Graph query complete', {
      repoId,
      route: 'GET /:repoId/dependencies/:nodeId',
      nodeId,
      count: dependencies.length,
      durationMs: Date.now() - start,
    })
    res.json({
      nodeId,
      count: dependencies.length,
      dependencies,
    })
  })
)

/**
 * GET /api/graph/:repoId/parse-result
 * Get ParseResult (graph + hierarchy + pre-computed tiers)
 */
graphRouter.get(
  '/:repoId/parse-result',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const { repoId } = req.params
    if (!repoId) throw new ValidationError('Invalid request', 'Repository ID is required')

    await assertRepositoryAccess(repoId, req.user?.userId)

    const result = await getParseResult(repoId)
    if (!result) throw new NotFoundError('Repository not found', `No graph data for ${repoId}`)

    res.json(result)
  })
)

/**
 * GET /api/graph/:repoId/tier/:tier
 * Get a single pre-computed tier view (0-5)
 */
graphRouter.get(
  '/:repoId/tier/:tier',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const { repoId, tier } = req.params
    const tierNum = Number(tier)

    if (!repoId) throw new ValidationError('Invalid request', 'Repository ID is required')
    if (isNaN(tierNum) || tierNum < 0 || tierNum > 5) {
      throw new ValidationError('Invalid tier', 'Tier must be an integer between 0 and 5')
    }

    await assertRepositoryAccess(repoId, req.user?.userId)

    const result = await getParseResult(repoId)
    if (!result) throw new NotFoundError('Repository not found', `No graph data for ${repoId}`)

    const resolver = createViewResolver(result)
    const tierGraph = resolver.getTier(tierNum as SemanticTier)

    res.json(tierGraph)
  })
)

/**
 * GET /api/graph/:repoId/placement
 * The stored city of this repository, and that of the import before it
 */
graphRouter.get(
  '/:repoId/placement',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const { repoId } = req.params
    if (!repoId) throw new ValidationError('Invalid request', 'Repository ID is required')

    await assertRepositoryAccess(repoId, req.user?.userId)

    res.json(await getPlacement(repoId))
  })
)

const PLACEMENT_WRITERS = ['owner', 'admin', 'editor'] as const

/**
 * PUT /api/graph/:repoId/placement
 * Store the city of this repository. The first one saved is kept: the answer has the stored one,
 * which may be someone else's.
 */
graphRouter.put(
  '/:repoId/placement',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const { repoId } = req.params
    if (!repoId) throw new ValidationError('Invalid request', 'Repository ID is required')

    // A placement is stored for everybody: viewers read it, editors and above save it
    await assertRepositoryRole(repoId, req.user?.userId, PLACEMENT_WRITERS)

    const validation = placementSchema.safeParse(req.body)
    if (!validation.success) {
      const [issue] = validation.error.issues
      throw new ValidationError(
        'Invalid placement',
        issue ? `${issue.path.join('.') || 'placement'}: ${issue.message}` : undefined
      )
    }

    res.json({ own: await savePlacement(repoId, validation.data) })
  })
)

export { graphRouter }
