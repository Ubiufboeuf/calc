import { DEFAULT_VARS } from './constants'
import { evaluate } from './evaluate'
import type { Node } from './types'
import { asPolynomial, polynomialRoots, addDistinct, bisect, MAX_ITERATIONS, MAX_POLYNOMIAL_DEGREE } from './polynomial'

export interface RootSearchOptions {
  /** Dominio de búsqueda de funciones no polinómicas; por defecto [-100, 100]. */
  min?: number
  max?: number
  /** Número de subdivisiones del dominio; por defecto 4096. */
  samples?: number
  /** Precisión objetivo sobre x; por defecto 1e-16. */
  tolerance?: number
  /** Límite de raíces devueltas; por defecto 128. */
  maxRoots?: number
}

function minimizeAbs(
  f: (x: number) => number,
  a: number,
  b: number,
  tolerance: number
): number | null {
  const ratio = (Math.sqrt(5) - 1) / 2
  let c = b - ratio * (b - a)
  let d = a + ratio * (b - a)

  for (let i = 0; i < MAX_ITERATIONS; i++) {
    const fc = Math.abs(f(c))
    const fd = Math.abs(f(d))
    if (!Number.isFinite(fc) || !Number.isFinite(fd)) return null

    if (fc < fd) {
      b = d
      d = c
      c = b - ratio * (b - a)
    } else {
      a = c
      c = d
      d = a + ratio * (b - a)
    }
    if (b - a <= tolerance * Math.max(1, Math.abs((a + b) / 2))) break
  }

  return a + (b - a) / 2
}

/** Búsqueda por muestreo: no puede garantizar todas las raíces arbitrarias. */
export function numericalRoots(
  f: (x: number) => number,
  min: number,
  max: number,
  samples: number,
  tolerance: number,
  maxRoots: number,
  isolatedOnly = false
): number[] {
  const roots: number[] = []
  const step = (max - min) / samples
  let previousX = min
  let previous = f(previousX)
  let beforePrevious = Number.NaN

  for (let i = 1; i <= samples; i++) {
    const x = i === samples ? max : min + i * step
    const current = f(x)

    if (previous === 0 && (!isolatedOnly || (beforePrevious !== 0 && current !== 0))) {
      addDistinct(roots, previousX, tolerance * 10)
    }

    if (Number.isFinite(previous) && Number.isFinite(current)) {
      if (Math.sign(previous) !== Math.sign(current) && current !== 0 && previous !== 0) {
        const root = bisect(f, previousX, x, tolerance)
        if (root !== null) addDistinct(roots, root, tolerance * 10)
      }

      // Un mínimo local de |f| podría ser una raíz tangente.
      if (Number.isFinite(beforePrevious) && i >= 2 &&
          Math.abs(previous) < Math.abs(beforePrevious) &&
          Math.abs(previous) < Math.abs(current)) {
        const candidate = minimizeAbs(f, previousX - step, x, tolerance)
        if (candidate !== null && Math.abs(f(candidate)) < tolerance) {
          addDistinct(roots, candidate, tolerance * 10)
        }
      }
    }

    if (roots.length >= maxRoots) break
    beforePrevious = previous
    previous = current
    previousX = x
  }

  if (previous === 0 && (!isolatedOnly || beforePrevious !== 0)) {
    addDistinct(roots, previousX, tolerance * 10)
  }
  return roots.sort((a, b) => a - b).slice(0, maxRoots)
}

/**
 * Devuelve raíces reales aproximadas.
 * - Polinomios de grado <= 12: aislamiento por puntos críticos (hasta el límite
 *   de precisión de number; raíces extremadamente próximas pueden fusionarse).
 * - Otras expresiones: búsqueda acotada por muestreo + bisección + mínimos.
 * Una lista vacía NO demuestra que no existan raíces.
 */
export function findRoots(
  expression: Node,
  variable: string,
  options: RootSearchOptions = {}
): string[] {
  const { min, max, samples, tolerance, maxRoots } = resolveRootOptions(options)

  const polynomial = asPolynomial(expression, variable)
  if (polynomial && polynomial.length === 1 && polynomial[0] === 0) {
    throw new RangeError('La ecuación es una identidad: tiene infinitas soluciones reales')
  }

  if (polynomial && polynomial.length - 1 <= MAX_POLYNOMIAL_DEGREE) {
    const roots = polynomialRoots(polynomial, tolerance)
    if (roots) {
      // Sin dominio explícito, los polinomios se resuelven sobre toda la recta
      // real usando una cota matemática de sus raíces.
      return roots.filter(x =>
        (options.min === undefined || x >= min) &&
        (options.max === undefined || x <= max)
      )
        .slice(0, maxRoots).map(x => String(Object.is(x, -0) ? 0 : x))
    }
  }

  const f = (x: number): number => {
    try {
      return Number(evaluate(expression, { ...DEFAULT_VARS, [variable]: String(x) }))
    } catch {
      return Number.NaN
    }
  }

  return numericalRoots(f, min, max, samples, tolerance, maxRoots)
    .map(x => String(Object.is(x, -0) ? 0 : x))
}

export function resolveRootOptions (options: RootSearchOptions) {
  const {
    min = -100,
    max = 100,
    samples = 4096,
    tolerance = 1e-16,
    maxRoots = 128
  } = options

  if (!(Number.isFinite(min) && Number.isFinite(max) && min < max)) {
    throw new RangeError('El dominio debe tener extremos finitos y min < max')
  }
  if (!(Number.isInteger(samples) && samples > 0 && samples <= 1_000_000)) {
    throw new RangeError('samples debe ser un entero entre 1 y 1_000_000')
  }
  if (!(Number.isFinite(tolerance) && tolerance > 0) ||
      !(Number.isInteger(maxRoots) && maxRoots > 0)) {
    throw new RangeError('tolerance y maxRoots deben ser positivos')
  }

  return { min, max, samples, tolerance, maxRoots }
}
