import type { ASTNode, ASTChildNode, Context } from './types';
import { RenderError } from './errors';
import { parse } from './parser';

const MAX_PARTIAL_DEPTH = 10;

export class PartialRegistry {
  private partials: Map<string, ASTNode> = new Map();

  register(name: string, template: string): void {
    const ast = parse(template);
    this.partials.set(name, ast);
  }

  get(name: string): ASTNode | undefined {
    return this.partials.get(name);
  }

  has(name: string): boolean {
    return this.partials.has(name);
  }

  toMap(): Map<string, ASTNode> {
    return this.partials;
  }
}

export function resolveVariable(path: string[], context: Context): unknown {
  let current: unknown = context;
  for (const key of path) {
    if (current === null || current === undefined || typeof current !== 'object') {
      return undefined;
    }
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

export function isFalsy(value: unknown): boolean {
  return value === null
    || value === undefined
    || value === false
    || value === 0
    || value === '';
}

export function render(
  ast: ASTNode,
  context: Record<string, unknown>,
  partials: Map<string, ASTNode>,
  depth: number = 0,
  partialDepth: number = 0,
  partialStack: string[] = []
): string {
  let result = '';
  for (const node of ast.body) {
    result += renderNode(node, context, partials, depth, partialDepth, partialStack);
  }
  return result;
}

function renderNode(
  node: ASTChildNode,
  context: Record<string, unknown>,
  partials: Map<string, ASTNode>,
  depth: number,
  partialDepth: number,
  partialStack: string[]
): string {
  switch (node.type) {
    case 'Text':
      return node.value;

    case 'Variable': {
      const value = resolveVariable(node.path, context);
      if (value === undefined) {
        const name = node.path.join('.');
        throw new RenderError(`Missing variable: ${name}`, name);
      }
      return String(value);
    }

    case 'If': {
      if (depth >= 10) {
        throw new RenderError(
          'Conditional nesting depth exceeded maximum of 10 levels',
          node.condition.join('.')
        );
      }
      const conditionValue = resolveVariable(node.condition, context);
      const branch = isFalsy(conditionValue) ? node.alternate : node.consequent;
      let out = '';
      for (const child of branch) {
        out += renderNode(child, context, partials, depth + 1, partialDepth, partialStack);
      }
      return out;
    }

    case 'Partial': {
      const partialName = node.name;

      // Check if partial is registered
      const partialAst = partials.get(partialName);
      if (!partialAst) {
        throw new RenderError(`Unregistered partial: ${partialName}`, partialName);
      }

      // Check for circular reference
      if (partialStack.includes(partialName)) {
        const chain = [...partialStack, partialName].join(' → ');
        throw new RenderError(
          `Circular partial reference detected: ${chain}`,
          partialName
        );
      }

      // Check depth limit
      if (partialDepth >= MAX_PARTIAL_DEPTH) {
        throw new RenderError(
          `Partial nesting depth exceeded maximum of ${MAX_PARTIAL_DEPTH} levels`,
          partialName
        );
      }

      // Render partial with same context, incremented depth, and updated stack
      return render(
        partialAst,
        context,
        partials,
        0, // reset conditional depth inside partial
        partialDepth + 1,
        [...partialStack, partialName]
      );
    }
  }
}
