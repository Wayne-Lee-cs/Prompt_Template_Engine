// Feature: prompt-template-engine, Property 5: Partial Rendering with Shared Context
// **Validates: Requirements 3.1, 3.3, 3.4**

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { parse } from './parser';
import { render, PartialRegistry } from './renderer';

/**
 * Generator for valid variable name first characters: [a-zA-Z_]
 */
const validFirstChar = fc.mapToConstant(
  { num: 26, build: (v) => String.fromCharCode(0x41 + v) }, // A-Z
  { num: 26, build: (v) => String.fromCharCode(0x61 + v) }, // a-z
  { num: 1, build: () => '_' },
);

/**
 * Generator for valid variable name rest characters: [a-zA-Z0-9_]
 */
const validRestChar = fc.mapToConstant(
  { num: 26, build: (v) => String.fromCharCode(0x41 + v) }, // A-Z
  { num: 26, build: (v) => String.fromCharCode(0x61 + v) }, // a-z
  { num: 10, build: (v) => String.fromCharCode(0x30 + v) }, // 0-9
  { num: 1, build: () => '_' },
);

/**
 * Generator for valid variable names matching [a-zA-Z_][a-zA-Z0-9_]*
 */
const validVariableName = fc
  .tuple(validFirstChar, fc.array(validRestChar, { minLength: 0, maxLength: 10 }))
  .map(([first, rest]) => first + rest.join(''))
  .filter((name) => name !== 'else');

/**
 * Generator for primitive values suitable for template rendering.
 */
const primitiveValue = fc.oneof(
  fc.string({ minLength: 1, maxLength: 20 }).filter((s) => !s.includes('{{') && !s.includes('}}')),
  fc.integer({ min: -1000, max: 1000 }),
  fc.boolean(),
);

describe('Property 5: Partial Rendering with Shared Context', () => {
  it('should inline partial content at the reference point with variable resolved from parent context', () => {
    fc.assert(
      fc.property(
        validVariableName,
        validVariableName,
        primitiveValue,
        (partialName, varName, value) => {
          // Ensure partial name and variable name are different
          fc.pre(partialName !== varName);

          const partialTemplate = `Hello, {{${varName}}}!`;
          const parentTemplate = `Start {{> ${partialName}}} End`;

          const registry = new PartialRegistry();
          registry.register(partialName, partialTemplate);

          const ast = parse(parentTemplate);
          const context = { [varName]: value };
          const result = render(ast, context, registry.toMap());

          // The partial should be rendered inline with the variable resolved
          expect(result).toBe(`Start Hello, ${String(value)}! End`);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should resolve multiple variables in a partial from the same parent context', () => {
    // Generate 2-3 unique variable names
    const multiVarGen = fc
      .array(
        fc.tuple(validVariableName, primitiveValue),
        { minLength: 2, maxLength: 3 },
      )
      .filter((pairs) => new Set(pairs.map(([n]) => n)).size === pairs.length);

    fc.assert(
      fc.property(
        validVariableName,
        multiVarGen,
        (partialName, varPairs) => {
          // Ensure partial name doesn't collide with any variable name
          fc.pre(varPairs.every(([n]) => n !== partialName));

          // Build partial template with all variables: "{{var1}} {{var2}} {{var3}}"
          const partialTemplate = varPairs.map(([name]) => `{{${name}}}`).join(' ');
          const parentTemplate = `Before {{> ${partialName}}} After`;

          const registry = new PartialRegistry();
          registry.register(partialName, partialTemplate);

          const context: Record<string, unknown> = {};
          for (const [name, value] of varPairs) {
            context[name] = value;
          }

          const ast = parse(parentTemplate);
          const result = render(ast, context, registry.toMap());

          const expectedPartialOutput = varPairs.map(([, v]) => String(v)).join(' ');
          expect(result).toBe(`Before ${expectedPartialOutput} After`);
        },
      ),
      { numRuns: 100 },
    );
  });
});
