// Feature: prompt-template-engine, Property 1: Variable Resolution
// **Validates: Requirements 1.1, 1.4, 1.5**

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { parse } from './parser';
import { render } from './renderer';
import type { ASTNode } from './types';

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
 * Generator for primitive values that can be used in context
 */
const primitiveValue = fc.oneof(
  fc.string({ minLength: 1, maxLength: 20 }).filter((s) => !s.includes('{{') && !s.includes('}}')),
  fc.integer({ min: -1000, max: 1000 }),
  fc.boolean(),
  fc.float({ min: -1000, max: 1000, noNaN: true }),
);

describe('Property 1: Variable Resolution', () => {
  it('should replace simple {{varName}} placeholders with the string representation of the context value', () => {
    fc.assert(
      fc.property(
        validVariableName,
        primitiveValue,
        (varName, value) => {
          const template = `{{${varName}}}`;
          const context = { [varName]: value };
          const ast = parse(template);
          const result = render(ast, context, new Map());

          expect(result).toBe(String(value));
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should replace {{varName}} embedded in surrounding text', () => {
    // Use safe text that doesn't contain { or } to avoid interfering with template syntax
    const safeText = fc.string({ minLength: 0, maxLength: 20 }).filter(
      (s) => !s.includes('{') && !s.includes('}')
    );

    fc.assert(
      fc.property(
        validVariableName,
        primitiveValue,
        safeText,
        safeText,
        (varName, value, prefix, suffix) => {
          const template = `${prefix}{{${varName}}}${suffix}`;
          const context = { [varName]: value };
          const ast = parse(template);
          const result = render(ast, context, new Map());

          expect(result).toBe(`${prefix}${String(value)}${suffix}`);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should resolve dot-notation {{a.b.c}} by traversing nested context objects', () => {
    // Generate a path of 2-4 segments
    const dotPath = fc
      .array(validVariableName, { minLength: 2, maxLength: 4 })
      // Ensure all segments are unique to avoid collisions in nested object
      .filter((segments) => new Set(segments).size === segments.length);

    fc.assert(
      fc.property(
        dotPath,
        primitiveValue,
        (pathSegments, value) => {
          const templateVar = pathSegments.join('.');
          const template = `{{${templateVar}}}`;

          // Build nested context: for path [a, b, c] with value v → { a: { b: { c: v } } }
          let context: Record<string, unknown> = {};
          let current = context;
          for (let i = 0; i < pathSegments.length - 1; i++) {
            const nested: Record<string, unknown> = {};
            current[pathSegments[i]] = nested;
            current = nested;
          }
          current[pathSegments[pathSegments.length - 1]] = value;

          const ast = parse(template);
          const result = render(ast, context, new Map());

          expect(result).toBe(String(value));
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should correctly render multiple variable placeholders in a single template', () => {
    // Generate 2-5 unique variable names with values
    const multiVarGen = fc
      .array(
        fc.tuple(validVariableName, primitiveValue),
        { minLength: 2, maxLength: 5 },
      )
      // Ensure unique variable names
      .filter((pairs) => new Set(pairs.map(([n]) => n)).size === pairs.length);

    fc.assert(
      fc.property(multiVarGen, (varPairs) => {
        // Build template: "{{var1}} {{var2}} {{var3}}"
        const template = varPairs.map(([name]) => `{{${name}}}`).join(' ');
        const context: Record<string, unknown> = {};
        for (const [name, value] of varPairs) {
          context[name] = value;
        }

        const ast = parse(template);
        const result = render(ast, context, new Map());

        const expected = varPairs.map(([, value]) => String(value)).join(' ');
        expect(result).toBe(expected);
      }),
      { numRuns: 100 },
    );
  });
});

// Feature: prompt-template-engine, Property 2: Missing Reference Error
// **Validates: Requirements 1.2, 3.2, 5.2, 5.3**

import { RenderError } from './errors';

describe('Property 2: Missing Reference Error', () => {
  it('should throw RenderError with referenceName when a variable is missing from context', () => {
    fc.assert(
      fc.property(
        validVariableName,
        (varName) => {
          const template = `{{${varName}}}`;
          const ast = parse(template);

          try {
            render(ast, {}, new Map());
            // Should not reach here
            expect.unreachable('Expected RenderError to be thrown');
          } catch (err) {
            expect(err).toBeInstanceOf(RenderError);
            const renderErr = err as RenderError;
            expect(renderErr.type).toBe('render');
            expect(renderErr.referenceName).toBe(varName);
            expect(renderErr.message).toContain(varName);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should throw RenderError with referenceName when a partial is not registered', () => {
    fc.assert(
      fc.property(
        validVariableName,
        (partialName) => {
          const template = `{{> ${partialName}}}`;
          const ast = parse(template);

          try {
            render(ast, {}, new Map());
            expect.unreachable('Expected RenderError to be thrown');
          } catch (err) {
            expect(err).toBeInstanceOf(RenderError);
            const renderErr = err as RenderError;
            expect(renderErr.type).toBe('render');
            expect(renderErr.referenceName).toBe(partialName);
            expect(renderErr.message).toContain(partialName);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should throw RenderError for missing variable even when embedded in surrounding text', () => {
    const safeText = fc.string({ minLength: 0, maxLength: 20 }).filter(
      (s) => !s.includes('{{') && !s.includes('}}') && !s.includes('{') && !s.includes('}'),
    );

    fc.assert(
      fc.property(
        validVariableName,
        safeText,
        safeText,
        (varName, prefix, suffix) => {
          const template = `${prefix}{{${varName}}}${suffix}`;
          const ast = parse(template);

          try {
            render(ast, {}, new Map());
            expect.unreachable('Expected RenderError to be thrown');
          } catch (err) {
            expect(err).toBeInstanceOf(RenderError);
            const renderErr = err as RenderError;
            expect(renderErr.type).toBe('render');
            expect(renderErr.referenceName).toBe(varName);
            expect(renderErr.message).toContain(varName);
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});
