# AGY Worker：无头委派 AGY，Monitor 可选观察

**AGY Worker 是核心，可独立于 Monitor 使用。** 在 DSH 中明确点名委派后，技能通过本机 Google 官方 `agy` CLI 无头执行任务，使用已登录 AGY 账号的可用额度；可用性和消耗以账号、所选模型及服务端规则为准，并非免费或无限。DSH 主线程仍有自身用量，Monitor 不发起模型请求。

**AGY Monitor 是可选的只读观察层**：面向 DSH 0.2.2-rc.5 的纯客户端插件，在原生右栏、guide 和对话顶部展示当前会话的 AGY 后台作业；不安装 Monitor 也能使用 Worker。

`DSH 明确委派` → `run-agy.mjs` → 本机 `agy` 无头执行 → 结果回传；可选：当前会话后台作业 → Jobs 缓冲 → `watchAgy` → 右栏与顶部入口

| 文件路径 | 核心职责 | 关键暴露 | 上下游关联 |
| --- | --- | --- | --- |
| `skills/agy-worker/SKILL.md` | 按需委派规范 | `agy-worker` | DSH → 包装脚本 |
| `skills/agy-worker/run-agy.mjs` | 无头调用、进度和看门狗 | Node.js 脚本 | 包装脚本 → 本机 AGY CLI |
| `monitor.js` | 筛选并观察当前会话作业 | `watchAgy` | Jobs 状态 → 解析器 |
| `parser.js` | 解析包装脚本输出 | `parseAgy` | 作业缓冲 → 面板数据 |
| `panel.js` | 原生右栏和 guide 界面 | 客户端插件 | 面板数据 → DSH 界面 |
| `build.mjs` | 合并客户端源码 | `client.js` | 源码 → 客户端入口 |
| `package.json`、`cordis.patch.yml`、`index.js` | bundle 声明及入口 | DSH bundle | DSH 加载插件 |
| `parser.test.mjs` | 解析器测试 | Node 测试 | 校验解析行为 |
| `monitor.test.mjs` | 监控逻辑测试 | Node 测试 | 校验作业观察行为 |

## 委派示例

安装技能后，在 DSH 对话中明确提出，例如：

> 用 agy-worker 检查我授权的项目目录中的 README，列出文档缺项；只读，不要修改文件。

> 派 AGY 在指定工作目录实现已确认的功能，只允许修改我列出的文件，完成后报告测试结果。

提供真实的工作目录、任务目标与允许的文件范围；AGY 不自动继承 DSH 会话历史。DSH 负责交接和验收。单独提及 AGY 或询问进度不会自动触发技能。

## 可选 Monitor 使用

保留原生右侧栏和 guide；对话顶部“后台任务”右侧入口在当前会话无 AGY 作业时隐藏。顶部简览采用原生风格的紧凑单行作业，按运行中、已结束分组并可折叠；展开单行可查看 AGY 详情，亦可跳转至完整右栏。未完成作业优先，组内按启动时间从新到旧排列。界面适配主题，背景不透出对话文字；不新增清空或停止功能。

1.0 已由用户在真实环境验证；1.1 顶部入口及简览功能已由用户截图验证。1.2 尚未在真实宿主验证。

## 范围与限制

- 通过 `ctx.jobs.watchRows`、`observe` 和 `state` 只读当前会话 owner 的、命令匹配 `node ...run-agy.mjs` 的后台作业；不跨会话。AGY 在独立子会话启动时，父会话面板不会跨界显示该作业。
- 展示依赖 Jobs 当前保留的输出缓冲；刷新后只能恢复仍在 Jobs 中的缓冲。已完成作业在 Jobs 中默认保留 16 KiB；前端另有 128 Ki UTF-16 代码单元上限，两者不是同一限制。晚打开或刷新时若输出开头已丢失，仅显示截断提示，不解析不可信尾段。聚合输出包含 stderr，可能影响解析。
- 不持久化监控数据，不修改技能；面板不自启 AGY、不启动额外 AGY 进程、不轮询额度，也不提供启动、停止或其他控制功能。

## 本地构建与测试

需要 Node.js 和目标版本 DSH；插件不需要安装运行时依赖。在项目目录执行：

```powershell
node build.mjs
node --test
node build.mjs --check
```

构建会由 `parser.js`、`monitor.js`、`panel.js` 生成 `client.js`；`--check` 检查生成文件是否与源码一致。

## 配置与安装

### 前提

需要 Node.js，以及已安装、可在 PATH 中调用并由使用者自行登录和配置的 Google 官方 `agy` CLI。Worker 与 CLI 可独立于 Monitor 使用；在 DSH 中使用技能或 Monitor 则需要 DSH，Monitor 的目标版本为 0.2.2-rc.5。插件本身无需凭据或额外服务；技能的实际 AGY 功能、账号额度和权限取决于 CLI 环境及服务端规则。仅安装插件不会启动 AGY。

### 获取仓库与安装可选插件

```powershell
git clone https://github.com/aoinokodou/dsh-agy-monitor.git
```

将仓库放在自己的插件源码位置。经授权后，在 DSH 的 `plugin_manager` 使用 `install_bundle`，`target` 指向克隆后的仓库根目录的**实际绝对路径**。不要手工修改 profile 或在其中运行包管理器。安装影响当前 profile 的所有会话；检查返回的 `application` 与 `warnings`，必要时重启 DSH 后端、刷新页面，再验证右栏及顶部入口。1.2 尚待真实宿主及主题验收。

### 安装和使用技能

将 `skills/agy-worker/` 整个目录复制到 DSH 能发现技能的目录，保持 `SKILL.md` 与 `run-agy.mjs` 同目录；技能发现目录因安装与配置而异，请以使用者的 DSH 配置为准。技能仅在明确要求使用 AGY 时触发；委派时提供任务及授权工作目录，不要传入未授权的敏感信息。也可在仓库根目录手动运行：

```powershell
node ./skills/agy-worker/run-agy.mjs --prompt "<任务说明>" --cwd "<工作目录>"
# 使用上次输出的明确 conversation_id 续会；长提示词也可放在 UTF-8 文件中
node ./skills/agy-worker/run-agy.mjs --prompt-file "<提示词文件>" --resume "<conversation_id>" --cwd "<工作目录>"
```

外部终端手动运行的作业不会出现在 DSH 会话的面板；要显示在当前会话面板中，应在该会话通过 DSH 管理的后台作业启动。独立子 Agent 的作业也不会在父会话面板显示。

包装器默认不跳过权限、不设置总时限，使用空闲看门狗；AGY 的无头模式不应被视为强隔离。具体参数、续会方式和安全边界见 `skills/agy-worker/SKILL.md`。
