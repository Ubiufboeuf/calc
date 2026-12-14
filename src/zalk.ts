import { evaluate } from './evaluate'
import { parser } from './parser'
import { preprocess } from './preprocess'
import { DEFAULT_VARS } from './constants'
import { functions } from './lib'
import type { ExternalVars, Vars, Node } from './types'
import { tokenize } from './tokenize'
import { findRoots, type RootSearchOptions } from './find-roots'
import { findInequality, type InequalityOperator } from './find-inequalities'

export function calc (operation: string, externalVars: ExternalVars = {}): string {
  if (!operation) return ''

  const preparedOperation = preprocess(operation)
  // console.log(preparedOperation)
  
  const tokens = tokenize(preparedOperation, Object.keys(functions))
  
  const tree = parser(tokens)
  // console.log('tree:', tree)
  
  const vars: Vars = {}
  for (const k in externalVars) {
    const v = externalVars[k]
    vars[k] = typeof v === 'string' ? v : String(v)
  }

  const result = evaluate(tree, { ...DEFAULT_VARS, ...vars })
  // console.log('result:', result)

  return result
}

export function prepare (operation: string) {
  const preparedOperation = preprocess(operation)
  
  const tokens = tokenize(preparedOperation, Object.keys(functions))
  
  const tree = parser(tokens)

  const formula = (externalVars: ExternalVars = {}) => {
    const vars: Vars = {}
    for (const k in externalVars) {
      const v = externalVars[k]
      vars[k] = typeof v === 'string' ? v : String(v)
    }
    return evaluate(tree, { ...DEFAULT_VARS, ...vars })
  }

  formula.evaluate = formula

  return formula
}

/**
 * Encuentra raíces reales de ecuaciones o intervalos de inecuaciones. Para polinomios de grado <= 12 busca todas las
 * raíces reales distintas; para otras funciones busca raíces numéricamente
 * dentro del intervalo indicado (sin garantía de encontrarlas todas).
 */
export function solve(
  equation: string,
  variable: string,
  options: RootSearchOptions = {}
): string[] {
  const parts = equation.replace(/≤/g, '<=').replace(/≥/g, '>=').split(/(<=|>=|=|<|>)/)
  if (parts.length !== 3 || !parts[0].trim() || !parts[2].trim()) return []

  const [left, operator, right] = parts
  const leftTokens = tokenize(preprocess(left.trim()), Object.keys(functions))
  const rightTokens = tokenize(preprocess(right.trim()), Object.keys(functions))

  if (operator !== '=') {
    // evaluate trata variables inexistentes como cadenas vacías; eso no es válido al resolver.
    for (const token of [...leftTokens, ...rightTokens]) {
      if (/^[a-zA-Z_]\w*$/.test(token) && token !== variable &&
          !Object.hasOwn(DEFAULT_VARS, token) && !Object.hasOwn(functions, token)) {
        throw new ReferenceError(`Variable desconocida: ${token}`)
      }
    }
  }

  const leftAST = parser(leftTokens)
  const rightAST = parser(rightTokens)

  const difference: Node = {
    type: 'symbol',
    value: '-',
    leftNode: leftAST,
    rightNode: rightAST
  }

  if (operator === '=') return findRoots(difference, variable, options)
  return findInequality(difference, variable, operator as InequalityOperator, options)
}
