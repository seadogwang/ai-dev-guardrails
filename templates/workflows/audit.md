# Independent implementation audit

Default scope is read-only inspection and a report. A request to audit is not authorization to repair business code.

1. Fix the inspected revision/worktree, applicable rule IDs, modules and evidence sources.
2. Inventory all affected entrypoints/write paths, including handwritten SQL, bulk writes, jobs and framework bypasses.
3. Run `scan` to collect candidates; adjudicate each against actual control/data flow. A pattern hit is not a defect verdict.
4. Inspect identity/scope, contracts, immutable facts, transactions, trusted audit actors, errors and failure recovery as applicable.
5. Run only authorized, non-destructive behavior verification; distinguish unit/mock/live evidence and environment gaps.
6. Report rule, file:line, path/symbol, evidence, impact, recommendation, and status: confirmed issue / needs review / verified / unverified / approved exception.
7. Continue independent inspection after findings; report incomplete scope and blockers. Never approve an exception or infer global compliance from an empty scan.

Use [review report](../templates/review.md). UI audits also use the selected UI checklist; schema audits compare actual migration history and runtime write mechanisms.

For a cross-repository event, enum or routing change, use the [cross-repository review checklist](../rules/topics/cross-service-contract.md). Record each producer/subscriber pair and distinguish source agreement, target-environment routing and actual delivery evidence.

## 定期仓库巡检

每天至少运行一次 `node .ai/tools/ai.mjs review --nightly`，并保留每次 PR/MR 的增量门禁。命令检查规则配置与项目检查器，扫描根仓和已声明的子仓。报告包含扫描范围、仓库提交、工作区状态、候选问题、未验证项和时间。缺仓、扫描不完整、结构错误或待核实的阻塞及 review 候选会使任务失败。项目检查器由工作区统一配置，其报告范围由检查器决定。

建议高风险发现当天分派并跟踪修复，其他发现记录责任人和复核日期。对比相邻报告识别新增和遗留问题。巡检超过 24 小时没有结果时，检查调度及检出配置。数据库字段、逻辑引用和其他业务规则仍由适用的验证套件与人工评审验证。

### 夜间消息验收

#### 契约登记与迁移

升级后保留原有端点、行号、套件和用例编号。对已确认的 MQ 边补充 `payload`，对 HTTP 契约补充 `request`、`response`。三个对象采用同样的结构，`from` 始终是发送方，HTTP 响应从服务端发往客户端。以下是一个 MQ 边的补充字段示例。

```json
{
  "event": "order.payment.completed",
  "publisher": {"repo":"orders","file":"src/main/java/demo/Sender.java","line":34,"constants":{"repo":"shared","file":"src/main/java/demo/MqConstants.java"}},
  "subscriber": {"repo":"ledger","file":"src/main/java/demo/Listener.java","line":16,"constants":{"repo":"shared","file":"src/main/java/demo/MqConstants.java"}},
  "payload": {
    "from": {"repo":"orders","file":"src/main/java/demo/Paid.java","name":"Paid","types":{"Status":{"repo":"orders","file":"src/main/java/demo/Status.java","name":"Status"}}},
    "to": {"repo":"ledger","file":"src/main/java/demo/Paid.java","name":"Paid","types":{"Status":{"repo":"ledger","file":"src/main/java/demo/Status.java","name":"Status"}}}
  },
  "testCase":"BrokerIT#paid",
  "rollout":{"order":["ledger","orders"],"compatibilityCase":"BrokerIT#oldEvent"}
}
```

