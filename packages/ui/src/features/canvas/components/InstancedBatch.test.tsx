import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot, extend, type ReconcilerRoot, type RootStore } from '@react-three/fiber'
import * as THREE from 'three'
import { InstancedBatch, type BatchInstance } from './InstancedBatch'

extend({ InstancedMesh: THREE.InstancedMesh, MeshBasicMaterial: THREE.MeshBasicMaterial })

// Runs the real react-three-fiber; only the WebGL renderer is replaced
const renderer = {
  render: () => {},
  setSize: () => {},
  setPixelRatio: () => {},
  shadowMap: {},
  xr: { addEventListener: () => {}, removeEventListener: () => {} },
} as unknown as THREE.WebGLRenderer

const geometry = new THREE.PlaneGeometry()
const instances: BatchInstance[] = [
  { id: 'a', position: [0, 0, 0], scale: [1, 1, 1], color: '#ffffff' },
]

let root: ReconcilerRoot<HTMLCanvasElement>
let store: RootStore

const render = (items: BatchInstance[], onHover?: (id: string | null) => void) =>
  act(async () => {
    store = root.render(
      <InstancedBatch geometry={geometry} instances={items} {...(onHover && { onHover })}>
        <meshBasicMaterial />
      </InstancedBatch>
    )
  })

const getMesh = () => {
  const mesh = store.getState().scene.children[0]
  if (!(mesh instanceof THREE.InstancedMesh)) throw new Error('The batch was not drawn')
  return mesh
}

/** Call the handler react-three-fiber would call when the pointer enters the first instance */
const hoverFirst = (mesh: THREE.InstancedMesh) => {
  const { __r3f } = mesh as unknown as {
    __r3f: { props: { onPointerOver: (event: { instanceId: number }) => void } }
  }
  __r3f.props.onPointerOver({ instanceId: 0 })
}

describe('InstancedBatch', () => {
  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    root = createRoot(document.createElement('canvas'))
    await root.configure({
      gl: renderer,
      frameloop: 'never',
      size: { width: 100, height: 100, top: 0, left: 0 },
    })
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    document.body.style.cursor = ''
    vi.unstubAllGlobals()
  })

  it('turns an instance that has a rotation', async () => {
    const quarter = Math.SQRT1_2 // a quarter turn around z lays an upright shape on its side
    await render([{ ...instances[0]!, scale: [1, 4, 1], rotation: [0, 0, quarter, quarter] }])
    const matrix = new THREE.Matrix4()
    getMesh().getMatrixAt(0, matrix)
    const top = new THREE.Vector3(0, 1, 0).applyMatrix4(matrix)
    expect(top.x).toBeCloseTo(-4)
    expect(top.y).toBeCloseTo(0)
  })

  it('frees its graphics memory when removed, but keeps the shared geometry', async () => {
    await render(instances)
    const mesh = getMesh()
    const meshDisposed = vi.fn()
    const materialDisposed = vi.fn()
    const geometryDisposed = vi.fn()
    mesh.addEventListener('dispose', meshDisposed)
    ;(mesh.material as THREE.Material).addEventListener('dispose', materialDisposed)
    geometry.addEventListener('dispose', geometryDisposed)

    await render([])

    await vi.waitFor(() => {
      expect(meshDisposed).toHaveBeenCalledOnce()
      expect(materialDisposed).toHaveBeenCalledOnce()
    })
    expect(geometryDisposed).not.toHaveBeenCalled()
  })

  it('ends the hover when removed under the pointer', async () => {
    const onHover = vi.fn()
    await render(instances, onHover)
    hoverFirst(getMesh())
    expect(onHover).toHaveBeenLastCalledWith('a')
    expect(document.body.style.cursor).toBe('pointer')

    await render([], onHover)

    expect(onHover).toHaveBeenLastCalledWith(null)
    expect(document.body.style.cursor).toBe('auto')
  })

  it('leaves the hover alone when removed while the pointer is elsewhere', async () => {
    const onHover = vi.fn()
    await render(instances, onHover)

    await render([], onHover)

    expect(onHover).not.toHaveBeenCalled()
  })
})
