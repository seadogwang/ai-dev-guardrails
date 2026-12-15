# DATA — Persistence, schema and auditing

Trigger: models, SQL, repositories, migrations, imports, batch writes, or audit fields.

Requirements: derive current schema from the entire migration chain, including ALTER/DROP, constraints, indexes, triggers and row policies. Use bound query parameters; dynamic identifiers require trusted allowlists. Classify immutable facts, mutable configuration, state and read projections before choosing audit fields. Trusted actors must come from verified context; never fabricate audit users. Cover ORM, handwritten SQL, bulk, upsert and job write paths. Keep migration, mapping, test schema and published contract consistent where applicable. Published/applied migrations are immutable; use additive migration and explicit cutover plans.

Evidence: schema comparison, actual migration execution on the target database family/version, scope/FK/uniqueness failures, audit actor assertions on each write mechanism, clean test outputs, and data reconciliation. A migration file is not proof that a database applied it.

Exceptions: disposable/unreleased migrations may be edited only with explicit evidence of that status and task authorization. No silent destructive migration, default actor, or relaxed constraint to make tests green.

## 共享字段与逻辑关联

设计为每个跨表复用的业务概念登记权威定义。包括字段含义、`schema.table.column`、所属服务、SQL 类型、长度或精度和小数位、字符比较或编码约定、使用方，以及每个引用的可空性。按业务含义匹配字段。同名字段可能属于不同业务概念，异名字段也可以引用同一个定义。快照或外部标识使用独立定义。

| 概念 | 权威列 | 引用列 | 类型 | 逻辑关联与验证 |
| --- | --- | --- | --- | --- |
| 会员标识（示例） | `app.member.id` | `app.orders.member_id` | `bigint` | 与 `tenant_id` 共同确定匹配范围。登记是否有物理外键、允许缺失的条件、写入校验和孤儿记录的处理方式。 |

主键、唯一键和外键以项目确认的数据库策略为准。无物理主键的业务表记录实际行标识、唯一性保障或允许重复的语义。无物理外键时仍须登记逻辑引用、租户等匹配范围、创建与删除行为、校验责任和对账方式。跨数据库或跨服务的引用由权威服务契约、应用流程或定期对账验证。

## 如何检查

1. 在迁移检查或集成测试中，对临时测试库执行项目实际迁移，然后按登记的列对读取数据库元数据。对照已批准的类型，检查长度、精度和小数位，以及适用的排序规则。列缺失或同一概念的物理定义不一致应使检查失败。可空性与默认值逐列对照其自身契约。
2. 对必须存在的引用做反连接检查，使用完整的逻辑关联键和数据范围。允许为空的引用、归档快照和异步尚未到达的数据按各自策略处理。对应的集成测试覆盖合法引用、孤儿引用、不同租户的同名标识和父记录删除。对于无物理外键的项目，验证应用拒绝、标记或对账的结果。
3. 存量项目先建立现状基线，保留异常数量和处置计划。CI 优先检查本次新增或变更的登记项。在迁移兼容性得到确认后，用新增迁移收敛类型。测试失败报告包含字段映射、预期与实际定义及异常数量。

### PostgreSQL 检查示例

先替换为项目登记的表列与预期类型，再在应用过迁移的测试库执行。此例输出缺列或定义不一致的登记项，期望零行。两个字段的定义若一起漂移，仍会与 `expected_type` 比较。类型名称按 PostgreSQL 的 `format_type` 输出填写，例如 `character varying(64)` 或 `numeric(18,2)`。

```sql
WITH field_map(source_table, source_column, ref_table, ref_column, expected_type) AS (
    VALUES ('app.member', 'id', 'app.orders', 'member_id', 'bigint')
)
SELECT m.*,
       pg_catalog.format_type(src.atttypid, src.atttypmod) AS source_type,
       pg_catalog.format_type(ref.atttypid, ref.atttypmod) AS reference_type
FROM field_map m
LEFT JOIN pg_catalog.pg_attribute src
  ON src.attrelid = pg_catalog.to_regclass(m.source_table)
 AND src.attname = m.source_column AND src.attnum > 0 AND NOT src.attisdropped
LEFT JOIN pg_catalog.pg_attribute ref
  ON ref.attrelid = pg_catalog.to_regclass(m.ref_table)
 AND ref.attname = m.ref_column AND ref.attnum > 0 AND NOT ref.attisdropped
WHERE src.attnum IS NULL OR ref.attnum IS NULL
   OR pg_catalog.format_type(src.atttypid, src.atttypmod) IS DISTINCT FROM m.expected_type
   OR (src.atttypid, src.atttypmod, src.attcollation)
      IS DISTINCT FROM (ref.atttypid, ref.atttypmod, ref.attcollation);
```

第二项检查的是数据。以下示例假定非空会员引用必须有同租户会员，结果期望为零。存量移交或阶段性对账按项目规则限定批次和数据范围。

```sql
SELECT count(*) AS orphan_count
FROM app.orders o
WHERE o.member_id IS NOT NULL
  AND NOT EXISTS (
      SELECT 1 FROM app.member m
      WHERE m.tenant_id = o.tenant_id AND m.id = o.member_id
  );
```

接入 CI 时由集成测试断言第一条查询零行、第二条计数为零，或断言项目已批准的容忍规则。仅执行 SELECT 并成功退出不会自动让 CI 因发现异常而失败。

### MySQL 检查示例

MySQL 8+ 可通过 `information_schema.COLUMNS` 比对 `COLUMN_TYPE`、`IS_NULLABLE` 和 `COLLATION_NAME`：

```sql
SELECT src.TABLE_SCHEMA, src.TABLE_NAME, src.COLUMN_NAME, src.COLUMN_TYPE AS source_type,
       ref.TABLE_NAME AS ref_table, ref.COLUMN_NAME AS ref_column, ref.COLUMN_TYPE AS ref_type
FROM information_schema.COLUMNS src
JOIN information_schema.COLUMNS ref
  ON ref.TABLE_SCHEMA = 'app' AND ref.TABLE_NAME = 'orders' AND ref.COLUMN_NAME = 'member_id'
WHERE src.TABLE_SCHEMA = 'app' AND src.TABLE_NAME = 'member' AND src.COLUMN_NAME = 'id'
  AND (src.COLUMN_TYPE <> 'bigint' OR src.COLUMN_TYPE <> ref.COLUMN_TYPE
       OR COALESCE(src.COLLATION_NAME, '') <> COALESCE(ref.COLLATION_NAME, ''));
```

### 自动化登记（`.ai/field-registry.json`）

在 `.ai/field-registry.json` 登记共享概念、权威列、引用列、SQL 类型、可空性、`enumValues`/`javaEnum` 及集成测试 `suite` / `testCase`，然后执行：

```powershell
node .ai/tools/ai.mjs fields
node .ai/tools/ai.mjs fields --run
```

静态阶段会按迁移版本重放 `CREATE TABLE`/`ALTER TABLE` 检查列类型与 `CHECK` 约束一致性并交叉核对 Java 枚举；`--run` 及 `review --nightly` 会运行配置的数据库元数据与孤儿数据集成测试套件并核验 `expectedCases`。
