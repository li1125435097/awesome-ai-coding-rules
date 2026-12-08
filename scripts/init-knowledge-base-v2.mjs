#!/usr/bin/env node
/**
 * 在运行目录生成提示词文件与知识库骨架（含文件内容）。
 * 单文件可拷贝；生成的是待填骨架，不含某个项目的业务事实。
 *
 * 用法:
 *   node init-knowledge-base.mjs                   # 在当前目录生成知识库骨架
 *   node init-knowledge-base.mjs ./other-project   # 在 other-project 目录生成知识库骨架
 *   node init-knowledge-base.mjs --dry-run         # 只预览将写入或跳过的路径
 *   node init-knowledge-base.mjs --force           # 覆盖已存在的文件
 *   node init-knowledge-base.mjs --doc kb --agents CLAUDE.md
 *
 * 生成结束后会打印一段提示词，把它交给 AI，按当前仓库代码填写骨架。
 *
 * 选项:
 *   --doc <dir>        知识库目录，默认 doc（不要用 docs，以免写入人读文档目录）
 *   --agents <file>    提示词文件名，默认 AGENTS.md
 *   --force            覆盖已存在的文件
 *   --dry-run          只列出将创建、跳过或覆盖的路径，不写入
 *
 * 结果（路径随 --doc / --agents 变化）:
 *   - AGENTS.md: 项目长期记忆与知识库
 *   - doc/README.md: 知识库
 *   - doc/01-project/overview.md: 项目概览
 *   - doc/02-business/overview.md: 业务全景
 *   - doc/02-business/flows/.gitkeep: 业务流程目录
 *   - doc/03-architecture/system-overview.md: 系统架构
 *   - doc/10-ai/context-index.md: 上下文索引
 */

import { mkdir, writeFile, access } from 'node:fs/promises'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'

const DEFAULT_DOC_DIR = 'doc'
const DEFAULT_AGENTS_FILE = 'AGENTS.md'
const PRODUCT_DOCS_DIR = 'docs'

function kbFile(text) {
  const body = String(text).replace(/\r\n/g, '\n').replace(/\n+$/, '')
  return body ? `${body}\n` : '\n'
}

function hasParentSegment(path) {
  return path.split('/').some((part) => part === '..' || part === '')
}

function normalizeDir(dir) {
  const raw = String(dir)
  const normalized = raw.replace(/\\/g, '/').replace(/\/+$/, '') || DEFAULT_DOC_DIR
  if (isAbsolute(raw) || /^[A-Za-z]:/.test(normalized)) {
    throw new Error('--doc 必须是相对路径')
  }
  if (hasParentSegment(normalized)) {
    throw new Error(`--doc 不能包含 .. 或空段: ${dir}`)
  }
  return normalized
}

function normalizeAgentsFile(file) {
  const raw = String(file)
  const normalized = raw.replace(/\\/g, '/')
  if (!normalized || normalized.endsWith('/')) {
    throw new Error('--agents 必须是文件路径')
  }
  if (isAbsolute(raw) || /^[A-Za-z]:/.test(normalized)) {
    throw new Error('--agents 必须是相对路径')
  }
  if (hasParentSegment(normalized)) {
    throw new Error(`--agents 不能包含 .. 或空段: ${file}`)
  }
  return normalized
}

function parseArgs(argv) {
  const args = argv.slice(2)
  let force = false
  let dryRun = false
  let docDir = DEFAULT_DOC_DIR
  let agentsFile = DEFAULT_AGENTS_FILE
  let targetArg

  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === '--force') {
      force = true
      continue
    }
    if (arg === '--dry-run') {
      dryRun = true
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
      agentsFile = normalizeAgentsFile(agentsValue)
      continue
    }

    if (arg.startsWith('-')) {
      throw new Error(`未知参数: ${arg}`)
    }
    targetArg = arg
  }

  return { force, dryRun, docDir, agentsFile, targetArg }
}

function assertInsideRoot(root, relativePath, label) {
  const dest = resolve(root, relativePath)
  const rel = relative(root, dest).replace(/\\/g, '/')
  if (rel.startsWith('../') || rel === '..' || isAbsolute(rel)) {
    throw new Error(`${label} 不能指向目标目录之外: ${relativePath}`)
  }
}

