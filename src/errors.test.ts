import { describe, it, expect } from 'vitest';
import { TemplateError, ParseError, RenderError } from './errors';

describe('TemplateError', () => {
  it('should create a parse-type error', () => {
    const err = new TemplateError('something went wrong', 'parse');
    expect(err.message).toBe('something went wrong');
    expect(err.type).toBe('parse');
    expect(err.name).toBe('TemplateError');
    expect(err).toBeInstanceOf(TemplateError);
    expect(err).toBeInstanceOf(Error);
  });

  it('should create a render-type error', () => {
    const err = new TemplateError('render failure', 'render');
    expect(err.type).toBe('render');
  });
});

describe('ParseError', () => {
  it('should include line and column info', () => {
    const err = new ParseError('Unclosed tag', 3, 7);
    expect(err.message).toBe('Unclosed tag');
    expect(err.line).toBe(3);
    expect(err.column).toBe(7);
    expect(err.type).toBe('parse');
    expect(err.name).toBe('ParseError');
    expect(err).toBeInstanceOf(ParseError);
    expect(err).toBeInstanceOf(TemplateError);
    expect(err).toBeInstanceOf(Error);
  });
});

describe('RenderError', () => {
  it('should include the reference name that caused the error', () => {
    const err = new RenderError('Missing variable', 'user_name');
    expect(err.message).toBe('Missing variable');
    expect(err.referenceName).toBe('user_name');
    expect(err.type).toBe('render');
    expect(err.name).toBe('RenderError');
    expect(err).toBeInstanceOf(RenderError);
    expect(err).toBeInstanceOf(TemplateError);
    expect(err).toBeInstanceOf(Error);
  });

  it('should work for partial names', () => {
    const err = new RenderError('Unregistered partial', 'header');
    expect(err.referenceName).toBe('header');
    expect(err.type).toBe('render');
  });
});
