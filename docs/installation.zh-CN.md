# 安装与排障

AI Dev Guardrails 通过 GitHub 分发，不需要用 npm 安装，也不需要 npm 账号。

## 开始之前

- Node.js 22 或更新版本；Node 22 是已验证的运行时，`package.json` 要求 `>=22`。
- Git；生成项目的就绪检查、hooks 和 CI 采用会用到它。
- GitHub 仓库 clone 或 ZIP 下载。
- 只初始化 guardrails 不需要 Java、Maven 或 Python。生成项目自己的工具与技术栈决定就绪检查需要什么。例如[示例应用](../samples/java-spring/README.md)需要 Java 21 和 Maven 3.9 才能构建。
- Python、Playwright、Pandoc 等可选工具由生成项目的 tooling 层报告。缺少可选工具会让依赖它的层保持未决，不会被当成通过。

## 获取仓库并检查环境

用 **Code → Download ZIP** 下载并解压，或 clone：

```sh
git clone https://github.com/seadogwang/ai-dev-guardrails.git
cd ai-dev-guardrails
```

运行预检：

```sh
node bin/ai-dev-guardrails.mjs doctor
```

`doctor` 检查 Node.js 版本、执行 `git --version`，并确认随包生成器资产存在。它不写文件。脚本需要结构化结果时使用 `doctor --json`；字段与退出码见[脚本与 CI 指南](automation.zh-CN.md)。

如果 `doctor` 失败，先修复失败项再继续：

- **Node.js**：从 Node.js 官网或版本管理器安装 Node 22，重新打开终端并运行 `node --version`。确认 shell 实际执行的是你安装的版本。
- **Git**：Windows 安装 Git for Windows；macOS 安装 Xcode Command Line Tools 或使用 Homebrew；Linux 使用发行版包管理器安装 Git。重新打开终端后运行 `git --version`。

## 首次初始化

先创建目标目录；初始化器不会替你创建它：

```sh
mkdir example
node bin/ai-dev-guardrails.mjs init --config project.example.json --target ./example
node bin/ai-dev-guardrails.mjs init --config project.example.json --target ./example --write
```

第一条是预览，第二条写入生成规范并运行只读结构自检。已有仓库使用 `existing.example.json`，把 `--target` 指向该仓库；写入前先看预览。路径包含空格时请加引号。

初始化不会构建应用、安装 hooks 或 CI、提交、推送或调用外部服务。hooks 与 CI 在你明确采用之前保持休眠。

## 平台说明

### Windows

在 PowerShell 或 Git Bash 中运行。示例使用跨平台的 `node` 命令：

```powershell
node bin/ai-dev-guardrails.mjs doctor --json
node bin/ai-dev-guardrails.mjs init --config project.example.json --target "D:\work\example" --write
```

- 如果提示无法识别 `node`，安装后重新打开终端，并检查 `Get-Command node` 与 `node --version`。
- 如果无法识别 `git`，安装 Git for Windows 后重启终端。
- Windows PowerShell 中 `curl` 可能是行为不同的别名。测试示例端点时使用 `curl.exe` 或 `Invoke-RestMethod`，示例见[示例应用 README](../samples/java-spring/README.md)。
- 路径包含空格时必须加引号。如果生成器报告权限错误，把工作目录放在可写的本地磁盘上，不要放在受限的同步目录。

### Linux

用你偏好的版本管理器选择 Node 22，然后在同一个 shell 中验证：

```sh
node --version
git --version
node bin/ai-dev-guardrails.mjs doctor
```

- 如果 `node --version` 显示旧版本，可能是 `PATH` 中更靠前的另一个 Node 安装，或 shell 初始化覆盖了版本。检查 `command -v node` 与版本管理器配置。
- 发行版没有 Git 时，用包管理器安装。
- 用 `node` 调用初始化器不需要 `chmod` 或 npm install；但生成项目的就绪检查与采用流程仍然需要 Git。

### macOS

用官方安装器或 Homebrew 安装 Node 22（`brew install node@22`），然后确认当前生效的版本：

```sh
node --version
git --version
node bin/ai-dev-guardrails.mjs doctor
```

- 如果缺少 Git，安装 Xcode Command Line Tools 或通过 Homebrew 安装 Git。
- 如果通过 Homebrew 安装 `node@22` 后 `node` 仍指向其他版本，按 Homebrew 提示把该包的 `bin` 目录加入 `PATH`，然后打开新 shell。
- Apple Silicon 与 Intel Mac 的 Node.js 和 Git 要求相同；安装对应架构的安装器或软件包。

## 排障

| 现象 | 检查与处理 |
| --- | --- |
| 找不到 `node` 或版本低于 22 | 安装/选择 Node 22，打开新终端并确认 `node --version`。`doctor` 会报告版本与要求。 |
| 找不到 `git` | 安装 Git，重新打开终端，运行 `git --version`，再运行 `doctor`。Git 就绪检查与 hooks 依赖它。 |
| `target directory does not exist` | 先创建目标目录（`mkdir example`），再重新运行预览和 `--write`。 |
| `Unknown argument` 或配置错误 | 运行 `--help` 并对照 `--config`/`--target` 用法。使用 `--json` 时，错误是一个包含 `ok: false` 与 `errors` 的 JSON 对象。 |
| 已有文件没有被触碰 | 这是有意行为。初始化器保留未托管文件并报告跳过的文件；查看清单。带 provenance 且存在本地修改的生成项目使用 `--upgrade`。 |
| `check --ready` 报告未决项 | 阅读清单：覆盖、模块适配、Git、Jira 或测试套件都是需要明确决定的项。生成文件不会自动制造 readiness。 |
| 生成的测试或检查需要未安装的工具 | 查看生成项目的 tooling 报告或 `node .ai/tools/ai.mjs doctor`。安装该工具，或让依赖它的层保持未决；不要当成通过。 |
| hooks 或 CI 没有运行 | 它们不会自动安装。阅读 `.ai/gates/README.md` 和 `.ai/ci/` 后明确采用。本地 hooks 可以绕过；服务端必需检查是另一个决定。 |
| JSON 消费者看到空输出 | 检查退出码。顶层 `init --json` 与 `doctor --json` 在成功或已处理错误时输出 JSON；生成的 `.ai/tools/ai.mjs` 命令默认输出 JSON。需要解析成功输出时不要加 `--quiet`。 |
| 新机器上示例的 `mvn test` 失败 | 安装 Java 21 与 Maven 3.9，确认 `mvn -v`，并允许 Maven 解析依赖。工具包本身初始化不需要 Java 或 Maven。 |
| Permission denied 或杀毒软件干扰 | 在可写的本地目录运行，检查目录权限，并确认安全软件没有阻止写入。处理完后先重新预览再写入。 |

## 后续阅读

- [快速开始](getting-started.zh-CN.md) — 初始化并检查生成项目；
- [脚本与 CI](automation.zh-CN.md) — JSON 输出、退出码和 CI 用法；
- [示例项目](../samples/java-spring/README.md) — 可运行的 Spring Boot 示例；
- [这个工具防止什么](what-this-prevents.zh-CN.md) — 检查针对的失败模式；
- 生成项目的 `.ai/tools/README.md` — 命令级检查与限制。
