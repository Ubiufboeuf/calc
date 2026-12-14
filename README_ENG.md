# Zalk

Mathematical expression engine developed in TypeScript. Supports complex expressions, variables, scientific functions, and real equation and inequality solving.

## Installation

```bash
# npm
npm install -E @mangufaf/zalk

# pnpm
pnpm add -E @mangufaf/zalk

# bun
bun add -E @mangufaf/zalk
```

## Usage

```ts
import { calc, prepare, solve } from '@mangufaf/zalk'

calc('2 + 3 * 4')               // '14'
calc('sqrt(16) + pow(2, 3)')    // '12'
calc('100 + 15%')               // '115'
calc('2PI * r', { r: 5 })       // '31.41592653589793'

// Repeated evaluations with a preprocessed AST
const expr = prepare('sqrt(pow(x, 2) + pow(y, 2))')
expr.evaluate({ x: 3, y: 4 })  // '5'

// Equation and inequality solving
solve('2x = 5', 'x')            // ['2.5']
solve('pow(x, 2) = 4', 'x')     // ['-2', '2']
solve('x(2x + 1) = 10', 'x')    // ['-2.5', '2']
solve('2x > 6', 'x')            // ['(3, ∞)']
solve('-2x <= 6', 'x')          // ['[-3, ∞)']
solve('pow(x, 2) >= 4', 'x')    // ['(-∞, -2]', '[2, ∞)']

// Solving with custom options
solve('sin(x) = 0', 'x', {
  min: -20,
  max: 20,
  samples: 8192,
  tolerance: 1e-16
})
```

## Features

- Mathematical operations with operator precedence and parentheses.
- Scientific functions, variables, and mathematical constants.
- Implicit multiplication and contextual percentages.
- `prepare` function for optimizing repeated evaluations.
- `solve` function for solving real equations and inequalities.
- Configurable search interval, sampling, and tolerance.
- Custom tokenizer, parser, AST, and evaluator.
- No runtime dependencies.

`solve` returns equation roots or inequality solution intervals as `string[]`. It supports `=`, `>`, `<`, `>=`, `<=`, `≥`, and `≤`, without chained comparisons.

**Note:** `solve` uses numerical methods and is subject to JavaScript’s numerical precision. For general functions, it does not guarantee finding all solutions. For recognized polynomial and rational inequalities, it considers the entire real line unless bounds are specified; otherwise, it uses the search domain (default: `[-100, 100]`).

## How It Works

**Tokenization → Parsing → AST → Evaluation**

All processing is implemented in TypeScript without using `eval()`.

## Authorship

The mathematical expression engine, including the tokenizer, parser, AST, evaluator, and the `calc` and `prepare` functions, was developed by the project author.

**The `solve` function is the sole exception:** its implementation was generated using artificial intelligence and was not originally written by the author.

## License

MIT