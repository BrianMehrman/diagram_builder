import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { graph as graphApi } from '../../../../shared/api/endpoints'
import type { IVMGraph } from '../../../../shared/types'
import type { CityPlan } from '../../layout/engines/districtPlacement'
import { RadialCityLayoutEngine } from '../../layout/engines/radialCityLayout'
import { toPlacement, type Placement } from '../../layout/placementMemory'
import { createRepoGraph } from '../../layout/testing/repoGraph'
import { toParseResult } from '../../skins/conformanceFixtures'
import { useCanvasStore } from '../../store'
import { loadPlacement, useSavePlacement } from './placementSync'
import { useCityLayout } from './useCityLayout'

vi.mock('../../../../shared/api/endpoints', () => ({
  graph: { getPlacement: vi.fn(), savePlacement: vi.fn() },
}))
const { getPlacement, savePlacement } = vi.mocked(graphApi)

const filesOf = (count: number) =>
  Object.fromEntries(Array.from({ length: count }, (_, i) => [`src/f${i % 3}/file${i}.ts`, i % 4]))
const GRAPH = createRepoGraph({ files: filesOf(20) })
const placementOf = (graph: IVMGraph): Placement =>
  toPlacement(new RadialCityLayoutEngine().layout(graph).metadata?.plan as CityPlan)
const MINE = placementOf(GRAPH)
/** A city of the same files, where two of them have traded places */
const THEIRS: Placement = {
  ...MINE,
  plots: MINE.plots.map(([key, x, z, size], i, all) => {
    // Files 0 and 12 are in one folder and have plots of the same size
    const other = { 'f0/file0.ts': 'f0/file12.ts', 'f0/file12.ts': 'f0/file0.ts' }[
      key.replace('src/', '')
    ]
    const [, otherX, otherZ] = all.find(([k]) => k === `src/${other}`) ?? all[i] ?? [key, x, z]
    return [key, otherX ?? x, otherZ ?? z, size]
  }),
}

const store = () => useCanvasStore.getState()
const positions = () => store().layoutPositions
const open = (graph = GRAPH, placement = store().placement) =>
  act(() => store().setParseResult(toParseResult(graph), placement))
const useCity = () => {
  const city = useCityLayout()
  useSavePlacement(city.graph, city.plan)
  return city
}
const firstImport = { repositoryId: 'repo-1', memory: null, isOwn: false }

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  savePlacement.mockImplementation((_id, placement) => Promise.resolve({ own: placement }))
  store().clearWorkspaceData()
  store().reset()
})

describe('loadPlacement', () => {
  const load = (own: unknown, previous: unknown) => {
    getPlacement.mockResolvedValue({ own, previous })
    return loadPlacement('repo-1')
  }

  it('uses the own placement, else the previous one, else none', async () => {
    expect(await load(MINE, THEIRS)).toEqual({ repositoryId: 'repo-1', memory: MINE, isOwn: true })
    expect(await load(null, THEIRS)).toEqual({ ...firstImport, memory: THEIRS })
    expect(await load(null, null)).toEqual(firstImport)
  })

  it('ignores a damaged one', async () => {
    expect(await load({ version: 99 }, THEIRS)).toEqual({ ...firstImport, memory: THEIRS })
    expect(await load(null, 'x')).toEqual(firstImport)
  })

  it('gives null when loading fails, or the answer is something else', async () => {
    getPlacement.mockRejectedValue(new Error('404'))
    expect(await loadPlacement('repo-1')).toBeNull()
    getPlacement.mockResolvedValue({ nodes: [] } as never)
    expect(await loadPlacement('repo-1')).toBeNull()
  })
})

