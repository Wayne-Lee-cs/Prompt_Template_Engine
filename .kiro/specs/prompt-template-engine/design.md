# 设计文档：Prompt Template Engine

## 概述

Prompt Template Engine 是一个零依赖的轻量级模板引擎，专为 AI/LLM 应用中的 prompt 管理而设计。核心架构采用经典的 **Parser → AST → Renderer** 三阶段管线：

1. **Parser** 将模板字符串解析为 AST（抽象语法树）
2. **Renderer** 遍历 AST 并结合 Context 数据生成最终字符串
3. **Pretty Printer** 将 AST 还原为合法模板字符串，支持 round-trip 验证

技术选型：TypeScript，同时输出 ESM 和 CJS 格式，零运行时依赖。

## 架构

### 整体架构图

```mermaid
graph TD
    A[Template String] --> B[Lexer/Tokenizer]
    B --> C[Parser]
    C --> D[AST]
    D --> E[Renderer]
    D --> F[Pretty Printer]
    G[Context Data] --> E
    H[Partial Registry] --> E
    E --> I[Rendered String]
    F --> J[Template String]
```

### 处理流程

```mermaid
sequenceDiagram
    participant User
    participant API
    participant Parser
    participant Renderer
    participant PartialRegistry

    User->>API: render(template, context)
    API->>Parser: parse(template)
    Parser-->>API: AST
    API->>Renderer: render(ast, context, partialRegistry)
    Renderer->>PartialRegistry: lookup partial (if needed)
    PartialRegistry-->>Renderer: partial AST
    Renderer-->>API: rendered string
    API-->>User: result string
```

### 模块划分

| 模块 | 职责 |
|------|------|
| `lexer` | 将模板字符串分词为 Token 流 |
| `parser` | 将 Token 流解析为 AST |
| `renderer` | 遍历 AST + Context 生成输出字符串 |
| `printer` | 将 AST 格式化还原为模板字符串 |
| `errors` | 统一错误类型定义 |
| `index` | 公共 API 入口 |


## 组件与接口

### 1. Lexer（词法分析器）

Lexer 负责将原始模板字符串扫描为 Token 序列。采用单遍扫描，逐字符处理，遇到 `{{` 时切换到标签模式。

```typescript
interface Token {
  type: TokenType;
  value: string;
  line: number;
  column: number;
}

enum TokenType {
  Text = 'TEXT',
  OpenTag = 'OPEN_TAG',         // {{
  CloseTag = 'CLOSE_TAG',       // }}
  Variable = 'VARIABLE',        // variable_name or obj.prop
  IfOpen = 'IF_OPEN',           // #if
  Else = 'ELSE',                // else
  IfClose = 'IF_CLOSE',         // /if
  Partial = 'PARTIAL',          // > partial_name
}

function tokenize(template: string): Token[];
```

### 2. Parser（语法分析器）

Parser 将 Token 流转换为 AST。采用递归下降解析，支持嵌套条件块和 partial 引用。

```typescript
function parse(template: string): ASTNode;
```

解析过程中跟踪行号和列号，在遇到语法错误时生成包含位置信息的 `ParseError`。

### 3. Renderer（渲染器）

Renderer 递归遍历 AST，结合 Context 数据和 Partial Registry 生成最终字符串。

```typescript
function render(
  ast: ASTNode,
  context: Record<string, unknown>,
  partials: Map<string, ASTNode>,
  depth?: number
): string;
```

- 变量解析：支持 dot notation 路径遍历（如 `user.name`）
- 条件求值：按 falsy 规则（`null`, `undefined`, `false`, `0`, `""`）判断
- Partial 展开：从 registry 查找并递归渲染，跟踪深度防止循环引用
- 深度限制：条件嵌套和 partial 嵌套均限制为 10 层

### 4. Pretty Printer（格式化输出器）

Pretty Printer 将 AST 还原为合法模板字符串，保持与原始模板语义等价。

```typescript
function prettyPrint(ast: ASTNode): string;
```

### 5. 公共 API

```typescript
// 主入口
function render(template: string, context: Record<string, unknown>): string;
function registerPartial(name: string, template: string): void;
function parse(template: string): ASTNode;
function prettyPrint(ast: ASTNode): string;
```

### 6. 错误类型

```typescript
class TemplateError extends Error {
  constructor(message: string, type: 'parse' | 'render');
}

class ParseError extends TemplateError {
  line: number;
  column: number;
  constructor(message: string, line: number, column: number);
}

class RenderError extends TemplateError {
  name: string; // 引起错误的变量名或 partial 名
  constructor(message: string, name: string);
}
```


