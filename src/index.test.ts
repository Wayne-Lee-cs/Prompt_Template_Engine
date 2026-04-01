import { describe, it, expect, beforeEach } from 'vitest';
import {
  render,
  registerPartial,
  parse,
  prettyPrint,
  clearPartials,
  TemplateError,
  ParseError,
  RenderError,
} from './index';

/**
 * Public API Unit Tests
 * Validates: Requirements 6.1, 6.2, 6.3, 5.4
 */

describe('Public API', () => {
  beforeEach(() => {
    clearPartials();
  });

  describe('API functions existence and signatures', () => {
    it('render function exists and accepts template and context', () => {
      expect(typeof render).toBe('function');
      expect(render.length).toBeGreaterThanOrEqual(1); // at least template param
    });

    it('registerPartial function exists and accepts name and template', () => {
      expect(typeof registerPartial).toBe('function');
      expect(registerPartial.length).toBe(2);
    });

    it('parse function exists and accepts template', () => {
      expect(typeof parse).toBe('function');
      expect(parse.length).toBe(1);
    });

    it('prettyPrint function exists and accepts ast', () => {
      expect(typeof prettyPrint).toBe('function');
      expect(prettyPrint.length).toBe(1);
    });

    it('error types are exported', () => {
      expect(TemplateError).toBeDefined();
      expect(ParseError).toBeDefined();
      expect(RenderError).toBeDefined();
    });
  });

  describe('render function (Requirement 6.1)', () => {
    it('renders simple variable substitution', () => {
      const result = render('Hello {{name}}!', { name: 'World' });
      expect(result).toBe('Hello World!');
    });

    it('renders dot notation variables', () => {
      const result = render('{{user.name}} is {{user.age}} years old', {
        user: { name: 'Alice', age: 30 }
      });
      expect(result).toBe('Alice is 30 years old');
    });

    it('renders conditional blocks', () => {
      expect(render('{{#if show}}Yes{{/if}}', { show: true })).toBe('Yes');
      expect(render('{{#if show}}Yes{{/if}}', { show: false })).toBe('');
    });

    it('renders if-else blocks', () => {
      expect(render('{{#if admin}}Admin{{else}}User{{/if}}', { admin: true })).toBe('Admin');
      expect(render('{{#if admin}}Admin{{else}}User{{/if}}', { admin: false })).toBe('User');
    });

    it('renders plain text without variables', () => {
      expect(render('Hello World!')).toBe('Hello World!');
    });

    it('renders empty template', () => {
      expect(render('')).toBe('');
    });

    it('throws RenderError for missing variables', () => {
      expect(() => render('{{name}}')).toThrow(RenderError);
      try {
        render('{{name}}');
      } catch (e) {
        expect(e).toBeInstanceOf(RenderError);
        expect((e as RenderError).referenceName).toBe('name');
      }
    });

    it('throws ParseError for invalid syntax', () => {
      expect(() => render('{{unclosed')).toThrow(ParseError);
    });
  });

  describe('registerPartial function (Requirement 6.2)', () => {
    it('registers and uses a partial', () => {
      registerPartial('greeting', 'Hello {{name}}!');
      const result = render('{{> greeting}}', { name: 'World' });
      expect(result).toBe('Hello World!');
    });

    it('uses same context for partial variables', () => {
      registerPartial('user_info', 'Name: {{user.name}}, Role: {{role}}');
      const result = render('{{> user_info}}', {
        user: { name: 'Alice' },
        role: 'Admin'
      });
      expect(result).toBe('Name: Alice, Role: Admin');
    });

    it('supports nested partials', () => {
      registerPartial('inner', 'Inner: {{value}}');
      registerPartial('outer', 'Outer [{{> inner}}]');
      const result = render('{{> outer}}', { value: 'test' });
      expect(result).toBe('Outer [Inner: test]');
    });

    it('throws ParseError for invalid partial template', () => {
      expect(() => registerPartial('bad', '{{unclosed')).toThrow(ParseError);
    });

    it('throws RenderError for unregistered partial', () => {
      expect(() => render('{{> unknown}}')).toThrow(RenderError);
      try {
        render('{{> unknown}}');
      } catch (e) {
        expect(e).toBeInstanceOf(RenderError);
        expect((e as RenderError).referenceName).toBe('unknown');
      }
    });
  });

  describe('parse function (Requirement 6.3)', () => {
    it('parses template into AST', () => {
      const ast = parse('Hello {{name}}!');
      expect(ast).toBeDefined();
      expect(ast.type).toBe('Template');
      expect(ast.body).toHaveLength(3);
    });

    it('parses empty template', () => {
      const ast = parse('');
      expect(ast.type).toBe('Template');
      expect(ast.body).toHaveLength(0);
    });

    it('throws ParseError for invalid template', () => {
      expect(() => parse('{{#if test}}')).toThrow(ParseError);
    });
  });

  describe('prettyPrint function (Requirement 6.3)', () => {
    it('formats AST back to template string', () => {
      const ast = parse('Hello {{name}}!');
      const printed = prettyPrint(ast);
      expect(printed).toBe('Hello {{name}}!');
    });

    it('round-trip preserves template structure', () => {
      const template = '{{#if admin}}{{> header}}{{name}}{{else}}Guest{{/if}}';
      const ast = parse(template);
      const printed = prettyPrint(ast);
      const ast2 = parse(printed);
      expect(JSON.stringify(ast)).toBe(JSON.stringify(ast2));
    });
  });

  describe('End-to-end scenarios', () => {
    it('complex template with variables, conditionals, and partials', () => {
      registerPartial('header', '=== {{title}} ===\n');
      registerPartial('footer', '\n---\nPowered by {{engine}}');

      const template = `{{> header}}
{{#if is_admin}}
Admin: {{user.name}}
{{#if has_permissions}}
Permissions: {{permissions}}
{{/if}}
{{else}}
User: {{user.name}}
{{/if}}
{{> footer}}`;

      const context = {
        title: 'Dashboard',
        is_admin: true,
        user: { name: 'Alice' },
        has_permissions: true,
        permissions: 'read, write, execute',
        engine: 'PromptEngine'
      };

      const result = render(template, context);
      expect(result).toContain('=== Dashboard ===');
      expect(result).toContain('Admin: Alice');
      expect(result).toContain('Permissions: read, write, execute');
      expect(result).toContain('Powered by PromptEngine');
    });
  });

  describe('Error handling (Requirement 5.4)', () => {
    it('TemplateError has correct type for parse errors', () => {
      try {
        parse('{{unclosed');
      } catch (e) {
        expect(e).toBeInstanceOf(ParseError);
        expect(e).toBeInstanceOf(TemplateError);
        expect((e as ParseError).type).toBe('parse');
      }
    });

    it('TemplateError has correct type for render errors', () => {
      try {
        render('{{missing}}');
      } catch (e) {
        expect(e).toBeInstanceOf(RenderError);
        expect(e).toBeInstanceOf(TemplateError);
        expect((e as RenderError).type).toBe('render');
      }
    });

    it('ParseError contains line and column information', () => {
      try {
        parse('line1\n{{#if test}}');
      } catch (e) {
        expect(e).toBeInstanceOf(ParseError);
        expect((e as ParseError).line).toBeDefined();
        expect((e as ParseError).column).toBeDefined();
      }
    });

    it('RenderError contains reference name', () => {
      try {
        render('{{user.email}}', { user: { name: 'Alice' } });
      } catch (e) {
        expect(e).toBeInstanceOf(RenderError);
        expect((e as RenderError).referenceName).toBe('user.email');
      }
    });
  });
});
