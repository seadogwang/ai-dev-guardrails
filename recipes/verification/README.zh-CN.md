# 第三方验证 recipe

这些是给 AI Dev Guardrails 所治理的 Java/Spring 仓库使用的可选项目级 recipe。它们不属于 Node-only 核心，不会由生成器自动安装，也不由本仓库的 CI 运行。每个目标项目自行决定是否值得承担工具的运行、基础设施和评审成本。

外部工具可以补充证据，但不会替代 guardrails 流程或人工判断。现成工具仍然需要固定版本、明确范围、隔离环境、报告适配器，以及“什么情况下阻断改动”的团队规则。

## 各工具的适用位置

| 工具 | 适合的目标 | 输出与 guardrails 接入方式 | 建议 |
| --- | --- | --- | --- |
| PMD CPD | Java 复制粘贴检测 | CPD 报告不是 JUnit；作为独立 CI 作业或产物 | 最先接入，先做提示。它找相似片段，不识别语义等价的改写。 |
| PIT | 对选定的核心模块做变异测试 | PIT XML/HTML 不是 JUnit；用定时任务或手动触发 | 之后再接，只覆盖高价值模块。运行时间和测试成本高。 |
| Pact | HTTP 与消息契约测试 | Pact JVM 测试可走 JUnit，生成 Surefire 报告 | 先挑一条最重要的消息链路。broker 投递、ack、重试与幂等仍需集成测试。 |
| Schemathesis | 基于 OpenAPI/GraphQL 的属性式 API 测试 | 需要 schema 和测试环境；JUnit 输出取决于固定版本与 CLI 支持 | 等 OpenAPI 稳定后再接。只能指向测试环境；它会发送写请求。 |
| repo-drift | 跨仓共享契约工件漂移（OpenAPI、JSON Schema 等） | 与现有跨仓契约检查部分重叠；厂商标注 Beta，且 `init`/`discover` 带 LLM 分析 | 先评估隐私、许可和重叠，不作为默认项。 |

技术栈不匹配或来源不清的工具不应为了补齐清单而接入。对 Java 质量检查，PMD CPD、PIT 和维护中的通用分析器（如 OpenGrep）更值得作为起点。

## 结果如何接入 guardrails

生成项目的 `verify` 执行已配置命令，并读取 **新鲜的 JUnit XML 报告**，以及 `.ai/verification.json` 中的预期用例 ID 和发现证据。它不是所有质量工具的通用解析器。

- 已经是 JUnit 测试并能产报告的套件，放进 `.ai/verification.json`；Pact provider 测试通常属于这一类（如果你的 Schemathesis 版本和运行器能生成 JUnit，也可如此）。
- CPD 和 PIT 的结果通常留在各自 CI 作业/产物中。若想让它们进入 `verify`，先编写并测试报告适配器；不要把 CPD/PIT 输出伪装成 JUnit。
- 项目专属的 Node 检查放在 `.ai/checks/`。Maven/Java 工具编排不应进入 Node-only 的 guardrails 核心。
- 生成的 `.ai/ci` 文件是休眠模板；是否采用由项目自行决定。

JSON、退出码和 `verify` 契约见[脚本与 CI](../../docs/automation.zh-CN.md)；具体验证 schema 见生成项目的 `.ai/tools/README.md`。

## PMD CPD

用 CPD 让复制粘贴候选可见，然后建立基线。它不能证明两种不同写法的实现彼此独立，所以它是评审辅助，不能替代语义重复判断。

在项目中固定 Maven 插件版本（下面的属性只是示例占位）：

```xml
<plugin>
  <groupId>org.apache.maven.plugins</groupId>
  <artifactId>maven-pmd-plugin</artifactId>
  <version>${pmd.plugin.version}</version>
  <configuration>
    <minimumTokens>50</minimumTokens>
    <failOnViolation>false</failOnViolation>
  </configuration>
</plugin>
```

CPD 使用项目配置的源码编码。如果项目需要显式覆盖，请通过 `-Dencoding=UTF-8` 设置插件的只读编码属性，不要在这个 configuration 中添加 encoding 元素。

然后在 CI 中运行 CPD goal。`failOnViolation` 设为 `false` 时，`cpd-check` 会报告基线而不会因仍有重复块让构建失败。等现有基线审阅并确认 token 阈值后，再改为 `true`。

```sh
mvn -B -ntp pmd:cpd-check
```

## PIT

PIT 对核心代码做变异，并针对每个变异运行测试。它最适合测试和行为都已充分理解的模块。不要在全仓库的每个拉取请求上运行。

下面的包名是占位符，改成选定核心模块及其测试：

