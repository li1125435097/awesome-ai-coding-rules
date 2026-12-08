#!/usr/bin/env node
/**
 * 在运行目录生成提示词文件与知识库骨架（含文件内容）。
 *
 * 用法:
 *   node init-knowledge-base.mjs                   # 在当前目录生成知识库骨架
 *   node init-knowledge-base.mjs ./other-project   # 在 other-project 目录生成知识库骨架
 *   node init-knowledge-base.mjs --force           # 覆盖已存在的文件
 *   node init-knowledge-base.mjs --doc docs --agents CLAUDE.md
 *
 * 选项:
 *   --doc <dir>        知识库目录，默认 doc
 *   --agents <file>    提示词文件名，默认 AGENTS.md
 *   --force            覆盖已存在的文件
 *
 * 结果（生成知识库骨架，路径随 --doc / --agents 变化）:
 *   - AGENTS.md: 项目长期记忆与知识库
 *   - doc/README.md: 知识库
 *   - doc/01-project/overview.md: 项目概览
 *   - doc/02-business/overview.md: 业务全景
 *   - doc/02-business/flows/: 业务流程（空目录）
 *   - doc/03-architecture/system-overview.md: 系统架构
 *   - doc/10-ai/context-index.md: 上下文索引
 */

import { mkdir, writeFile, access } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'

const DEFAULT_DOC_DIR = 'doc'
const DEFAULT_AGENTS_FILE = 'AGENTS.md'

/** 按现有知识库文件写成 CRLF；部分文件末尾没有换行。 */
function kbFile(text, trailingNewline = true) {
  const body = text.replace(/\r\n/g, '\n').replace(/\n$/, '').replace(/\n/g, '\r\n')
  return trailingNewline ? `${body}\r\n` : body
}

function normalizeDir(dir) {
  return String(dir).replace(/\\/g, '/').replace(/\/+$/, '') || DEFAULT_DOC_DIR
}

function parseArgs(argv) {
  const args = argv.slice(2)
  let force = false
  let docDir = DEFAULT_DOC_DIR
  let agentsFile = DEFAULT_AGENTS_FILE
  let targetArg

  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === '--force') {
      force = true
      continue
    }

    const takeValue = (flag) => {
      const eq = `${flag}=`
      if (arg === flag) {
        const value = args[++i]
        if (!value || value.startsWith('-')) {
          throw new Error(`缺少 ${flag} 参数值`)
        }
        return value
      }
      if (arg.startsWith(eq)) {
        const value = arg.slice(eq.length)
        if (!value) throw new Error(`缺少 ${flag} 参数值`)
        return value
      }
      return null
    }

    const docValue = takeValue('--doc')
    if (docValue !== null) {
      docDir = normalizeDir(docValue)
      continue
    }

    const agentsValue = takeValue('--agents')
    if (agentsValue !== null) {
      agentsFile = agentsValue.replace(/\\/g, '/')
      continue
    }

    if (arg.startsWith('-')) {
      throw new Error(`未知参数: ${arg}`)
    }
    targetArg = arg
  }

  return { force, docDir, agentsFile, targetArg }
}

function emptyDirs(docDir) {
  return [`${docDir}/02-business/flows`]
}

