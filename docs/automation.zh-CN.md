# 脚本与 CI

AI Dev Guardrails 是本地文件生成器。初始化和 `doctor` 不调用外部服务；`verify --run` 会执行项目配置的命令，那些命令可以是任意内容。下面的 JSON 模式供脚本和 CI 使用；退出码也是接口的一部分。

## 初始化器 JSON

```sh
node bin/ai-dev-guardrails.mjs init --config project.example.json --target ./example --write --json > init.json
```

命令只向 stdout 写一个 JSON 对象。它有意不包含生成文件的正文；需要正文时读取目标目录。顶层字段：

| 字段 | 含义 |
| --- | --- |
| `schemaVersion` | JSON schema 版本，目前是 `1` |
| `tool`、`version`、`command` | `ai-dev-guardrails`、包版本和 `init` |
| `ok` | 写入自检失败或命令错误时为 `false`，否则为 `true` |
| `action` | `preview`、`write` 或 `check` |
| `upgradeRequested` | 是否请求了 `--upgrade` |
| `mode` | 配置中的 `new` 或 `existing` |
| `target` | 解析后的目标目录 |
| `files` | `{ path, state }` 列表，不含文件正文 |
| `skipped` | 未触碰的文件；始终是数组 |
| `directories` | 生成了目录计划时的条目 |
| `upgradeReport` | 可选，包含替换、保留文件与冲突记录 |
| `validation` | 写入自检报告，`--write` 时存在 |
| `tooling` | 工具前置条件报告，`--write` 时存在 |
| `errors` | 成功时为空数组 |

预览和 check 在命令完成时返回 `ok: true`；这不等于 readiness。缺少必需工具会出现在 `tooling.missingRequired`，与人类输出遵循同一原则：缺少工具的那一层不能产出证据。使用 `--json` 且出现参数或配置错误时，命令向 stdout 输出单个 JSON 错误对象，退出码为 `1`：

```json
{
  "schemaVersion": 1,
  "tool": "ai-dev-guardrails",
  "version": "1.0.0",
  "command": "init",
  "ok": false,
  "errors": ["Usage: ai-dev-guardrails init --config <path> --target <existing-directory> ..."]
}
```

初始化器预览、check、write 成功时退出码为 `0`，错误或自检失败为 `1`。如果进程在写出 JSON 前崩溃，应以非零退出码为准，不要假定 stdout 是有效 JSON。

## 环境 doctor

```sh
node bin/ai-dev-guardrails.mjs doctor --json
```

该预检按 `engines.node` 校验 Node.js 运行时、执行 `git --version`，并确认随包生成器资产存在。它不写文件。JSON 结果包含 `ok`、`node`、`git`、`bundle`、`platform` 和 `errors`；`schemaVersion` 为 `1`。Node、Git 或随包资产失败时退出码为 `1`。

生成项目后，项目自己的 `node .ai/tools/ai.mjs doctor` 还会给出仓库级诊断：hook 配置、完整性检查和工具前置条件。客户端加载、CI 与分支保护会被标记为未验证，因为本地工具无法证明这些外部状态。

## 生成项目里的命令

生成的 `.ai/tools/ai.mjs` 命令默认输出 JSON，包括 `check`、`doctor`、`scan`、`verify` 和 `gate` 报告。该 JSON 就是报告本身；这些命令没有单独的 `--json` 开关。

- `ok` 为 `false` 的报告退出码为 `1`；
- 无效调用会写到 stderr，退出码为 `2`；
- `--quiet` 用于 hook，抑制成功时的输出；不要让期待 JSON 的解析器与它一起使用；
- `verify` 未传 `--run` 时只生成计划；覆盖、适配或配置测试套件未确认时，`check --ready` 会失败。

具体命令的字段和限制见生成项目的 `.ai/tools/README.md`。

## CI 示例

下面的示例检查环境、初始化目标、解析初始化器的 `ok`，并运行生成的结构检查。它刻意保持严格；在项目确认覆盖与验证决定前，`check --ready` 应当失败。

```sh
set -e
mkdir example
node bin/ai-dev-guardrails.mjs doctor --json > doctor.json
node bin/ai-dev-guardrails.mjs init --config project.example.json --target ./example --write --json > init.json
node -e "const fs=require('node:fs'); const result=JSON.parse(fs.readFileSync('init.json','utf8')); process.exit(result.ok ? 0 : 1)"
cd example
node .ai/tools/ai.mjs check
```

提交生成文件前，仍要查看预览或 diff 以及自检/未决输出。JSON 输出不能替代对生成规则、配置和证据的评审。

输出不是 JUnit 的可选外部检查，以及 PMD CPD、PIT、Pact、Schemathesis 的建议接入顺序，见[第三方验证 recipe](../recipes/verification/README.zh-CN.md)。
