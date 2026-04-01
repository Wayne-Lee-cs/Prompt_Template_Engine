export class TemplateError extends Error {
  type: 'parse' | 'render';

  constructor(message: string, type: 'parse' | 'render') {
    super(message);
    this.type = type;
    this.name = 'TemplateError';
    Object.setPrototypeOf(this, TemplateError.prototype);
  }
}

export class ParseError extends TemplateError {
  line: number;
  column: number;

  constructor(message: string, line: number, column: number) {
    super(message, 'parse');
    this.line = line;
    this.column = column;
    this.name = 'ParseError';
    Object.setPrototypeOf(this, ParseError.prototype);
  }
}

export class RenderError extends TemplateError {
  referenceName: string;

  constructor(message: string, name: string) {
    super(message, 'render');
    this.referenceName = name;
    this.name = 'RenderError';
    Object.setPrototypeOf(this, RenderError.prototype);
  }
}
