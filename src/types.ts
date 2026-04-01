export enum TokenType {
  Text = 'TEXT',
  OpenTag = 'OPEN_TAG',
  CloseTag = 'CLOSE_TAG',
  Variable = 'VARIABLE',
  IfOpen = 'IF_OPEN',
  Else = 'ELSE',
  IfClose = 'IF_CLOSE',
  Partial = 'PARTIAL',
}

export interface Token {
  type: TokenType;
  value: string;
  line: number;
  column: number;
}

export interface TemplateNode {
  type: 'Template';
  body: ASTChildNode[];
}

export type ASTNode = TemplateNode;

export interface TextNode {
  type: 'Text';
  value: string;
}

export interface VariableNode {
  type: 'Variable';
  path: string[];
}

export interface IfNode {
  type: 'If';
  condition: string[];
  consequent: ASTChildNode[];
  alternate: ASTChildNode[];
}

export interface PartialNode {
  type: 'Partial';
  name: string;
}

export type ASTChildNode = TextNode | VariableNode | IfNode | PartialNode;

export type Context = Record<string, unknown>;
