import { Circle } from '../shapes/Circle'

/** A class with eight methods: public, protected and private ones */
export class Invoice {
  private lines: number[] = []

  constructor(private readonly customer: string) {}

  addLine(amount: number): void {
    this.lines.push(amount)
  }

  total(): number {
    return this.lines.reduce((sum, line) => sum + line, 0)
  }

  describe(): string {
    return `${this.customer}: ${this.total()}`
  }

  protected tax(): number {
    return this.total() * 0.2
  }

  protected discount(): number {
    return this.lines.length > 5 ? 0.1 : 0
  }

  private round(value: number): number {
    return Math.round(value * 100) / 100
  }

  static empty(customer: string): Invoice {
    return new Invoice(customer)
  }

  badge(): number {
    return new Circle(this.round(this.tax())).area() + this.discount()
  }
}
