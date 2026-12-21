# AI Dev Guardrails — 1.0.0

[English](README.en.md) | 简体中文

> 团队级 AI 开发规范、Kiro 流程与检查工具。
>
> 首个公开版本 v1.0.0 的范围、支持边界与后续路线见 [ROADMAP.md](ROADMAP.md)。

面向两类项目建立**规范＋Kiro流程＋检查工具**。已有项目先分析再询问缺口；新项目目前只支持Java/Spring，直接提供可修改的目录建议。全局指令统一在instructions/core，介绍统一在instructions/workspace，介绍只到目录职责，不形成现有文件白名单。

项目硬约束有唯一落点：`.ai/rules/project/`（带frontmatter来源要求与路由校验）；通用专题是随模板升级的基线，不应用项目细节改写。项目自定义的自动检查放 `.ai/checks/`，由check子进程执行，无需改动模板自带工具。决策记录在 `.ai/decisions.md`，规则用 `source: ADR-###` 回指，check会交叉校验。

多仓工作区（umbrella＋若干独立仓）是一等公民：声明 `workspace.repos` 后，规则仍只有一套，位于工作区 `.ai`；每个子仓得到指向工作区的 `AGENTS.md` 托管块，`check`/`sync`/`gate`/`scan` 都按仓库分别处理。

默认策略已由用户采纳：feature-first单体目录；可覆盖的本地版本基线；写入后非破坏性自检。安装Hooks、配置CI、提交、推送、Jira写入分别处理。

## AI使用入口

读取[SKILL.md](SKILL.md)，告诉AI目标目录及已有/新项目。无需用户手写JSON。已有项目分析真实语言、模块、Git、接口、持久化、安全、测试和运维，优先利用已知信息；每轮最多三个缺口问题，给选择或允许自由回答，不重复询问已确认决定。

新项目仅Java：单体展示默认后可修改；用户明确不修改时使用默认，不把沉默视为批准。Spring Cloud必须先取得服务职责、依赖、数据归属和仓库设计，不能复制参考服务或自动猜测服务清单。

## 获取与一键初始化

仓库直接在 GitHub 下载即可：使用 `Code → Download ZIP`，或：

```powershell
git clone https://github.com/seadogwang/ai-dev-guardrails.git
cd ai-dev-guardrails
```

需要 Node.js 22 和 Git。下载后可以在仓库目录运行本地初始化入口：

```powershell
node bin/ai-dev-guardrails.mjs --help

# 预览：目标目录需要已存在，不写文件
node bin/ai-dev-guardrails.mjs init --config project.example.json --target D:/work/example

# 写入规范/目录并运行只读自检
node bin/ai-dev-guardrails.mjs init --config project.example.json --target D:/work/example --write
```

`--config` 可以是本地路径，也可以使用仓库内的示例名：`project.example.json`、`existing.example.json`、`cloud.example.json`、`workspace.example.json`。`--write` 前先查看预览。本项目以 GitHub 源码和 Release 分发，不发布到 npm。

完整的首次使用流程、生成物说明和检查边界见 [快速开始文档](docs/getting-started.zh-CN.md)。也可以直接查看 [示例项目](samples/java-spring/README.md)、[这个工具防止什么](docs/what-this-prevents.zh-CN.md)、[Cursor/Copilot 接入 recipe](clients/README.zh-CN.md)、[脚本与 CI](docs/automation.zh-CN.md)、[安装与排障](docs/installation.zh-CN.md) 和 [第三方验证 recipe](recipes/verification/README.zh-CN.md)。

## 两类配置

| 入口 | 示例 | 行为 |
|---|---|---|
| 已有项目 | [existing.example.json](existing.example.json) | 现有目录必须存在；保留结构/版本/ORM，不创建源码目录 |
| 新单体 | [project.example.json](project.example.json) | 默认Spring Boot、按业务模块的实际目录建议 |
| 新微服务 | [cloud.example.json](cloud.example.json) | services为空时拒绝生成并提示补充设计；只创建明确声明的服务 |
| 多仓工作区 | [workspace.example.json](workspace.example.json) | 声明 `workspace.repos`；规则仍只有一套，子仓得到指向工作区的入口块 |

