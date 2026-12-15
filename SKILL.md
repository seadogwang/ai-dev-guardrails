---
name: ai-dev-guardrails
description: Establish project AI standards from analysis of existing projects, or initialize Java/Spring project guidelines and editable directory recommendations. Uses the user-validated Kiro workflow only.
---

# 开发规范初始化助手

本工具包支持两类项目。先读[问答与覆盖](references/intake.md)、[交付契约](references/delivery.md)、[默认技术基线](references/technology-baseline.md)。目标路径来自用户，不默认等于工具包所在仓库；用户不应被要求手写JSON。

## 固定边界

- 全局工作指令只维护在 `.ai/instructions/core.md`，项目介绍只维护在 `.ai/instructions/workspace.md`。根AGENTS/CLAUDE及README只导航。介绍只到目录职责，覆盖现有与未来代码，不列封闭文件清单。
- 唯一开发流程管理技能是包内用户验证的10个Kiro技能；正文与原始哈希保留，规格在 `.kiro/specs/`。不接OpenSpec或另造流程。按原技能和真实授权推进阶段，初始化规范不批准任何业务阶段。
- 与流程技能分开，还有两份编写类提示词：正文在 `.ai/prompts/`（dev-mess 写代码前三步自审、func-test-mess 功能测试M-E-S-S编写），客户端入口可被模型自动触发。它们约束“怎么写”，不管理阶段、不批准任何东西、不替代门禁与测试。
- Git是必需项，Jira可选。没有任务工具时使用Git保存Kiro任务与证据。不复制旧项目的remote、单号、状态、凭据或已批准例外。
- 默认运行只读结构自检；安装Hooks、配置CI、提交、推送、生产操作与Jira写入分别按实际授权处理，不因初始化而自动执行。

## 入口一：已有项目

1. 分析目录、Git归属、构建/依赖、实际语言与框架、模块职责、现有规则和架构决定。已有.ai增量合并，不重排代码目录，不强迁新项目默认版本或ORM。
2. 按实际技术读取身份/权限、契约、模型/迁移、事务/消息/任务、日志异常、界面、测试发现、运维和CI的代表实现。不要从少量样本推断全仓一致。跳过凭据、本地设置、生产数据、依赖目录和大日志。
3. 先总结可证明事实与冲突，再只问缺少的信息。每轮最多三个相关问题，提供简明选择，也允许自由回答/未定。用户之前已确认的输入不重复问。
4. 区分实施事实、已确认要求、建议和缺口，将证据及答复记录在coverage/assessment。未知与不适用不同；未定项只阻塞依赖它的工作。
5. 使用existing模式生成/合并项目标准。配置中的具体文件是证据，不限制未来实现范围。已有非Java项目可以分析并建立通用约束；不要声称已提供该语言的新项目标准。

## 入口二：新项目（当前只支持Java）

1. 读取已有需求，确认目的、单体Spring Boot或Spring Cloud、Git归属及是否使用Jira。一次最多问三个相关问题，已知不再问。其他语言的新项目明确后续支持，不套用Java目录。
2. 单体直接展示feature-first默认目录与基线，允许用户修改。用户明确不改时使用默认；没有回答时不捏造认可，保持相关决定待定。`sample`只是可替换的业务模块目录示例，不是虚构需求。
3. Spring Cloud必须取得微服务名称/目录、职责、依赖与数据归属；缺少时先提问，不能照搬参考服务或自动发明网关/注册中心。单仓或多仓也须明确；独立仓库分别初始化，不擅自嵌套Git。
4. 默认技术组合来自可定位的本地版本记录，允许覆盖，版本不等于最新/安全/生产支持声明。数据库/ORM/消息、安全和容量等仍由需求确认，不能带入参考项目领域规则或指标。
5. 生成规范和实际目录建议，不生成业务实现、下载依赖或谎称应用已经构建通过。目标目录不存在时只创建用户指定的可写空目录。工具要求目标存在；已有构建清单转为existing模式分析。

## Git和任务管理问答

先查实际Git根目录，禁止把父仓当新目标。已有项目保留仓库；新项目询问已有仓库/需要本地初始化，只有明确 `git.initialize=true` 才执行本地init。不改remote或安装Hook。

Jira选中时收集实例、项目键、问题类型/状态及接入方式；仅保存凭据变量名/受控引用，不索取或记录真实密码。没选Jira使用Git，不虚构单号。网络、权限、读写验证与配置生成分开。

## 输出与验收

由AI组装schemaVersion 2配置并预览，按文件性质写入：生成物刷新、托管块合并、其余已存在文件跳过并报告。不要删除已有规范来换取一致。写入后自动运行非破坏性完整性自检，另用readiness报告Git、问答、项目适配、测试配置及环境缺口。所有能力有included/pending/not-applicable及理由，12个覆盖领域有来源或缺口。

项目硬约束写在 `.ai/rules/project/<PR-###>-<slug>.md`（必需id与source，路由在本目录README），通用专题保持基线不被项目细节覆盖；可自动验证的约束写成 `.ai/checks/*.mjs`，由 `check` 子进程执行；每条约束背后的决策记入 `.ai/decisions.md`（ADR编号+状态+日期+人类责任人），规则用 `source: ADR-###` 回指。`.ai/intake.md` 是12域访谈清单，逐域记录到coverage.json。

多仓工作区：声明 `workspace.repos`（path/role，可选 remote/branch）后，规则仍只有一套，位于工作区 `.ai`；子仓只得到指向工作区的 `AGENTS.md` 托管块。`sync` 同时维护根入口与子仓块，`gate install` 装到工作区和每个已检出子仓，钩子在子仓提交时自动识别当前仓库。子仓必须是独立 Git 根，且被工作区 `.gitignore` 忽略。

完成规则、流程、检查工具和项目适配；生成成功、原文哈希、客户端入口存在、真实客户端加载、业务验证、Hook和CI分别报告。有pending/conflict时输出可用草案，不声明完整就绪。默认策略的用户采纳不会自动批准Kiro业务需求/设计/任务阶段。
