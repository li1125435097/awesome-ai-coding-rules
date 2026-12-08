# Awesome AI Coding Rules

给 AI 编程助手用的规则、Agent 提示词和知识库脚手架。

目标不是再写一份「如何写代码」的说明书，而是让 Agent：

1. 按现有架构实现需求，不另起一套设计。
2. 按任务只读必要文档，不通读整个仓库。
3. 业务或架构事实变了，回写知识库，而不是把事实写进提示词。

## 仓库里有什么

| 目录 | 用途 |
| --- | --- |
| [`agents/`](./agents) | 可拷贝到目标项目的 `AGENTS.md` 和初始化任务提示词 |
| [`rules/v1/`](./rules/v1) | Cursor 规则（`.mdc`），放到目标项目的 `.cursor/rules/` |
| [`scripts/`](./scripts) | 在目标仓库生成知识库骨架和精简版 `AGENTS.md` |

## 快速开始

在目标项目里跑 v2 脚本，生成待填骨架（不含该项目的业务事实）：

```bash
node /path/to/awesome-ai-coding-rules/scripts/init-knowledge-base-v2.mjs
```

常用选项：

```bash
node init-knowledge-base-v2.mjs ./other-project   # 指定目标目录
node init-knowledge-base-v2.mjs --dry-run         # 只预览，不写入
node init-knowledge-base-v2.mjs --force           # 覆盖已存在的文件
node init-knowledge-base-v2.mjs --doc kb --agents CLAUDE.md
```

默认会在目标目录写出：

- `AGENTS.md`：读取协议和回写规则，事实不写在这里
- `doc/README.md`：知识库目录
- `doc/01-project/overview.md`：项目概览
- `doc/02-business/overview.md` 和 `doc/02-business/flows/`：业务全景与流程
- `doc/03-architecture/system-overview.md`：系统架构
- `doc/10-ai/context-index.md`：按任务找文档的入口

脚本结束后会打印一段填写提示词。把它交给 AI，按当前仓库**已实现的代码、测试和 README** 填骨架。骨架里的待填项和示例句不是项目事实。

知识库默认目录是 `doc/`，不要用 `docs/`，以免写进人读文档目录。

## Agent 模板

拷贝到目标项目根目录，或按工具要求改名（例如 `CLAUDE.md`）。

### mix

面向「提示词 + 知识库」一起落地的项目。

| 路径 | 适用 |
| --- | --- |
| [`agents/mix/v1-universal/AGENTS.md`](./agents/mix/v1-universal/AGENTS.md) | 通用知识库治理：开发前读什么、改完回写什么、交付检查 |
| [`agents/mix/v1-universal/task.md`](./agents/mix/v1-universal/task.md) | 从零扫描现有代码、建立完整知识库的任务提示词 |
| [`agents/mix/v2-webchat-app/AGENTS.md`](./agents/mix/v2-webchat-app/AGENTS.md) | 针对具体 Web 聊天应用的示例：写清不能擅自打破的架构事实和调用链 |

`v1-universal` 是协议模板；`v2-webchat-app` 是「把协议落到一个真实项目」的写法参考。新项目优先用脚本生成骨架，再按 v2 示例把本仓库特有的约束写进去。

### sdk

[`agents/sdk/v1-universal/AGENTS.md`](./agents/sdk/v1-universal/AGENTS.md) 更轻：任务分类、最小改动、`dev/变动记录/` 作为长期记忆入口，架构文档放在 `docs/v2/`。适合已有架构文档、需要变更记录而不是从零建 `doc/` 知识库的项目。

## Cursor 规则

放到目标项目的 `.cursor/rules/`，或作为用户级规则使用。

| 文件 | alwaysApply | 作用 |
| --- | --- | --- |
| [`rules/v1/00-bootstrap.mdc`](./rules/v1/00-bootstrap.mdc) | 是 | 把 Agent 当成项目长期维护者：先查 `.ai/` 记忆，再读源码，任务结束后回写 |
| [`rules/v1/01-code-style.mdc`](./rules/v1/01-code-style.mdc) | 是 | 最小变动、不顺手重构、不确定的封装先确认 |

两套记忆目录不要混用：

- 脚本和 mix 模板维护的是 `doc/`（或你用 `--doc` 指定的目录）
- `00-bootstrap.mdc` 维护的是 `.ai/`

同一个项目只选一套作为长期记忆，避免两处各写一份互相漂移的事实。

## 知识库约定

事实写在知识库，不写在 `AGENTS.md`。

开发前只读 `doc/10-ai/context-index.md` 里与任务匹配的那一行，再按「再核对」列打开源码。流程只读 `doc/02-business/flows/` 里对上的那一个文件。

`04-modules` 到 `09-changelog` 不预建。某一主题已经长到 overview 放不下、并且有独立稳定事实时再拆文件，同时更新 `doc/README.md` 和 `context-index.md`。

不确定的内容标「待确认」，不推测补全。图表用 Mermaid。文档里的路径、模块名必须能在仓库里对上。

## 脚本版本

日常用 **v2**。

| | v1 | v2 |
| --- | --- | --- |
| 骨架内容 | 带有特定项目痕迹的示例句 | 待填骨架，不含某个项目的业务事实 |
| 预览 | 无 | `--dry-run` |
| 路径 | 较弱 | `--doc` / `--agents` 必须是相对路径，不能写出目标目录 |
| 生成后 | 只列写入结果 | 打印「按当前仓库填写骨架」的提示词 |

v1 仅作对照，不要在新项目里继续用。

## License

[MIT](./LICENSE) © 2026 Mount Tai
