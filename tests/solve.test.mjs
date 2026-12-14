import { test } from 'node:test'
import assert from 'node:assert/strict'
import { solve, calc } from '../src/zalk.ts'

const cases = [
  ['2x > 6', ['(3, ∞)']],
  ['2x < 6', ['(-∞, 3)']],
  ['2x >= 6', ['[3, ∞)']],
  ['2x <= 6', ['(-∞, 3]']],
  ['2x ≥ 6', ['[3, ∞)']],
  ['2x ≤ 6', ['(-∞, 3]']],
  ['-2x <= 6', ['[-3, ∞)']],
  ['3x + 2 > x + 8', ['(3, ∞)']],
  ['pow(x, 2) <= 4', ['[-2, 2]']],
  ['pow(x, 2) > 4', ['(-∞, -2)', '(2, ∞)']],
  ['pow(x, 2) >= 4', ['(-∞, -2]', '[2, ∞)']],
  ['pow(x, 2) < 4', ['(-2, 2)']],
  ['(x-2)*(x-2) > 0', ['(-∞, 2)', '(2, ∞)']],
  ['pow(x-2, 2) <= 0', ['[2, 2]']],
  ['pow(x-2, 2) >= 0', ['(-∞, ∞)']],
  ['pow(x-2, 3) < 0', ['(-∞, 2)']],
  ['pow(x, 2) < 0', []],
  ['x >= x', ['(-∞, ∞)']],
  ['x > x', []],
  ['2 < 3', ['(-∞, ∞)']],
  ['2 > 3', []],
  ['1/x > 0', ['(0, ∞)']],
  ['(x+2)/(x-1) <= 0', ['[-2, 1)']],
  ['(x-1)/(x-1) >= 1', ['(-∞, 1)', '(1, ∞)']],
  ['1/(1/x) > 0', ['(0, ∞)']],
  ['1/(x-x) > 0', []],
  ['pow(x, -2) > 0', ['(-∞, 0)', '(0, ∞)']],
  ['pow(1/x, 0) > 0', ['(-∞, 0)', '(0, ∞)']],
  ['x < 3', ['[0, 3)'], { min: 0, max: 5 }],
  ['x >= 2', ['[2, 5]'], { min: 2, max: 5 }],
  ['x > 200', ['(200, ∞)'], { min: 200 }],
  ['x <= -200', ['(-∞, -200]'], { max: -200 }],
  ['abs(x) <= 2', ['[-2, 2]']],
  ['abs(x-1) <= 0', ['[1, 1]']],
  ['abs(x-1) > 0', ['[-100, 1)', '(1, 100]']],
  ['sqrt(x) >= 0', ['[0, 100]']],
  ['log(x) >= 0', ['[1, 100]']],
  ['sin(x)-sin(x) >= 0', ['[-100, 100]']],
  ['exp(x) > 0', ['[-2, 2]'], { min: -2, max: 2 }],
  ['2x = 5', ['2.5']],
  ['pow(x, 2) = 4', ['-2', '2']],
  ['x(2x + 1) = 10', ['-2.5', '2']],
  ['-x = 2', ['-2']],
  ['x < 2 < 3', []],
  ['x >=', []],
  ['x', []]
]

for (const [expression, expected, options] of cases) {
  test(expression, () => assert.deepEqual(solve(expression, 'x', options), expected))
}

test('variable de resolución configurable', () => {
  assert.deepEqual(solve('2t > 6', 't'), ['(3, ∞)'])
})

test('raíces irracionales aproximadas', () => {
  const [interval] = solve('pow(x, 2) < 2', 'x')
  const [min, max] = interval.slice(1, -1).split(', ').map(Number)
  assert.ok(Math.abs(min + Math.sqrt(2)) < 1e-12)
  assert.ok(Math.abs(max - Math.sqrt(2)) < 1e-12)
})

test('límite de dominio numérico aproximado', () => {
  const [interval] = solve('sqrt(x) < 2', 'x')
  assert.ok(interval.startsWith('[0, '))
  assert.ok(interval.endsWith(')'))
  assert.ok(Math.abs(Number(interval.slice(4, -1)) - 4) < 1e-12)
})

test('rechaza variables desconocidas en inecuaciones', () => {
  assert.throws(() => solve('x > y', 'x'), ReferenceError)
})

test('rechaza dominio inválido', () => {
  assert.throws(() => solve('x > 1', 'x', { min: 2, max: 1 }), RangeError)
})

test('rechaza un límite insuficiente de raíces en inecuaciones', () => {
  assert.throws(() => solve('pow(x, 2) > 4', 'x', { maxRoots: 1 }), RangeError)
})

test('conserva el comportamiento de las identidades en ecuaciones', () => {
  assert.throws(() => solve('x = x', 'x'), RangeError)
})

test('calc conserva porcentajes y funciones', () => {
  assert.equal(calc('100 + 15%'), '115')
  assert.equal(calc('sqrt(16) + pow(2, 3)'), '12')
})
