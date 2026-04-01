// Feature: prompt-template-engine, Property 4: Conditional Rendering
// **Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5**

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { parse } from './parser';
import { render } from './renderer';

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
 * Generator for safe text strings that won't interfere with template syntax.
 * Must be non-empty, contain no curly braces, and be distinct enough to verify branch selection.
 */
const safeChar = fc.constantFrom(
  ...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 .,;:!?-_=+()[]'.split(''),
);
const safeText = fc
  .array(safeChar, { minLength: 1, maxLength: 30 })
  .map((chars) => chars.join(''));

/**
 * Generator for falsy values: null, undefined, false, 0, ""
 */
const falsyValue = fc.constantFrom(null, undefined, false, 0, '');

/**
 * Generator for truthy values: non-empty strings, non-zero numbers, true, objects, arrays
 */
const truthyValue = fc.oneof(
  fc.string({ minLength: 1, maxLength: 20 }).filter((s) => s.length > 0),
  fc.integer({ min: 1, max: 1000 }),
  fc.integer({ min: -1000, max: -1 }),
  fc.constant(true),
  fc.constant({ key: 'value' }),
  fc.constant([1, 2, 3]),
);

describe('Property 4: Conditional Rendering', () => {
  it('should render consequent branch when condition is truthy (if/else block)', () => {
    fc.assert(
      fc.property(
        validVariableName,
        safeText,
        safeText,
        truthyValue,
        (condVar, consequentText, alternateText, truthyVal) => {
          // Ensure neither text is a substring of the other
          fc.pre(!consequentText.includes(alternateText) && !alternateText.includes(consequentText));

          const template = `{{#if ${condVar}}}${consequentText}{{else}}${alternateText}{{/if}}`;
          const context = { [condVar]: truthyVal };
          const ast = parse(template);
          const result = render(ast, context, new Map());

          expect(result).toContain(consequentText);
          expect(result).not.toContain(alternateText);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should render alternate branch when condition is falsy (if/else block)', () => {
    fc.assert(
      fc.property(
        validVariableName,
        safeText,
        safeText,
        falsyValue,
        (condVar, consequentText, alternateText, falsyVal) => {
          fc.pre(!consequentText.includes(alternateText) && !alternateText.includes(consequentText));

          const template = `{{#if ${condVar}}}${consequentText}{{else}}${alternateText}{{/if}}`;
          const context = { [condVar]: falsyVal };
          const ast = parse(template);
          const result = render(ast, context, new Map());

          expect(result).toContain(alternateText);
          expect(result).not.toContain(consequentText);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should render alternate branch when condition variable is missing from context', () => {
    fc.assert(
      fc.property(
        validVariableName,
        safeText,
        safeText,
        (condVar, consequentText, alternateText) => {
          fc.pre(!consequentText.includes(alternateText) && !alternateText.includes(consequentText));

          const template = `{{#if ${condVar}}}${consequentText}{{else}}${alternateText}{{/if}}`;
          // Empty context — condition variable is missing
          const ast = parse(template);
          const result = render(ast, {}, new Map());

          expect(result).toContain(alternateText);
          expect(result).not.toContain(consequentText);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should render consequent branch for if-only blocks (no else) when truthy', () => {
    fc.assert(
      fc.property(
        validVariableName,
        safeText,
        truthyValue,
        (condVar, consequentText, truthyVal) => {
          const template = `{{#if ${condVar}}}${consequentText}{{/if}}`;
          const context = { [condVar]: truthyVal };
          const ast = parse(template);
          const result = render(ast, context, new Map());

          expect(result).toContain(consequentText);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should render empty string for if-only blocks (no else) when falsy', () => {
    fc.assert(
      fc.property(
        validVariableName,
        safeText,
        falsyValue,
        (condVar, consequentText, falsyVal) => {
          const template = `{{#if ${condVar}}}${consequentText}{{/if}}`;
          const context = { [condVar]: falsyVal };
          const ast = parse(template);
          const result = render(ast, context, new Map());

          expect(result).not.toContain(consequentText);
          expect(result).toBe('');
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should render empty string for if-only blocks when condition variable is missing', () => {
    fc.assert(
      fc.property(
        validVariableName,
        safeText,
        (condVar, consequentText) => {
          const template = `{{#if ${condVar}}}${consequentText}{{/if}}`;
          // Empty context — missing variable treated as falsy
          const ast = parse(template);
          const result = render(ast, {}, new Map());

          expect(result).not.toContain(consequentText);
          expect(result).toBe('');
        },
      ),
      { numRuns: 100 },
    );
  });
});
