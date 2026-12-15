# NAME — Naming and vocabulary

Trigger: adding or changing identifiers, persisted values, URLs, messages, cache keys, or public fields.

Requirements: establish a project glossary and distinguish internal IDs, external IDs, scope keys, business numbers, event IDs, and idempotency keys. Preserve existing approved language conventions. Internal language naming, SQL names, and public contract casing are separate decisions. Enumerations and lifecycle states require explicit meaning, allowed transitions, and unknown-value behavior. Cache and deduplication keys include the actual authorization and business scope.

Evidence: update the project glossary/contracts and consumer mappings; test serialization, unknown values, and backward compatibility. Record formatter/linter source and version in project facts; a language handbook is not automatically an adopted project standard.

Exceptions: retain legacy names at a documented adapter boundary. Do not rename published fields solely to match a coding style.

Declare one key builder per cache or lock namespace. Use it for Redis reads, writes, invalidation and distributed locking. Call sites pass business identifiers and use the builder rather than local literals or concatenation. Design records the namespace owner, required tenant and business scope, identifier encoding, expiry or lease semantics and compatibility when a key format changes. A project may adopt lowercase colon-separated namespace segments such as `order:lock:create:10086`. Preserve identifiers according to their own contract, including case-sensitive IDs.

Set an explicit TTL for cache entries and an explicit lease duration for distributed locks. Document renewal, expiry and owner-checked release for locks. Keys that intentionally persist as authoritative data require a separately declared lifecycle.

## Java/Spring 工程命名

新项目使用下表作为默认规范。已有项目优先沿用已批准的命名规则和公开契约；同一模块没有明确规则时，新名称按下表选择。设计涉及跨服务契约、数据库对象或部署配置时，在规格中列出实际名称及兼容方案。同一业务概念使用相同英文词根，各层按自己的格式表达。

| 对象 | 格式与示例 | 来源 |
| --- | --- | --- |
| Java 类、接口、枚举类型 | `UpperCamelCase`，优先用表达职责的名词，如 `OrderService`、`PaymentStatus`。常见后缀沿用项目约定，如 `OrderDTO`、`OrderServiceTest`。 | 阿里巴巴 Java 命名规约 |
| Java 方法、参数、字段、局部变量 | `lowerCamelCase`。操作方法用动词短语，如 `findOrderById`、`cancelOrder`。布尔字段写 `active`，JavaBean getter 可用 `isActive()`。 | 阿里巴巴 Java 命名规约 |
| Java 常量、枚举成员 | `UPPER_SNAKE_CASE`，如 `MAX_RETRY_COUNT`、`PAYMENT_PENDING`。公开编码以契约声明值为准。 | Java 常量命名参考阿里巴巴手册，编码按[编码归一](code-normalization.md) |
| Java 包 | 以项目已确认的反向域名为根，点分段使用小写英文单词，模块段优先用单数，如 `com.example.order.application`。避免拼音英文混拼及难懂缩写。 | 阿里巴巴 Java 命名规约，根包采用模板约定 |
| 数据库表与列 | 小写 `snake_case`，以字母开头，避开数据库保留字。表优先用单数实体或关系名，如 `order_item`，列如 `order_id`、`payment_status`。 | 参考阿里巴巴 MySQL 建表命名，按实际数据库适配 |
| 主键、唯一索引、普通索引 | 可显式命名时分别用 `pk_<table>`、`uk_<table>_<columns>`、`idx_<table>_<columns>`，复合列按索引声明顺序，如 `idx_order_item_order_id_created_at`。部分索引或表达式索引可加用途后缀，超长时按项目约定缩写并检查重名。保留数据库固定名称。 | 前缀参考阿里巴巴 MySQL 规约，表名、复合列和方言处理为模板约定 |
| HTTP API 路径 | 静态段使用小写 `kebab-case`，集合用复数资源名，例如 `GET /orders/{orderId}/order-items`。版本前缀与已发布 API 保持一致，路径参数名用 `lowerCamelCase`。 | 模板 API 约定 |
| Spring Boot 配置键 | 点分层次，每段小写 `kebab-case`，例如 `orders.payment.retry-delay`，配置类前缀可为 `orders.payment`。YAML、properties 和占位符使用同一规范名称。环境变量按 Boot 绑定规则转换，例如 `ORDERS_PAYMENT_RETRYDELAY`。 | Spring Boot 官方配置文档 |

Java 命名及 MySQL 前缀参考[阿里巴巴 Java 开发手册](https://github.com/alibaba/Alibaba-Java-Coding-Guidelines#naming-conventions)。配置键参考 [Spring Boot 外部化配置](https://docs.spring.io/spring-boot/reference/features/external-config.html#features.external-config.typesafe-configuration-properties.relaxed-binding)。

已发布的 API、配置键和数据库对象按兼容变更处理。变更时列出调用方、部署清单或数据库依赖；按需要设计别名、版本过渡或迁移并验证实际读写。代码评审检查新增命名和契约，自动检查器的覆盖范围以项目实际配置为准。
