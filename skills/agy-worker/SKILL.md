---
name: agy-worker
description: 仅在用户明确要求「派 AGY 去做」「让 agy 跑」「用 agy-worker」「续刚才的 AGY 会话」时加载。由 DSH 按需委派给本机官方 AGY CLI，回传结果。仅提及 AGY、讨论方案、问进度或遇到大任务都不触发。
---

# AGY 按需委派

## 触发与边界

- DSH 是主线程，AGY 作为独立任务执行器，不是 DSH 的模型供应方。不自动分流，不修改全局提示词、profile 或凭据；不安装插件/MCP，不启动常驻进程，不弹外部窗口。
- 仅传递完成任务需要的说明、明确工作目录、允许的文件范围和必要附件。DSH 专属工具（如 GX Works MCP、Windows MCP、profile 操作）留在 DSH。AGY 不会自动继承 DSH 对话历史。
- 不默认加 `--dangerously-skip-permissions`。本机实测无头模式即使显示 `request-review` 也能直接写文件和执行命令，不能当成隔离边界；涉及需要强隔离的操作，未核实实际隔离能力前不要委派。不要把密钥或未获授权的私密文件随任务传递。

## 执行与进度（做法 A）

1. 派活前简告用户任务范围与运行方式。如需在当前会话的 AGY Monitor 面板展示，必须在当前 DSH 会话中通过受管理的后台作业运行包装脚本，例如使用可用的 `pwsh` 或 `bash` 工具并设置 `run_in_background: true`。独立子 Agent 或外部终端启动的作业不会在父会话面板显示。记录作业 ID，在 DSH 内报告运行状态；派发后不轮询，释放主线程。不要用 `start`、`&` 等脱管方式代替 DSH 持有的进程。
2. **默认用本技能自带的包装脚本 `run-agy.mjs` 启动**（纯 Node.js ESM，零外部依赖）。它内部以字面参数数组 `spawn('agy', args)` 拉起 `agy --output-format stream-json`，不把提示词拼成 shell 字符串，因此长提示词、引号、`$`、反引号都不会被 shell 吞掉；提供**空闲看门狗**识别无输出卡死。默认不设置总运行时限：AGY 只要持续输出进度就继续运行；只有用户明确要求限时或有明确的外部截止时间时，才传入 `--max-timeout`。
3. 脚本边跑边把 NDJSON 事件压成精简单行进度（`[MM:SS] init conversation_id=…`、`[MM:SS] tool ACTIVE/DONE: <tool_name> (耗时)`、`agent_response` 首次输出与每 15s 心跳），结束时打印干净汇总区块（`conversation_id` / `status` / `exit_reason` / `duration` / `usage` / 完整 `response`）。用 `job_output` 读取即可看到这些流式进度摘要，不需要自己解析原始 NDJSON。
4. 当前 DSH 会话仍运行时，凭后台作业完成通知收口（以 `job_output` 收集最终状态）或凭子 Agent 的完成通知收口。不承诺已经关闭的 DSH 会被重新启动；如需停止由 DSH 管理的后台作业，使用对应作业取消能力。
5. 核对退出码、最终 JSON 状态和实际业务结果。退出码 0 不代表读图/文件或交付成功；无最终结果、非零退出或超时要说明，不自动重试。

> **等待 AGY 时的 DSH Goal。** 仅当当前使用者明确授权、运行环境也允许暂停 Goal，且 AGY 作业仍在运行、本会话相关 Goal 仍启用、主线程已无独立工作可做时，才可用 `get_goal` 获取最新 ID 和修订号并调用 `update_goal(action="pause")` 暂停续轮；否则不更改 Goal。若运行时拒绝则如实说明，不绕过、不轮询。没有相关 Goal 或 Goal 已暂停时无需操作。AGY 后台照常运行（不调用 `job_kill`，不重复派发）；收到完成通知后收取并验收结果，不自动恢复 Goal。

## 参数模板与交接

```text
# 推荐：包装脚本（默认方式）
# 在仓库根目录运行；安装技能后将脚本路径改为已安装的技能目录
node "./skills/agy-worker/run-agy.mjs" --prompt "<任务说明>" --cwd "<工作目录>"
node "./skills/agy-worker/run-agy.mjs" --prompt-file "<提示词文件>" --resume <conversation_id> --cwd "<工作目录>"

# 兜底：直接调 agy（脚本不可用时）
agy -p <任务说明> --output-format json
agy -p <追加说明> --resume <明确的 conversation_id> --output-format json
```