`schemaVersion:2`要求`mode:existing/new`。旧schemaVersion 1配置可读，原basic/spec选择迁移为Kiro；不是继续支持其他流程。写入按文件性质分流：**生成物**（客户端薄壳、Kiro说明、provenance）直接刷新；**托管块入口**就地合并，保留块外内容；**其余已存在且不同的文件**（指令、规则、注册表、工具、hooks）跳过并列入清单，绝不覆盖。因此初始化可以在已有内容的项目上安全重跑。`--check`仍按模板基线逐文件比对，只用于确认"未定制"状态。

已生成过的旧版本项目用 `--upgrade` 升级，不要用 `--write` 重跑：前者以 `.ai/provenance.json` 为共同祖先逐文件判断——未改动过的升级、项目改过的原样保留并列出、手改过的工具与过期索引先备份到 `.ai/upgrade/conflicts/` 再替换、`project.json` 只做向前迁移；provenance 对写入的文件记新哈希、对保留的文件留旧哈希，漂移仍可见。`--write` 会写新文件、跳过旧文件，得到一个 3.0.0/4.x 混装的工具链。

```powershell
# 目标空目录应由用户指定并已存在；预览不写文件或初始化Git。路径相对于模板自身所在目录。
node init.mjs --config project.json --target D:/work/example
# 按已确定选择写入规范/目录，然后自动进行只读结构自检
node init.mjs --config project.json --target D:/work/example --write
# 仅比较生成基线，不等于业务合规或readiness
node init.mjs --config project.json --target D:/work/example --check
```

## 单体默认目录

```text
src/main/java/<base-package>/
  shared/{config,error,security}/
  modules/<feature>/{api,application,domain,infrastructure}/
src/main/resources/db/migration/
src/test/java/<base-package>/
src/test/resources/
docs/{requirements,design,testing,operations}/
.ai/
.kiro/specs/
```

默认包名com.example.application，默认feature为sample，可通过basePackage/features修改。sample只是可替换目录示例，不是虚构业务。模板创建实际目录与.gitkeep，不生成业务类、POM、连接信息或可运行应用，不下载依赖。不能把规范/目录初始化说成应用已构建通过。

微服务目录位于各自声明的服务根下；每项需要name、role、dependencies和dataOwnership，可指定path。依赖只指向另一个声明服务。新多独立仓库需要设计所有权并逐个Git根初始化，本工具不会偷偷初始化嵌套仓库或跨仓安装钩子。

## 技术基线与通用性

[默认版本及来源](references/technology-baseline.md)：Java21、Boot3.4.1、Cloud2024.0.0（微服务）、Maven3.9.6、PG16和MyBatis建议，全部允许覆盖。它们来自当前可核对的本地声明，不冒充最新版、安全支持或所有组合都已生产验证。已有项目不注入这些默认值。

通用Java标准抽取分层、DTO/Schema、参数化、审计分类、事务并发、防重、注解有效性、日志异常和测试真实性；原项目的业务对象、身份维度、服务名、容量数字、ORM强迁及旧审批/环境例外不复制。已有非Java项目可分析通用规则，但不宣称已实现该语言的新项目标准。

## Kiro、Git与Jira

只采用用户验证的10个Kiro技能，正文存于assets/kiro，生成时与源哈希核对后复制到.ai/skills，提供Codex/Claude技能和Claude命令薄入口。来源保留，绝不标为AI原创。规格在.kiro/specs按实际需求创建；初始化不生成业务规格、不批准阶段、不接入OpenSpec或自定义平行流程。客户端入口存在与实际加载分别报告。

另有两份**编写类提示词**，与流程技能分开存放：`dev-mess`（写代码前的Draft→挑刺→修正三步自审）和`func-test-mess`（功能测试用例的M-E-S-S四维盘点与存量零冲突规则）。两份都带同一条输出规则：草稿与挑刺过程放思考阶段（或简短列出3条自检发现），直接输出最终修正后的完整代码。正文以用户提供的原文为基础，存于assets/prompts，带哈希清单，生成到`.ai/prompts`；客户端入口**允许模型自动触发**（Kiro入口是仅显式调用，两者相反，这是有意的）。它们约束“怎么写”，不管理任何阶段，也不替代门禁和测试。`check`会核对正文哈希、入口指向和未登记的提示词目录。

Git始终必需。默认不改仓库；新项目只有明确`git.initialize:true`才本地init，不修改remote、提交、推送或安装Hooks。缺少实际Git根时结构检查仍可交付草案，readiness保持失败。已有项目和父仓不会被重建。

