/** A class with exactly one method */
export class Circle {
  readonly radius = 2

  area(): number {
    return Math.PI * this.radius * this.radius
  }
}
