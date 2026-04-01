import { Token, TokenType } from './types';
import { ParseError } from './errors';

const VALID_IDENT = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

export function tokenize(template: string): Token[] {
  const tokens: Token[] = [];
  let pos = 0;
  let line = 1;
  let column = 1;

  const len = template.length;

  while (pos < len) {
    // Check for opening tag {{
    if (template[pos] === '{' && pos + 1 < len && template[pos + 1] === '{') {
      const openLine = line;
      const openColumn = column;

      tokens.push({ type: TokenType.OpenTag, value: '{{', line: openLine, column: openColumn });
      pos += 2;
      column += 2;

      // Skip whitespace inside tag
      while (pos < len && (template[pos] === ' ' || template[pos] === '\t')) {
        pos++;
        column++;
      }

      // Determine tag content type
      if (pos < len && template[pos] === '#' && template.startsWith('if', pos + 1) && (pos + 3 >= len || template[pos + 3] === ' ' || template[pos + 3] === '\t' || template[pos + 3] === '}')) {
        // #if tag
        const kwLine = line;
        const kwColumn = column;
        tokens.push({ type: TokenType.IfOpen, value: '#if', line: kwLine, column: kwColumn });
        pos += 3; // skip #if
        column += 3;

        // Skip whitespace between #if and variable name
        while (pos < len && (template[pos] === ' ' || template[pos] === '\t')) {
          pos++;
          column++;
        }

        // Read condition variable name (supports dot notation)
        const varStart = pos;
        const varLine = line;
        const varColumn = column;
        while (pos < len && template[pos] !== '}' && template[pos] !== ' ' && template[pos] !== '\t') {
          pos++;
          column++;
        }
        const varName = template.slice(varStart, pos);
        if (varName.length === 0) {
          throw new ParseError('Expected variable name after #if', varLine, varColumn);
        }
        validateDotNotation(varName, varLine, varColumn);
        tokens.push({ type: TokenType.Variable, value: varName, line: varLine, column: varColumn });

      } else if (pos < len && template[pos] === '/' && template.startsWith('if', pos + 1) && (pos + 3 >= len || template[pos + 3] === ' ' || template[pos + 3] === '\t' || template[pos + 3] === '}')) {
        // /if tag
        const kwLine = line;
        const kwColumn = column;
        tokens.push({ type: TokenType.IfClose, value: '/if', line: kwLine, column: kwColumn });
        pos += 3; // skip /if
        column += 3;

      } else if (pos + 4 <= len && template.slice(pos, pos + 4) === 'else') {
        // Check that 'else' is followed by whitespace or }}
        const afterElse = pos + 4;
        if (afterElse >= len || template[afterElse] === '}' || template[afterElse] === ' ' || template[afterElse] === '\t') {
          const kwLine = line;
          const kwColumn = column;
          tokens.push({ type: TokenType.Else, value: 'else', line: kwLine, column: kwColumn });
          pos += 4; // skip else
          column += 4;
        } else {
          // It's a variable starting with 'else...' (e.g., 'elsewhere')
          const varLine = line;
          const varColumn = column;
          const varName = readVariableOrDotNotation(template, pos);
          validateDotNotation(varName, varLine, varColumn);
          tokens.push({ type: TokenType.Variable, value: varName, line: varLine, column: varColumn });
          pos += varName.length;
          column += varName.length;
        }

      } else if (pos < len && template[pos] === '>') {
        // Partial tag
        pos++; // skip >
        column++;

        // Skip whitespace after >
        while (pos < len && (template[pos] === ' ' || template[pos] === '\t')) {
          pos++;
          column++;
        }

        const nameStart = pos;
        const nameLine = line;
        const nameColumn = column;
        while (pos < len && template[pos] !== '}' && template[pos] !== ' ' && template[pos] !== '\t') {
          pos++;
          column++;
        }
        const partialName = template.slice(nameStart, pos);
        if (partialName.length === 0) {
          throw new ParseError('Expected partial name after >', nameLine, nameColumn);
        }
        if (!VALID_IDENT.test(partialName)) {
          throw new ParseError(`Invalid partial name: ${partialName}`, nameLine, nameColumn);
        }
        tokens.push({ type: TokenType.Partial, value: partialName, line: nameLine, column: nameColumn });

      } else {
        // Variable name (supports dot notation)
        const varLine = line;
        const varColumn = column;
        const varStart = pos;
        while (pos < len && template[pos] !== '}' && template[pos] !== ' ' && template[pos] !== '\t') {
          pos++;
          column++;
        }
        const varName = template.slice(varStart, pos);
        if (varName.length === 0) {
          throw new ParseError('Empty tag', varLine, varColumn);
        }
        validateDotNotation(varName, varLine, varColumn);
        tokens.push({ type: TokenType.Variable, value: varName, line: varLine, column: varColumn });
      }

      // Skip whitespace before closing }}
      while (pos < len && (template[pos] === ' ' || template[pos] === '\t')) {
        pos++;
        column++;
      }

      // Expect closing }}
      if (pos + 1 < len && template[pos] === '}' && template[pos + 1] === '}') {
        tokens.push({ type: TokenType.CloseTag, value: '}}', line, column });
        pos += 2;
        column += 2;
      } else {
        throw new ParseError(`Unclosed tag opened at line ${openLine}, column ${openColumn}`, openLine, openColumn);
      }

    } else {
      // Text content — collect until next {{ or end of input
      const textLine = line;
      const textColumn = column;
      const textStart = pos;

      while (pos < len) {
        if (template[pos] === '{' && pos + 1 < len && template[pos + 1] === '{') {
          break;
        }
        if (template[pos] === '\n') {
          line++;
          column = 1;
        } else {
          column++;
        }
        pos++;
      }

      const textValue = template.slice(textStart, pos);
      if (textValue.length > 0) {
        tokens.push({ type: TokenType.Text, value: textValue, line: textLine, column: textColumn });
      }
    }
  }

  return tokens;
}

function readVariableOrDotNotation(template: string, start: number): string {
  let pos = start;
  while (pos < template.length && template[pos] !== '}' && template[pos] !== ' ' && template[pos] !== '\t') {
    pos++;
  }
  return template.slice(start, pos);
}

function validateDotNotation(name: string, line: number, column: number): void {
  const segments = name.split('.');
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (seg.length === 0) {
      throw new ParseError(`Invalid variable name: ${name}`, line, column);
    }
    if (!VALID_IDENT.test(seg)) {
      throw new ParseError(`Invalid variable name: ${name}`, line, column);
    }
  }
}
