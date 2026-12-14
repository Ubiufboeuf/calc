import { DEFAULT_VARS } from './constants'
import { evaluate } from './evaluate'
import { numericalRoots, resolveRootOptions, type RootSearchOptions } from './find-roots'
import { asPolynomial, combine, multiply, polyValue, polynomialPower, polynomialRoots, powerArguments, type Polynomial } from './polynomial'
import type { Node } from './types'

export type InequalityOperator = '>' | '<' | '>=' | '<='

interface Rational {
  numerator: Polynomial
  denominator: Polynomial
  // Conserva las restricciones de dominio incluso si se cancelan factores.
  exclusions: Polynomial[]
}

interface Boundary {
  value: number
  root?: boolean
  excluded?: boolean
  included?: boolean
}

interface Interval {
  min: number
  max: number
  includeMin: boolean
  includeMax: boolean
}

function asRational (node: Node, variable: string): Rational | null {
  const polynomial = asPolynomial(node, variable)
  if (polynomial && polynomial.every(Number.isFinite)) {
    return { numerator: polynomial, denominator: [1], exclusions: [] }
  }

  if (node.type === 'unary' && node.node) {
    const inner = asRational(node.node, variable)
    if (!inner) return null
    if (node.value === '-') inner.numerator = inner.numerator.map(value => -value)
    return inner
  }

  if (node.type === 'function' && node.function === 'pow') {
    const args = powerArguments(node.value)
    if (!args) return null
    const base = asRational(args[0], variable)
    const exponent = asPolynomial(args[1], variable)
    if (!base || !exponent || exponent.length !== 1 || !Number.isSafeInteger(exponent[0])) return null
    const power = exponent[0]
    const numerator = polynomialPower(power < 0 ? base.denominator : base.numerator, Math.abs(power))
    const denominator = polynomialPower(power < 0 ? base.numerator : base.denominator, Math.abs(power))
    if (!numerator || !denominator) return null
    return {
      numerator,
      denominator,
      exclusions: [...base.exclusions, ...(power < 0 ? [base.numerator] : [])]
    }
  }

  if (node.type !== 'symbol' || !node.leftNode || !node.rightNode) return null
  const left = asRational(node.leftNode, variable)
  const right = asRational(node.rightNode, variable)
  if (!left || !right) return null

  const exclusions = [...left.exclusions, ...right.exclusions]
  let numerator: Polynomial | null
  let denominator: Polynomial | null

  switch (node.value) {
    case '+':
    case '-': {
      const a = multiply(left.numerator, right.denominator)
      const b = multiply(right.numerator, left.denominator)
      if (!a || !b) return null
      numerator = combine(a, b, node.value === '-')
      denominator = multiply(left.denominator, right.denominator)
      break
    }
    case '*':
      numerator = multiply(left.numerator, right.numerator)
      denominator = multiply(left.denominator, right.denominator)
      break
    case '/':
      numerator = multiply(left.numerator, right.denominator)
      denominator = multiply(left.denominator, right.numerator)
      exclusions.push(right.numerator)
      break
    default: return null
  }

  if (!numerator || !denominator || !numerator.every(Number.isFinite)) return null
  return { numerator, denominator, exclusions }
}

function satisfies (value: number, operator: InequalityOperator): boolean {
  if (!Number.isFinite(value)) return false
  switch (operator) {
    case '>': return value > 0
    case '<': return value < 0
    case '>=': return value >= 0
    case '<=': return value <= 0
  }
}

function formatNumber (value: number): string {
  if (value === Infinity) return '∞'
  if (value === -Infinity) return '-∞'
  return String(Object.is(value, -0) ? 0 : value)
}

function formatInterval (interval: Interval): string {
  const { min, max, includeMin, includeMax } = interval
  return `${includeMin ? '[' : '('}${formatNumber(min)}, ${formatNumber(max)}${includeMax ? ']' : ')'}`
}

function addInterval (intervals: Interval[], next: Interval): void {
  const previous = intervals[intervals.length - 1]
  if (previous && previous.max === next.min && (previous.includeMax || next.includeMin)) {
    previous.max = next.max
    previous.includeMax = next.includeMax
  } else {
    intervals.push(next)
  }
}

function buildIntervals (
  boundaries: Boundary[],
  includesPoint: (boundary: Boundary) => boolean,
  includesSpace: (left: number, right: number) => boolean
): string[] {
  const intervals: Interval[] = []
  for (let i = 0; i < boundaries.length; i++) {
    const current = boundaries[i].value
    if (i > 0) {
      const previous = boundaries[i - 1].value
      if (includesSpace(previous, current)) {
        addInterval(intervals, { min: previous, max: current, includeMin: false, includeMax: false })
      }
    }
    if (Number.isFinite(current) && includesPoint(boundaries[i])) {
      addInterval(intervals, { min: current, max: current, includeMin: true, includeMax: true })
    }
  }
  return intervals.map(formatInterval)
}

function polynomialSign (polynomial: Polynomial, x: number): number {
  if (Number.isFinite(x)) return Math.sign(polyValue(polynomial, x))
  const leading = Math.sign(polynomial[polynomial.length - 1])
  return x === -Infinity && (polynomial.length - 1) % 2 !== 0 ? -leading : leading
}

