# AGY Monitor 1.2

面向 DSH 0.2.2-rc.5 的纯客户端插件，在原生右栏、guide 和对话顶部只读展示当前会话的 AGY 后台作业。

`node ...run-agy.mjs` 后台作业 → Jobs 缓冲 → `watchAgy` → 解析 → 右栏与顶部入口

| 文件路径 | 核心职责 | 关键暴露 | 上下游关联 |
| --- | --- | --- | --- |
| `monitor.js` | 筛选并观察当前会话作业 | `watchAgy` | Jobs 状态 → 解析器 |
| `parser.js` | 解析包装脚本输出 | `parseAgy` | 作业缓冲 → 面板数据 |
| `panel.js` | 原生右栏和 guide 界面 | 客户端插件 | 面板数据 → DSH 界面 |
| `build.mjs` | 合并客户端源码 | `client.js` | 源码 → 客户端入口 |
| `package.json`、`cordis.patch.yml`、`index.js` | bundle 声明及入口 | DSH bundle | DSH 加载插件 |
| `parser.test.mjs` | 解析器测试 | Node 测试 | 校验解析行为 |
| `monitor.test.mjs` | 监控逻辑测试 | Node 测试 | 校验作业观察行为 |

## 使用

保留原生右侧栏和 guide；有当前会话 AGY 作业时，会话标题旁的顶部操作区显示顶部快览，并可进入完整右栏；无 AGY 任务时顶部入口隐藏。有作业时保留原生风格的紧凑单行分组简览，按运行中、已结束分组并可折叠，展开单行可查看 AGY 详情。未完成作业优先，组内按启动时间从新到旧排列；窄屏使用图标入口。界面适配主题，背景不透出对话文字；不新增清空或停止功能。

本段记录当前最终行为，覆盖此前“无任务时常驻入口、点击直达右栏”的本地修复说明；未发布且不改版本号。1.0 已由用户在真实环境验证；1.1 顶部入口及简览功能已由用户截图验证。当前最终行为尚未在真实宿主验证。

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

无需配置凭据或额外服务。经授权安装时，在 DSH 的 `plugin_manager` 使用 `install_bundle`，`target` 指向本地源码目录 `D:\deepseek harness\DSHplugins\dsh-agy-monitor`；不要手工修改 profile 或在其中运行包管理器。安装影响当前 profile 的所有会话，按安装结果检查 `application` 与 `warnings`，再刷新页面并验证右栏及顶部入口。1.2 尚待真实宿主及主题验收。