## 数据模型

### AST 节点定义

AST 采用联合类型（discriminated union）设计，每种节点类型对应一种模板语法结构：

```typescript
type ASTNode = TemplateNode;

interface TemplateNode {
  type: 'Template';
  body: ASTChildNode[];
}

type ASTChildNode = TextNode | VariableNode | IfNode | PartialNode;

interface TextNode {
  type: 'Text';
  value: string;       // 原始文本内容，保留空白和换行
}

interface VariableNode {
  type: 'Variable';
  path: string[];      // e.g. ['user', 'name'] for {{user.name}}
}

interface IfNode {
  type: 'If';
  condition: string[]; // 条件变量路径，e.g. ['is_admin']
  consequent: ASTChildNode[];  // truthy 分支
  alternate: ASTChildNode[];   // falsy 分支（else），为空数组表示无 else
}

interface PartialNode {
  type: 'Partial';
  name: string;        // partial 名称
}
```

### Context 数据结构

Context 是一个嵌套的键值对对象，支持任意深度的属性访问：

```typescript
type Context = Record<string, unknown>;

// 示例
const context: Context = {
  user: {
    name: 'Alice',
    role: 'admin'
  },
  is_admin: true,
  items: ['item1', 'item2']
};
```

### Partial Registry

Partial Registry 是一个 `Map<string, ASTNode>`，存储已注册的 partial 模板的 AST：

```typescript
class PartialRegistry {
  private partials: Map<string, ASTNode> = new Map();

  register(name: string, template: string): void;  // 解析并存储
  get(name: string): ASTNode | undefined;
  has(name: string): boolean;
}
```

### 变量路径解析

Dot notation 变量路径解析逻辑：

```typescript
function resolveVariable(path: string[], context: Context): unknown {
  let current: unknown = context;
  for (const key of path) {
    if (current === null || current === undefined || typeof current !== 'object') {
      return undefined; // 路径中断
    }
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}
```

### Falsy 值判定

条件块中的 falsy 判定规则：

```typescript
function isFalsy(value: unknown): boolean {
  return value === null
    || value === undefined
    || value === false
    || value === 0
    || value === '';
}
```


## 正确性属性（Correctness Properties）

*正确性属性是指在系统所有合法执行中都应成立的特征或行为——本质上是对系统应做什么的形式化陈述。属性是连接人类可读规格说明与机器可验证正确性保证之间的桥梁。*

### Property 1: 变量解析正确性（Variable Resolution）

*For any* template containing variable placeholders (simple `{{name}}` or dot-notation `{{a.b.c}}`), and *for any* context object that provides values for all referenced paths, rendering the template SHALL produce a string where each placeholder is replaced by the string representation of the resolved value from the context.

**Validates: Requirements 1.1, 1.4, 1.5**

### Property 2: 缺失引用错误（Missing Reference Error）

*For any* template referencing a variable name not present in the context, or a partial name not registered in the registry, rendering SHALL return a `RenderError` whose message contains the missing name, and the error type SHALL be `'render'`.

**Validates: Requirements 1.2, 3.2, 5.2, 5.3**

### Property 3: 变量名合法性（Valid Variable Name Acceptance）

*For any* string matching the pattern `[a-zA-Z_][a-zA-Z0-9_]*`, the parser SHALL accept it as a valid variable name inside `{{ }}` tags. *For any* string not matching this pattern (e.g., starting with a digit, containing special characters), the parser SHALL reject it with a parse error.

**Validates: Requirements 1.3**

### Property 4: 条件渲染正确性（Conditional Rendering）

*For any* template containing `{{#if var}}...{{else}}...{{/if}}` blocks, and *for any* context: when the condition variable resolves to a truthy value (not in `{null, undefined, false, 0, ""}`), the output SHALL contain the consequent branch content and NOT the alternate branch content; when the condition resolves to a falsy value or is missing from the context, the output SHALL contain the alternate branch content (if present) and NOT the consequent branch content.

**Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5**

### Property 5: Partial 渲染与上下文共享（Partial Rendering with Shared Context）

*For any* registered partial and *for any* template referencing that partial via `{{> name}}`, rendering SHALL inline the partial's rendered content at the reference point, and variables within the partial SHALL resolve from the same context as the parent template.

**Validates: Requirements 3.1, 3.3, 3.4**

### Property 6: 解析-打印 Round Trip（Parse-Print Round Trip）

*For any* valid template string `t`, `parse(prettyPrint(parse(t)))` SHALL produce an AST structurally equivalent to `parse(t)`.

