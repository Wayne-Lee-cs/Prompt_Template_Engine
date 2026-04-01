import { describe, it, expect } from 'vitest';
import { parse } from './parser';
import { ParseError } from './errors';

describe('parse', () => {
  it('parses plain text', () => {
    const ast = parse('Hello world');
    expect(ast).toEqual({
      type: 'Template',
      body: [{ type: 'Text', value: 'Hello world' }],
    });
  });

  it('parses a simple variable', () => {
    const ast = parse('Hello {{name}}!');
    expect(ast).toEqual({
      type: 'Template',
      body: [
        { type: 'Text', value: 'Hello ' },
        { type: 'Variable', path: ['name'] },
        { type: 'Text', value: '!' },
      ],
    });
  });

  it('parses dot notation variable', () => {
    const ast = parse('{{user.name}}');
    expect(ast).toEqual({
      type: 'Template',
      body: [{ type: 'Variable', path: ['user', 'name'] }],
    });
  });

  it('parses a partial', () => {
    const ast = parse('{{> header}}');
    expect(ast).toEqual({
      type: 'Template',
      body: [{ type: 'Partial', name: 'header' }],
    });
  });

  it('parses if block without else', () => {
    const ast = parse('{{#if show}}content{{/if}}');
    expect(ast).toEqual({
      type: 'Template',
      body: [{
        type: 'If',
        condition: ['show'],
        consequent: [{ type: 'Text', value: 'content' }],
        alternate: [],
      }],
    });
  });

  it('parses if/else block', () => {
    const ast = parse('{{#if show}}yes{{else}}no{{/if}}');
    expect(ast).toEqual({
      type: 'Template',
      body: [{
        type: 'If',
        condition: ['show'],
        consequent: [{ type: 'Text', value: 'yes' }],
        alternate: [{ type: 'Text', value: 'no' }],
      }],
    });
  });

  it('parses nested if blocks', () => {
    const ast = parse('{{#if a}}{{#if b}}inner{{/if}}{{/if}}');
    expect(ast).toEqual({
      type: 'Template',
      body: [{
        type: 'If',
        condition: ['a'],
        consequent: [{
          type: 'If',
          condition: ['b'],
          consequent: [{ type: 'Text', value: 'inner' }],
          alternate: [],
        }],
        alternate: [],
      }],
    });
  });

  it('parses if with dot notation condition', () => {
    const ast = parse('{{#if user.active}}active{{/if}}');
    expect(ast).toEqual({
      type: 'Template',
      body: [{
        type: 'If',
        condition: ['user', 'active'],
        consequent: [{ type: 'Text', value: 'active' }],
        alternate: [],
      }],
    });
  });

  it('preserves whitespace and newlines', () => {
    const ast = parse('Hello\n  {{name}}\n');
    expect(ast).toEqual({
      type: 'Template',
      body: [
        { type: 'Text', value: 'Hello\n  ' },
        { type: 'Variable', path: ['name'] },
        { type: 'Text', value: '\n' },
      ],
    });
  });

  it('parses empty template', () => {
    const ast = parse('');
    expect(ast).toEqual({ type: 'Template', body: [] });
  });

  it('parses mixed content', () => {
    const ast = parse('Hi {{name}}, {{#if admin}}admin{{else}}user{{/if}}. {{> footer}}');
    expect(ast.type).toBe('Template');
    expect(ast.body).toHaveLength(6);
    expect(ast.body[0]).toEqual({ type: 'Text', value: 'Hi ' });
    expect(ast.body[1]).toEqual({ type: 'Variable', path: ['name'] });
    expect(ast.body[2]).toEqual({ type: 'Text', value: ', ' });
    expect(ast.body[3]).toEqual({
      type: 'If',
      condition: ['admin'],
      consequent: [{ type: 'Text', value: 'admin' }],
      alternate: [{ type: 'Text', value: 'user' }],
    });
    expect(ast.body[4]).toEqual({ type: 'Text', value: '. ' });
    expect(ast.body[5]).toEqual({ type: 'Partial', name: 'footer' });
  });

  describe('error handling', () => {
    it('throws ParseError for unclosed if block', () => {
      expect(() => parse('{{#if show}}content')).toThrow(ParseError);
      try {
        parse('{{#if show}}content');
      } catch (e) {
        expect(e).toBeInstanceOf(ParseError);
        const pe = e as ParseError;
        expect(pe.type).toBe('parse');
        expect(pe.line).toBe(1);
      }
    });

    it('throws ParseError for unexpected else', () => {
      expect(() => parse('{{else}}')).toThrow(ParseError);
      try {
        parse('{{else}}');
      } catch (e) {
        expect(e).toBeInstanceOf(ParseError);
        expect((e as ParseError).message).toContain('{{else}}');
      }
    });

    it('throws ParseError for unexpected /if', () => {
      expect(() => parse('{{/if}}')).toThrow(ParseError);
      try {
        parse('{{/if}}');
      } catch (e) {
        expect(e).toBeInstanceOf(ParseError);
        expect((e as ParseError).message).toContain('{{/if}}');
      }
    });

    it('throws ParseError for unclosed if with else but no /if', () => {
      expect(() => parse('{{#if x}}a{{else}}b')).toThrow(ParseError);
    });
  });
});
