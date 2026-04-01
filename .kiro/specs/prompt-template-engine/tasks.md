# Implementation Plan: Prompt Template Engine

## 概述

基于 Parser → AST → Renderer 三阶段管线架构，使用 TypeScript 实现零依赖的轻量级 prompt 模板引擎。采用自底向上的实现顺序：先搭建项目基础和错误类型，再逐步实现 Lexer → Parser → Renderer → Pretty Printer → 公共 API，最后集成联调。

## Tasks

- [x] 1. 项目初始化与基础类型定义
  - [x] 1.1 初始化项目结构，配置 TypeScript、Vitest、fast-check，配置 ESM + CJS 双格式输出
    - 创建 `package.json`，配置 `tsconfig.json`（strict 模式），配置构建脚本输出 ESM 和 CJS
    - 安装 dev dependencies：`typescript`, `vitest`, `fast-check`, `tsup`（或类似打包工具）
    - 创建 `src/` 目录结构：`src/lexer.ts`, `src/parser.ts`, `src/renderer.ts`, `src/printer.ts`, `src/errors.ts`, `src/types.ts`, `src/index.ts`
    - _Requirements: 6.4, 6.5_

  - [x] 1.2 定义 AST 节点类型和 Token 类型
    - 在 `src/types.ts` 中定义 `Token`, `TokenType`, `ASTNode`, `TemplateNode`, `ASTChildNode`, `TextNode`, `VariableNode`, `IfNode`, `PartialNode`, `Context` 类型
    - 严格按照设计文档中的 discriminated union 模式定义
    - _Requirements: 4.1_

  - [x] 1.3 实现错误类型体系
    - 在 `src/errors.ts` 中实现 `TemplateError`, `ParseError`, `RenderError` 三个错误类
    - `ParseError` 包含 `line` 和 `column` 属性
    - `RenderError` 包含 `name` 属性（引起错误的变量名或 partial 名）
    - _Requirements: 5.1, 5.2, 5.3_

- [x] 2. 实现 Lexer（词法分析器）
  - [x] 2.1 实现 `tokenize` 函数
    - 在 `src/lexer.ts` 中实现单遍扫描的 tokenizer
    - 支持识别：纯文本、`{{`/`}}` 标签、变量名（含 dot notation）、`#if`、`else`、`/if`、`> partial_name`
    - 每个 Token 记录 `line` 和 `column` 位置信息
    - 变量名验证：符合 `[a-zA-Z_][a-zA-Z0-9_]*` 模式，不合法时抛出 `ParseError`
    - 处理未闭合 `{{` 标签，抛出带位置信息的 `ParseError`
    - _Requirements: 1.3, 4.1, 4.5, 5.1_

  - [x] 2.2 编写 Lexer 单元测试
    - 测试纯文本 tokenize、变量 token、条件标签 token、partial token
    - 测试位置信息（line/column）正确性
    - 测试非法变量名和未闭合标签的错误
    - _Requirements: 1.3, 5.1_

- [x] 3. 实现 Parser（语法分析器）
  - [x] 3.1 实现 `parse` 函数
    - 在 `src/parser.ts` 中实现递归下降解析器，将 Token 流转换为 AST
    - 支持嵌套 `{{#if}}...{{else}}...{{/if}}` 块解析
    - 支持 `{{> partial_name}}` 解析
    - 检测未闭合的 `{{#if}}` 块，抛出带位置信息的 `ParseError`
    - 检测意外的 `{{else}}` 或 `{{/if}}`（无匹配 `{{#if}}`），抛出 `ParseError`
    - 保留原始模板中的空白和换行
    - _Requirements: 4.1, 4.2, 4.5, 5.1, 5.3_

  - [x] 3.2 编写 Parser 单元测试
    - 测试基本变量解析、条件块解析、partial 解析
    - 测试嵌套条件块
    - 测试各种语法错误场景的错误信息
    - _Requirements: 4.1, 4.2_

  - [x] 3.3 编写属性测试：Property 3（变量名合法性）
    - **Property 3: Valid Variable Name Acceptance**
    - 使用 fast-check 生成符合 `[a-zA-Z_][a-zA-Z0-9_]*` 的字符串，验证 parser 接受
    - 生成不符合该模式的字符串，验证 parser 拒绝并返回 ParseError
    - **Validates: Requirements 1.3**

  - [x] 3.4 编写属性测试：Property 7（解析错误定位）
    - **Property 7: Parse Error Location**
    - 使用 fast-check 在随机位置插入语法错误，验证返回的 ParseError 包含正确的 line 和 column
    - **Validates: Requirements 4.2, 5.1, 5.3**

- [x] 4. Checkpoint - 确保 Lexer 和 Parser 测试通过
  - Ensure all tests pass, ask the user if questions arise.