**Validates: Requirements 4.1, 4.3, 4.4, 4.5**

### Property 7: 解析错误定位（Parse Error Location）

*For any* template string containing a syntax error (unclosed tags, malformed syntax), the parser SHALL return a `ParseError` containing the `line` and `column` numbers pointing to the error location, and the error type SHALL be `'parse'`.

**Validates: Requirements 4.2, 5.1, 5.3**


## 错误处理

### 错误分类

系统定义两类错误，均继承自 `TemplateError` 基类：

| 错误类型 | 触发场景 | 包含信息 |
|----------|----------|----------|
| `ParseError` | 模板语法错误（未闭合标签、非法变量名等） | `message`, `line`, `column` |
| `RenderError` | 渲染时错误（缺失变量、未注册 partial、循环引用等） | `message`, `name`（引起错误的标识符） |

### 错误场景详述

**解析阶段错误：**
- 未闭合的 `{{` 标签 → `ParseError`，指向 `{{` 的位置
- 未闭合的 `{{#if}}` 块（缺少 `{{/if}}`） → `ParseError`，指向 `{{#if}}` 的位置
- 非法变量名（如 `{{123abc}}`） → `ParseError`，指向变量名起始位置
- 意外的 `{{else}}` 或 `{{/if}}`（无匹配的 `{{#if}}`） → `ParseError`

**渲染阶段错误：**
- 变量在 Context 中不存在 → `RenderError`，`name` 为变量路径字符串
- Partial 未注册 → `RenderError`，`name` 为 partial 名称
- Partial 嵌套超过 10 层 → `RenderError`，提示深度超限
- Partial 循环引用 → `RenderError`，提示循环引用链

### 错误处理策略

- 所有公共 API 函数均返回 `Result` 模式（成功值或错误），不抛出未捕获异常
- 内部实现使用 try/catch 包裹，将意外异常转换为 `TemplateError`
- 错误消息使用英文，便于国际化场景下的日志分析

## 测试策略

### 双轨测试方法

本项目采用 **单元测试 + 属性测试** 双轨并行的测试策略：

**属性测试（Property-Based Testing）：**
- 使用 [fast-check](https://github.com/dubzzz/fast-check) 库
- 每个属性测试至少运行 100 次迭代
- 每个测试用注释标注对应的设计属性编号
- 标注格式：`Feature: prompt-template-engine, Property {N}: {property_text}`
- 每个正确性属性对应一个属性测试

**单元测试（Unit Testing）：**
- 使用 [Vitest](https://vitest.dev/) 作为测试框架
- 覆盖具体示例、边界情况和错误条件
- 不过度编写单元测试——属性测试已覆盖大量输入组合

### 属性测试计划

| 属性 | 测试描述 | Generator 策略 |
|------|----------|---------------|
| Property 1 | 生成随机变量名和嵌套对象，验证渲染结果 | 随机生成合法变量路径 + 对应嵌套 Context |
| Property 2 | 生成包含缺失引用的模板，验证错误信息 | 随机变量名/partial 名，确保不在 Context/Registry 中 |
| Property 3 | 生成合法和非法变量名，验证解析结果 | 基于正则 `[a-zA-Z_][a-zA-Z0-9_]*` 生成 |
| Property 4 | 生成 if/else 模板 + 随机 truthy/falsy 值，验证分支选择 | 随机 truthy/falsy 值生成器 |
| Property 5 | 生成带变量的 partial + 父模板，验证上下文共享 | 随机 partial 内容 + 变量 + Context |
| Property 6 | 生成随机合法模板，验证 parse→print→parse round trip | 递归生成合法 AST 节点组合 |
| Property 7 | 生成包含语法错误的模板，验证错误位置信息 | 在随机位置插入语法错误 |

### 单元测试计划

**边界情况测试：**
- 空模板字符串
- 仅包含纯文本的模板（无任何标签）
- 条件嵌套深度恰好为 10 层（通过）和 11 层（失败）
- Partial 嵌套深度恰好为 10 层（通过）和 11 层（失败）
- Partial 循环引用检测（A→B→A）
- Context 中值为 `null`、`undefined`、`false`、`0`、`""` 的条件判断
- 缺失条件变量视为 falsy

**示例测试：**
- API 函数存在性和签名验证（`render`, `registerPartial`, `parse`, `prettyPrint`）
- 意外异常被捕获并转换为 `TemplateError`（需求 5.4）
- 基本变量替换示例
- 基本条件渲染示例
- 基本 partial 组合示例
