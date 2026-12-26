---
name: jlink-mcp-debug
description: Constrains J-Link/GDB debugging through mcp__jlink__* tools, including RTT log reading semantics. Use when connecting a J-Link probe, reading registers/memory/RTT logs, setting breakpoints, inspecting FreeRTOS firmware, investigating resets, or working with XMC4700/ZhiXin targets. Prevents repeated attaches and accidental resets by enforcing one persistent GDB session.
whenToUse: 用户要求用 J-Link 调试、查看寄存器/内存/栈、打断点、看门狗或重启调查，或任何可能调用 mcp__jlink__* 的场景。
---

# J-Link MCP 调试约束

目标：任何一次调试只建立一次 J-Link 连接，所有读取和断点操作复用同一 GDB 会话，避免因重复连接或错误恢复导致 MCU 反复复位。

## 连接规则

0. `mcp__jlink__*` 工具只属于当前会话选择的 J-Link 项目配置。若工具列表中没有它们，提示用户在会话头部选择项目配置，不要尝试自行启动或重启全局 J-Link 服务。
1. 开始前用 `check_setup` 和 `get_config` 确认软件、探针、设备名和端口；这两个工具只做探针侧检查，不连接目标。
2. XMC4xxx 的 J-Link 连接阶段复位是器件要求，无法通过配置避免；每次新建连接都按一次复位对待。
3. 每个调试会话只允许启动一次 GDB Server 并连接一次。首选 `gdb_connect` 并同时传入 ELF，使目标停在 `Reset_Handler`，便于在运行前安装断点。
4. 禁止自动重试 `gdb_connect`、`gdb_server_start`、`gdb_server_stop` 或任何会重新附着 J-Link 的工具。首次失败即停止，向用户报告当前状态。
5. 禁止在 GDB 客户端仍连接、尤其目标仍运行时调用 `gdb_server_stop`、`gdb_disconnect` 或重启 MCP 服务。出现 `previous connection cleanup is incomplete` 时，只提示用户重启 DSH Host，不重复调用插件管理工具。
6. 禁止在未建立 GDB 会话时用 `read_registers`、`read_memory`、`snapshot`、`diagnose_crash` 等 JLink Commander 工具做临时读取。该路径每次调用会启动两次 `JLink.exe` 预检/执行，在 XMC4xxx 上等于两次复位。
7. 已建立 GDB 会话后，寄存器、内存、栈、断点和单步全部通过 GDB 路径：`gdb_command`、`gdb_backtrace`、`gdb_wait`、`read_registers`、`read_memory`。确认 `gdb_server_status` 显示 `gdb_running` 且 GDB 已连接，不要退回 JLinkExe。

## 运行与暂停

1. `gdb_connect` 后停在 `Reset_Handler` 是正常停止状态，不要为了“开始运行”而再次连接；设置完断点后用 `gdb_command("continue")` 启动。
2. 目标运行期间不要发送普通 GDB 命令，jlink-mcp 会拒绝并可能触发中断/重连。需要暂停时只调用一次 `halt`；失败即停止，不重试。
3. 固件正常运行后不要长时间保持 CPU 停止。`power_thread_entry` 启动后电源任务会周期性喂外部看门狗，长时间 halt 可能造成看门狗复位。
4. 需要停在断点时，优先选择启动早期、看门狗尚未开始喂狗的代码，例如 `power_thread_entry` 入口或 `main`；读取完成后立即删除断点并 `continue`，恢复固件运行。
5. 不要用 `reset` 工具做试探。必须复位时先用 GDB 删除全部断点，再复位并停止在 `Reset_Handler`。如果 `main` 等断点仍在，复位后目标会先命中断点，jlink-mcp 的复位校验会把停点误报为 “core is not the reset vector”。
6. 调试结束后的现场：删除全部断点，保持目标运行，保留当前 GDB 会话。禁止停止 GDB Server 或重启 MCP 服务来“清理”。

## RTT 日志读取约束

1. `rtt_read` 和 `rtt_search` 读取的是当前会话 `jlink-mcp` 进程内存缓存中已经解析出的日志行，不是 MCU 的实时输出，也不是目标 RTT 环形缓冲本身；它还与侧边栏“RTT 日志”窗口使用的 Host 环形缓冲相互独立。`rtt_read` 所谓“最新”只表示缓存内最新，不代表固件此刻已经打印到这一行。
2. 该缓存由 RTT 连接在后台持续接收，受传输延迟、连接状态和容量限制（最多约 20000 行）；目标 RTT 上行缓冲溢出、RTT 未连接或主机缓存被挤出，都可能造成缺行。`rtt_search` 只搜索当前缓存内已有的行：搜不到不能证明固件没有打印，读到一行也不能证明它刚刚发生。
3. `rtt_read` 是非破坏性读取，重复调用会返回重叠的旧行；缓存没有可供 AI 使用的序号/时间戳游标，也没有“截至此刻”的实时语义。不能根据重复读取或读取顺序推断严格时序，更不能默认缓存中的历史错误就是当前状态。
4. `rtt_clear` 或重新 `rtt_connect` 只清空主机缓存/重建连接，不会清空目标 RTT 环；之后仍可能收到清空或连接之前产生的字节。因此清空后读到的日志不能无条件归属到清空之后的动作。
5. 对外表述必须限定为“当前 RTT 主机缓存中看到/未看到……”，禁止写成“固件当前没有输出”“最新日志显示……”“目标当前处于……”。确认目标实时状态或某事件是否发生，应结合断点、`halt`/`snapshot`、寄存器、内存等 GDB 现场证据；无法确认时明确说明日志证据不足，不能只凭缓存内容下结论。
6. 不要用高频轮询 `rtt_read` 充当实时监视器，也不要把大段原始日志整批塞入上下文；优先按当前怀疑点在需要时调用 `rtt_search`，或只读取小批量行并与 GDB 现场交叉验证。

## 观察与结论

1. 新建连接后立即读到的 `PC=0x08000200`、`SP=0x1FFE8800` 是复位向量状态，不能当作应用稳定运行现场；栈和 SRAM 数据也可能是启动早期值。
2. 连接复位与自发重启是两类问题。没有新建连接时目标重新进入 `Reset_Handler` 才可能是自发复位；XMC4xxx 在 J-Link 已连接时由应用异步触发复位，BootROM 可能错误采样调试引脚，需用复位原因寄存器进一步确认，不能直接归因于固件看门狗。
3. 当前固件无可靠帧指针/RTOS 栈展开时，只信任 `gdb_backtrace` 的顶层 `#0` 帧；更深的 `#1/#2` 若出现明显不相关函数，标记为不可信，不据此推断调用路径。
4. 报告时说明本轮建立了多少次连接、是否有意复位、当前目标是否保持运行、哪些结论未上板验证；不要把连接导致的复位说成固件崩溃。