### `run-agy.mjs` 参数

| 参数 | 说明 |
| --- | --- |
| `--prompt <text>` | 提示词正文（与 `--prompt-file` 二选一，必填） |
| `--prompt-file <path>` | 从 UTF-8 文件读提示词，**长提示词优先用它**，彻底避开 shell 转义问题 |
| `--resume <id>` | 续聊指定 `conversation_id`（透传 `agy --resume`） |
| `--cwd <dir>` | 子进程工作目录，默认当前目录；启动前校验存在且为目录，不合法直接报错并返回退出码 2 |
| `--add-dir <dir>` | 额外授权目录，可重复（透传 `agy --add-dir`） |
| `--model <name>` | 模型（透传 `agy --model`） |
| `--effort <level>` | 推理档位 `low\|medium\|high\|xhigh\|max`（透传 `agy --effort`） |
| `--idle-timeout <sec>` | 空闲看门狗阈值，默认 `180`。收到任何 stdout NDJSON 事件/数据或 stderr 进展都会重置计时器；连续空闲达阈值即判卡死并强杀进程树 |
| `--max-timeout <sec>` | 可选总时长上限；默认不传、不限制总运行时长。显式传入时同时透传 `agy --print-timeout <sec>s` |
| `--skip-permissions` | 显式追加 `--dangerously-skip-permissions`（**默认不加**，仅在用户明确授权时使用） |

### 退出码约定

| 退出码 | 含义 | 处理建议 |
| --- | --- | --- |
| `0` | `agy` 退出码为 0 **且** `result.status === 'SUCCESS'` | 仍需核对业务结果是否真的达成 |
| `3` | 仅在显式设置 `--max-timeout` 后触发总超时（AGY `print_timeout` 或包装脚本上限） | 汇报为超时，附已拿到的部分 `response`；检查副作用后按原 `conversation_id` 续接，禁止盲目重启新任务 |
| `4` | 空闲看门狗超时（`IDLE_TIMEOUT`），已强杀进程树 | 汇报为卡死；脚本会打印最后记录的 `conversation_id` 与最后一步进度，可据此续聊 |
| `1` | 其他错误（`agy` 非 0 退出、`result` 非 `SUCCESS`、无法启动 `agy`）。**脚本不透传 `agy` 自身的 2/4/130**，统一收口为 1，原始退出码保留在汇总区块 `agy_exit_code` 字段 | 读汇总区块的 `error` / `agy_exit_code` / `stderr_tail` 定位 |
| `2` | 参数用法错误（含 `--cwd` 不存在或不是目录） | 修正参数 |
| `130` | 被 `SIGINT`/`SIGTERM` 中断 | 已清理子进程树 |

- 新任务独立开会话；续聊保存 AGY 返回的 `conversation_id`，只按明确 ID 恢复，不用 `-c`/`--continue`（并行可能串台）。流式模式可从 `init` 提取 ID，从最终 `result` 提取状态与正文。回报时区分已执行、失败和待确认，必要时附会话 ID。
- 读图将用户授权的 DSH 附件绝对路径交给 AGY，请它实际读取并返回所需信息。AGY 1.5.21 起已实测直接读取无扩展名附件，不必复制或改后缀（本机当前版本 `1.5.25`）。AGY 自己会保存任务会话；不声称桌面历史一定实时显示，不擅自清理这些会话。
- **可选参数**：跨目录访问时可传 `--add-dir <路径>` 显式授权额外目录，不必来回切换工作目录（注意它会同步放开该目录的访问边界）；轻量任务（如纯看图提字、摘要）可按需传 `--model <模型>`（本机 1.5.25 实测可用 `gemini-4-hydrogen-{low,medium,high,xhigh}`）或 `--effort <档位>`（`low|medium|high|xhigh|max`）控制消耗，默认不指定。
- **运行时长规则**：默认只使用 `--idle-timeout` 识别持续无输出的卡死；不要因为任务已运行若干分钟或更久而设置或触发总时限。`run-agy.mjs` 默认不传 `agy --print-timeout`，且不会启动总时长强杀计时器，因此长任务可持续运行。只有用户明确要求截止时间或存在确切外部时限时，才显式使用 `--max-timeout <sec>`；此参数会同时传给 AGY 和包装脚本，达到时会终止任务。任务意外停止/超时后，先检查文件副作用与最后进度，再用已记录的 `conversation_id` 续接，不另起重复任务。