function buildFiles(docDir, agentsFile) {
  return {
    [agentsFile]: kbFile(`# 项目长期记忆与知识库

你按现有架构实现需求，并维护系统架构和业务流程。事实写在知识库，不写在本文件。

知识库位于 \`${docDir}/\`。文档清单和尚未单建的目录见 \`${docDir}/README.md\`。按任务读取的入口是 \`${docDir}/10-ai/context-index.md\`。

### 开发前

- 只读上下文索引里与任务匹配的那一篇。任务同时涉及业务规则和模块边界时，再读第二篇。
- 流程只读 \`${docDir}/02-business/flows/\` 里对上的那一个文件。不相关的流程不读。

### 开发后

有架构方面的改动时，更新受影响的知识库文档：

- 模块关系、调用链、业务顺序、状态或规则发生变化时，只更新受影响的文档。
- 优先更新已有文档，不重复创建相同主题。
- 文档记录稳定的业务和架构事实，不复制大量源码实现。
- 文档中的事实必须能够追溯到代码、测试或明确确认的业务规则。
- 不确定的内容标记为「待确认」，不推测补全。
- 图表使用 Mermaid。
- 其余目录只在对应事实发生变化时补充，不预建空文档。
`, false),

    [`${docDir}/README.md`]: kbFile(`# 知识库

描述本仓库的系统架构和业务流程。编码约定见根目录 \`${agentsFile}\`。

| 文档 | 用途 |
| --- | --- |
| [01-project/overview.md](./01-project/overview.md) | 项目是什么 |
| [02-business/overview.md](./02-business/overview.md) | 业务全景、业务规则和流程索引 |
| [03-architecture/system-overview.md](./03-architecture/system-overview.md) | 系统架构、模块关系和架构决策 |
| [10-ai/context-index.md](./10-ai/context-index.md) | 按任务找文档 |

尚未单建的目录：\`04-modules\` 模块说明，\`05-data\` 数据模型，\`06-interfaces\` 接口与事件，\`07-operations\` 部署与配置，\`08-testing\` 测试策略，\`09-changelog\` 重要变更。相关事实目前写在架构和业务流程里。出现独立说明时，再按同名目录补文档。
`),

    [`${docDir}/01-project/overview.md`]: kbFile(`# 项目概览
`, false),

    [`${docDir}/02-business/overview.md`]: kbFile(`# 业务全景

客户端同时管理三条业务，入口不同，状态分开记。

| 业务 | 用户要完成的事 | 代码入口 |
| --- | --- | --- |

本地 API 和 MCP 是这三条业务的外部入口，不单独构成第四条产品。界面操作走主进程函数，外部调用走本地服务。

## 业务流程

每个流程一个文件，放在 \`flows/\`。文件只写入口、顺序和该路径特有的分支，不重复下面的业务规则。新增流程时加一个文件，并在下表补一行。

| 流程 | 文档 |
| --- | --- |

## 业务规则
`),

    [`${docDir}/03-architecture/system-overview.md`]: kbFile(`# 系统架构

一个xxx。

\`\`\`mermaid
flowchart LR
 
\`\`\`

进程入口是xxx。

## 模块关系

| 模块 | 路径 | 职责 |
| --- | --- | --- |

## 本地服务

## 事件

## 架构决策
`),

    [`${docDir}/10-ai/context-index.md`]: kbFile(`# 上下文索引

先读与任务匹配的一行里的文档，再按「再核对」列核对。不要通读整个知识库。任务跨了两行时再读第二篇。

| 任务 | 先读 | 再核对 |
| --- | --- | --- |
| 了解项目 | [01-project/overview.md](../01-project/overview.md) | 仓库 \`README.md\` |
| 判断业务规则或查找流程 | [02-business/overview.md](../02-business/overview.md) | 索引指向的单个流程文件，以及对应业务函数 |
| 改模块边界、本地服务或 MCP | [03-architecture/system-overview.md](../03-architecture/system-overview.md) | \`utils/initServer.js\`、\`fastify-server/index.js\`、\`mcp/\` |

改完后，若业务顺序、状态、规则、模块职责或调用关系变了，回写上表里对应的文档。
`),
  }
}

async function exists(path) {
  try {
    await access(path)
    return true
  } catch {
    return false
  }
}

async function main() {
  const { force, docDir, agentsFile, targetArg } = parseArgs(process.argv)
  const root = resolve(targetArg ?? process.cwd())
  const files = buildFiles(docDir, agentsFile)
  const dirs = emptyDirs(docDir)

  const created = []
  const skipped = []

  for (const relativePath of dirs) {
    const dest = join(root, relativePath)
    if (await exists(dest)) continue
    await mkdir(dest, { recursive: true })
    created.push(`${relativePath}/`)
  }

  for (const [relativePath, content] of Object.entries(files)) {
    const dest = join(root, relativePath)
    if (!force && (await exists(dest))) {
      skipped.push(relativePath)
      continue
    }
    await mkdir(dirname(dest), { recursive: true })
    await writeFile(dest, content, 'utf8')
    created.push(relativePath)
  }

  console.log(`知识库目标目录: ${root}`)
  console.log(`提示词文件: ${agentsFile}`)
  console.log(`知识库目录: ${docDir}/`)
  if (created.length) {
    console.log(`已写入 ${created.length} 个文件:`)
    for (const path of created) console.log(`  + ${path}`)
  }
  if (skipped.length) {
    console.log(`已存在、未覆盖 ${skipped.length} 个文件（加 --force 可覆盖）:`)
    for (const path of skipped) console.log(`  - ${path}`)
  }
  if (!created.length && !skipped.length) {
    console.log('没有可写入的文件。')
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
