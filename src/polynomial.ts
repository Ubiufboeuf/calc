import { DEFAULT_VARS } from './constants'
import { functions } from './lib'
import { parser } from './parser'
import { tokenize } from './tokenize'
import type { Node } from './types'

export type Polynomial = number[] // [término independiente, coeficiente de x, x², ...]
export const MAX_POLYNOMIAL_DEGREE = 12
export const MAX_ITERATIONS = 120

export function trim(coeffs: Polynomial): Polynomial {
  const result = [...coeffs]
  while (result.length > 1 && result[result.length - 1] === 0) result.pop()
  return result
}

export function combine(a: Polynomial, b: Polynomial, subtract = false): Polynomial {
  const result = Array<number>(Math.max(a.length, b.length)).fill(0)
  for (let i = 0; i < result.length; i++) {
    result[i] = (a[i] ?? 0) + (subtract ? -1 : 1) * (b[i] ?? 0)
  }
  return trim(result)
}

export function multiply(a: Polynomial, b: Polynomial): Polynomial | null {
  if (a.length + b.length - 2 > MAX_POLYNOMIAL_DEGREE) return null
  const result = Array<number>(a.length + b.length - 1).fill(0)
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) result[i + j] += a[i] * b[j]
  }
  return result.every(Number.isFinite) ? trim(result) : null
}

/** Reconoce polinomios sin alterar el AST original. */
export function asPolynomial(node: Node, variable: string): Polynomial | null {
  if (node.type === 'number') {
    const value = Number(node.value)
    return Number.isFinite(value) ? [value] : null
  }

  if (node.type === 'variable') {
    const name = node.value
    if (typeof name !== 'string') return null
    if (name === variable) return [0, 1]
    if (!(name in DEFAULT_VARS)) return null

    const constant = Number(DEFAULT_VARS[name as keyof typeof DEFAULT_VARS])
    return Number.isFinite(constant) ? [constant] : null
  }

  if (node.type === 'unary' && node.node) {
    const inner = asPolynomial(node.node, variable)
    if (!inner) return null
    if (node.value === '+') return inner
    if (node.value === '-') return inner.map(value => -value)
    return null
  }

  if (node.type === 'function' && node.function === 'pow') {
    const args = powerArguments(node.value)
    if (!args) return null
    const base = asPolynomial(args[0], variable)
    const exponent = asPolynomial(args[1], variable)
    if (!base || !exponent || exponent.length !== 1) return null
    return polynomialPower(base, exponent[0])
  }

  if (node.type !== 'symbol' || !node.rightNode) return null

  const right = asPolynomial(node.rightNode, variable)
  if (!right) return null

  // Soporte de operadores unarios cuando el AST omite leftNode.
  if (!node.leftNode) {
    if (node.value === '+') return right
    if (node.value === '-') return right.map(value => -value)
    return null
  }

  const left = asPolynomial(node.leftNode, variable)
  if (!left) return null

  switch (node.value) {
    case '+': return combine(left, right)
    case '-': return combine(left, right, true)
    case '*': return multiply(left, right)
    case '/': {
      const divisor = right[0]
      if (right.length !== 1 || divisor === undefined || divisor === 0) return null
      const divided = left.map(value => value / divisor)
      return divided.every(Number.isFinite) ? trim(divided) : null
    }
    default: return null
  }
}

export function polyValue(coeffs: Polynomial, x: number): number {
  let value = 0
  for (let i = coeffs.length - 1; i >= 0; i--) value = value * x + coeffs[i]
  return value
}

function nearlyPolynomialZero(coeffs: Polynomial, x: number): boolean {
  const value = polyValue(coeffs, x)
  if (value === 0) return true
  if (!Number.isFinite(value)) return false

  // Margen por error de redondeo al evaluar el polinomio en x.
  let scale = 0
  for (let i = coeffs.length - 1; i >= 0; i--) {
    scale = scale * Math.abs(x) + Math.abs(coeffs[i])
  }
  return Math.abs(value) <= 64 * Number.EPSILON * scale
}

