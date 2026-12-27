import { describe, it, expect } from 'vitest'
import {
  DEFAULT_MOVE_SPEED,
  DEFAULT_NEAR,
  DEFAULT_ZOOM_SPEED,
  INTERIOR_MOVE_SPEED,
  INTERIOR_NEAR,
  INTERIOR_ZOOM_SPEED,
  INTERIOR_OUTER_DISTANCE,
  interiorCameraParams,
} from './interiorCameraParams'

const DEFAULTS = {
  near: DEFAULT_NEAR,
  moveSpeed: DEFAULT_MOVE_SPEED,
  zoomSpeed: DEFAULT_ZOOM_SPEED,
}

describe('interiorCameraParams', () => {
  it('keeps the values the canvas always had (city scale)', () => {
    expect(DEFAULTS).toEqual({ near: 0.1, moveSpeed: 50, zoomSpeed: 1 })
  })

  it('returns exactly the defaults far from every structure', () => {
    expect(interiorCameraParams(1000)).toEqual(DEFAULTS)
    expect(interiorCameraParams(Infinity)).toEqual(DEFAULTS)
    expect(interiorCameraParams(NaN)).toEqual(DEFAULTS)
  })

  it('returns exactly the defaults at the outer threshold', () => {
    expect(interiorCameraParams(INTERIOR_OUTER_DISTANCE)).toEqual(DEFAULTS)
  })

  it('has begun to scale just inside the threshold, and only a little', () => {
    const { near, moveSpeed, zoomSpeed } = interiorCameraParams(INTERIOR_OUTER_DISTANCE - 0.01)
    expect(near).toBeLessThan(DEFAULT_NEAR)
    expect(moveSpeed).toBeLessThan(DEFAULT_MOVE_SPEED)
    expect(zoomSpeed).toBeLessThan(DEFAULT_ZOOM_SPEED)
    expect(near).toBeGreaterThan(DEFAULT_NEAR * 0.99)
    expect(moveSpeed).toBeGreaterThan(DEFAULT_MOVE_SPEED * 0.99)
  })

  it('gives the interior values on and inside a structure', () => {
    expect(interiorCameraParams(0)).toEqual({
      near: INTERIOR_NEAR,
      moveSpeed: INTERIOR_MOVE_SPEED,
      zoomSpeed: INTERIOR_ZOOM_SPEED,
    })
  })

  it('treats a negative distance like 0, never NaN', () => {
    expect(interiorCameraParams(-5)).toEqual(interiorCameraParams(0))
    expect(interiorCameraParams(-Infinity)).toEqual(interiorCameraParams(0))
    for (const value of Object.values(interiorCameraParams(-0.0)))
      expect(Number.isNaN(value)).toBe(false)
  })

  it('keeps the interior values small enough to walk in and the near plane below a room', () => {
    expect(INTERIOR_NEAR).toBeLessThan(DEFAULT_NEAR)
    expect(INTERIOR_MOVE_SPEED).toBeLessThan(DEFAULT_MOVE_SPEED)
    expect(INTERIOR_ZOOM_SPEED).toBeLessThan(DEFAULT_ZOOM_SPEED)
    // A building is about 2.5 wide: crossing it takes more than a second
    expect(2.5 / INTERIOR_MOVE_SPEED).toBeGreaterThan(0.5)
  })

  it('never decreases with distance, and is continuous (no jump between neighbours)', () => {
    let before = interiorCameraParams(0)
    for (let d = 0.001; d <= INTERIOR_OUTER_DISTANCE + 5; d += 0.01) {
      const now = interiorCameraParams(d)
      expect(now.near).toBeGreaterThanOrEqual(before.near)
      expect(now.moveSpeed).toBeGreaterThanOrEqual(before.moveSpeed)
      expect(now.zoomSpeed).toBeGreaterThanOrEqual(before.zoomSpeed)
      // The steepest part is at 0: even there, a step of a centimetre changes it by < 2 %
      expect(now.near / before.near).toBeLessThan(1.02)
      expect(now.moveSpeed / before.moveSpeed).toBeLessThan(1.02)
      before = now
    }
  })

  it('ramps logarithmically: each doubling of the distance changes near by a similar factor', () => {
    const ratio = (a: number, b: number) =>
      interiorCameraParams(b).near / interiorCameraParams(a).near
    // Away from the ends, equal factors of distance give about equal factors of near
    expect(ratio(2, 4)).toBeGreaterThan(1.1)
    expect(ratio(4, 8)).toBeGreaterThan(1.1)
    expect(Math.abs(Math.log(ratio(2, 4)) - Math.log(ratio(4, 8)))).toBeLessThan(0.15)
  })
})
