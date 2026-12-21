# Cursor 与 Copilot 客户端 recipe

这些 recipe 为 Cursor 或 GitHub Copilot 增加一个薄入口，指向 `.ai/` 内的权威规则，不复制也不修改这些规则。初始化器的 `clients` 仍只支持 `agents` 与/或 `claude`；这是一组复制使用的 recipe，不是新增的初始化器取值。

编写时核对过的厂商文档（请以自己的客户端版本为准）：

- [Cursor rules](https://cursor.com/docs/context/rules)
- [GitHub Copilot 仓库自定义指令](https://docs.github.com/en/copilot/how-tos/copilot-on-github/customize-copilot/add-custom-instructions/add-repository-instructions)

目标项目必须已经包含生成的 `.ai/` 目录树；如果还没有，先用初始化器生成。

## Cursor

现成文件：`clients/cursor/.cursor/rules/ai-dev-guardrails.mdc`。

PowerShell：

```powershell
New-Item -ItemType Directory -Force "<project>\.cursor\rules" | Out-Null
Copy-Item -Force "clients\cursor\.cursor\rules\ai-dev-guardrails.mdc" "<project>\.cursor\rules\"
```

sh：

```sh
mkdir -p "<project>/.cursor/rules"
cp "clients/cursor/.cursor/rules/ai-dev-guardrails.mdc" "<project>/.cursor/rules/"
```

该文件是始终应用的 project rule，路径遵循 `.cursor/rules/*.mdc` 布局。已有 `<project>/.cursor/rules` 时请合并，不要替换整个目录。Cursor 运行时是否加载该规则不在本仓库的验证范围内，请在自己的 Cursor 版本中确认；生成的 `ai.mjs doctor` 同样把客户端加载标记为未验证。

## Copilot

现成文件：`clients/copilot/.github/copilot-instructions.md`。

PowerShell：

```powershell
New-Item -ItemType Directory -Force "<project>\.github" | Out-Null
Copy-Item -Force "clients\copilot\.github\copilot-instructions.md" "<project>\.github\"
```

sh：

```sh
mkdir -p "<project>/.github"
cp "clients/copilot/.github/copilot-instructions.md" "<project>/.github/"
```

这是 GitHub Copilot 文档中的仓库级自定义指令文件。已有同名文件时请合并，不要覆盖已有指令。GitHub 上的 Copilot 功能从默认分支读取仓库指令，请确认自己的客户端界面和分支。若你使用的 Copilot 界面读取 `AGENTS.md`，则用 `clients: ["agents"]` 生成的项目已经具备该入口。

## 验证范围

`clients.test.mjs` 校验两个现成文件位于文档路径、Cursor 规则为始终应用，以及两份 recipe 引用的权威 `.ai` 文件确实存在于示例项目中。它不能证明某个客户端加载了文件，也不能认证人工审批。
