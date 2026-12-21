# 快速开始

AI Dev Guardrails 把 AI 开发中反复出现的问题沉淀为仓库级规则、Kiro 风格流程、可执行检查和可核查的证据。本文从首次初始化开始，说明生成后应先检查什么、哪些能力仍需项目自行确认。

English: [Getting started](getting-started.md)

## 环境要求

- Node.js 22（已验证的运行时）
- Git；生成项目的 readiness 与门禁检查会使用它
- 从 GitHub 下载 ZIP 或 clone 仓库；不需要 npm 安装或注册表账号
- 新项目规范覆盖 Java/Spring Boot 与 Spring Cloud；已有项目按实际技术栈分析

初始化只创建文件和目录。它不会构建应用，不会自动安装 hooks 或 CI，不会提交、推送或调用外部服务。

各平台的安装与排障见 [安装与排障](installation.zh-CN.md)。

## 1. 获取工具

直接在 GitHub 上使用 `Code → Download ZIP`，或 clone：

```sh
git clone https://github.com/seadogwang/ai-dev-guardrails.git
cd ai-dev-guardrails
```

无需安装即可使用本地入口：

```sh
node bin/ai-dev-guardrails.mjs --help
node bin/ai-dev-guardrails.mjs doctor
```

## 2. 选择示例配置

| 场景 | 配置 |
| --- | --- |
| 新 Java 单体 | `project.example.json` |
| 已有仓库 | `existing.example.json` |
| 新 Spring Cloud 工作区 | `cloud.example.json` |
| 多仓工作区 | `workspace.example.json` |

目标目录必须已经存在。新项目使用空目录；已有项目的目标就是项目本身，生成器会保留未托管文件并列出来跳过的文件。

## 3. 先预览，再写入

```sh
mkdir example

# 预览：不写文件
node bin/ai-dev-guardrails.mjs init --config project.example.json --target ./example

# 写入规范与目录计划，然后执行只读结构自检
node bin/ai-dev-guardrails.mjs init --config project.example.json --target ./example --write
```

`--check` 只比较生成基线，不等于业务合规检查。项目已经有生成 provenance 并可能存在本地修改时，应使用 `--upgrade` 升级，而不是用 `--write` 重跑。

## 4. 生成了什么

`.ai/README.md` 是路由索引。主要区域：

- `.ai/instructions/`：工作指令与工作区介绍；
- `.ai/rules/`：专题规则、Java/Spring 规范与项目规则槽位；
- `.ai/workflows/`：Kiro 风格流程与审计流程；
- `.ai/skills/` 与 `.ai/prompts/`：Kiro 技能与两个写作提示词；
- `.ai/tools/ai.mjs`：结构检查、扫描、验证与门禁命令；
- `.ai/checks/`：项目自有的检查，由 `check` 发现并执行；
- `.ai/gates/` 与 `.ai/ci/`：hooks 与 CI 模板，采用前不生效；
- `.kiro/specs/`：Kiro 规格的存放位置；
- `AGENTS.md`、`CLAUDE.md` 或两者：客户端薄入口；权威指令始终在 `.ai/` 中。

生成的规则是基线，不能替代产品决策、已评审设计或通过的测试。

## 5. 首次检查

在生成后的项目目录中运行：

```sh
node .ai/tools/ai.mjs check
node .ai/tools/ai.mjs check --ready
node .ai/tools/ai.mjs doctor
node .ai/tools/ai.mjs scan --all
```

- `check`：校验仓库结构、链接、项目规则、决策记录和项目检查；
- `check --ready`：另外在未决覆盖、能力或未配置测试套件时失败；
- `doctor`：报告仓库完整性、本地 hook 状态和工具前置条件；客户端是否加载、CI 与分支保护不会被自动认证；
- `scan --all`：输出有限范围的候选发现，不是完整的安全或业务审查；
- `verify`：默认只生成计划；`verify --run` 只执行已配置的套件，并检查是否产生新的执行证据。

Hooks 和 CI 不会自动安装。启用前先阅读 `.ai/gates/README.md` 和 `.ai/ci/`。生成规则复核后，移除未使用的占位内容，并把真实项目命令写入 `.ai/verification.json`。

## 6. 在开发中使用

先读取被选中的客户端入口（`AGENTS.md` 或 `CLAUDE.md`），它会引导到 `.ai/instructions/core.md` 与 `.ai/instructions/workspace.md`。一次变更按 Kiro 风格从需求、设计、任务走到实现；长期约束写入 `.ai/rules/project/`，决策记录写入 `.ai/decisions.md`。

项目专属检查放在 `.ai/checks/`，其 JSON finding 契约见生成的 `.ai/tools/README.md`。保留实现证据与明确的预期测试用例；检查通过不等于自动批准。

## 7. 已有项目与升级

已有仓库使用 `existing.example.json`，写入前先查看预览。生成器会识别并保留已有文件，不直接覆盖。项目已经有生成 provenance 时使用 `--upgrade`，并检查它报告的保留的本地修改和冲突。

## 8. 需要记住的边界

- 本工具不是 AI 模型、代码生成器或自动批准系统；
- 初始化不会让应用构建成功或通过业务测试；
- 结构检查让特定失败模式可见，但不认证语义、安全或生产就绪；
- 客户端加载、CI 采用与分支保护是分别确认的决策。

## 后续阅读

- [示例项目](../samples/java-spring/README.md) — 带生成 guardrails 的小型 Spring Boot 应用；
- [这个工具防止什么](what-this-prevents.zh-CN.md) — 六类失败模式和对应的检查；
- [客户端 recipe](../clients/README.zh-CN.md) — Cursor 与 Copilot 的薄入口；
- [第三方验证 recipe](../recipes/verification/README.zh-CN.md) — PMD CPD、PIT、Pact 与 Schemathesis 的可选接入建议；
- [脚本与 CI](automation.zh-CN.md) — JSON 输出、退出码和 CI 示例；
- [安装与排障](installation.zh-CN.md) — Windows、Linux、macOS 的安装与常见问题。
- [README](../README.md) — 中文工具链与生成项目说明；
- [English README](../README.en.md) — 功能概览与仓库结构；
- [路线图](../ROADMAP.md) — 发布范围与后续里程碑；
- [贡献指南](../CONTRIBUTING.md) — 测试与仓库约定。