function buildFiles(docDir, agentsFile) {
  return {
    [agentsFile]: kbFile(`# 项目长期记忆与知识库

你按现有架构实现需求，并维护系统架构和业务流程。事实写在知识库，不写在本文件。骨架里的待填项和示例句不是项目事实，填入可追溯内容前不要当事实用。

知识库位于 \`${docDir}/\`。文档清单和尚未单建的目录见 \`${docDir}/README.md\`。按任务读取的入口是 \`${docDir}/10-ai/context-index.md\`。

### 开发前

- 只读上下文索引里与任务匹配的那一篇。任务同时涉及业务规则和模块边界时，再读第二篇。
- 流程只读 \`${docDir}/02-business/flows/\` 里对上的那一个文件。不相关的流程不读。

### 开发后

业务或架构事实变了，更新受影响的知识库文档：

- 模块关系、调用链、业务顺序、状态或规则发生变化时，只更新受影响的文档。
- 新增流程文件，或把内容从 overview 拆到 \`04-modules\` 等目录时，同步更新 \`${docDir}/README.md\` 和 \`${docDir}/10-ai/context-index.md\`。
- 优先更新已有文档，不重复创建相同主题。
- 文档记录稳定的业务和架构事实，不复制大量源码实现。
- 文档中的事实必须能够追溯到代码、测试或明确确认的业务规则。
- 不确定的内容标记为「待确认」，不推测补全。
- 图表使用 Mermaid。流程文件的业务顺序用 \`flowchart TD\` 数据流图，不要用编号列表。
- 其余目录只在对应事实发生变化时补充，不预建空文档。
`),

    [`${docDir}/README.md`]: kbFile(`# 知识库

描述本仓库的系统架构和业务流程。编码约定见根目录 \`${agentsFile}\`。

若仓库另有 \`${PRODUCT_DOCS_DIR}/\` 等人读文档，本目录只记已实现的稳定事实，不以草稿方案覆盖现状。

| 文档 | 用途 |
| --- | --- |
| [01-project/overview.md](./01-project/overview.md) | 项目是什么 |
| [02-business/overview.md](./02-business/overview.md) | 业务全景、业务规则和流程索引 |
| [03-architecture/system-overview.md](./03-architecture/system-overview.md) | 系统架构、模块关系和架构决策 |
| [10-ai/context-index.md](./10-ai/context-index.md) | 按任务找文档 |

尚未单建的目录：\`04-modules\` 模块说明（文件名 \`04-modules/<name>.md\`），\`05-data\` 数据模型，\`06-interfaces\` 接口与事件，\`07-operations\` 部署与配置，\`08-testing\` 测试策略，\`09-changelog\` 重要变更。相关事实目前写在架构和业务流程里。某一主题需要独立说明时，再按同名目录补文档，并在本表和 \`10-ai/context-index.md\` 加一行。
`),

    [`${docDir}/01-project/overview.md`]: kbFile(`# 项目概览

待确认。填入可追溯事实前，不要把本节当产品说明。

## 一句话

仓库根目录 \`README.md\` 面向人读；本页只记稳定的产品边界，不复制 README 全文。

## 当前版本

待确认。

## 明确不做

待确认。
`),

    [`${docDir}/02-business/overview.md`]: kbFile(`# 业务全景

有几条业务写几条。没有独立产品线时，表里可以只有一行。

| 业务 | 用户要完成的事 | 代码入口 |
| --- | --- | --- |

## 业务流程

每个流程一个文件，放在 \`flows/\`。文件只写入口、顺序和该路径特有的分支，不重复下面的业务规则。顺序用 mermaid \`flowchart TD\` 数据流图。新增流程时加一个文件，在下表补一行，并在 \`../10-ai/context-index.md\` 需要时加任务行。

流程文件结构：

1. 入口（谁触发、从哪段代码进来）
2. 顺序（mermaid \`flowchart TD\`：节点是数据或处理步骤，边是变换；不要用编号列表）
3. 该路径特有的分支（图里放不下的失败路径和例外）
4. 不写通用业务规则（规则写在本页）

| 流程 | 文档 |
| --- | --- |

## 业务规则

待确认。有稳定规则再写；每条规则应能追溯到代码、测试或已确认的产品约定。
`),

    [`${docDir}/02-business/flows/.gitkeep`]: kbFile(''),

    [`${docDir}/03-architecture/system-overview.md`]: kbFile(`# 系统架构

待确认。用一两句话写系统形态（例如：浏览器应用、本机 CLI、多包仓库），不要留空图或占位词。

有稳定模块边界后再补 Mermaid；没有可核对的关系就不要放空图。

## 模块关系

| 模块 | 路径 | 职责 |
| --- | --- | --- |

## 架构决策

有了再写。每条说明背景、决定和后果。

没有独立的本地服务或事件总线时，不要增加对应章节。
`),

    [`${docDir}/10-ai/context-index.md`]: kbFile(`# 上下文索引

先读与任务匹配的一行里的文档，再按「再核对」列核对。不要通读整个知识库。任务跨了两行时再读第二篇。

新增流程文件，或把内容拆到 \`04-modules\` 等目录时，在本表加一行。

| 任务 | 先读 | 再核对 |
| --- | --- | --- |
| 了解项目 | [01-project/overview.md](../01-project/overview.md) | 仓库 \`README.md\` |
| 判断业务规则或查找流程 | [02-business/overview.md](../02-business/overview.md) | 索引指向的单个流程文件，以及任务对应源码 |
| 改模块边界 | [03-architecture/system-overview.md](../03-architecture/system-overview.md) | 任务对应源码 |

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

function printList(title, paths) {
  if (!paths.length) return
  console.log(title)
  for (const path of paths) console.log(`  ${path}`)
}

function buildInitPrompt(docDir, agentsFile) {
  return `根据当前仓库已实现的代码、测试和根目录 README，填写知识库骨架。骨架本身不是项目事实。

先读 \`${agentsFile}\`，再按它的约定写 \`${docDir}/\`。不要改 \`${agentsFile}\` 里的读取和回写协议，也不要改生成脚本。

## 事实从哪来

按这个顺序取，互相矛盾时以前面为准：

1. 当前能跑的代码和测试
2. 根目录 README 里与代码一致的部分
3. 已经明确确认的产品约定

若仓库还有 \`${PRODUCT_DOCS_DIR}/\` 或其他草稿，只采用与代码一致的内容。未落地的方案、过期技术栈、计划中的模块不要写进去。

不确定就标「待确认」。不要用骨架里的示例句、目录名或空表头去脑补架构。

先摸清仓库实际结构（包管理、可运行入口、主要目录），再写文档。不要通读无关文件。

## 写哪些文件

- \`${docDir}/01-project/overview.md\`：一句话产品、当前版本、明确不做。不要复制 README 全文。
- \`${docDir}/02-business/overview.md\`：有几条业务写几条；只写已稳定的规则。每个真实用户路径在 \`${docDir}/02-business/flows/\` 建一个文件，并在 overview 的流程表补一行。不要为假想功能建流程。流程文件结构：入口（短句）、顺序（mermaid \`flowchart TD\` 数据流图）、该路径特有分支（短句，不重复图里已有的边）。
- \`${docDir}/03-architecture/system-overview.md\`：系统形态、模块表（路径必须在仓库里存在）。模块关系可核实时才画 Mermaid，不要放空图。架构决策只写已落地的。没有独立本地服务或事件总线就不要加这些章节。
- \`${docDir}/10-ai/context-index.md\`：保留通用三行。「再核对」改成这个仓库真实存在的源码路径。只有稳定且常改的任务类型才加行。
- \`${docDir}/README.md\`：仅当拆出了 \`04-modules\` 到 \`09-changelog\` 的文档，或需要标明与人读文档的分工时才改。

不要预建 \`04-modules\` 到 \`09-changelog\`。只有某一主题已经长到 overview 放不下、并且有独立稳定事实时再拆文件，同时改 README 和 context-index。

## 怎么写

- 短句、表格、必要时 Mermaid；不粘贴大段源码。流程「顺序」必须画 mermaid \`flowchart TD\` 数据流图，可核实时才画；不要放空图或编号步骤列表。
- 每条事实要能指回代码、测试或与代码一致的 README。
- 已被事实替换的「待确认」删掉，不要留下占位词。
- 只改知识库需要回写的那些文件。

写完后列出：改了哪些文件、新建了哪些流程、哪些条目仍是「待确认」。`
}

function printInitPrompt(docDir, agentsFile) {
  console.log('')
  console.log('-------- 把下面这段发给 AI，用来根据当前项目填写知识库 --------')
  console.log(buildInitPrompt(docDir, agentsFile))
  console.log('-------- 提示词结束 --------')
}

async function main() {
  const { force, dryRun, docDir, agentsFile, targetArg } = parseArgs(process.argv)
  const root = resolve(targetArg ?? process.cwd())
  const files = buildFiles(docDir, agentsFile)

  if (docDir === PRODUCT_DOCS_DIR) {
    console.warn(`警告: --doc ${PRODUCT_DOCS_DIR} 会写入产品文档目录 ${PRODUCT_DOCS_DIR}/。知识库默认目录是 ${DEFAULT_DOC_DIR}/。`)
  }

  for (const relativePath of Object.keys(files)) {
    assertInsideRoot(root, relativePath, '输出路径')
  }

  const created = []
  const overwritten = []
  const skipped = []

  for (const [relativePath, content] of Object.entries(files)) {
    const dest = join(root, relativePath)
    const already = await exists(dest)
    if (already && !force) {
      skipped.push(relativePath)
      continue
    }
    if (already && force) overwritten.push(relativePath)
    else created.push(relativePath)
    if (dryRun) continue
    await mkdir(dirname(dest), { recursive: true })
    await writeFile(dest, content, 'utf8')
  }

  console.log(`知识库目标目录: ${root}`)
  console.log(`提示词文件: ${agentsFile}`)
  console.log(`知识库目录: ${docDir}/`)
  if (dryRun) console.log('预览模式，未写入。')
  printList(`${dryRun ? '将写入' : '已写入'} ${created.length} 个新文件:`, created.map((path) => `+ ${path}`))
  printList(`${dryRun ? '将覆盖' : '已覆盖'} ${overwritten.length} 个文件:`, overwritten.map((path) => `~ ${path}`))
  printList(`已存在、未覆盖 ${skipped.length} 个文件（加 --force 可覆盖）:`, skipped.map((path) => `- ${path}`))
  if (!created.length && !overwritten.length && !skipped.length) {
    console.log('没有可写入的文件。')
  }
  printInitPrompt(docDir, agentsFile)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
