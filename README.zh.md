[English](README.md) | [中文](README.zh.md)

# J-Link 调试桥

DeepSeek Harness 插件包，把开源 [Klievan/jlink-mcp](https://github.com/Klievan/jlink-mcp) 服务（npm 包 `jlink-mcp@0.8.0`）接入桌面端 profile：提供全局机器设置、项目配置列表、J-Link 探针枚举与分配，以及内置调试 skill。

## 配置页

打开 **设置 → 插件 → J-Link 调试桥**。插件包页面显示的表单与 `jlink-config` 行的 **配置** 页相同。

### 全局设置

以下设置作用于本机，由所有项目共用：

- **J-Link 安装目录**与 **GDB 可执行文件**，每个字段旁都有 **选择** 按钮。安装目录打开系统文件夹选择器；GDB 与 SVD 字段打开文件选择器。确认选择后，完整路径会填入字段，仍需点击 **保存并应用** 才会持久化。在桌面应用中，文件选择器通过应用的路径桥接回填宿主路径；普通浏览器标签页无法读取所选文件的宿主路径，会改为要求手动输入。
- **基础本地端口**：GDB Server（`2331`）、公共 RTT Hub telnet（`19021`）与 SWO telnet（`2332`）。每个 MCP 实例还占用一个私有 RTT telnet 端口，作为其 GDB Server 的上游（默认 `20021`）。多个探针同时运行时，Host 从这些基础值开始为每个实例分配互不冲突的一组四个端口。
- **等待上限**：`toolCallTimeoutMs` 与 `startupTimeoutMs`。

### 项目配置

**项目与芯片**列表可保存任意数量的配置。每个配置包含名称、目标设备、SWD/JTAG 接口、时钟速率、可选的探针序列号、RTT 控制块参数，以及可选的 CMSIS-SVD 文件。列表支持添加、复制、删除与编辑配置。没有默认配置：每个会话都从右侧栏的 J-Link 面板中选择自己的配置。

RTT 控制块与 J-Link RTT Viewer 保持一致：

- **自动检测**：不需要参数。
- **地址**：填写控制块的准确地址（`_SEGGER_RTT`），例如 `0x20000000`。
- **搜索范围**：填写一组或多组 `起始地址 大小` 对，例如 `0x10000000 0x1000, 0x20000000 0x1000`。

控件下方的提示会随所选模式变化，并且只要求当前模式需要的参数。

### 会话级选择与探针

每个对话都在右侧栏 **J-Link** 面板的选择器中选择自己的项目配置。会话选定配置后，Host 会：

1. 用 `JLink.exe -NoGui 1` 与 `ShowEmuList` 枚举已连接的探针（只查询探针，不连接目标，也不复位目标）；
2. 占用配置中指定的探针序列号对应的探针；序列号为空时，占用第一个空闲的已检测探针；
3. 分配一组空闲的本地 GDB/RTT/SWO 端口，并为该会话挂载一个作用域限定到该代理的 `jlink` MCP 客户端实例。

同一探针同一时间只租给一个会话。第二个会话选择需要同一已占用探针的配置时，会报告冲突，而不会重复打开探针。两个探针可被两个会话同时租用，各自拥有自己的 MCP 实例、端口与项目设置。会话切换配置或被销毁时，探针会被释放。

**刷新探针**按钮会重新扫描已连接的探针，并显示其序列号、产品与占用/空闲状态。运行时租用信息保存在活动的 `jlink-config` 设置命名空间中，因此所有会话的选择器都能看到。

### 右侧栏面板

打开右侧栏的 **更多工具 / 启动** 列表，在 `J-Link` 标签下选择 **J-Link 调试**。会话级面板显示所选项目配置及其目标设备、接口、速率、RTT 控制块、探针序列号和已分配的 GDB/RTT/SWO 端口，还显示当前会话的连接状态与全局 GDB 可执行文件。面板可以：

- 通过面板内的选择器切换当前会话的项目配置；
- 刷新已连接的探针；
- 展开 **编辑配置**，就地编辑完整的全局/项目配置。保存仍通过 `jlink-config` 设置命名空间，并协调受影响的 J-Link 实例；
- 打开或关闭当前会话的 **RTT 日志**。实时日志抽屉默认关闭，按会话保持展开状态，不会出现在其他会话中。打开后，它只轮询当前会话的 RTT Hub 获取成批的新行，并提供暂停、清空、跟随末尾与关闭控件。抽屉停靠在输入框下方的停靠区，打开时占用布局空间，因此不会遮住消息输入框及其控件；
- 在面板中报告探针占用、连接中、不可用、缺少配置与探针扫描错误。

带有单项目旧字段（`jlinkDevice`、`jlinkInterface`、`jlinkSpeed`、`jlinkSerial`、`jlinkRttMode`、`jlinkRttAddress`、`jlinkRttSearchRanges`、`svdPath`）的旧保存设置会迁移为一个项目配置。

保存会写入活动的 `jlink-config` 设置命名空间（易失字段）。Host 会协调已打开的会话、分配探针并只重载受影响的 J-Link MCP 实例；当前调试连接会断开，探针会被重新获取。配置持久化在 profile 的 patch 层，不在插件包的文件中。

条件断点、观察点和命中后自动继续不保存在这里：AI 会在会话期间通过 `gdb_command` 发送这些 GDB 命令。

Host 把配置的 RTT 模式以 `JLINK_RTT_ADDR`（地址模式）、`JLINK_RTT_SEARCH_RANGES`（搜索范围模式）传给 MCP 实例，自动检测模式则两者都不传。租用到的探针序列号始终通过 `JLINK_SERIAL` 传入。

#### RTT Hub 与实时日志抽屉

每个活动会话都有一个由 Host 管理的 **RTT Hub**，它是该会话 GDB Server 私有 RTT telnet 端口的唯一读取者。Hub 持续把目标 RTT 环形缓冲区排空到有界的 4000 行宿主环形缓冲区，并把原始字节流分发给公共 RTT 端口上的各个独立下游客户端：

- `jlink-mcp` 的 RTT 工具通过 `JLINK_RTT_PORT` 连接公共端口；
- J-Link RTT Viewer 可用 **Existing Session** 模式连接到该会话的公共 RTT telnet 端口（默认 `--connection localport 19021`）；
- J-Link RTT Client 可用 `-rtttelnetport 19021` 连接该端口；
- DSH 的 **RTT 日志** 抽屉以较低的界面刷新频率轮询 Host RPC 通道 `/jlink-rtt`，从不持有上游 RTT 连接。

GDB Server 的 TCP 一侧使用 `JLINK_RTT_SERVER_PORT`（按 `public + 1000` 分配），而 `JLINK_RTT_PORT` 仍是由 RTT 工具和外部查看器使用的公共 Hub 端口。下游输入会转发到同一个上游 RTT 通道。日志抽屉只在宿主侧工作：关闭、暂停或隐藏页面都不会停止 Hub，也不会额外消耗一份目标 RTT 输出。

## MCP 工具

会话本地 `jlink` 命名空间下提供 48 个工具，覆盖：

- J-Link GDB Server 生命周期、持久 GDB 会话与 `gdb_command`（条件断点、观察点、原始 GDB 表达式）、调用栈、局部变量与寄存器；
- 目标复位、暂停、继续、单指令步进、烧录与内存访问；
- RTT 日志、CMSIS-SVD 外设解码与 Cortex-M 故障诊断。

工具以 `toolLoading: on-demand` 注册；选择了配置的会话先用 `mcp__jlink__load_tools` 加载所需工具，再调用例如 `mcp__jlink__check_setup` 或 `mcp__jlink__gdb_connect`。未选择配置的会话不会获得 J-Link MCP 工具。

## 内置调试 skill

插件内嵌 `skills/jlink-mcp-debug/SKILL.md`，并在 Host 的 `skills` 服务可用时通过 `ctx.skills.register()` 注册。随后 DSH 的常规 skill 目录会在每个新会话的首次请求前通告一次 `jlink-mcp-debug`；当任务涉及 `mcp__jlink__*` 时，模型会用 `skill` 工具按需加载完整说明。无需项目本地的 `.dsh/skills` 文件，也无需额外的 skill 目录配置。`skills` 目录属于包 `files` 列表。内置说明不包含项目专用路径、ELF 文件或已验证的断点；这些内容按目标在插件设置或项目笔记中配置。

## 本机默认值

- `JLINK_INSTALL_DIR`：`C:\Program Files\SEGGER\JLink_V976a`
- 初始项目配置：`XMC4700-1536`，SWD，`4000 kHz`，RTT 为 **自动检测** 模式，序列号为空（第一个空闲探针）
- 基础端口：GDB Server `2331`、RTT `19021`、SWO `2332`
- GDB：Arm GNU Toolchain 15.2.Rel1 `D:\tool\arm-gnu-toolchain-15.2.rel1-mingw-w64-i686-arm-none-eabi\bin\arm-none-eabi-gdb.exe`（GDB 16.3.90，build arm-15.86），不依赖 S32DS 与 DAVE。

服务端以 `jlink-mcp@0.8.0` 存放在 `runtime/jlink-mcp/`，依赖树由 `package-lock.json` 锁定；随附的 standalone 入口额外带有一处本地 RTT 搜索范围补丁。它读取 `JLINK_RTT_SEARCH_RANGES`，通过 `SetRTTSearchRanges` 把范围应用到 GDB Server，再用 `SetRTTAddr 0` 重新开始控制块扫描。上游包本身不支持搜索范围。服务端由 `node` 通过 stdio 启动，入口为 `runtime/jlink-mcp/node_modules/jlink-mcp/out/mcp/standalone.js`；运行时既不使用 `npx`，也不访问 npm registry。仍然需要 Node.js 18+。standalone 路径相对于插件入口解析，因此插件包可以安装到其他目录。npm 包及其依赖为 MIT/开源；SEGGER J-Link Software and Documentation Pack 与 GDB 仍是独立的前置条件。

## 限制

- 需要专有的 SEGGER J-Link Software and Documentation Pack 与物理 J-Link 探针；插件包本身不包含硬件相关代码。
- 探针枚举使用 `ShowEmuList`，只列出已连接的 J-Link 调试器，不连接目标。多个探针可同时租用，但同一探针同一时间只服务一个调试会话。
- 探针枚举已用两支连接的 J-Link 探针验证。会话级 MCP 挂载与工具注册在没有目标硬件的情况下验证过；实际的目标调试（复位、烧录、断点、RTT 与 GDB 桥接）尚未在硬件上验证。本地搜索范围补丁只通过了语法检查，尚未针对探针测试。
- 断点会暂停 CPU；连续日志请使用 RTT。