```xml
<plugin>
  <groupId>org.pitest</groupId>
  <artifactId>pitest-maven</artifactId>
  <version>${pitest.plugin.version}</version>
  <dependencies>
    <dependency>
      <groupId>org.pitest</groupId>
      <artifactId>pitest-junit5-plugin</artifactId>
      <version>${pitest.junit5.version}</version>
    </dependency>
  </dependencies>
  <configuration>
    <targetClasses><param>com.example.core.*</param></targetClasses>
    <targetTests><param>com.example.core.*Test</param></targetTests>
    <outputFormats><value>XML</value><value>HTML</value></outputFormats>
  </configuration>
</plugin>
```

JUnit 5 项目需要上面显示的 `pitest-junit5-plugin` 依赖；JUnit 4 项目可以移除它。两个版本都要固定。

手动或定时执行前先编译测试：

```sh
mvn -B -ntp test-compile org.pitest:pitest-maven:mutationCoverage
```

在干净检出的项目上，只调用变异 goal 会因为模块尚未编译而报 `No mutations found`。要么像上面一样包含 `test-compile`，要么把 PIT 绑定到测试编译之后的生命周期阶段。

存活的变异体应当成为评审问题。工具不知道测试必须守住哪些业务行为；变异报告全绿也不能证明需求被正确理解。

## Pact

Pact 用于验证运行时消费者/提供者之间的期望。先为最关键的交互保留一条契约测试；消息契约可以描述消息结构，但 broker 的投递语义要单独验证。

最小 JUnit 5 消息契约配置使用测试依赖 `au.com.dius.pact.consumer:junit5` 和 `au.com.dius.pact.provider:junit5`（固定一个版本，例如 4.7.7）。消费者测试使用 `PactConsumerTestExt` 与 `ProviderType.ASYNCH`，把 pact 写到 `target/pacts`；随后用 `MessageTestTarget` 和 `@PactFolder("target/pacts")`（或 broker）运行提供者验证。提供者 handler 必须用真实的生产序列化器/构造器生成消息，并与生产使用相同的 ISO-8601 时间配置；手写 JSON 或不同的时间格式会让契约验证到错误的对象。

Pact JVM 测试通常由 Maven/Surefire 运行，因此会产生 JUnit 报告。测试稳定后，在 `.ai/verification.json` 登记套件：真实命令、报告目录、审阅过的 `expectedCases` 与 `discoveryEvidence`。报告必须新鲜，预期用例必须人工审阅；不要从上一次运行盲目复制用例 ID。`verify --run --inventory` 只能在真实运行之后帮助记录观测基线。

Pact Broker 或共享 pact 仓库会带来基础设施和访问控制。先只接一条消息链路，在隔离测试环境运行提供者验证，并保留重试、ack、死信和幂等等传输层集成测试。

## Schemathesis

Schemathesis 根据 schema 生成并执行 API 请求，覆盖普通示例测试可能遗漏的输入。它需要真实的 OpenAPI 或 GraphQL schema，以及可运行的测试环境。它可能创建或修改数据，因此绝不能指向生产环境，并要清理测试数据。

不同大版本的命令行参数可能不同。使用前固定版本并查阅当前文档：

```sh
schemathesis run "$OPENAPI_URL" --checks all --junit-xml reports/schemathesis.xml
```

如果生成的用例是动态的，可能无法为 `verify` 维护稳定的 `expectedCases` 列表。这种情况下将 Schemathesis 作为独立 CI 作业并评审报告；如果它输出 JUnit，也要确认所选用例足够确定、可人工审阅和登记。

## repo-drift

厂商标注为 Beta。`check` 被描述为不使用 AI，而 `init` 和 `discover` 可能把分析内容发送给大语言模型。先按数据治理问题处理：确认公司政策、许可证、获批端点和仓库范围，再考虑分析私有源码。

它检查共享契约工件漂移，与 AI Contract Kit 以及 guardrails 契约流程已有的跨仓检查部分重叠。先评估它是否覆盖现有检查未覆盖的工件格式，不要把它作为第二个不受审阅的事实来源。

## 渐进接入

1. 用 PMD CPD 作为提示报告，建立基线，再决定发现是否阻断。
2. 只为选定核心模块增加 PIT，并放在定时或手动任务中。
3. 先为一条重要消息链路接入 Pact，再通过 `verify` 读取 JUnit 证据。
4. 等 OpenAPI 契约稳定并有一次性测试环境后，再接入 Schemathesis。
5. 隐私、许可证和重叠评估完成后再考虑 repo-drift。

[CI 参考示例](github-actions.example.yml)展示了工作流形态。它只是起点，不是生效的工作流：复制到目标 Java 仓库，固定插件和 action 版本；等可选工具配置好后再启用对应作业。

## 与 AI Contract Kit 的关系

AI Contract Kit 是静态跨仓扫描器，用来提取契约、字段和读写血缘。PMD CPD 与 PIT 分析 Java 仓库代码和测试，Pact 与 Schemathesis 验证运行时行为，repo-drift 比较共享工件。它们补充静态图景，不能替代静态事实。特别是 Pact 消息测试描述载荷契约，而 AI Contract Kit 的 topic、消费组和路由清单描述代码层接线，两者要一起看。
