// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { graph as graphApi } from '../../../../shared/api/endpoints'
import type { IVMGraph } from '../../../../shared/types'
import { RadialCityLayoutEngine } from '../../layout/engines/radialCityLayout'
import type { Placement } from '../../layout/placementMemory'
import { createRepoGraph } from '../../layout/testing/repoGraph'
import { toParseResult } from '../../skins/conformanceFixtures'
import { useToastStore } from '../../../feedback/toastStore'
import { useCanvasStore } from '../../store'
import { ApiClientError } from '../../../../shared/utils/api-client'
import { loadPlacement, RETRY_DELAYS_MS, useSavePlacement } from './placementSync'
import { useCityLayout } from './useCityLayout'

vi.mock('../../../../shared/api/endpoints', () => ({
  graph: { getPlacement: vi.fn(), savePlacement: vi.fn() },
}))
const { getPlacement, savePlacement } = vi.mocked(graphApi)

const filesOf = (count: number) =>
  Object.fromEntries(Array.from({ length: count }, (_, i) => [`src/f${i % 3}/file${i}.ts`, i % 4]))
const GRAPH = createRepoGraph({ files: filesOf(20) })
const placementOf = (graph: IVMGraph): Placement =>
  new RadialCityLayoutEngine().layout(graph).metadata?.placement as Placement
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
  useSavePlacement(city.graph, city.placement)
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

  it('says once that a city above 900 KB is too large to remember', async () => {
    useToastStore.getState().clearAllToasts()
    const long = 'x'.repeat(500)
    const files = Array.from({ length: 2000 }, (_, i) => [`src/${long}${i}.ts`, 0] as const)
    open(createRepoGraph({ files: Object.fromEntries(files) }), firstImport)
    const { rerender } = renderHook(useCity)
    await act(async () => {})
    rerender()
    const { toasts } = useToastStore.getState()
    expect(toasts).toHaveLength(1)
    expect(toasts[0]).toMatchObject({
      type: 'warning',
      title: expect.stringContaining('too large'),
    })
    useToastStore.getState().clearAllToasts()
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

describe('useSavePlacement: a failed save', () => {
  const failure = (status: number) =>
    new ApiClientError({ type: 'x', title: `error ${status}`, status }, status)
  const tick = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
  const calls = () => savePlacement.mock.calls.length

  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('is tried again after 2, 4 and 8 seconds, then not again', async () => {
    savePlacement.mockRejectedValue(failure(503))
    open(GRAPH, firstImport)
    renderHook(useCity)
    await tick(0)
    expect(calls()).toBe(1)
    await tick(1999)
    expect(calls()).toBe(1)
    await tick(1)
    expect(calls()).toBe(2)
    await tick(3999)
    expect(calls()).toBe(2)
    await tick(1)
    expect(calls()).toBe(3)
    await tick(7999)
    expect(calls()).toBe(3)
    await tick(1)
    expect(calls()).toBe(4)
    await tick(60_000)
    expect(calls()).toBe(4)
    expect(RETRY_DELAYS_MS).toEqual([2000, 4000, 8000])
  })

  it('keeps the city on screen and stores the one that finally goes through', async () => {
    savePlacement.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    open(GRAPH, firstImport)
    renderHook(useCity)
    await tick(0)
    expect(store().placement?.isOwn).toBe(false)
    await tick(2000)
    expect(calls()).toBe(2)
    expect(store().placement?.isOwn).toBe(true)
    await tick(60_000)
    expect(calls()).toBe(2)
  })

  it.each([400, 401, 403, 413])('is not tried again after %i', async (status) => {
    savePlacement.mockRejectedValue(failure(status))
    open(GRAPH, firstImport)
    renderHook(useCity)
    await tick(60_000)
    expect(calls()).toBe(1)
  })

  it('reports a 400 once, with its reason, and does not try again', async () => {
    savePlacement.mockRejectedValue(failure(400))
    open(GRAPH, firstImport)
    renderHook(useCity)
    await tick(60_000)
    const reports = vi
      .mocked(console.warn)
      .mock.calls.filter(([m]) => /save the placement/.test(String(m)))
    expect(reports).toHaveLength(1)
    expect(String(reports[0]?.[1])).toContain('error 400')
  })

  it('is tried again after a 500 answer', async () => {
    savePlacement.mockRejectedValueOnce(failure(500))
    open(GRAPH, firstImport)
    renderHook(useCity)
    await tick(2000)
    expect(calls()).toBe(2)
  })

  it('does not start a second save, or reset the count, when the city object changes', async () => {
    savePlacement.mockRejectedValue(failure(503))
    open(GRAPH, firstImport)
    const { rerender } = renderHook(useCity)
    await tick(0)
    // Same data in new objects: the effect runs again while a try is waiting
    open(createRepoGraph({ files: filesOf(20) }), firstImport)
    rerender()
    await tick(1000)
    expect(calls()).toBe(1)
    open(GRAPH, firstImport)
    rerender()
    await tick(1000)
    expect(calls()).toBe(2)
    // A new object while a retry is waiting or sent does not give 3 more tries
    open(createRepoGraph({ files: filesOf(20) }), firstImport)
    rerender()
    await tick(60_000)
    expect(calls()).toBe(4)
  })

  it('does not start a second save while the first is still under way', async () => {
    let fail: (error: unknown) => void = () => {}
    savePlacement.mockReturnValueOnce(new Promise((_, reject) => (fail = reject)))
    open(GRAPH, firstImport)
    const { rerender } = renderHook(useCity)
    await tick(0)
    open(createRepoGraph({ files: filesOf(20) }), firstImport)
    rerender()
    await tick(5000)
    expect(calls()).toBe(1)
    await act(async () => fail(failure(503)))
    await tick(2000)
    expect(calls()).toBe(2)
  })

  it('stops waiting when the component goes away', async () => {
    savePlacement.mockRejectedValue(failure(503))
    open(GRAPH, firstImport)
    const { unmount } = renderHook(useCity)
    await tick(0)
    unmount()
    await tick(60_000)
    expect(calls()).toBe(1)
  })

  it('never saves the city of a repository that is no longer open', async () => {
    savePlacement.mockRejectedValue(failure(503))
    open(GRAPH, firstImport)
    renderHook(useCity)
    await tick(0)
    const second = { repositoryId: 'repo-2', memory: MINE, isOwn: true }
    open(createRepoGraph({ files: filesOf(20), rootPath: '/other' }), second)
    await tick(60_000)
    expect(calls()).toBe(1)
  })

  it('starts again for the next repository with a fresh count', async () => {
    savePlacement.mockRejectedValue(failure(503))
    open(GRAPH, firstImport)
    renderHook(useCity)
    await tick(2000 + 4000 + 8000 + 100)
    expect(calls()).toBe(4)
    open(createRepoGraph({ files: filesOf(20), rootPath: '/other' }), {
      ...firstImport,
      repositoryId: 'repo-2',
    })
    await tick(0)
    expect(savePlacement).toHaveBeenLastCalledWith('repo-2', expect.anything())
    await tick(2000)
    expect(calls()).toBe(6)
  })
})