- [x] 5. 实现 Renderer（渲染器）
  - [x] 5.1 实现变量解析和基础渲染
    - 在 `src/renderer.ts` 中实现 `resolveVariable` 函数，支持 dot notation 路径遍历
    - 实现 `isFalsy` 函数，按规则判定 `null`, `undefined`, `false`, `0`, `""` 为 falsy
    - 实现 `render` 函数核心逻辑：遍历 AST 节点，处理 TextNode 和 VariableNode
    - 非字符串值自动转换为字符串表示
    - 变量缺失时返回 `RenderError`，`name` 为变量路径字符串
    - _Requirements: 1.1, 1.2, 1.4, 1.5, 5.2_

  - [x] 5.2 实现条件渲染逻辑
    - 处理 IfNode：根据条件变量的 truthy/falsy 值选择渲染 consequent 或 alternate 分支
    - 条件变量不在 Context 中时视为 falsy
    - 支持嵌套条件块，限制最大深度为 10 层，超出时返回 `RenderError`
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6_

  - [x] 5.3 实现 Partial 渲染逻辑
    - 在 `src/renderer.ts` 中实现 `PartialRegistry` 类（`register`, `get`, `has` 方法）
    - 处理 PartialNode：从 registry 查找 partial AST 并递归渲染
    - Partial 内变量使用父模板相同的 Context 解析
    - 跟踪 partial 嵌套深度，限制最大 10 层，超出时返回 `RenderError`
    - 检测循环引用（A→B→A），返回 `RenderError` 提示循环引用链
    - 未注册的 partial 返回 `RenderError`，`name` 为 partial 名称
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 5.2_

  - [x] 5.4 编写属性测试：Property 1（变量解析正确性）
    - **Property 1: Variable Resolution**
    - 使用 fast-check 生成随机变量路径和对应嵌套 Context，验证渲染结果中占位符被正确替换
    - **Validates: Requirements 1.1, 1.4, 1.5**

  - [x] 5.5 编写属性测试：Property 2（缺失引用错误）
    - **Property 2: Missing Reference Error**
    - 生成包含缺失变量或未注册 partial 的模板，验证返回 RenderError 且 message 包含缺失名称
    - **Validates: Requirements 1.2, 3.2, 5.2, 5.3**

  - [x] 5.6 编写属性测试：Property 4（条件渲染正确性）
    - **Property 4: Conditional Rendering**
    - 生成 if/else 模板和随机 truthy/falsy 值，验证正确的分支被渲染
    - **Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5**

  - [x] 5.7 编写属性测试：Property 5（Partial 渲染与上下文共享）
    - **Property 5: Partial Rendering with Shared Context**
    - 生成带变量的 partial 和父模板，验证 partial 内变量从父 Context 解析
    - **Validates: Requirements 3.1, 3.3, 3.4**

  - [x] 5.8 编写 Renderer 单元测试
    - 测试基本变量替换、dot notation、非字符串值转换
    - 测试条件渲染：truthy/falsy 各值、缺失变量视为 falsy、嵌套深度 10 层通过和 11 层失败
    - 测试 partial：基本组合、嵌套 partial、循环引用检测、深度 10 层通过和 11 层失败
    - 测试空模板和纯文本模板
    - _Requirements: 1.1, 1.2, 1.4, 1.5, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 3.1, 3.2, 3.4, 3.5, 3.6_

- [x] 6. Checkpoint - 确保 Renderer 测试通过
  - Ensure all tests pass, ask the user if questions arise.

- [x] 7. 实现 Pretty Printer 和 Round Trip 验证
  - [x] 7.1 实现 `prettyPrint` 函数
    - 在 `src/printer.ts` 中实现 AST → 模板字符串的格式化输出
    - 处理所有节点类型：TextNode → 原始文本，VariableNode → `{{path.joined}}`，IfNode → `{{#if var}}...{{else}}...{{/if}}`，PartialNode → `{{> name}}`
    - _Requirements: 4.3_

  - [x] 7.2 编写属性测试：Property 6（Parse-Print Round Trip）
    - **Property 6: Parse-Print Round Trip**
    - 使用 fast-check 递归生成合法 AST 节点组合，验证 `parse(prettyPrint(parse(t)))` 与 `parse(t)` 结构等价
    - **Validates: Requirements 4.1, 4.3, 4.4, 4.5**

- [x] 8. 实现公共 API 入口并集成所有模块
  - [x] 8.1 实现公共 API 函数
    - 在 `src/index.ts` 中实现并导出 `render(template, context)`, `registerPartial(name, template)`, `parse(template)`, `prettyPrint(ast)` 四个函数
    - `render` 函数内部串联 parse → render 流程，使用全局 PartialRegistry
    - 所有公共 API 使用 try/catch 包裹，将意外异常转换为 `TemplateError`
    - 导出错误类型：`TemplateError`, `ParseError`, `RenderError`
    - 导出 AST 类型供高级用户使用
    - _Requirements: 6.1, 6.2, 6.3, 5.4_

  - [x] 8.2 编写公共 API 单元测试
    - 验证 `render`, `registerPartial`, `parse`, `prettyPrint` 函数存在且签名正确
    - 测试端到端场景：变量替换 + 条件 + partial 组合
    - 测试意外异常被捕获并转换为 `TemplateError`
    - _Requirements: 6.1, 6.2, 6.3, 5.4_

- [x] 9. 构建配置与模块格式验证
  - [x] 9.1 配置 tsup 构建并验证 ESM/CJS 双格式输出
    - 配置 `tsup.config.ts`，输出 `dist/index.mjs`（ESM）和 `dist/index.cjs`（CJS）
    - 配置 `package.json` 的 `exports`, `main`, `module`, `types` 字段
    - 验证构建产物可被 ESM 和 CJS 方式正确导入
    - 确认零运行时依赖（`dependencies` 为空）
    - _Requirements: 6.4, 6.5_

- [x] 10. Final Checkpoint - 全部测试通过，构建验证完成
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- 标记 `*` 的子任务为可选测试任务，可跳过以加速 MVP 开发
- 每个任务引用了对应的需求编号，确保需求可追溯
- 属性测试使用 fast-check 库，单元测试使用 Vitest
- Checkpoint 任务用于阶段性验证，确保增量开发的正确性
- 所有代码示例使用 TypeScript