function rationalIntervals (
  rational: Rational,
  operator: InequalityOperator,
  options: RootSearchOptions,
  tolerance: number,
  maxRoots: number
): string[] | null {
  const { numerator, denominator, exclusions } = rational
  const restrictions = [denominator, ...exclusions]
  if (restrictions.some(poly => poly.length === 1 && poly[0] === 0)) return []

  const min = options.min ?? -Infinity
  const max = options.max ?? Infinity
  const boundaries: Boundary[] = [{ value: min }, { value: max }]
  const samePoint = (a: number, b: number) => a === b || (
    Number.isFinite(a) && Number.isFinite(b) &&
    Math.abs(a - b) <= Math.max(tolerance, 8 * Number.EPSILON) * Math.max(1, Math.abs(a), Math.abs(b))
  )

  const addRoots = (poly: Polynomial, excluded: boolean): boolean => {
    const roots = polynomialRoots(poly, tolerance)
    if (!roots) return false
    for (const value of roots) {
      if (value < min && !samePoint(value, min) || value > max && !samePoint(value, max)) continue
      let boundary = boundaries.find(point => samePoint(point.value, value))
      if (!boundary) {
        boundary = { value }
        boundaries.push(boundary)
      }
      if (excluded) boundary.excluded = true
      else boundary.root = true
    }
    return true
  }

  if (!addRoots(numerator, false)) return null
  if (!restrictions.every(poly => addRoots(poly, true))) return null
  if (boundaries.filter(point => point.root || point.excluded).length > maxRoots) {
    throw new RangeError('maxRoots es insuficiente para resolver la inecuación')
  }
  boundaries.sort((a, b) => a.value - b.value)

  const sign = (x: number) => polynomialSign(numerator, x) * polynomialSign(denominator, x)
  return buildIntervals(
    boundaries,
    point => !point.excluded && satisfies(point.root ? 0 : sign(point.value), operator),
    (left, right) => {
      // En los extremos infinitos el signo lo determina el término dominante.
      const x = !Number.isFinite(left) ? left : !Number.isFinite(right) ? right : left / 2 + right / 2
      return satisfies(sign(x), operator)
    }
  )
}

/** Aproximación para funciones generales: detecta raíces y cambios de pertenencia. */
function numericalIntervals (
  expression: Node,
  variable: string,
  operator: InequalityOperator,
  options: ReturnType<typeof resolveRootOptions>
): string[] {
  const { min, max, samples, tolerance, maxRoots } = options
  const f = (x: number): number => {
    try {
      return Number(evaluate(expression, { ...DEFAULT_VARS, [variable]: String(x) }))
    } catch {
      return NaN
    }
  }
  const includes = (x: number) => satisfies(f(x), operator)
  const step = (max - min) / samples
  const boundaries: Boundary[] = [{ value: min }, { value: max }]
  const roots = numericalRoots(f, min, max, samples, tolerance, maxRoots + 1, true)
  if (roots.length > maxRoots) throw new RangeError('maxRoots es insuficiente para resolver la inecuación')

  const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(tolerance * 10, 8 * Number.EPSILON) * Math.max(1, Math.abs(a), Math.abs(b))
  for (const root of roots) {
    // Una discontinuidad no debe convertirse en una raíz por un cambio de signo.
    if (!Number.isFinite(f(root)) || Math.abs(f(root)) > Math.max(tolerance, 1e-12)) continue
    const existing = boundaries.find(point => near(point.value, root))
    if (existing) existing.root = true
    else boundaries.push({ value: root, root: true })
  }

  let previous = min
  let previousIncluded = includes(min)
  for (let i = 1; i <= samples; i++) {
    const current = i === samples ? max : min + step * i
    const currentIncluded = includes(current)
    if (previousIncluded !== currentIncluded) {
      let a = previous
      let b = current
      // Busca el cambio de pertenencia, incluso en un límite de dominio.
      for (let j = 0; j < 120; j++) {
        const middle = a / 2 + b / 2
        if (middle === a || middle === b || b - a <= tolerance * Math.max(1, Math.abs(middle))) break
        if (includes(middle) === previousIncluded) a = middle
        else b = middle
      }
      // Un límite de dominio puede coincidir con un extremo válido del muestreo.
      const fa = f(a)
      const fb = f(b)
      const domainChange = Number.isFinite(fa) !== Number.isFinite(fb)
      const value = domainChange ? (Number.isFinite(fa) ? a : b) : a / 2 + b / 2
      if (!boundaries.some(point => near(point.value, value))) {
        // Si el límite exacto se puede evaluar, se conserva su pertenencia.
        const exact = [a, b].find(x => f(x) === 0)
        boundaries.push(exact === undefined ? { value, included: includes(value) } : { value: exact, root: true })
      }
    }
    previous = current
    previousIncluded = currentIncluded
  }

  if (boundaries.length - 2 > maxRoots) throw new RangeError('maxRoots es insuficiente para resolver la inecuación')
  boundaries.sort((a, b) => a.value - b.value)
  return buildIntervals(
    boundaries,
    point => point.root ? satisfies(0, operator) : point.included ?? includes(point.value),
    (left, right) => includes(left / 2 + right / 2)
  )
}

/** Devuelve intervalos reales disjuntos, con extremos abiertos o cerrados. */
export function findInequality (
  expression: Node,
  variable: string,
  operator: InequalityOperator,
  options: RootSearchOptions = {}
): string[] {
  const rational = asRational(expression, variable)
  if (rational) {
    // En la ruta algebraica, un extremo omitido significa infinito, no ±100.
    const min = options.min ?? -Infinity
    const max = options.max ?? Infinity
    if ((options.min !== undefined && !Number.isFinite(min)) ||
        (options.max !== undefined && !Number.isFinite(max)) || min >= max) {
      throw new RangeError('El dominio debe tener extremos válidos y min < max')
    }
    const resolved = resolveRootOptions({ ...options, min: -100, max: 100 })
    const result = rationalIntervals(rational, operator, options, resolved.tolerance, resolved.maxRoots)
    if (result !== null) return result
  }
  return numericalIntervals(expression, variable, operator, resolveRootOptions(options))
}
