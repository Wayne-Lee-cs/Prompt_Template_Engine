import { Token, TokenType, ASTNode, ASTChildNode, TextNode, VariableNode, IfNode, PartialNode } from './types';
import { ParseError } from './errors';
import { tokenize } from './lexer';

export function parse(template: string): ASTNode {
  const tokens = tokenize(template);
  let pos = 0;

  function peek(): Token | undefined {
    return tokens[pos];
  }

  function advance(): Token {
    return tokens[pos++];
  }

  function expect(type: TokenType): Token {
    const token = peek();
    if (!token || token.type !== type) {
      const loc = token ?? tokens[tokens.length - 1];
      const line = loc?.line ?? 1;
      const col = loc?.column ?? 1;
      throw new ParseError(`Expected ${type} but got ${token?.type ?? 'end of input'}`, line, col);
    }
    return advance();
  }

  function parseChildren(stopAt: Set<TokenType>): ASTChildNode[] {
    const children: ASTChildNode[] = [];

    while (pos < tokens.length) {
      const token = peek()!;

      if (stopAt.has(token.type)) {
        break;
      }

      switch (token.type) {
        case TokenType.Text:
          children.push(parseText());
          break;
        case TokenType.OpenTag:
          children.push(parseTag());
          break;
        case TokenType.Else:
          throw new ParseError('Unexpected {{else}} without matching {{#if}}', token.line, token.column);
        case TokenType.IfClose:
          throw new ParseError('Unexpected {{/if}} without matching {{#if}}', token.line, token.column);
        default:
          throw new ParseError(`Unexpected token: ${token.type}`, token.line, token.column);
      }
    }

    return children;
  }

  function parseText(): TextNode {
    const token = advance();
    return { type: 'Text', value: token.value };
  }

  function parseTag(): ASTChildNode {
    const openTag = advance(); // consume OpenTag
    const inner = peek();

    if (!inner) {
      throw new ParseError('Unexpected end of input inside tag', openTag.line, openTag.column);
    }

    switch (inner.type) {
      case TokenType.Variable:
        return parseVariable();
      case TokenType.IfOpen:
        return parseIf(openTag);
      case TokenType.Partial:
        return parsePartial();
      case TokenType.Else:
        throw new ParseError('Unexpected {{else}} without matching {{#if}}', openTag.line, openTag.column);
      case TokenType.IfClose:
        throw new ParseError('Unexpected {{/if}} without matching {{#if}}', openTag.line, openTag.column);
      default:
        throw new ParseError(`Unexpected token inside tag: ${inner.type}`, inner.line, inner.column);
    }
  }

  function parseVariable(): VariableNode {
    const token = advance(); // consume Variable
    expect(TokenType.CloseTag);
    return { type: 'Variable', path: token.value.split('.') };
  }

  function parsePartial(): PartialNode {
    const token = advance(); // consume Partial
    expect(TokenType.CloseTag);
    return { type: 'Partial', name: token.value };
  }

  function parseIf(openTag: Token): IfNode {
    const ifOpenToken = advance(); // consume IfOpen
    const condToken = expect(TokenType.Variable); // condition variable
    expect(TokenType.CloseTag);

    const stopTokens = new Set([TokenType.Else, TokenType.IfClose]);

    // Parse consequent children until {{else}} or {{/if}}
    const consequent = parseIfChildren(stopTokens, ifOpenToken);

    let alternate: ASTChildNode[] = [];

    const next = peek();
    if (!next) {
      throw new ParseError(
        `Unclosed {{#if}} block opened at line ${ifOpenToken.line}, column ${ifOpenToken.column}`,
        ifOpenToken.line,
        ifOpenToken.column,
      );
    }

    if (next.type === TokenType.Else) {
      // Consume {{else}} — it's: OpenTag Else CloseTag
      advance(); // Else
      expect(TokenType.CloseTag);

      const elseStopTokens = new Set([TokenType.IfClose]);
      alternate = parseIfChildren(elseStopTokens, ifOpenToken);

      const closeCheck = peek();
      if (!closeCheck || closeCheck.type !== TokenType.IfClose) {
        throw new ParseError(
          `Unclosed {{#if}} block opened at line ${ifOpenToken.line}, column ${ifOpenToken.column}`,
          ifOpenToken.line,
          ifOpenToken.column,
        );
      }
    }

    // Consume {{/if}} — it's: OpenTag IfClose CloseTag
    // At this point we should be at IfClose (inside a tag context) or OpenTag for /if
    consumeIfClose(ifOpenToken);

    return {
      type: 'If',
      condition: condToken.value.split('.'),
      consequent,
      alternate,
    };
  }

  function parseIfChildren(stopTokens: Set<TokenType>, ifOpenToken: Token): ASTChildNode[] {
    const children: ASTChildNode[] = [];

    while (pos < tokens.length) {
      const token = peek()!;

      // Check if we hit a stop token that's inside a tag context
      // The lexer produces: OpenTag, Else/IfClose, CloseTag
      // So we need to look for OpenTag followed by Else or IfClose
      if (token.type === TokenType.OpenTag) {
        // Peek ahead to see what's inside the tag
        const nextToken = tokens[pos + 1];
        if (nextToken && stopTokens.has(nextToken.type)) {
          // Consume the OpenTag, leave the inner token for the caller
          advance(); // consume OpenTag
          break;
        }
        // Otherwise it's a normal tag (variable, nested if, partial)
        children.push(parseTag());
      } else if (token.type === TokenType.Text) {
        children.push(parseText());
      } else {
        // Unexpected token at this level
        throw new ParseError(`Unexpected token: ${token.type}`, token.line, token.column);
      }
    }

    // Check if we ran out of tokens without finding the stop token
    if (pos >= tokens.length) {
      const lastStop = peek();
      if (!lastStop || !stopTokens.has(lastStop?.type as TokenType)) {
        throw new ParseError(
          `Unclosed {{#if}} block opened at line ${ifOpenToken.line}, column ${ifOpenToken.column}`,
          ifOpenToken.line,
          ifOpenToken.column,
        );
      }
    }

    return children;
  }

  function consumeIfClose(ifOpenToken: Token): void {
    const token = peek();
    if (!token || token.type !== TokenType.IfClose) {
      throw new ParseError(
        `Unclosed {{#if}} block opened at line ${ifOpenToken.line}, column ${ifOpenToken.column}`,
        ifOpenToken.line,
        ifOpenToken.column,
      );
    }
    advance(); // consume IfClose
    expect(TokenType.CloseTag);
  }

  const noStop = new Set<TokenType>();
  const body = parseChildren(noStop);

  return { type: 'Template', body };
}
