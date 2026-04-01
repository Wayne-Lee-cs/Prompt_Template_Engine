# 需求文档

## 简介

Prompt Template Engine 是一个轻量级的 prompt 模板引擎库，面向 AI/LLM 应用开发者。该库支持变量替换、条件逻辑、模板组合与复用，帮助开发者以结构化、可维护的方式管理和生成 prompt。项目目标是提供一个小巧、易用、功能完备的开源工具，填补当前 prompt 模板领域缺乏轻量级方案的空白。

## 术语表

- **Template_Engine**: 模板引擎核心模块，负责解析模板字符串并渲染最终输出
- **Template**: 包含占位符、条件块和组合指令的 prompt 模板字符串
- **Variable**: 模板中使用 `{{variable_name}}` 语法定义的可替换占位符
- **Context**: 传入模板引擎的键值对数据对象，用于填充模板中的变量
- **Conditional_Block**: 模板中基于条件表达式控制内容是否渲染的逻辑块，使用 `{{#if}}...{{/if}}` 语法
- **Partial**: 可被其他模板引用和嵌入的可复用模板片段，使用 `{{> partial_name}}` 语法
- **Parser**: 将模板字符串解析为内部 AST（抽象语法树）表示的模块
- **Renderer**: 将 AST 结合 Context 数据渲染为最终字符串的模块
- **Pretty_Printer**: 将 AST 格式化输出回合法模板字符串的模块

## 需求

### 需求 1：变量替换

**User Story:** 作为 AI 应用开发者，我希望在 prompt 模板中使用变量占位符，以便动态生成不同内容的 prompt。

#### 验收标准

1. WHEN a Template containing `{{variable_name}}` placeholders is rendered with a Context, THE Template_Engine SHALL replace each placeholder with the corresponding value from the Context
2. WHEN a Template contains a Variable that is not present in the Context, THE Template_Engine SHALL return an error indicating the missing variable name
3. THE Template_Engine SHALL support Variable names consisting of alphanumeric characters and underscores (`[a-zA-Z_][a-zA-Z0-9_]*`)
4. WHEN a Template contains nested variable access using dot notation `{{object.property}}`, THE Template_Engine SHALL resolve the value by traversing the nested Context object
5. WHEN a Variable value in the Context is not a string, THE Template_Engine SHALL convert the value to its string representation before substitution

### 需求 2：条件逻辑

**User Story:** 作为 AI 应用开发者，我希望在模板中使用条件逻辑，以便根据不同的上下文数据生成不同结构的 prompt。

#### 验收标准

1. WHEN a Template contains a `{{#if variable_name}}...{{/if}}` block and the variable evaluates to truthy, THE Template_Engine SHALL render the content inside the block
2. WHEN a Template contains a `{{#if variable_name}}...{{/if}}` block and the variable evaluates to falsy, THE Template_Engine SHALL omit the content inside the block
3. WHEN a Template contains a `{{#if variable_name}}...{{else}}...{{/if}}` block, THE Template_Engine SHALL render the else branch content when the variable evaluates to falsy
4. THE Template_Engine SHALL treat `null`, `undefined`, `false`, `0`, and empty string `""` as falsy values for conditional evaluation
5. WHEN a Conditional_Block references a variable not present in the Context, THE Template_Engine SHALL treat the condition as falsy
6. THE Template_Engine SHALL support nested Conditional_Block structures up to a depth of 10 levels

### 需求 3：模板组合与复用

**User Story:** 作为 AI 应用开发者，我希望将常用的 prompt 片段定义为可复用的 partial，以便在多个模板中组合使用，减少重复。

#### 验收标准

1. WHEN a Template contains a `{{> partial_name}}` directive, THE Template_Engine SHALL replace the directive with the rendered content of the registered Partial
2. WHEN a Template references a Partial that has not been registered, THE Template_Engine SHALL return an error indicating the unregistered partial name
3. THE Template_Engine SHALL allow registering Partial templates by name before rendering
4. WHEN a Partial contains Variables, THE Template_Engine SHALL resolve the Variables using the same Context as the parent Template
5. THE Template_Engine SHALL support Partial templates that reference other Partial templates, up to a nesting depth of 10 levels
6. IF a Partial reference chain creates a circular dependency, THEN THE Template_Engine SHALL return an error indicating the circular reference

### 需求 4：模板解析与格式化

**User Story:** 作为 AI 应用开发者，我希望模板引擎能正确解析模板语法，并支持将内部表示还原为模板字符串，以便调试和验证。

#### 验收标准

1. WHEN a valid Template string is provided, THE Parser SHALL parse the Template into an AST representation
2. WHEN an invalid Template string is provided (e.g., unclosed tags, malformed syntax), THE Parser SHALL return a descriptive error message indicating the location and nature of the syntax error
3. THE Pretty_Printer SHALL format AST nodes back into valid Template strings
4. FOR ALL valid Template strings, parsing then pretty-printing then parsing SHALL produce an equivalent AST (round-trip property)
5. THE Parser SHALL preserve whitespace and line breaks from the original Template during parsing

### 需求 5：错误处理

**User Story:** 作为 AI 应用开发者，我希望模板引擎在遇到问题时提供清晰的错误信息，以便快速定位和修复问题。

#### 验收标准

1. WHEN a syntax error is detected during parsing, THE Template_Engine SHALL return an error containing the line number and column number of the error location
2. WHEN a rendering error occurs, THE Template_Engine SHALL return an error containing the variable name or partial name that caused the error
3. THE Template_Engine SHALL categorize errors into parsing errors and rendering errors using distinct error types
4. IF an unexpected error occurs during template processing, THEN THE Template_Engine SHALL return a descriptive error rather than throwing an unhandled exception

### 需求 6：API 易用性

**User Story:** 作为 AI 应用开发者，我希望模板引擎提供简洁直观的 API，以便快速上手并集成到项目中。

#### 验收标准

1. THE Template_Engine SHALL provide a `render(template, context)` function that accepts a template string and a context object and returns the rendered string
2. THE Template_Engine SHALL provide a `registerPartial(name, template)` function for registering reusable Partial templates
3. THE Template_Engine SHALL provide a `parse(template)` function that returns the AST representation of a template
4. THE Template_Engine SHALL be usable as both an ES Module and a CommonJS module
5. THE Template_Engine SHALL have zero runtime dependencies