默认taskManagement.provider为git，任务/证据与Kiro目录纳入Git。选jira时需baseUrl、projectKey；authEnv只保存环境变量名，不能存密码/令牌。状态/接入方式由问答确认，连接和操作未验证保持pending；初始化不访问Jira或发送任何消息。

## 生成能力

- [Java/Spring 工程命名](templates/topics/naming.md)统一 Java 标识符、包、数据库表列与索引、API 路径和 Spring Boot 配置键，并标注参考来源及存量兼容规则。

- 跨服务改动从[Kiro 规格入口](templates/spec.md)填写契约影响表，确认公共定义、生产者和消费者、MQ 路由、Redis 键及数据库编码映射，再按[测试设计流程](templates/workflows/test-design.md)安排单元、契约和集成验证。

- 统一指令、目录介绍、来源与决策记录、12领域覆盖及缺口记录。
- 项目专属规则槽位与路由校验、项目检查器挂载点、12域接入清单、ADR决策记录、多仓工作区；这些都有生成物与可执行校验，不靠口头约定。
- 19个通用专题（含编码归一、跨服务契约、SQL函数与触发器：编码值唯一归一点、SQL不做隐藏转换、按编码类别治理存量）、Java/Spring详细标准、按需前端标准、模块适配和报告模板。
- 唯一Kiro技能集、配套审查/发布/维护文档、字段级全链路追踪流程及空规格工作区。
- 两份编写类提示词（dev-mess、func-test-mess）：哈希清单、模型可触发的客户端入口、独立的完整性与未登记目录检查。
- 能力注册与排除理由、阶段metadata/原文哈希/Git检查、风险候选扫描、JUnit验证、入口同步、可选本地Hooks。
- 已有项目结构不改；新项目目录建议、用户微服务设计与实际目录输出。

## 检查入口

`node .ai/tools/ai.mjs review` 用于每天的全仓巡检。采纳 CI 模板后，GitHub 支持每日和手动执行，GitLab 需在项目中设置每日 Pipeline Schedule。报告会保留 14 天。跨仓项目要先让任务检出配置中声明的子仓。

```powershell
node .ai/tools/ai.mjs check
node .ai/tools/ai.mjs check --ready
node .ai/tools/ai.mjs scan --staged --strict
node .ai/tools/ai.mjs verify
node .ai/tools/ai.mjs verify --run --suite unit
node .ai/tools/ai.mjs sync
node .ai/tools/ai.mjs doctor
node .ai/tools/ai.mjs gate install
node .ai/tools/ai.mjs gate install --write
node .ai/tools/ai.mjs gate ci --base <目标版本> --head <待合并版本>
node .ai/tools/ai.mjs ship
node .ai/tools/ai.mjs ship --verify .ai/reports/ship-<head12>.json
node .ai/tools/ai.mjs ci --platform gitlab --write
```

check为只读结构自检，--ready再检查未决覆盖/适配、Git/Jira与测试套件。check同时校验 `.ai/rules/project/` 的id唯一性、来源字段与路由链接，执行 `.ai/checks/*.mjs`（子进程隔离、默认error、warn仅阻塞--ready、可按规则+路径+指纹登记精确豁免），校验 `.ai/decisions.md` 每条ADR的状态/日期/责任人和门禁配置，并校验每个声明子仓的入口块、独立Git根与忽略规则。所有JSON读取容忍UTF-8 BOM；文档链接允许指向目录。原文哈希和批准布尔值不能认证人工批准。scan只是有限文本候选，不证明业务合规。verify默认计划模式，--run才运行明确配置的argv；JUnit必须新鲜、有实际执行、无失败/未批准跳过/预期缺失。项目套件需真实发现证据，不把文档命令直接拼成Shell。详见生成的工具说明。

