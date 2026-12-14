# Zalk

Motor de expresiones matemáticas desarrollado en TypeScript. Permite evaluar operaciones complejas, utilizar variables y funciones científicas, y resolver ecuaciones e inecuaciones reales.

## Instalación

```bash
# npm
npm install -E @mangufaf/zalk

# pnpm
pnpm add -E @mangufaf/zalk

# bun
bun add -E @mangufaf/zalk
```

## Uso

```ts
import { calc, prepare, solve } from '@mangufaf/zalk'

calc('2 + 3 * 4')               // '14'
calc('sqrt(16) + pow(2, 3)')    // '12'
calc('100 + 15%')               // '115'
calc('2PI * r', { r: 5 })       // '31.41592653589793'

// Evaluaciones repetidas con AST preprocesado
const expr = prepare('sqrt(pow(x, 2) + pow(y, 2))')
expr.evaluate({ x: 3, y: 4 })  // '5'

// Resolución de ecuaciones e inecuaciones
solve('2x = 5', 'x')            // ['2.5']
solve('pow(x, 2) = 4', 'x')     // ['-2', '2']
solve('x(2x + 1) = 10', 'x')    // ['-2.5', '2']
solve('2x > 6', 'x')            // ['(3, ∞)']
solve('-2x <= 6', 'x')          // ['[-3, ∞)']
solve('pow(x, 2) >= 4', 'x')    // ['(-∞, -2]', '[2, ∞)']

// Resolución con opciones personalizadas
solve('sin(x) = 0', 'x', {
  min: -20,
  max: 20,
  samples: 8192,
  tolerance: 1e-16
})
```

## Características

- Operaciones matemáticas con precedencia y paréntesis.
- Funciones científicas, variables y constantes matemáticas.
- Multiplicación implícita y porcentajes contextuales.
- Función `prepare` para optimizar evaluaciones repetidas.
- Función `solve` para resolver ecuaciones e inecuaciones reales.
- Búsqueda configurable mediante intervalo, muestreo y tolerancia.
- Tokenizador, parser, AST y evaluador propios.
- Sin dependencias de ejecución.

`solve` devuelve las raíces de una ecuación o los intervalos de solución de una inecuación como `string[]`. Admite `=`, `>`, `<`, `>=`, `<=`, `≥` y `≤`, sin comparaciones encadenadas.

**Nota:** `solve` utiliza métodos numéricos y está sujeto a la precisión de JavaScript. Para funciones generales no garantiza encontrar todas las soluciones. En inecuaciones polinómicas y racionales reconocidas, considera toda la recta real salvo que se indiquen límites; para las demás utiliza el dominio de búsqueda (por defecto, `[-100, 100]`).

## Funcionamiento

**Tokenización → Análisis sintáctico → AST → Evaluación**

Todo el procesamiento está implementado en TypeScript, sin utilizar `eval()`.

## Autoría

El motor de expresiones matemáticas, incluyendo el tokenizador, parser, AST, evaluador y las funciones `calc` y `prepare`, fue desarrollado por el autor del proyecto.

**La función `solve` es la única excepción:** su implementación fue generada mediante inteligencia artificial y no corresponde a código desarrollado originalmente por el autor.

## Licencia

MIT