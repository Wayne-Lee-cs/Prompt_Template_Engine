import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { parse } from './parser';
import { prettyPrint } from './printer';
import type { ASTNode, ASTChildNode, TextNode, VariableNode, IfNode, PartialNode } from './types';

/**
 * Feature: prompt-template-engine, Property 6: Parse-Print Round Trip
 *
 * For any valid template string `t`, `parse(prettyPrint(parse(t)))` SHALL produce
 * an AST structurally equivalent to `parse(t)`.
 *
 * Validates: Requirements 4.1, 4.3, 4.4, 4.5
 */

// Generator for valid variable names: [a-zA-Z_][a-zA-Z0-9_]*
const validVariableName = fc.tuple(
  fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ_'.split('')), { minLength: 1, maxLength: 1 }),
  fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_'.split('')), { minLength: 0, maxLength: 5 })
).map(([first, rest]) => first + rest);

// Generator for variable paths (dot notation)
const variablePath = fc.array(validVariableName, { minLength: 1, maxLength: 3 });

// Generator for text content (avoid template syntax characters)
const textContent = fc.stringOf(
  fc.constantFrom(...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 \n\t,.!?;:-_=+*&^%$#@'.split('')),
  { minLength: 0, maxLength: 20 }
).filter(s => !s.includes('{{') && !s.includes('}}'));

// Generator for partial names
const partialName = validVariableName;

// Recursive generator for AST child nodes
const astChildNode = (maxDepth: number): fc.Arbitrary<ASTChildNode> => {
  if (maxDepth <= 0) {
    // Base cases only at depth 0 - only non-text nodes to avoid adjacent text merge issues
    return fc.oneof(
      variablePath.map((path): VariableNode => ({ type: 'Variable', path })),
      partialName.map((name): PartialNode => ({ type: 'Partial', name }))
    );
  }

  return fc.oneof(
    // Variable node
    variablePath.map((path): VariableNode => ({ type: 'Variable', path })),
    // Partial node
    partialName.map((name): PartialNode => ({ type: 'Partial', name })),
    // If node with recursion
    fc.tuple(
      variablePath,
      fc.array(astChildNode(maxDepth - 1), { minLength: 0, maxLength: 2 }),
      fc.array(astChildNode(maxDepth - 1), { minLength: 0, maxLength: 2 })
    ).map(([condition, consequent, alternate]): IfNode => ({
      type: 'If',
      condition,
      consequent,
      alternate
    }))
  );
};

// Generator for valid AST (with optional single text node at boundaries to avoid merge issues)
const validAST = fc.tuple(
  fc.option(textContent.filter(s => s.length > 0), { nil: undefined }),
  fc.array(astChildNode(2), { minLength: 0, maxLength: 3 }),
  fc.option(textContent.filter(s => s.length > 0), { nil: undefined })
).map(([prefix, middle, suffix]): ASTNode => {
  const body: ASTChildNode[] = [];
  if (prefix) body.push({ type: 'Text', value: prefix });
  body.push(...middle);
  if (suffix && (body.length === 0 || body[body.length - 1].type !== 'Text')) {
    body.push({ type: 'Text', value: suffix });
  }
  return { type: 'Template', body };
});

// Helper: deep compare AST structures
function astEqual(a: ASTNode, b: ASTNode): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

describe('Property 6: Parse-Print Round Trip', () => {
  it('parse(prettyPrint(ast)) should produce equivalent AST structure', () => {
    fc.assert(
      fc.property(validAST, (originalAST) => {
        // Print the AST to template string
        const templateStr = prettyPrint(originalAST);

        // Parse the template string back to AST
        const reparsedAST = parse(templateStr);

        // They should be structurally equivalent
        expect(astEqual(originalAST, reparsedAST)).toBe(true);
      }),
      { numRuns: 100 }
    );
  });

  it('parse(prettyPrint(parse(t))) should equal parse(t) for any valid template', () => {
    // Generate valid template strings and verify round-trip
    const validTemplate = fc.oneof(
      // Simple variable
      validVariableName.map(name => `{{${name}}}`),
      // Dot notation variable
      variablePath.map(path => `{{${path.join('.')}}}`),
      // Partial
      partialName.map(name => `{{> ${name}}}`),
      // Simple if block
      fc.tuple(validVariableName, textContent).map(([cond, text]) => `{{#if ${cond}}}${text}{{/if}}`),
      // If-else block
      fc.tuple(validVariableName, textContent, textContent).map(([cond, t1, t2]) => `{{#if ${cond}}}${t1}{{else}}${t2}{{/if}}`),
      // Text with variable
      fc.tuple(textContent, validVariableName, textContent).map(([t1, v, t2]) => `${t1}{{${v}}}${t2}`),
      // Plain text
      textContent.filter(s => s.length > 0)
    );

    fc.assert(
      fc.property(validTemplate, (template) => {
        const ast1 = parse(template);
        const printed = prettyPrint(ast1);
        const ast2 = parse(printed);

        expect(astEqual(ast1, ast2)).toBe(true);
      }),
      { numRuns: 100 }
    );
  });

  it('prettyPrint should preserve whitespace and line breaks in text nodes', () => {
    fc.assert(
      fc.property(
        fc.stringOf(fc.constantFrom(...' \n\t'.split('')), { minLength: 1, maxLength: 10 }),
        (whitespace) => {
          const template = `Hello${whitespace}World`;
          const ast = parse(template);
          const printed = prettyPrint(ast);

          expect(printed).toBe(template);
        }
      ),
      { numRuns: 50 }
    );
  });

  it('prettyPrint handles empty template correctly', () => {
    const ast: ASTNode = { type: 'Template', body: [] };
    const printed = prettyPrint(ast);
    expect(printed).toBe('');

    const reparsed = parse(printed);
    expect(astEqual(ast, reparsed)).toBe(true);
  });

  it('prettyPrint handles text-only template correctly', () => {
    fc.assert(
      fc.property(textContent.filter(s => s.length > 0), (text) => {
        const template = text;
        const ast = parse(template);
        const printed = prettyPrint(ast);

        expect(printed).toBe(template);
      }),
      { numRuns: 50 }
    );
  });

  it('prettyPrint handles nested if blocks correctly', () => {
    const template = '{{#if outer}}{{#if inner}}nested{{/if}}{{/if}}';
    const ast = parse(template);
    const printed = prettyPrint(ast);
    const reparsed = parse(printed);

    expect(astEqual(ast, reparsed)).toBe(true);
  });

  it('prettyPrint handles mixed content correctly', () => {
    const template = 'Hello {{name}}! {{#if admin}}Admin: {{role}}{{else}}User{{/if}} {{> footer}}';
    const ast = parse(template);
    const printed = prettyPrint(ast);
    const reparsed = parse(printed);

    expect(astEqual(ast, reparsed)).toBe(true);
  });
});
