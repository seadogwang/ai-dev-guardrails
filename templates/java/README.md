# Java / Spring标准入口

这些是从用户提供的已验证Java规则中抽取的通用要求，不包含原项目的领域对象、数据库版本、ORM强制迁移、旧审批或容量数字。编号用于本模板路由，不表示原创性或第三方认证。Kiro技能正文单独保留原文和来源哈希。

| 变更 | 规则 |
| :---- | :---- |
| Java代码、包、模块及依赖 | [JAVA01](language-structure.md) |
| Controller、DTO、校验与错误 | [JAVA02](interfaces-errors.md) |
| SQL、Mapper、实体与审计组件 | [JAVA03](persistence.md) |
| 事务、并发、防重与异步 | [JAVA04](transactions.md) |
| 日志、异常、追踪与中断 | [JAVA05](logging.md) |
| 测试、数据库、迁移和依赖验证 | [JAVA06](verification.md) |
| Spring Cloud 微服务与分布式治理 | [JAVA07](spring-cloud.md) |
| ArchUnit 与格式化/静态检查模板 | [JAVA08](archunit-checkstyle.md) |

已有项目采用实际发现的结构、版本和持久化栈；新项目采用可修改的默认目录与技术建议。数据和身份范围必须通过项目分析/问答确认，不默认为任何具体会员、账户或多租户模型。
