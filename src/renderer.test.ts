import { describe, it, expect } from 'vitest';
import { resolveVariable, isFalsy, render, PartialRegistry } from './renderer';
import { RenderError } from './errors';
import type { ASTNode, ASTChildNode } from './types';

describe('resolveVariable', () => {
  it('resolves a simple top-level key', () => {
    expect(resolveVariable(['name'], { name: 'Alice' })).toBe('Alice');
  });

  it('resolves nested dot notation path', () => {
    const ctx = { user: { name: 'Bob' } };
    expect(resolveVariable(['user', 'name'], ctx)).toBe('Bob');
  });

  it('resolves deeply nested path', () => {
    const ctx = { a: { b: { c: 'deep' } } };
    expect(resolveVariable(['a', 'b', 'c'], ctx)).toBe('deep');
  });

  it('returns undefined for missing top-level key', () => {
    expect(resolveVariable(['missing'], {})).toBeUndefined();
  });

  it('returns undefined when path traverses through non-object', () => {
    expect(resolveVariable(['a', 'b'], { a: 42 })).toBeUndefined();
  });

  it('returns undefined when path traverses through null', () => {
    expect(resolveVariable(['a', 'b'], { a: null })).toBeUndefined();
  });

  it('returns non-string values as-is', () => {
    expect(resolveVariable(['count'], { count: 42 })).toBe(42);
    expect(resolveVariable(['flag'], { flag: true })).toBe(true);
  });
});

describe('isFalsy', () => {
  it('treats null as falsy', () => expect(isFalsy(null)).toBe(true));
  it('treats undefined as falsy', () => expect(isFalsy(undefined)).toBe(true));
  it('treats false as falsy', () => expect(isFalsy(false)).toBe(true));
  it('treats 0 as falsy', () => expect(isFalsy(0)).toBe(true));
  it('treats empty string as falsy', () => expect(isFalsy('')).toBe(true));

  it('treats non-empty string as truthy', () => expect(isFalsy('hello')).toBe(false));
  it('treats non-zero number as truthy', () => expect(isFalsy(1)).toBe(false));
  it('treats true as truthy', () => expect(isFalsy(true)).toBe(false));
  it('treats empty object as truthy', () => expect(isFalsy({})).toBe(false));
  it('treats empty array as truthy', () => expect(isFalsy([])).toBe(false));
});

