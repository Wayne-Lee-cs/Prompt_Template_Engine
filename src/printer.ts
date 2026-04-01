import type { ASTNode, ASTChildNode } from './types';

/**
 * Pretty Printer — Formats AST nodes back into valid template strings.
 * Requirements: 4.3
 */
export function prettyPrint(ast: ASTNode): string {
  return ast.body.map(printNode).join('');
}

function printNode(node: ASTChildNode): string {
  switch (node.type) {
    case 'Text':
      return node.value;

    case 'Variable':
      return `{{${node.path.join('.')}}}`;

    case 'If': {
      const condition = node.condition.join('.');
      const consequent = node.consequent.map(printNode).join('');
      const alternate = node.alternate.map(printNode).join('');

      if (node.alternate.length > 0) {
        return `{{#if ${condition}}}${consequent}{{else}}${alternate}{{/if}}`;
      }
      return `{{#if ${condition}}}${consequent}{{/if}}`;
    }

    case 'Partial':
      return `{{> ${node.name}}}`;
  }
}