门禁有三个hook：pre-commit（暂存区候选、迁移索引、项目检查，以及拒绝把门禁改动混进业务提交）、commit-msg（团队确认后的提交约定，默认pending不强制）、pre-push（每个待推送提交、本次新增的例外，然后在待推送提交的干净检出里运行已配置的编译/测试套件，总时长受push.budgetMs约束，默认5分钟）。未配置套件时报告会明说；新项目默认拦截推送（push.requireSuites=true），已有项目只提示。候选按形状命名：凭据类（私钥、云AccessKey、各类token格式、JDBC/URL内嵌密码、配置里的明文赋值，blocking，测试目录下声明synthetic的合成材料除外不可豁免）、文件类（禁入文件、源码BOM，blocking；产物文件、强制加入的忽略文件、超限文件，review）、测试完整性（跳过/禁用、聚焦、恒真断言，review）、迁移（已发布不可改、版本唯一且递增）。对门禁本身的改动必须单独成一次提交（GATE-CHANGE，不可豁免）。被拦截时输出文件、行、规则、指纹和建议，不输出原文和凭据值。check还会把.ai/tools、.ai/hooks、.ai/ci与生成时记录的哈希比对，列出被改过的门禁代码。

不自动安装Hook或启用CI/分支保护；本地Hook可绕过，不构成合并门禁。服务端同一套门禁以未启用模板形式生成在 `.ai/ci/`，采用后在宿主上设为必需检查才是合并的硬约束。ship产出的凭证绑定提交，是本机证据而非信任边界。sync只维护受管理入口区块，保留区块外内容。升级旧版本要合并用户修改、归档旧证据；被跳过的文件必须人工核对，不能靠删除文件消除差异。结构检查成功与业务/浏览器/生产验收分开。

## 测试

随附的 `ai-gate` CI 作业执行静态检查。在合并策略中另设项目构建和业务测试作业，并将这些作业设为必需检查。文档、格式等改动可以附适用的静态验证发起评审。

```powershell
npm test
```

临时项目覆盖已有/新单体/用户设计微服务、版本/目录修改、语言限制、Git与Jira决策、Kiro来源/独占流程、默认只读自检、路径/冲突/暂存及提交历史/测试报告真实性。Git测试只改隔离临时仓库，不改当前目标仓库设置。外部分发的权利范围需依据原资料授权，不自行发明许可证。

## 未实现（后续）

本次补充：变更按行为风险路由，实施前核对 Kiro 阶段批准及授权来源，交付前逐条核对验收证据。每次变更独立保存测试设计与验收记录，项目级测试设计保留为基线；当前自动检查不认证逐次变更的语义覆盖或人工授权。经验按问题→项目规则/ADR→回归测试或检查器沉淀。pre-push 在存在待推送提交时执行当前工作区项目检查；仅删除分支时跳过。已有生成项目需手动合并模板和工具更新。

- **增量升级机制**：已生成的项目自带一份 `.ai/tools` 副本，模板修复不会自动到达；当前通过 `--upgrade` 基于 `.ai/provenance.json` 三路比对合并。
- **多仓检查**：`sync --write --bundle`（或 `workspace.distribute: "snapshot"`）分发 `.ai/shared/` 快照。独立子仓可运行 `node .ai/shared/tools/ai.mjs check` 和 `node .ai/shared/tools/ai.mjs gate ci --base <sha>`。工作区支持 `fields`、`contracts`、`verify --repo` 和子仓 `pre-push` 套件映射。跨仓联调仍由集成测试与 CI 编排提供。本地 Hook 和远端必需检查需在项目启用。 [多仓接入说明](templates/multi-repo.md)
## 夜间巡检升级

已接入项目更新运行时后，请按[巡检说明](templates/workflows/audit.md)补齐 HTTP、MQ 载荷和测试登记。可先执行 `node .ai/tools/ai.mjs contracts --run` 和 `node .ai/tools/ai.mjs fields --run`，再执行 `node .ai/tools/ai.mjs review --nightly`。

初始化配置可用 `"git":{"commitMessage":"confirmed"}` 启用默认提交格式校验。未作选择时仍为 pending。已有 Maven 插件和 ArchUnit 测试的 Java 模块，可在项目配置根增加 `"javaQuality":[{"cwd":".","expectedCases":["demo.ArchitectureRulesTest#layers"]}]`。按实际 JUnit 报告填写用例编号。初始化会登记 Spotless、Checkstyle 和 ArchitectureRulesTest 的执行命令，不改业务 POM。参考[工程接入模板](templates/java/archunit-checkstyle.md)。已有 verification.json 需合并原业务套件，保留其证据。

## 许可证

本项目代码与文档采用 [MIT License](LICENSE)。`assets/kiro` 与 `assets/prompts` 下的素材保留各自来源声明，见对应的 `NOTICE.md`。