- 使用 Java 源码相对路径。支持简单 record、仅有字段的类、基本类型、List/Set、简单 JsonProperty 别名、必填标记和枚举首个字符串或数字编码。嵌套类型登记在双方的 `types` 下，独立错误码或枚举可在边上增加 `sharedTypes` 数组，每项为一组 from/to。字段集合、类型和必填标记按严格相等核对。自定义序列化、继承和复杂语法需扩展解析器并保留集成测试。
- 发送端 event 对应实际 Topic 或 RoutingKey，Rabbit 队列名不同可填 `queue`。常量来自独立文件时在对应端点填 `constants`。支持简单常量、发送调用和方法级监听。动态路由、复杂重载和自定义封装需要项目适配，先用 markers 标记自定义端点。Broker 测试要验证真实绑定、消息 Key、Tag 和消费结果。
- HTTP 确无请求体或响应体时对应项用 `{"absentReason":"仅路径参数"}`，仍核对签名。公共 Maven 依赖填 `sharedArtifact`，两端根 POM 必须能解析同一固定版本。仅父 POM、BOM、构建配置或外部属性提供的版本需补解析适配。
- 分批发布时填写可选 `rollout`，HTTP 另填 `direction` 为 request 或 response。接收仓排在发送仓之前，独立兼容测试编号列入同一套件的 expectedCases。检查只验证申报的顺序和测试结果，实际部署顺序由发布平台落实。

#### 数据库与报告

每项已确认的字段概念和 HTTP 契约均要绑定唯一 testCase，并配置真实 JUnit 套件。旧版 liveStatus 或 suiteStatus 豁免不能跳过已确认项目的夜间测试。未登记的普通 *_id 在夜间阻断，tenant_id 沿用原策略，设置 ignoreTenantId 为 false 可纳入。按租户关联应在 references 中填写 scopeColumns。

字段登记表可增加 `"live":{"dialect":"postgresql","schemas":{"orders":"app","ledger":"accounting"}}`，或使用 mysql。运行环境通过 AI_DB_PROFILE 指定 PostgreSQL service 或 MySQL login-path，预装 psql 或 mysql 客户端。限定隔离只读账号，使用已应用迁移、含代表性合成数据的库。执行 fields --run 或 review --nightly 时，逐列查询 information_schema，按 reference 和 scopeColumns 查找孤儿。每条查询超时 30 秒。仅支持同一连接可见的 schema 和小写标识符。独立实例之间的核对由项目 DB 套件承担。未配置 live 时只运行项目套件，不声称执行了客户端直查。

上次完整报告放在工作区内忽略版本控制的目录，再执行 `node .ai/tools/ai.mjs review --nightly --previous reports/previous.json`。trend 按仓库和扫描指纹列出新增、持续和本次未检出的问题。未检出可能由改行、规则变动或例外引起，复核后再关闭。契约及集成测试错误查看各专项报告。

#### Broker 测试

在 `.ai/message-review.json` 登记 `status: confirmed`、真实 Broker 测试的 `suite`，以及每条 `edges` 记录的 `event`、`publisher`、`subscriber` 和 `testCase`。发布和订阅端分别填写 `repo`（根仓用 `.`）、仓库相对 `file`、起始 `line`。同一事件的每个发布方与独立订阅方都要配对，并绑定唯一的 JUnit `Class#case`，列入 `.ai/verification.json` 所选套件的 `expectedCases`。

扫描器识别常见 Spring 消息发送调用、监听注解及容器名称。项目自定义封装、动态或配置式入口通过 `markers`（每项有 `role: publish/subscribe` 与匹配源码的 `text`）补充。接入时检查项目实际使用的消息框架，在仓库里验证所有入口都可被识别。扫描结果是行级候选，需要按实际部署链路维护登记，动态行为由真实 Broker 测试验证。没有消息的项目填 `status: not-applicable` 和理由，只有没有发现入口且清单为空时才通过。

每个配对用例必须调用真实发布序列化和消费解析，核对目标环境的 exchange/topic、binding、Key、载荷字段、枚举值与版本。消息应由对应订阅方收到并执行约定行为。路由、枚举或解析不一致时，测试必须失败。使用隔离 Broker 和测试配置，采用合成消息。夜间任务会运行所选套件，缺失、跳过、失败或陈旧的 JUnit 证据均使巡检失败。CI 要在执行前准备项目的构建工具及隔离 Broker。

GitHub Actions 模板包含每日和手动巡检。GitLab 需要在项目中创建每日 Pipeline Schedule。多仓项目需在任务中检出声明的子仓，缺失仓库会在报告中显示为未验证。参见[工具说明](../tools/README.md)。