export function addDistinct(roots: number[], root: number, tolerance: number): void {
  if (!Number.isFinite(root)) return
  if (roots.some(existing =>
    Math.abs(existing - root) <= tolerance * Math.max(1, Math.abs(existing), Math.abs(root))
  )) return
  roots.push(root)
}

export function bisect(
  f: (x: number) => number,
  a: number,
  b: number,
  tolerance: number
): number | null {
  let fa = f(a)
  let fb = f(b)
  if (!Number.isFinite(fa) || !Number.isFinite(fb)) return null
  if (fa === 0) return a
  if (fb === 0) return b
  if (Math.sign(fa) === Math.sign(fb)) return null

  const initialMagnitude = Math.min(Math.abs(fa), Math.abs(fb))

  for (let i = 0; i < MAX_ITERATIONS; i++) {
    const mid = a + (b - a) / 2
    if (mid === a || mid === b) break
    const fm = f(mid)
    if (!Number.isFinite(fm)) return null
    if (fm === 0) return mid

    if (Math.sign(fm) === Math.sign(fa)) {
      a = mid
      fa = fm
    } else {
      b = mid
      fb = fm
    }

    if (b - a <= tolerance * Math.max(1, Math.abs(mid))) break
  }

  const root = a + (b - a) / 2
  const residual = Math.abs(f(root))

  // Evita aceptar un polo como raíz solo porque hay cambio de signo.
  if (!Number.isFinite(residual) || residual >= initialMagnitude) return null
  return root
}

/** Aísla raíces reales de un polinomio mediante raíces de la derivada. */
export function polynomialRoots(coeffs: Polynomial, tolerance: number): number[] | null {
  coeffs = trim(coeffs)
  const degree = coeffs.length - 1
  if (degree === 0) return []
  if (degree === 1) {
    const root = -coeffs[0] / coeffs[1]
    return Number.isFinite(root) ? [root] : null
  }

  const leading = coeffs[degree]
  const ratios = coeffs.slice(0, -1).map(v => Math.abs(v / leading))
  const bound = 1 + Math.max(0, ...ratios)
  if (!Number.isFinite(bound)) return null

  const derivative = coeffs.slice(1).map((value, index) => value * (index + 1))
  const critical = polynomialRoots(derivative, tolerance)
  if (!critical) return null

  const inside = critical.filter(x => x > -bound && x < bound)
  const endpoints = [-bound, ...inside, bound].sort((a, b) => a - b)
  const roots: number[] = []

  for (const point of inside) {
    if (nearlyPolynomialZero(coeffs, point)) addDistinct(roots, point, tolerance)
  }

  for (let i = 1; i < endpoints.length; i++) {
    const a = endpoints[i - 1]
    const b = endpoints[i]
    if (roots.includes(a) || roots.includes(b)) continue
    const root = bisect(x => polyValue(coeffs, x), a, b, tolerance)
    if (root !== null) addDistinct(roots, root, tolerance)
  }

  return roots.sort((a, b) => a - b)
}


/** Extrae los dos argumentos de pow respetando los paréntesis anidados. */
export function powerArguments (value: string): [Node, Node] | null {
  const content = value.slice(value.indexOf('(') + 1, -1)
  let depth = 0
  let separator = -1
  for (let i = 0; i < content.length; i++) {
    const char = content[i]
    if (char === '(') depth++
    if (char === ')') depth--
    if (char === ',' && depth === 0) {
      if (separator !== -1) return null
      separator = i
    }
  }
  if (separator === -1) return null
  const left = content.slice(0, separator)
  const right = content.slice(separator + 1)
  if (!left.trim() || !right.trim()) return null
  return [left, right].map(arg => parser(tokenize(arg, Object.keys(functions)))) as [Node, Node]
}

export function polynomialPower (base: Polynomial, exponent: number): Polynomial | null {
  if (!Number.isSafeInteger(exponent) || exponent < 0) return null
  if (base.length === 1) {
    const value = Math.pow(base[0], exponent)
    return Number.isFinite(value) ? [value] : null
  }
  if ((base.length - 1) * exponent > MAX_POLYNOMIAL_DEGREE) return null
  let result: Polynomial = [1]
  for (let i = 0; i < exponent; i++) {
    const next = multiply(result, base)
    if (!next) return null
    result = next
  }
  return result
}
