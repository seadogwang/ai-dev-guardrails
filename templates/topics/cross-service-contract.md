# XSC — Cross-service and cross-module contracts

Trigger: adding or changing a name, field, code value, timestamp meaning, precision or null semantics that crosses a service, repository or frontend boundary, including Kafka messages, fields in an idempotency digest and asset operations such as credit, debit, grant or stock decrement.

Requirements: state null, default and omitted semantics, timestamp meaning and precision on both sides; neither side writes a value the other cannot represent. Every pair — producer and consumer, Java and SQL, frontend option and backend parser, compile time and runtime — has at least one paired contract test, and both values in it come from the real definition on their side; a test where both ends use their own fixtures only proves the fixtures agree. For each code class cover the standard value, its aliases, case variants, surrounding whitespace and an unknown value, and show that a value the producer emits is parsed by its consumer. Reject an unknown code at the entry point: report and record it, send the message to a dead letter and raise an alarm; never return a default or null, store `"null"` or an empty string, or skip it silently. A change to a field that participates in an idempotency digest carries a test that requests processed before the change replay as already processed. Register each cross-module name with its producer, every consumer, storage columns, standard form, normalisation, null semantics and the test that validates it. Normalisation itself is defined once by [code values](code-normalization.md).

Before changing a name, list every producer and consumer and the affected repositories. Link the changes in one rollout plan and keep each deployed step compatible. A compatible consumer update can merge and deploy before the producer. Enable the new producer values only after all required consumers support them. Remediate existing drift across the code class: observe non-standard inputs, make consumers tolerant, switch producers and writers, correct stored data including values inside JSON and recompiled rules, then add constraints and remove obsolete conversions and aliases. Record actions and owners for repositories the current team cannot edit. At completion state whether a code class was added, which producers and consumers changed, whether stored data needs correction and which tests were added.

Evidence: paired tests read the real definitions on both sides; the matrix of standard, alias, case, whitespace and unknown values; rejection and dead-letter behaviour; the pre-change replay test; a registry whose every entry names its producer and consumers; and a completion statement that matches the actual diff.

Exceptions: before the registry exists, the design document's cross-module contract impact table stands in for it. Protocol names and generated clients follow the project's compatibility policy; an external identifier or credential is never rewritten to make a test pass.

## 跨仓枚举与消息路由 Review

每个共享枚举和事件指定一个权威契约，由公共依赖、注册表或可生成的 Schema 维护。设计记录发布版本、发布方和所有独立订阅方。各仓引用或生成定义，并核对实际解析出的依赖版本。编程语言中的枚举成员名与消息线上的编码分别记录。发布方只发送契约约定的编码，订阅方按契约解析和处理未知值。

每个受影响订阅填一行。证据固定到仓库与提交，并链接发布调用、监听或绑定定义、目标环境配置和实际测试结果。配置只记录解析后的非敏感路由值及配置来源。

| 事件与版本 | 发布仓、提交、依赖 | 订阅仓、提交、依赖 | 线上的枚举编码 | 发布路由与生效来源 | 订阅绑定与生效来源 | 兼容与验证 |
| --- | --- | --- | --- | --- | --- | --- |
| 支付完成 v1（示例） | orders，发布调用与契约版本 | billing，监听入口、绑定与契约版本 | 示例 `PAID` | exchange `orders.events`，routing key `order.payment.completed` | 同一 exchange，queue `billing.payment`，binding key `order.payment.*`（topic 示例） | 发布编码可解析，目标队列收到并处理，未匹配的路由不触发 |

Review 按下列顺序核对：

1. **比契约定义**。比较发布方实际序列化的字段、编码、大小写与订阅方允许的值，核对事件版本、字段可空性和旧消息重放。枚举新增值时确认每个订阅者的解析结果和未知值处理。禁止以两端相同的手写测试字符串代替真实定义。
2. **比部署后的路由**。核对配置文件、环境覆盖和部署清单解析后的值。RabbitMQ 核对 broker/vhost、exchange、exchange 类型、queue 和 binding。direct 按 routing key 精确匹配，topic 按绑定模式匹配，fanout 核对交换机和队列绑定。Kafka 核对集群、topic、consumer group 和分区 Key 的语义。需要各自收到消息的独立订阅，应核对其队列或消费组确实独立。相同组的实例按设计分担消费。参考 [RabbitMQ Exchanges](https://www.rabbitmq.com/docs/exchanges) 和 [Apache Kafka Documentation](https://kafka.apache.org/documentation/)。 
3. **跑双端契约测试及 Broker 集成**。从待发布版本的真实生产端序列化，经目标类型 Broker 按实际交换机和绑定或 topic 发送，用真实订阅配置接收。验证每个预期独立订阅都收到且正确处理。按改动覆盖旧版消息、未知编码、未匹配路由和重投幂等。只有 Mock 或常量对比时，将实际路由标为待验证。
4. **核对发布顺序**。协调各仓 PR 和上线版本，先确认订阅方兼容旧值及新值并完成部署，再启用新发布值。改路由时先验证新旧订阅拓扑、重放和去重，再按明确条件撤掉旧路由。任何受影响的仓库、绑定或目标环境未查到时标为待验证。已确认的值或路由不兼容阻断启用对应变更。