describe('useSavePlacement', () => {
  it('saves a new city once, and keeps it on screen', async () => {
    open(GRAPH, firstImport)
    const { rerender } = renderHook(useCity)
    const before = positions()
    await waitFor(() => expect(store().placement?.isOwn).toBe(true))
    rerender()

    expect(savePlacement).toHaveBeenCalledTimes(1)
    expect(savePlacement).toHaveBeenCalledWith('repo-1', MINE)
    expect(store().placement?.memory).toEqual(MINE)
    // The same object: new positions would make the canvas frame the city again
    expect(positions()).toBe(before)
  })

  it('does not save when it has its own', async () => {
    open(GRAPH, { repositoryId: 'repo-1', memory: MINE, isOwn: true })
    renderHook(useCity)
    await act(async () => {})
    expect(savePlacement).not.toHaveBeenCalled()
  })

  it('saves nothing when loading the placement failed', async () => {
    open(GRAPH, null)
    renderHook(useCity)
    await act(async () => {})
    expect(positions().size).toBe(GRAPH.nodes.length)
    expect(savePlacement).not.toHaveBeenCalled()
  })

  it.each([0.2, 1, 3])('saves the same city at density %f', async (density) => {
    act(() => store().setLayoutDensity(density))
    open(GRAPH, firstImport)
    renderHook(useCity)
    await waitFor(() => expect(savePlacement).toHaveBeenCalledWith('repo-1', MINE))
  })

  it('continues from the city of the import before it, and saves the result', async () => {
    const larger = createRepoGraph({ files: { ...filesOf(20), 'src/f0/new.ts': 2 } })
    open(larger, { ...firstImport, memory: THEIRS })
    renderHook(useCity)
    for (const [key, x, z] of THEIRS.plots) {
      expect(positions().get(`file:/repo/${key}`)).toEqual({ x, y: 0, z })
    }
    await waitFor(() => expect(savePlacement).toHaveBeenCalledTimes(1))
    const [, saved] = savePlacement.mock.calls[0] ?? []
    expect(saved?.plots).toHaveLength(21)
    expect(saved?.plots).toEqual(expect.arrayContaining(THEIRS.plots))
  })

  it('uses the stored city when someone else saved first', async () => {
    expect(THEIRS).not.toEqual(MINE)
    savePlacement.mockResolvedValue({ own: THEIRS })
    open(GRAPH, firstImport)
    renderHook(useCity)
    await waitFor(() => expect(store().placement?.memory).toEqual(THEIRS))
    for (const [key, x, z] of THEIRS.plots) {
      expect(positions().get(`file:/repo/${key}`)).toEqual({ x, y: 0, z })
    }
  })

  it.each([
    ['fails', () => Promise.reject(new Error('500'))],
    ['answers null', () => Promise.resolve({ own: null })],
  ])('keeps the city when saving %s', async (_name, answer) => {
    savePlacement.mockImplementation(answer)
    open(GRAPH, firstImport)
    renderHook(useCity)
    const before = positions()
    await act(async () => {})
    expect(savePlacement).toHaveBeenCalledTimes(1)
    expect(positions()).toBe(before)
    expect(store().placement).toEqual(firstImport)
  })

  it('does not save a city above 900 KB', async () => {
    const long = 'x'.repeat(500)
    const files = Array.from({ length: 2000 }, (_, i) => [`src/${long}${i}.ts`, 0] as const)
    open(createRepoGraph({ files: Object.fromEntries(files) }), firstImport)
    renderHook(useCity)
    await act(async () => {})
    expect(savePlacement).not.toHaveBeenCalled()
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('too large'))
  })

  it('drops an answer that arrives after another codebase was opened', async () => {
    let answer: (value: { own: unknown }) => void = () => {}
    savePlacement.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
    open(GRAPH, firstImport)
    renderHook(useCity)
    const second = { repositoryId: 'repo-2', memory: MINE, isOwn: true }
    open(createRepoGraph({ files: filesOf(20), rootPath: '/other' }), second)
    await act(async () => answer({ own: THEIRS }))
    expect(store().placement).toEqual(second)
  })

  it('forgets the placement when the workspace is left', () => {
    open(GRAPH, firstImport)
    act(() => store().clearWorkspaceData())
    expect(store().placement).toBeNull()
  })
})
