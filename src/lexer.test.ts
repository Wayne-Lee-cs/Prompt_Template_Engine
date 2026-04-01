import { describe, it, expect } from 'vitest';
import { tokenize } from './lexer';
import { TokenType } from './types';
import { ParseError } from './errors';

describe('tokenize', () => {
  it('should tokenize plain text', () => {
    const tokens = tokenize('Hello world');
    expect(tokens).toEqual([
      { type: TokenType.Text, value: 'Hello world', line: 1, column: 1 },
    ]);
  });

  it('should tokenize a simple variable', () => {
    const tokens = tokenize('{{name}}');
    expect(tokens).toEqual([
      { type: TokenType.OpenTag, value: '{{', line: 1, column: 1 },
      { type: TokenType.Variable, value: 'name', line: 1, column: 3 },
      { type: TokenType.CloseTag, value: '}}', line: 1, column: 7 },
    ]);
  });

  it('should tokenize variable with surrounding text', () => {
    const tokens = tokenize('Hello {{name}}!');
    expect(tokens).toHaveLength(5);
    expect(tokens[0]).toEqual({ type: TokenType.Text, value: 'Hello ', line: 1, column: 1 });
    expect(tokens[1]).toEqual({ type: TokenType.OpenTag, value: '{{', line: 1, column: 7 });
    expect(tokens[2]).toEqual({ type: TokenType.Variable, value: 'name', line: 1, column: 9 });
    expect(tokens[3]).toEqual({ type: TokenType.CloseTag, value: '}}', line: 1, column: 13 });
    expect(tokens[4]).toEqual({ type: TokenType.Text, value: '!', line: 1, column: 15 });
  });

  it('should tokenize dot notation variable', () => {
    const tokens = tokenize('{{user.name}}');
    expect(tokens[1]).toEqual({ type: TokenType.Variable, value: 'user.name', line: 1, column: 3 });
  });

  it('should tokenize variable with whitespace inside tags', () => {
    const tokens = tokenize('{{ name }}');
    expect(tokens[1]).toEqual({ type: TokenType.Variable, value: 'name', line: 1, column: 4 });
  });

  it('should tokenize #if tag', () => {
    const tokens = tokenize('{{#if show}}');
    expect(tokens).toEqual([
      { type: TokenType.OpenTag, value: '{{', line: 1, column: 1 },
      { type: TokenType.IfOpen, value: '#if', line: 1, column: 3 },
      { type: TokenType.Variable, value: 'show', line: 1, column: 7 },
      { type: TokenType.CloseTag, value: '}}', line: 1, column: 11 },
    ]);
  });

  it('should tokenize #if with whitespace', () => {
    const tokens = tokenize('{{ #if show }}');
    expect(tokens[1]).toEqual({ type: TokenType.IfOpen, value: '#if', line: 1, column: 4 });
    expect(tokens[2]).toEqual({ type: TokenType.Variable, value: 'show', line: 1, column: 8 });
  });

  it('should tokenize else tag', () => {
    const tokens = tokenize('{{else}}');
    expect(tokens).toEqual([
      { type: TokenType.OpenTag, value: '{{', line: 1, column: 1 },
      { type: TokenType.Else, value: 'else', line: 1, column: 3 },
      { type: TokenType.CloseTag, value: '}}', line: 1, column: 7 },
    ]);
  });

  it('should tokenize /if tag', () => {
    const tokens = tokenize('{{/if}}');
    expect(tokens).toEqual([
      { type: TokenType.OpenTag, value: '{{', line: 1, column: 1 },
      { type: TokenType.IfClose, value: '/if', line: 1, column: 3 },
      { type: TokenType.CloseTag, value: '}}', line: 1, column: 6 },
    ]);
  });

  it('should tokenize partial tag', () => {
    const tokens = tokenize('{{> header}}');
    expect(tokens).toEqual([
      { type: TokenType.OpenTag, value: '{{', line: 1, column: 1 },
      { type: TokenType.Partial, value: 'header', line: 1, column: 5 },
      { type: TokenType.CloseTag, value: '}}', line: 1, column: 11 },
    ]);
  });

  it('should track line and column across newlines', () => {
    const tokens = tokenize('line1\n{{name}}');
    expect(tokens[0]).toEqual({ type: TokenType.Text, value: 'line1\n', line: 1, column: 1 });
    expect(tokens[1]).toEqual({ type: TokenType.OpenTag, value: '{{', line: 2, column: 1 });
    expect(tokens[2]).toEqual({ type: TokenType.Variable, value: 'name', line: 2, column: 3 });
    expect(tokens[3]).toEqual({ type: TokenType.CloseTag, value: '}}', line: 2, column: 7 });
  });

  it('should throw ParseError for invalid variable name', () => {
    expect(() => tokenize('{{123abc}}')).toThrow(ParseError);
  });

  it('should throw ParseError for unclosed tag', () => {
    expect(() => tokenize('{{name')).toThrow(ParseError);
    try {
      tokenize('{{name');
    } catch (e) {
      expect(e).toBeInstanceOf(ParseError);
      expect((e as ParseError).line).toBe(1);
      expect((e as ParseError).column).toBe(1);
    }
  });

  it('should return empty array for empty string', () => {
    expect(tokenize('')).toEqual([]);
  });

  it('should tokenize a full conditional block', () => {
    const tokens = tokenize('{{#if admin}}Welcome{{else}}Login{{/if}}');
    const types = tokens.map(t => t.type);
    expect(types).toEqual([
      TokenType.OpenTag, TokenType.IfOpen, TokenType.Variable, TokenType.CloseTag,
      TokenType.Text,
      TokenType.OpenTag, TokenType.Else, TokenType.CloseTag,
      TokenType.Text,
      TokenType.OpenTag, TokenType.IfClose, TokenType.CloseTag,
    ]);
  });

  it('should handle dot notation with multiple segments', () => {
    const tokens = tokenize('{{a.b.c}}');
    expect(tokens[1]).toEqual({ type: TokenType.Variable, value: 'a.b.c', line: 1, column: 3 });
  });

  it('should throw ParseError for invalid dot notation', () => {
    expect(() => tokenize('{{a..b}}')).toThrow(ParseError);
    expect(() => tokenize('{{.name}}')).toThrow(ParseError);
    expect(() => tokenize('{{name.}}')).toThrow(ParseError);
  });

  it('should not treat "elsewhere" as else keyword', () => {
    const tokens = tokenize('{{elsewhere}}');
    expect(tokens[1]).toEqual({ type: TokenType.Variable, value: 'elsewhere', line: 1, column: 3 });
  });
});
