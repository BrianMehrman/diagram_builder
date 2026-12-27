/**
 * How plants grow
 *
 * Every plant is made of limbs and clumps, so that the whole garden can be drawn with two
 * shapes. A plant fills the box that the building of the same node fills in the city: that
 * keeps labels, edges and indicators in the right place in both skins.
 */

import { Quaternion, Vector3 } from 'three'
import type { PlantKind } from './plantKinds'

type Triple = [number, number, number]

export interface Limb {
  center: Triple
  /** Width, length, width */
  scale: Triple
  rotation: [number, number, number, number]
}

export interface Clump {
  center: Triple
  scale: Triple
  /** 0 is the darkest color of the plant, 1 the brightest */
  shade: number
}

export interface Plant {
  limbs: Limb[]
  clumps: Clump[]
}

export interface PlantSize {
  width: number
  height: number
}

const UP = new Vector3(0, 1, 0)
/** Turns each clump away from the last one, as leaves on a stem do */
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))
/** The crown starts at this part of the height */
const CROWN_START = 0.35
const SAPLING_CLUMPS = 3

function limb(from: Vector3, to: Vector3, radius: number): Limb {
  const along = to.clone().sub(from)
  const length = along.length()
  const turn = new Quaternion().setFromUnitVectors(UP, along.normalize())
  return {
    center: from.clone().add(to).divideScalar(2).toArray(),
    scale: [radius, length, radius],
    rotation: [turn.x, turn.y, turn.z, turn.w],
  }
}

const ball = (center: Triple, radius: number, shade: number): Clump => ({
  center,
  scale: [radius, radius, radius],
  shade,
})

function growTree(
  { width, height }: PlantSize,
  clumpCount: number,
  trunkRadius: number,
  random: () => number
): Plant {
  // A single clump is the whole crown
  const reach = width * (clumpCount === 1 ? 0.45 : 0.36)
  const largest = Math.min(reach, height * 0.3)
  const clumps: Clump[] = []
  const limbs: Limb[] = []

  for (let i = 0; i < clumpCount; i++) {
    const isTop = i === clumpCount - 1
    const radius = largest * (isTop ? 1 : 0.8 + random() * 0.2)
    const upwards = clumpCount === 1 ? 1 : i / (clumpCount - 1)
    const lowest = Math.max(height * CROWN_START, radius)
    const y = lowest + (height - radius - lowest) * upwards
    const angle = i * GOLDEN_ANGLE + random() * 0.6
    const distance = isTop ? 0 : (width / 2 - radius) * (0.7 + random() * 0.3)
    const center = new Vector3(Math.cos(angle) * distance, y, Math.sin(angle) * distance)
    clumps.push(ball(center.toArray(), radius, random()))
    if (isTop) limbs.unshift(limb(new Vector3(), center, trunkRadius))
    else {
      const fork = new Vector3(0, Math.max(y - distance, height * 0.1), 0)
      limbs.push(limb(fork, center, trunkRadius * 0.4))
    }
  }
  return { limbs, clumps }
}

/** Thickness of the trunk, as part of the width of the plant */
const TRUNK = { tree: 0.08, oldGrowth: 0.15, abstract: 0.06, birch: 0.05, sapling: 0.04 }

/**
 * @param methodCount - A tree has one clump of leaves per method, and at least one
 * @param random - Numbers from `seededRandom`: the same node always grows the same plant
 */
export function growPlant(
  kind: PlantKind,
  size: PlantSize,
  methodCount: number,
  random: () => number
): Plant {
  const { width, height } = size
  switch (kind) {
    case 'mound':
      return {
        limbs: [],
        clumps: [
          {
            center: [0, height / 4, 0],
            scale: [width / 2, height / 4, width / 2],
            shade: random(),
          },
        ],
      }
    case 'stones':
      return {
        limbs: [],
        clumps: [0, 1, 2].map((i): Clump => {
          const radius = width * (0.16 + random() * 0.07)
          const angle = (i * Math.PI * 2) / 3 + random()
          const distance = width / 2 - radius
          const center: Triple = [
            Math.cos(angle) * distance,
            radius * 0.8,
            Math.sin(angle) * distance,
          ]
          return { center, scale: [radius, radius * 0.8, radius], shade: random() }
        }),
      }
    case 'standingStone':
      return {
        limbs: [],
        clumps: [
          {
            center: [0, height / 2, 0],
            scale: [width / 2, height / 2, width / 2],
            shade: random(),
          },
        ],
      }
    case 'sapling':
      return growTree(size, SAPLING_CLUMPS, width * TRUNK.sapling, random)
    default:
      return growTree(size, Math.max(methodCount, 1), width * TRUNK[kind], random)
  }
}

const BLOSSOM_SIZES = [0.3, 0.2, 0.125]

/** One blossom on top of the plant per level of nested types, as the city has roof gardens */
export function growBlossoms({ width, height }: PlantSize, levels: number): Clump[] {
  let y = height
  return BLOSSOM_SIZES.slice(0, levels).map((part, i) => {
    const radius = width * part
    y += radius * 2
    return ball([0, y - radius, 0], radius, i / 2)
  })
}

const MAX_FRUITS = 3

/** Fruit on the outside of the leaves, spread over the crown */
export function growFruits({ clumps }: Plant, random: () => number): Clump[] {
  const count = Math.min(MAX_FRUITS, Math.max(2, clumps.length))
  return Array.from({ length: count }, (_, i) => clumps[Math.floor((i * clumps.length) / count)])
    .flatMap((clump) => clump ?? [])
    .map(({ center: [x, y, z], scale: [radius] }, i) => {
      const angle = i * GOLDEN_ANGLE + random() * Math.PI
      const size = Math.min(0.16, radius * 0.35)
      const reach = radius * 0.9
      return ball(
        [x + Math.cos(angle) * reach, y - radius * 0.3, z + Math.sin(angle) * reach],
        size,
        0
      )
    })
}
