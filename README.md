# Prompt Template Engine

一个轻量级的 prompt 模板引擎，专为 AI/LLM 应用设计。支持变量替换、条件逻辑和模板组合。

## 特性

- **变量替换** - 使用 `{{variable}}` 语法，支持 dot notation（如 `{{user.name}}`）
- **条件逻辑** - 支持 `{{#if}}...{{else}}...{{/if}}` 条件渲染
- **模板组合** - 通过 `{{> partial_name}}` 引用可复用的模板片段
- **零依赖** - 无运行时依赖，体积小巧
- **双格式** - 同时支持 ESM 和 CommonJS
- **类型安全** - 完整的 TypeScript 类型定义

## 安装

```bash
npm install prompt-template-engine
```

## 快速开始

```typescript
import { render, registerPartial } from 'prompt-template-engine';

// 基础变量替换
const result = render('Hello {{name}}!', { name: 'World' });
// => "Hello World!"

// Dot notation
const user = render('{{user.name}} is {{user.age}} years old', {
  user: { name: 'Alice', age: 30 }
});
// => "Alice is 30 years old"

// 条件渲染
const greeting = render(
  '{{#if isAdmin}}Welcome, Admin!{{else}}Hello, User!{{/if}}',
  { isAdmin: true }
);
// => "Welcome, Admin!"

// 模板组合
registerPartial('header', '=== {{title}} ===');
const page = render('{{> header}}\n{{content}}', {
  title: 'My Page',
  content: 'Hello World'
});
// => "=== My Page ===\nHello World"
```

## API

### `render(template, context)`

渲染模板字符串。

```typescript
function render(template: string, context?: Context): string;
```

**参数:**
- `template` - 模板字符串
- `context` - 可选，包含变量值的对象

**返回:** 渲染后的字符串

**异常:**
- `ParseError` - 模板语法错误
- `RenderError` - 渲染错误（如缺失变量）

### `registerPartial(name, template)`

注册一个可复用的 partial 模板。

```typescript
function registerPartial(name: string, template: string): void;
```

**参数:**
- `name` - partial 名称
- `template` - partial 模板字符串

### `parse(template)`

将模板字符串解析为 AST。

```typescript
function parse(template: string): ASTNode;
```

### `prettyPrint(ast)`

将 AST 格式化为模板字符串。

```typescript
function prettyPrint(ast: ASTNode): string;
```

## 模板语法

### 变量

```
{{variable}}
{{object.property}}
{{deep.nested.value}}
```

变量名必须匹配 `[a-zA-Z_][a-zA-Z0-9_]*` 模式。

### 条件块

```
{{#if condition}}
  当 condition 为 truthy 时渲染
{{/if}}

{{#if condition}}
  truthy 分支
{{else}}
  falsy 分支
{{/if}}
```

**Falsy 值:** `null`, `undefined`, `false`, `0`, `""`（空字符串）

如果条件变量不存在，视为 falsy。

### Partial

```
{{> partial_name}}
```

Partial 内的变量使用父模板相同的 context 解析。

## 错误处理

```typescript
import { render, ParseError, RenderError, TemplateError } from 'prompt-template-engine';

try {
  render('{{name}}', {});
} catch (error) {
  if (error instanceof ParseError) {
    console.log(`语法错误 at ${error.line}:${error.column}`);
  } else if (error instanceof RenderError) {
    console.log(`渲染错误: 缺失 ${error.referenceName}`);
  }
}
```

### 错误类型

| 类型 | 场景 | 属性 |
|------|------|------|
| `ParseError` | 模板语法错误 | `line`, `column` |
| `RenderError` | 渲染时错误 | `referenceName` |
| `TemplateError` | 基类 | `type: 'parse' \| 'render'` |

## 高级用法

### 直接操作 AST

```typescript
import { parse, prettyPrint } from 'prompt-template-engine';

const ast = parse('Hello {{name}}!');
console.log(JSON.stringify(ast, null, 2));
// {
//   "type": "Template",
//   "body": [
//     { "type": "Text", "value": "Hello " },
//     { "type": "Variable", "path": ["name"] },
//     { "type": "Text", "value": "!" }
//   ]
// }

const template = prettyPrint(ast);
// => "Hello {{name}}!"
```

### 嵌套条件

支持最多 10 层嵌套：

```
{{#if level1}}
  {{#if level2}}
    深层内容
  {{/if}}
{{/if}}
```

### 嵌套 Partial

支持最多 10 层嵌套，自动检测循环引用：

```typescript
registerPartial('a', '{{> b}}');
registerPartial('b', '{{> a}}'); // 渲染时会报错：循环引用
```

## 限制

- 条件块嵌套最大深度：10 层
- Partial 嵌套最大深度：10 层
- 不支持循环/迭代语法
- 不支持表达式求值（仅变量引用）

## TypeScript

完整的类型导出：

```typescript
import type {
  ASTNode,
  ASTChildNode,
  TemplateNode,
  TextNode,
  VariableNode,
  IfNode,
  PartialNode,
  Context,
} from 'prompt-template-engine';
```

## License

MIT