describe('render', () => {
  const emptyPartials = new Map<string, ASTNode>();

  it('renders an empty template', () => {
    const ast: ASTNode = { type: 'Template', body: [] };
    expect(render(ast, {}, emptyPartials)).toBe('');
  });

  it('renders plain text nodes', () => {
    const ast: ASTNode = {
      type: 'Template',
      body: [{ type: 'Text', value: 'Hello, world!' }],
    };
    expect(render(ast, {}, emptyPartials)).toBe('Hello, world!');
  });

  it('renders a simple variable substitution', () => {
    const ast: ASTNode = {
      type: 'Template',
      body: [
        { type: 'Text', value: 'Hello, ' },
        { type: 'Variable', path: ['name'] },
        { type: 'Text', value: '!' },
      ],
    };
    expect(render(ast, { name: 'Alice' }, emptyPartials)).toBe('Hello, Alice!');
  });

  it('renders dot notation variable', () => {
    const ast: ASTNode = {
      type: 'Template',
      body: [{ type: 'Variable', path: ['user', 'name'] }],
    };
    expect(render(ast, { user: { name: 'Bob' } }, emptyPartials)).toBe('Bob');
  });

  it('converts non-string values to string', () => {
    const ast: ASTNode = {
      type: 'Template',
      body: [
        { type: 'Variable', path: ['count'] },
        { type: 'Text', value: ' items, active: ' },
        { type: 'Variable', path: ['flag'] },
      ],
    };
    expect(render(ast, { count: 42, flag: true }, emptyPartials)).toBe('42 items, active: true');
  });

  it('throws RenderError for missing variable', () => {
    const ast: ASTNode = {
      type: 'Template',
      body: [{ type: 'Variable', path: ['missing'] }],
    };
    try {
      render(ast, {}, emptyPartials);
      expect.fail('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(RenderError);
      expect((e as RenderError).referenceName).toBe('missing');
    }
  });

  it('throws RenderError for missing nested variable', () => {
    const ast: ASTNode = {
      type: 'Template',
      body: [{ type: 'Variable', path: ['user', 'email'] }],
    };
    try {
      render(ast, { user: { name: 'Alice' } }, emptyPartials);
      expect.fail('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(RenderError);
      expect((e as RenderError).referenceName).toBe('user.email');
    }
  });

  it('renders multiple text and variable nodes together', () => {
    const ast: ASTNode = {
      type: 'Template',
      body: [
        { type: 'Text', value: 'Name: ' },
        { type: 'Variable', path: ['name'] },
        { type: 'Text', value: ', Age: ' },
        { type: 'Variable', path: ['age'] },
      ],
    };
    expect(render(ast, { name: 'Carol', age: 30 }, emptyPartials)).toBe('Name: Carol, Age: 30');
  });

  it('renders null value as string when variable exists with null', () => {
    const ast: ASTNode = {
      type: 'Template',
      body: [{ type: 'Variable', path: ['val'] }],
    };
    // null is a valid value in context — it exists but is null
    // resolveVariable returns null (not undefined), so it should render as "null"
    expect(render(ast, { val: null }, emptyPartials)).toBe('null');
  });

  it('renders 0 and false as their string representations', () => {
    const ast: ASTNode = {
      type: 'Template',
      body: [
        { type: 'Variable', path: ['zero'] },
        { type: 'Text', value: '|' },
        { type: 'Variable', path: ['no'] },
      ],
    };
    expect(render(ast, { zero: 0, no: false }, emptyPartials)).toBe('0|false');
  });

  // Conditional rendering tests (Requirements 2.1-2.6)

  it('renders consequent branch when condition is truthy', () => {
    const ast: ASTNode = {
      type: 'Template',
      body: [{
        type: 'If',
        condition: ['show'],
        consequent: [{ type: 'Text', value: 'visible' }],
        alternate: [],
      }],
    };
    expect(render(ast, { show: true }, emptyPartials)).toBe('visible');
  });

  it('omits content when condition is falsy and no else branch', () => {
    const ast: ASTNode = {
      type: 'Template',
      body: [{
        type: 'If',
        condition: ['show'],
        consequent: [{ type: 'Text', value: 'visible' }],
        alternate: [],
      }],
    };
    expect(render(ast, { show: false }, emptyPartials)).toBe('');
  });

  it('renders else branch when condition is falsy', () => {
    const ast: ASTNode = {
      type: 'Template',
      body: [{
        type: 'If',
        condition: ['show'],
        consequent: [{ type: 'Text', value: 'yes' }],
        alternate: [{ type: 'Text', value: 'no' }],
      }],
    };
    expect(render(ast, { show: false }, emptyPartials)).toBe('no');
  });

  it('treats all falsy values correctly in conditions', () => {
    const makeAst = (): ASTNode => ({
      type: 'Template',
      body: [{
        type: 'If',
        condition: ['val'],
        consequent: [{ type: 'Text', value: 'T' }],
        alternate: [{ type: 'Text', value: 'F' }],
      }],
    });
    expect(render(makeAst(), { val: null }, emptyPartials)).toBe('F');
    expect(render(makeAst(), { val: undefined }, emptyPartials)).toBe('F');
    expect(render(makeAst(), { val: false }, emptyPartials)).toBe('F');
    expect(render(makeAst(), { val: 0 }, emptyPartials)).toBe('F');
    expect(render(makeAst(), { val: '' }, emptyPartials)).toBe('F');
  });

  it('treats missing condition variable as falsy', () => {
    const ast: ASTNode = {
      type: 'Template',
      body: [{
        type: 'If',
        condition: ['nonexistent'],
        consequent: [{ type: 'Text', value: 'yes' }],
        alternate: [{ type: 'Text', value: 'no' }],
      }],
    };
    expect(render(ast, {}, emptyPartials)).toBe('no');
  });

  it('renders nested conditionals correctly', () => {
    const ast: ASTNode = {
      type: 'Template',
      body: [{
        type: 'If',
        condition: ['outer'],
        consequent: [{
          type: 'If',
          condition: ['inner'],
          consequent: [{ type: 'Text', value: 'both' }],
          alternate: [{ type: 'Text', value: 'outer-only' }],
        }],
        alternate: [{ type: 'Text', value: 'none' }],
      }],
    };
    expect(render(ast, { outer: true, inner: true }, emptyPartials)).toBe('both');
    expect(render(ast, { outer: true, inner: false }, emptyPartials)).toBe('outer-only');
    expect(render(ast, { outer: false }, emptyPartials)).toBe('none');
  });

  it('allows nesting up to depth 10', () => {
    // Build 10 levels of nested IfNodes
    let innermost: ASTChildNode = { type: 'Text', value: 'deep' };
    for (let i = 9; i >= 0; i--) {
      innermost = {
        type: 'If',
        condition: [`level${i}`],
        consequent: [innermost],
        alternate: [],
      };
    }
    const ast: ASTNode = { type: 'Template', body: [innermost] };
    const ctx: Record<string, unknown> = {};
    for (let i = 0; i < 10; i++) ctx[`level${i}`] = true;
    expect(render(ast, ctx, emptyPartials)).toBe('deep');
  });

  it('throws RenderError when nesting exceeds 10 levels', () => {
    // Build 11 levels of nested IfNodes
    let innermost: ASTChildNode = { type: 'Text', value: 'too deep' };
    for (let i = 10; i >= 0; i--) {
      innermost = {
        type: 'If',
        condition: [`level${i}`],
        consequent: [innermost],
        alternate: [],
      };
    }
    const ast: ASTNode = { type: 'Template', body: [innermost] };
    const ctx: Record<string, unknown> = {};
    for (let i = 0; i <= 10; i++) ctx[`level${i}`] = true;
    expect(() => render(ast, ctx, emptyPartials)).toThrow(RenderError);
  });

  it('renders variables inside conditional branches', () => {
    const ast: ASTNode = {
      type: 'Template',
      body: [{
        type: 'If',
        condition: ['isAdmin'],
        consequent: [
          { type: 'Text', value: 'Welcome, ' },
          { type: 'Variable', path: ['name'] },
        ],
        alternate: [{ type: 'Text', value: 'Access denied' }],
      }],
    };
    expect(render(ast, { isAdmin: true, name: 'Alice' }, emptyPartials)).toBe('Welcome, Alice');
    expect(render(ast, { isAdmin: false, name: 'Alice' }, emptyPartials)).toBe('Access denied');
  });

  it('supports dot notation condition variable', () => {
    const ast: ASTNode = {
      type: 'Template',
      body: [{
        type: 'If',
        condition: ['user', 'isActive'],
        consequent: [{ type: 'Text', value: 'active' }],
        alternate: [{ type: 'Text', value: 'inactive' }],
      }],
    };
    expect(render(ast, { user: { isActive: true } }, emptyPartials)).toBe('active');
    expect(render(ast, { user: { isActive: false } }, emptyPartials)).toBe('inactive');
  });
});

describe('PartialRegistry', () => {
  it('registers and retrieves a partial', () => {
    const registry = new PartialRegistry();
    registry.register('greeting', 'Hello, {{name}}!');
    expect(registry.has('greeting')).toBe(true);
    const ast = registry.get('greeting');
    expect(ast).toBeDefined();
    expect(ast!.type).toBe('Template');
  });

  it('returns undefined for unregistered partial', () => {
    const registry = new PartialRegistry();
    expect(registry.has('missing')).toBe(false);
    expect(registry.get('missing')).toBeUndefined();
  });

  it('exposes partials as a Map via toMap()', () => {
    const registry = new PartialRegistry();
    registry.register('a', 'hello');
    const map = registry.toMap();
    expect(map).toBeInstanceOf(Map);
    expect(map.has('a')).toBe(true);
  });
});

describe('render - partials', () => {
  it('renders a basic partial', () => {
    const registry = new PartialRegistry();
    registry.register('greeting', 'Hello!');
    const ast: ASTNode = {
      type: 'Template',
      body: [{ type: 'Partial', name: 'greeting' }],
    };
    expect(render(ast, {}, registry.toMap())).toBe('Hello!');
  });

  it('renders partial with variables from parent context', () => {
    const registry = new PartialRegistry();
    registry.register('greeting', 'Hello, {{name}}!');
    const ast: ASTNode = {
      type: 'Template',
      body: [
        { type: 'Text', value: 'Start: ' },
        { type: 'Partial', name: 'greeting' },
      ],
    };
    expect(render(ast, { name: 'Alice' }, registry.toMap())).toBe('Start: Hello, Alice!');
  });

  it('throws RenderError for unregistered partial', () => {
    const ast: ASTNode = {
      type: 'Template',
      body: [{ type: 'Partial', name: 'missing' }],
    };
    try {
      render(ast, {}, new Map());
      expect.fail('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(RenderError);
      expect((e as RenderError).referenceName).toBe('missing');
    }
  });

  it('renders nested partials (A includes B)', () => {
    const registry = new PartialRegistry();
    registry.register('inner', 'world');
    registry.register('outer', 'Hello, {{> inner}}!');
    const ast: ASTNode = {
      type: 'Template',
      body: [{ type: 'Partial', name: 'outer' }],
    };
    expect(render(ast, {}, registry.toMap())).toBe('Hello, world!');
  });

  it('detects circular reference (A→B→A)', () => {
    const registry = new PartialRegistry();
    registry.register('a', '{{> b}}');
    registry.register('b', '{{> a}}');
    const ast: ASTNode = {
      type: 'Template',
      body: [{ type: 'Partial', name: 'a' }],
    };
    try {
      render(ast, {}, registry.toMap());
      expect.fail('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(RenderError);
      expect((e as RenderError).message).toContain('Circular');
      expect((e as RenderError).message).toContain('a');
    }
  });

  it('detects circular reference chain (A→B→C→A)', () => {
    const registry = new PartialRegistry();
    registry.register('a', '{{> b}}');
    registry.register('b', '{{> c}}');
    registry.register('c', '{{> a}}');
    const ast: ASTNode = {
      type: 'Template',
      body: [{ type: 'Partial', name: 'a' }],
    };
    try {
      render(ast, {}, registry.toMap());
      expect.fail('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(RenderError);
      expect((e as RenderError).message).toContain('a → b → c → a');
    }
  });

  it('allows partial nesting up to depth 10', () => {
    const registry = new PartialRegistry();
    // Create a chain of 10 partials: p0 → p1 → ... → p9
    for (let i = 0; i < 9; i++) {
      registry.register(`p${i}`, `{{> p${i + 1}}}`);
    }
    registry.register('p9', 'end');
    const ast: ASTNode = {
      type: 'Template',
      body: [{ type: 'Partial', name: 'p0' }],
    };
    expect(render(ast, {}, registry.toMap())).toBe('end');
  });

  it('throws RenderError when partial nesting exceeds 10 levels', () => {
    const registry = new PartialRegistry();
    // Create a chain of 11 partials: p0 → p1 → ... → p10
    for (let i = 0; i < 10; i++) {
      registry.register(`p${i}`, `{{> p${i + 1}}}`);
    }
    registry.register('p10', 'end');
    const ast: ASTNode = {
      type: 'Template',
      body: [{ type: 'Partial', name: 'p0' }],
    };
    expect(() => render(ast, {}, registry.toMap())).toThrow(RenderError);
  });

  it('partial uses same context as parent for dot notation variables', () => {
    const registry = new PartialRegistry();
    registry.register('userInfo', 'Name: {{user.name}}, Role: {{user.role}}');
    const ast: ASTNode = {
      type: 'Template',
      body: [{ type: 'Partial', name: 'userInfo' }],
    };
    const ctx = { user: { name: 'Alice', role: 'admin' } };
    expect(render(ast, ctx, registry.toMap())).toBe('Name: Alice, Role: admin');
  });
});
