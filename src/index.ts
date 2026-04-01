/**
 * Prompt Template Engine - Public API
 * 
 * A lightweight prompt template engine for AI/LLM applications.
 * Supports variable substitution, conditional logic, and template composition.
 * 
 * Requirements: 6.1, 6.2, 6.3, 6.4, 6.5
 */

import { parse as internalParse } from './parser';
import { render as internalRender, PartialRegistry } from './renderer';
import { prettyPrint as internalPrettyPrint } from './printer';
import { TemplateError, ParseError, RenderError } from './errors';
import type { ASTNode, Context } from './types';

// Global partial registry
const globalRegistry = new PartialRegistry();

/**
 * Render a template string with the given context.
 * 
 * @param template - The template string to render
 * @param context - The context object containing values for variables
 * @returns The rendered string
 * @throws {ParseError} When the template has syntax errors
 * @throws {RenderError} When rendering fails (missing variables, unregistered partials, etc.)
 * @throws {TemplateError} When an unexpected error occurs
 * 
 * Requirements: 6.1
 */
export function render(template: string, context: Context = {}): string {
  try {
    const ast = internalParse(template);
    return internalRender(ast, context, globalRegistry.toMap());
  } catch (error) {
    if (error instanceof TemplateError) {
      throw error;
    }
    // Wrap unexpected errors in TemplateError (Requirement 5.4)
    throw new TemplateError(
      `Unexpected error during template processing: ${error instanceof Error ? error.message : String(error)}`,
      'render'
    );
  }
}

/**
 * Register a partial template by name.
 * 
 * @param name - The name to register the partial under
 * @param template - The partial template string
 * @throws {ParseError} When the partial template has syntax errors
 * @throws {TemplateError} When an unexpected error occurs
 * 
 * Requirements: 6.2
 */
export function registerPartial(name: string, template: string): void {
  try {
    globalRegistry.register(name, template);
  } catch (error) {
    if (error instanceof TemplateError) {
      throw error;
    }
    throw new TemplateError(
      `Unexpected error while registering partial '${name}': ${error instanceof Error ? error.message : String(error)}`,
      'parse'
    );
  }
}

/**
 * Parse a template string into an AST representation.
 * 
 * @param template - The template string to parse
 * @returns The AST representation of the template
 * @throws {ParseError} When the template has syntax errors
 * @throws {TemplateError} When an unexpected error occurs
 * 
 * Requirements: 6.3
 */
export function parse(template: string): ASTNode {
  try {
    return internalParse(template);
  } catch (error) {
    if (error instanceof TemplateError) {
      throw error;
    }
    throw new TemplateError(
      `Unexpected error during parsing: ${error instanceof Error ? error.message : String(error)}`,
      'parse'
    );
  }
}

/**
 * Format an AST back into a valid template string.
 * 
 * @param ast - The AST to format
 * @returns The formatted template string
 * @throws {TemplateError} When an unexpected error occurs
 * 
 * Requirements: 6.3
 */
export function prettyPrint(ast: ASTNode): string {
  try {
    return internalPrettyPrint(ast);
  } catch (error) {
    if (error instanceof TemplateError) {
      throw error;
    }
    throw new TemplateError(
      `Unexpected error during pretty printing: ${error instanceof Error ? error.message : String(error)}`,
      'render'
    );
  }
}

/**
 * Clear all registered partials.
 * Useful for testing or resetting state.
 */
export function clearPartials(): void {
  // Re-create the registry to clear all partials
  const newMap = new Map<string, ASTNode>();
  globalRegistry.toMap().clear();
}

// Export error types for consumers
export { TemplateError, ParseError, RenderError };

// Export AST types for advanced users
export type {
  ASTNode,
  ASTChildNode,
  TemplateNode,
  TextNode,
  VariableNode,
  IfNode,
  PartialNode,
  Context,
} from './types';
