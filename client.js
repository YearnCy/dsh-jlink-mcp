/*
 * J-Link MCP configuration page, per-session project selector and right-sidebar panel.
 *
 * Registered on the bundle page and on the `jlink-config` row page of
 * @local/dsh-jlink-mcp. Values come from the Host settings namespace
 * `jlink-config`: global machine settings, a list of project profiles and
 * per-session profile selections. The Host allocates a connected J-Link probe
 * and mounts the MCP client instance for each session that selects a profile.
 * The right-sidebar tab summarizes the current session's profile, runtime
 * status and global GDB, with an expandable full configuration editor.
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-jlink-mcp',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const ReactDOM = require('react-dom');
    const BUNDLE = '@local/dsh-jlink-mcp';
    const SETTINGS_ID = 'jlink-config';
    const NS = 'jlinkMcpConfig';
    const SIDEBAR_ID = '@local/dsh-jlink-mcp/sidebar';
    const SIDEBAR_KIND = 'jlink-mcp-config';
    const RTT_RPC_CHANNEL = '/jlink-rtt';
    const rttPanelStates = new Map();

    function rttPanelState(sessionId) {
      const key = String(sessionId ?? '');
      let entry = rttPanelStates.get(key);
      if (!entry) {
        entry = { open: false, listeners: new Set() };
        rttPanelStates.set(key, entry);
      }
      return entry;
    }

    function subscribeRttPanel(sessionId, listener) {
      const entry = rttPanelState(sessionId);
      entry.listeners.add(listener);
      return () => { entry.listeners.delete(listener); };
    }

    function getRttPanelOpen(sessionId) {
      return rttPanelState(sessionId).open;
    }

    function setRttPanelOpen(sessionId, open) {
      const entry = rttPanelState(sessionId);
      if (entry.open === open) return;
      entry.open = open;
      for (const listener of [...entry.listeners]) listener();
    }

    function JLinkIcon(props) {
      const size = (props && props.size) || 18;
      return h('svg', {
        viewBox: '0 0 36 36',
        width: size,
        height: size,
        fill: 'none',
        'aria-hidden': true,
      }, [
        h('path', { key: 'trace', d: 'M4 22H8L11 11L15 27L18 22H21.5', stroke: 'currentColor', strokeWidth: 2.8, strokeLinecap: 'round', strokeLinejoin: 'round' }),
        h('path', { key: 'tail', d: 'M29.5 22H32', stroke: 'currentColor', strokeWidth: 2.8, strokeLinecap: 'round' }),
        h('circle', { key: 'dot', cx: 25.5, cy: 22, r: 3.4, fill: '#F59E0B' }),
      ]);
    }

    const ZH = {
      summary: '{iface} · {speed} kHz · {device}',
      intro: '全局设置适用于整台电脑；项目配置按芯片/调试目标分别保存。每个对话在右侧栏 J-Link 面板选择自己的项目配置，Host 会在连接时占用对应的 J-Link 探针。',
      loading: '正在读取 J-Link 配置…',
      unavailable: 'J-Link 配置暂不可用。请确认插件已启用并且 Host 设置服务已就绪。',
      readOnly: '当前设置文档为只读，无法保存。',
      groupGlobal: '全局设置',
      groupGlobalDesc: '与具体项目无关的本机设置：J-Link 软件目录、GDB 程序、基础端口和等待上限。多个探针同时工作时，Host 会从这些基础端口自动分配互不冲突的端口。',
      groupProjects: '项目与芯片配置',
      groupProjectsDesc: '每个项目保存自己的目标芯片、接口、速率、RTT 控制块、探针序列号和 CMSIS-SVD 文件。探针序列号留空时自动占用一个空闲 J-Link；同一探针同一时间只供一个会话调试。',
      groupProjectEdit: '当前编辑的项目配置',
      label_jlinkInstallDir: 'J-Link 安装目录',
      hint_jlinkInstallDir: '包含 JLink.exe 和 JLinkGDBServerCL.exe 的目录。',
      label_jlinkGdbPort: 'GDB Server 基础端口',
      hint_jlinkGdbPort: '默认 2331；同时运行多个探针实例时，Host 会在此基础上顺延分配。',
      label_jlinkRttPort: 'RTT telnet 基础端口',
      hint_jlinkRttPort: '默认 19021；同时运行多个探针实例时，Host 会在此基础上顺延分配。',
      label_jlinkSwoPort: 'SWO telnet 基础端口',
      hint_jlinkSwoPort: '默认 2332；同时运行多个探针实例时，Host 会在此基础上顺延分配。',
      label_gdbPath: 'GDB 程序',
      hint_gdbPath: 'arm-none-eabi-gdb 或 gdb-multiarch 的完整路径。留空则使用 PATH 中的 arm-none-eabi-gdb。',
      label_toolCallTimeoutMs: '单次工具等待上限（毫秒）',
      hint_toolCallTimeoutMs: '限制一次 MCP 工具调用等待多久，例如 gdb_command 等待命中断点或继续执行。默认 60000。',
      label_startupTimeoutMs: '服务启动超时（毫秒）',
      hint_startupTimeoutMs: '等待单个会话的 J-Link MCP 服务完成首次连接的时间，默认 180000。',
      label_jlinkDevice: '目标设备',
      hint_jlinkDevice: '填写与芯片型号完全一致的 J-Link 设备名；可在 SEGGER 支持设备页面、JLinkGDBServerCL / J-Link Commander 的设备选择列表里查询，或在调试会话中调用 search_devices 按厂商、型号搜索。',
      label_jlinkInterface: '调试接口',
      hint_jlinkInterface: 'SWD 使用两根信号线；目标板只引出 JTAG 或需要多核调试时选 JTAG。',
      label_jlinkSpeed: '时钟速率（kHz）',
      hint_jlinkSpeed: 'SWD/JTAG 时钟，常用 4000；线缆较长或信号质量差时降低，例如 1000。',
      label_jlinkSerial: '探针序列号',
      hint_jlinkSerial: '留空自动占用一个空闲 J-Link；电脑接入多个探针时填写序列号可固定使用指定探针。',
      label_jlinkRttAddress: 'RTT 控制块地址',
      label_jlinkRttSearchRanges: 'RTT 控制块搜索范围',
      label_svdPath: 'CMSIS-SVD 文件',
      hint_svdPath: '可选，SVD 或 XML 文件的完整路径，用于外设寄存器按位域解码。',
      label_rttControlBlock: 'RTT 控制块',
      rttModeAuto: '自动检测',
      rttModeAddress: '指定地址',
      rttModeRange: '搜索范围',
      hint_jlinkRttMode_auto: 'J-Link 自动查找 RTT 控制块，不需要填写地址或范围；复位或烧录后可能无法自动恢复采集。',
      hint_jlinkRttMode_address: '输入 RTT 控制块的地址，通常是固件中 _SEGGER_RTT 符号的地址，例如 0x20000000。复位或烧录后按此地址重新开始采集。',
      hint_jlinkRttMode_range: '输入一个或多个 RTT 控制块可能所在的地址范围。语法：<起始地址 [十六进制]> <范围大小>[, <另一个起始地址> <范围大小>, ...] 示例：0x10000000 0x1000, 0x20000000 0x1000。',
      label_profileName: '项目名称',
      hint_profileName: '用于在设置页和右侧栏 J-Link 面板里区分不同项目或芯片。',
      choose: '选择',
      choosing: '选择中…',
      chooseAria: '选择{label}',
      errPickUnavailable: '当前环境无法打开目录选择器，请手动填写路径。',
      errPickFileUnavailable: '当前页面无法取得所选文件的完整路径，请在 DeepSeek Harness 桌面应用中选择，或手动填写路径。',
      errPickFailed: '选择路径失败：',
      errRequired: '此项不能为空。',
      errInterface: '请选择 SWD 或 JTAG。',
      errSpeed: '请输入 1 到 100000 之间的整数。',
      errPort: '请输入 1 到 65535 之间的整数。',
      errTimeout: '请输入 1000 到 3600000 之间的整数。',
      errRttAddr: '请输入十进制或 0x 开头的十六进制地址。',
      errRttAddrRequired: '请选择自动检测或搜索范围，或输入 RTT 控制块地址。',
      errRttRange: '请按“起始地址 范围大小”的格式填写一个或多个范围，多个范围用逗号分隔，例如 0x10000000 0x1000, 0x20000000 0x1000。',
      errRttRangeRequired: '请选择自动检测或指定地址，或输入至少一个搜索范围。',
      errSave: '保存失败：',
      save: '保存并应用',
      saving: '正在保存…',
      discard: '撤销修改',
      footerHint: '保存后，已打开会话的 J-Link 实例会按新配置重新分配探针并重启；当前调试连接会断开。',
      noticeSaved: '已保存并提交；Host 会按新配置重新分配探针并加载 J-Link 服务，当前调试连接会断开。',
      noticeInvalid: '请先修正标出的字段。',
      noticeRejected: '保存被拒绝，设置可能已在别处更新；你的修改仍保留，可再次保存。',
      projects: '项目配置',
      addProfile: '新增项目',
      duplicateProfile: '复制当前',
      removeProfile: '删除当前',
      editProfile: '编辑',
      profileEmpty: '还没有项目配置，点击“新增项目”创建。',
      profileCount: '共 {count} 个项目配置',
      probeScan: '刷新探针',
      probeScanning: '正在扫描…',
      probesTitle: '已接入的 J-Link 探针',
      probesEmpty: '未检测到 J-Link 探针。',
      probeBusy: '使用中',
      probeFree: '空闲',
      probeScanError: '探针扫描失败：',
      profileSerialAuto: '自动',
      pickerTitle: 'J-Link 项目配置',
      pickerPlaceholder: '不使用 J-Link',
      pickerDisabled: '设置不可写',
      pickerStatusConnecting: '连接中',
      pickerStatusConnected: '已就绪',
      pickerStatusError: '不可用',
      pickerProbe: '探针 {serial}',
      sidebarTabTitle: 'J-Link',
      sidebarTitle: 'J-Link 调试',
      sidebarGuideDescription: '查看当前会话的 J-Link 项目、探针与连接状态，切换或修改配置',
      sidebarSessionHint: '当前会话使用的项目配置；修改后 Host 会重新分配探针并重启该会话的 J-Link 实例。',
      sidebarStatusOff: '未启用',
      sidebarStatusReady: '已就绪',
      sidebarStatusConnecting: '正在连接',
      sidebarStatusError: '不可用',
      sidebarNoProfile: '当前会话未启用 J-Link',
      sidebarNoProfileHint: '从上方选择项目配置后，Host 会为当前会话占用空闲探针并启动 J-Link MCP。',
      sidebarProfileMissing: '当前会话选择的项目配置已不存在',
      sidebarProbe: '探针',
      sidebarPorts: '端口 GDB / RTT / SWO',
      sidebarNotSet: '未设置',
      sidebarGlobalLine: '全局 GDB',
      sidebarShowEditor: '编辑配置',
      sidebarHideEditor: '收起编辑',
      sidebarEditorHint: '修改全局设置或项目列表并保存后，Host 会重新分配探针并重启相关 J-Link 实例。',
      sidebarRttLog: 'RTT 日志',
      sidebarRttLogTitle: '打开或关闭当前会话的 RTT 实时日志窗口',
      rttDockTitle: 'RTT 实时日志',
      rttDockPause: '暂停',
      rttDockResume: '继续',
      rttDockClear: '清空视图',
      rttDockClose: '关闭',
      rttDockWaiting: '等待 GDB Server',
      rttDockReady: 'RTT 已连接',
      rttDockInactive: '当前会话未启用 J-Link',
      rttDockEmpty: '暂无 RTT 日志。选择项目并启动调试会话后，固件的 vprintf 输出会显示在这里。',
      rttDockLines: '{count} 行',
      rttDockClients: '{count} 个下游',
      rttDockError: 'RTT Hub 不可用：',
    };

    const EN = {
      summary: '{iface} · {speed} kHz · {device}',
      intro: 'Global settings apply to this computer. Project profiles hold chip and debug-target settings. Each conversation selects its own project profile in the right-sidebar J-Link panel, and the Host acquires the matching J-Link probe when connecting.',
      loading: 'Reading J-Link settings…',
      unavailable: 'J-Link settings are unavailable. Check that the plugin is enabled and the Host settings service is ready.',
      readOnly: 'The settings document is read-only; changes cannot be saved.',
      groupGlobal: 'Global settings',
      groupGlobalDesc: 'Machine-wide settings independent of a project: J-Link software directory, GDB executable, base ports and wait limits. When several probes run at once, the Host allocates non-conflicting ports starting from these base values.',
      groupProjects: 'Projects and chips',
      groupProjectsDesc: 'Each project stores its target device, interface, speed, RTT control block, probe serial and CMSIS-SVD file. Leave the probe serial empty to acquire a free J-Link automatically; one probe serves only one debugging session at a time.',
      groupProjectEdit: 'Editing project profile',
      label_jlinkInstallDir: 'J-Link installation directory',
      hint_jlinkInstallDir: 'Directory containing JLink.exe and JLinkGDBServerCL.exe.',
      label_jlinkGdbPort: 'GDB Server base port',
      hint_jlinkGdbPort: 'Default 2331. When several probe instances run at once, the Host allocates ports from this base.',
      label_jlinkRttPort: 'RTT telnet base port',
      hint_jlinkRttPort: 'Default 19021. When several probe instances run at once, the Host allocates ports from this base.',
      label_jlinkSwoPort: 'SWO telnet base port',
      hint_jlinkSwoPort: 'Default 2332. When several probe instances run at once, the Host allocates ports from this base.',
      label_gdbPath: 'GDB executable',
      hint_gdbPath: 'Full path to arm-none-eabi-gdb or gdb-multiarch. Leave empty to use arm-none-eabi-gdb from PATH.',
      label_toolCallTimeoutMs: 'Tool wait limit (ms)',
      hint_toolCallTimeoutMs: 'Maximum time one MCP tool call may wait, such as gdb_command waiting for a breakpoint or for execution to continue. Default 60000.',
      label_startupTimeoutMs: 'Server startup timeout (ms)',
      hint_startupTimeoutMs: 'Time allowed for one session’s J-Link MCP server to make its first connection. Default 180000.',
      label_jlinkDevice: 'Target device',
      hint_jlinkDevice: 'Enter the J-Link device name that exactly matches the chip. Look it up on SEGGER’s Supported Devices page or in the device chooser of JLinkGDBServerCL / J-Link Commander, or call search_devices in a debug session to search by vendor or part number.',
      label_jlinkInterface: 'Debug interface',
      hint_jlinkInterface: 'SWD uses two signal wires; choose JTAG when the board only exposes JTAG or needs multi-core debugging.',
      label_jlinkSpeed: 'Clock speed (kHz)',
      hint_jlinkSpeed: 'SWD/JTAG clock, commonly 4000. Lower it for long cables or poor signal quality, for example 1000.',
      label_jlinkSerial: 'Probe serial number',
      hint_jlinkSerial: 'Leave empty to acquire a free J-Link automatically; set a serial to pin this project to one connected probe.',
      label_jlinkRttAddress: 'RTT control block address',
      label_jlinkRttSearchRanges: 'RTT control block search ranges',
      label_svdPath: 'CMSIS-SVD file',
      hint_svdPath: 'Optional full path to an SVD or XML file for decoding peripheral register fields.',
      label_rttControlBlock: 'RTT control block',
      rttModeAuto: 'Auto detection',
      rttModeAddress: 'Address',
      rttModeRange: 'Search range',
      hint_jlinkRttMode_auto: 'J-Link locates the RTT control block automatically; no address or range is needed. After a reset or flash it may not be able to recover collection automatically.',
      hint_jlinkRttMode_address: 'Address of the RTT control block, usually the firmware symbol _SEGGER_RTT, for example 0x20000000. Collection restarts at this address after a reset or flash.',
      hint_jlinkRttMode_range: 'Enter one or more address ranges where the RTT control block may be located. Syntax: <RangeStart [Hex]> <RangeSize>[, <Range1Start [Hex]> <RangeSize>, ...]. Example: 0x10000000 0x1000, 0x20000000 0x1000.',
      label_profileName: 'Project name',
      hint_profileName: 'Shown in settings and in the per-session picker to tell projects or chips apart.',
      choose: 'Choose',
      choosing: 'Choosing…',
      chooseAria: 'Choose {label}',
      errPickUnavailable: 'A folder chooser is unavailable here. Enter the path manually.',
      errPickFileUnavailable: 'This page cannot read the full path of the selected file. Choose it in the DeepSeek Harness desktop app or enter the path manually.',
      errPickFailed: 'Could not choose a path: ',
      errRequired: 'This field is required.',
      errInterface: 'Choose SWD or JTAG.',
      errSpeed: 'Enter a whole number from 1 to 100000.',
      errPort: 'Enter a whole number from 1 to 65535.',
      errTimeout: 'Enter a whole number from 1000 to 3600000.',
      errRttAddr: 'Enter a decimal or 0x-prefixed hexadecimal address.',
      errRttAddrRequired: 'Choose auto detection or search range, or enter the RTT control block address.',
      errRttRange: 'Enter one or more "start size" ranges separated by commas, for example 0x10000000 0x1000, 0x20000000 0x1000.',
      errRttRangeRequired: 'Choose auto detection or address, or enter at least one search range.',
      errSave: 'Save failed: ',
      save: 'Save and apply',
      saving: 'Saving…',
      discard: 'Discard changes',
      footerHint: 'Saving reallocates probes and reloads J-Link instances for open sessions; current debug connections drop.',
      noticeSaved: 'Saved and submitted. The Host is reallocating probes and reloading J-Link instances with the new settings; current debug connections drop.',
      noticeInvalid: 'Fix the highlighted fields first.',
      noticeRejected: 'The save was rejected; the settings may have changed elsewhere. Your edits are kept and can be saved again.',
      projects: 'Project profiles',
      addProfile: 'Add project',
      duplicateProfile: 'Duplicate current',
      removeProfile: 'Delete current',
      editProfile: 'Edit',
      profileEmpty: 'No project profiles yet. Click “Add project” to create one.',
      profileCount: '{count} project profiles',
      probeScan: 'Refresh probes',
      probeScanning: 'Scanning…',
      probesTitle: 'Connected J-Link probes',
      probesEmpty: 'No J-Link probes detected.',
      probeBusy: 'in use',
      probeFree: 'free',
      probeScanError: 'Probe scan failed: ',
      profileSerialAuto: 'Auto',
      pickerTitle: 'J-Link project profile',
      pickerPlaceholder: 'J-Link off',
      pickerDisabled: 'Settings are read-only',
      pickerStatusConnecting: 'connecting',
      pickerStatusConnected: 'ready',
      pickerStatusError: 'unavailable',
      pickerProbe: 'Probe {serial}',
      sidebarTabTitle: 'J-Link',
      sidebarTitle: 'J-Link debugging',
      sidebarGuideDescription: 'See the current session’s J-Link project, probe and connection status, then switch or edit the configuration',
      sidebarSessionHint: 'Project profile for this session. After edits, the Host reallocates probes and restarts this session’s J-Link instance.',
      sidebarStatusOff: 'Off',
      sidebarStatusReady: 'Ready',
      sidebarStatusConnecting: 'Connecting',
      sidebarStatusError: 'Unavailable',
      sidebarNoProfile: 'J-Link is off for this session',
      sidebarNoProfileHint: 'Choose a project profile above and the Host will lease a free probe and start J-Link MCP for this session.',
      sidebarProfileMissing: 'The project profile selected for this session no longer exists',
      sidebarProbe: 'Probe',
      sidebarPorts: 'Ports GDB / RTT / SWO',
      sidebarNotSet: 'Not set',
      sidebarGlobalLine: 'Global GDB',
      sidebarShowEditor: 'Edit config',
      sidebarHideEditor: 'Hide editor',
      sidebarEditorHint: 'After saving global settings or project profiles, the Host reallocates probes and restarts affected J-Link instances.',
      sidebarRttLog: 'RTT log',
      sidebarRttLogTitle: 'Open or close the live RTT log window for this session',
      rttDockTitle: 'Live RTT log',
      rttDockPause: 'Pause',
      rttDockResume: 'Resume',
      rttDockClear: 'Clear view',
      rttDockClose: 'Close',
      rttDockWaiting: 'Waiting for GDB Server',
      rttDockReady: 'RTT connected',
      rttDockInactive: 'J-Link is off for this session',
      rttDockEmpty: 'No RTT output yet. Select a project and start a debug session; the firmware vprintf output will appear here.',
      rttDockLines: '{count} lines',
      rttDockClients: '{count} clients',
      rttDockError: 'RTT Hub unavailable: ',
    };

    const GLOBAL_FIELDS = {
      jlinkInstallDir: { kind: 'text', pick: 'directory' },
      gdbPath: { kind: 'text', pick: 'file' },
      jlinkGdbPort: { kind: 'number', min: 1, max: 65535, step: 1 },
      jlinkRttPort: { kind: 'number', min: 1, max: 65535, step: 1 },
      jlinkSwoPort: { kind: 'number', min: 1, max: 65535, step: 1 },
      toolCallTimeoutMs: { kind: 'number', min: 1000, max: 3600000, step: 1 },
      startupTimeoutMs: { kind: 'number', min: 1000, max: 3600000, step: 1 },
    };
    const GLOBAL_KEYS = Object.keys(GLOBAL_FIELDS);

    const PROFILE_FIELDS = {
      name: { kind: 'text' },
      device: { kind: 'text' },
      interface: { kind: 'select', options: ['SWD', 'JTAG'] },
      speed: { kind: 'number', min: 1, max: 100000, step: 1 },
      serial: { kind: 'text' },
      svdPath: { kind: 'text', pick: 'file', accept: '.svd,.xml' },
    };

    const RTT_MODES = ['auto', 'address', 'range'];

    const CSS = `
.dsh-jlink-cfg { display: flex; flex-direction: column; gap: 24px; color: var(--dsw-alias-label-primary); }
.dsh-jlink-cfg-intro { margin: 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); }
.dsh-jlink-cfg-group { display: flex; flex-direction: column; gap: 6px; }
.dsh-jlink-cfg-group-title { margin: 0; font-size: 14px; font-weight: 500; line-height: 20px; color: var(--dsw-alias-label-primary); }
.dsh-jlink-cfg-group-desc { margin: 0 0 4px; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); }
.dsh-jlink-cfg-panel { padding: 0 16px; border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-module-platform); }
.dsh-jlink-cfg-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); column-gap: 16px; }
.dsh-jlink-cfg-field { display: flex; flex-direction: column; gap: 6px; padding: 12px 0; min-width: 0; }
.dsh-jlink-cfg-label { font-size: 13px; font-weight: 500; line-height: 1.5; color: var(--dsw-alias-label-primary); }
.dsh-jlink-cfg-input { box-sizing: border-box; width: 100%; height: 34px; padding: 0 10px; border: 0.5px solid var(--dsw-alias-border-l4); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-layer-3); color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; line-height: 1.5; }
.dsh-jlink-cfg-input::placeholder { color: var(--dsw-alias-label-tertiary); }
.dsh-jlink-cfg-input:focus-visible { outline: none; border-color: var(--dsw-alias-state-business-primary); }
.dsh-jlink-cfg-input[aria-invalid="true"] { border-color: var(--dsw-alias-state-error-primary); }
.dsh-jlink-cfg-input:disabled { color: var(--dsw-alias-label-tertiary); cursor: default; }
.dsh-jlink-cfg-rtt { gap: 8px; }
.dsh-jlink-cfg-modes { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 16px; min-height: 34px; }
.dsh-jlink-cfg-mode { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; line-height: 1.5; color: var(--dsw-alias-label-primary); cursor: pointer; }
.dsh-jlink-cfg-mode input { width: 15px; height: 15px; margin: 0; accent-color: var(--dsw-alias-state-business-primary); cursor: pointer; }
.dsh-jlink-cfg-mode input:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; }
.dsh-jlink-cfg-mode input:disabled { cursor: default; }
.dsh-jlink-cfg-mode:has(input:disabled) { color: var(--dsw-alias-label-tertiary); cursor: default; }
.dsh-jlink-cfg-path { display: flex; align-items: center; gap: 8px; min-width: 0; }
.dsh-jlink-cfg-path .dsh-jlink-cfg-input { flex: 1 1 auto; min-width: 0; }
.dsh-jlink-cfg-pick { flex: 0 0 auto; height: 34px; padding: 0 12px; white-space: nowrap; }
.dsh-jlink-cfg-hint { margin: 0; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-tertiary); }
.dsh-jlink-cfg-error { margin: 0; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-state-error-primary); }
.dsh-jlink-cfg-foot { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.dsh-jlink-cfg-status { flex: 1 1 220px; min-width: 0; margin: 0; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-tertiary); }
.dsh-jlink-cfg-status[data-kind="ok"] { color: var(--dsw-alias-state-success-primary); }
.dsh-jlink-cfg-status[data-kind="error"] { color: var(--dsw-alias-state-error-primary); }
.dsh-jlink-cfg-actions { display: flex; gap: 8px; justify-content: flex-end; margin-left: auto; flex-wrap: wrap; }
.dsh-jlink-cfg-btn { height: 32px; padding: 0 14px; border: 0.5px solid var(--dsw-alias-border-l4); border-radius: var(--dsw-radius-md); background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; font-weight: 500; cursor: pointer; }
.dsh-jlink-cfg-btn:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
.dsh-jlink-cfg-btn-primary { border-color: transparent; background: var(--dsw-alias-button-primary-fill); color: var(--dsw-alias-label-primary-foreground); }
.dsh-jlink-cfg-btn-primary:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover); }
.dsh-jlink-cfg-btn:disabled { opacity: 0.45; cursor: default; }
.dsh-jlink-cfg-btn:focus-visible { outline: none; border-color: var(--dsw-alias-state-business-primary); }
.dsh-jlink-cfg-note { margin: 0; font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-secondary); }
.dsh-jlink-cfg-profiles { display: flex; flex-direction: column; gap: 6px; padding: 12px 0 4px; }
.dsh-jlink-cfg-profile-row { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border: 0.5px solid var(--dsw-alias-border-l4); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-layer-3); }
.dsh-jlink-cfg-profile-row[data-active="true"] { border-color: var(--dsw-alias-state-business-primary); }
.dsh-jlink-cfg-profile-main { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; gap: 2px; border: 0; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; padding: 0; }
.dsh-jlink-cfg-profile-name { font-size: 13px; font-weight: 500; line-height: 1.4; overflow-wrap: anywhere; }
.dsh-jlink-cfg-profile-meta { font-size: 12px; line-height: 1.4; color: var(--dsw-alias-label-tertiary); overflow-wrap: anywhere; }
.dsh-jlink-cfg-toolbar { display: flex; gap: 8px; flex-wrap: wrap; padding: 8px 0 12px; }
.dsh-jlink-cfg-probes { display: flex; flex-direction: column; gap: 6px; padding: 12px 0 4px; }
.dsh-jlink-cfg-probes-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.dsh-jlink-cfg-probe-list { display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dsh-jlink-cfg-probe { display: inline-flex; align-items: center; gap: 6px; }
.dsh-jlink-cfg-probe-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--dsw-alias-state-success-primary); flex: none; }
.dsh-jlink-cfg-probe-dot[data-busy="true"] { background: var(--dsw-alias-state-error-primary); }
.dsh-jlink-cfg-subpanel { margin: 4px 0 14px; padding: 0 12px; border: 0.5px solid var(--dsw-alias-border-l4); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-layer-3); }
@media (max-width: 560px) { .dsh-jlink-cfg-grid { grid-template-columns: minmax(0, 1fr); } }
`;

    function newProfileId() {
      return 'profile-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
    }

    function normalizeRttMode(mode, address) {
      const raw = String(mode ?? '').trim().toLowerCase();
      if (raw === 'searchrange' || raw === 'search-range' || raw === 'search_ranges') return 'range';
      if (RTT_MODES.includes(raw)) return raw;
      return String(address ?? '').trim() !== '' ? 'address' : 'auto';
    }

    function normalizeRttSearchRanges(value) {
      const raw = String(value ?? '').trim();
      if (raw === '') return '';
      const ranges = [];
      for (const part of raw.split(',')) {
        const tokens = part.trim().split(/\s+/);
        if (tokens.length !== 2) return '';
        if (!tokens.every((token) => /^(0[xX][0-9a-fA-F]+|\d+)$/.test(token))) return '';
        const start = Number(tokens[0]);
        const size = Number(tokens[1]);
        if (!Number.isSafeInteger(start) || !Number.isSafeInteger(size) || start < 0 || size <= 0 || start + size > Number.MAX_SAFE_INTEGER) return '';
        ranges.push(tokens[0] + ' ' + tokens[1]);
      }
      return ranges.join(', ');
    }

    function parseJson(text, fallback) {
      try {
        const value = JSON.parse(String(text ?? ''));
        return value === null || value === undefined ? fallback : value;
      } catch {
        return fallback;
      }
    }

    function profilesFromValue(value) {
      const legacyAddress = String(value && value.jlinkRttAddress ? value.jlinkRttAddress : '').trim();
      const legacy = {
        jlinkDevice: String(value && value.jlinkDevice ? value.jlinkDevice : '').trim() || 'XMC4700-1536',
        jlinkInterface: String(value && value.jlinkInterface ? value.jlinkInterface : 'SWD') === 'JTAG' ? 'JTAG' : 'SWD',
        jlinkSpeed: Number(value && value.jlinkSpeed) || 4000,
        jlinkSerial: String(value && value.jlinkSerial ? value.jlinkSerial : '').trim(),
        jlinkRttMode: normalizeRttMode(value && value.jlinkRttMode, legacyAddress),
        jlinkRttAddress: legacyAddress,
        jlinkRttSearchRanges: String(value && value.jlinkRttSearchRanges ? value.jlinkRttSearchRanges : '').trim(),
        svdPath: String(value && value.svdPath ? value.svdPath : '').trim(),
      };
      const parsed = parseJson(value && value.jlinkProfiles ? value.jlinkProfiles : '', null);
      let list = Array.isArray(parsed) ? parsed : [];
      if (list.length === 0) {
        list = [{
          id: 'default',
          name: legacy.jlinkDevice,
          device: legacy.jlinkDevice,
          interface: legacy.jlinkInterface,
          speed: legacy.jlinkSpeed,
          serial: legacy.jlinkSerial,
          rttMode: legacy.jlinkRttMode,
          rttAddress: legacy.jlinkRttAddress,
          rttSearchRanges: legacy.jlinkRttSearchRanges,
          svdPath: legacy.svdPath,
        }];
      }
      return list.map((raw, index) => {
        const item = raw && typeof raw === 'object' ? raw : {};
        const device = String(item.device ?? '').trim();
        const rttAddress = String(item.rttAddress ?? '').trim();
        return {
          id: String(item.id ?? '').trim() || `profile-${index + 1}`,
          name: String(item.name ?? '').trim() || device || `Project ${index + 1}`,
          device,
          interface: String(item.interface ?? '').toUpperCase() === 'JTAG' ? 'JTAG' : 'SWD',
          speed: String(Number(item.speed) > 0 ? Number(item.speed) : 4000),
          serial: String(item.serial ?? '').trim(),
          rttMode: normalizeRttMode(item.rttMode, rttAddress),
          rttAddress,
          rttSearchRanges: String(item.rttSearchRanges ?? '').trim(),
          svdPath: String(item.svdPath ?? '').trim(),
        };
      });
    }

    function draftFrom(value) {
      const draft = {};
      for (const key of GLOBAL_KEYS) {
        const raw = value ? value[key] : undefined;
        draft[key] = raw === undefined || raw === null ? '' : String(raw);
      }
      return draft;
    }

    function validateGlobal(draft) {
      const errors = {};
      const text = (key) => String(draft[key] ?? '').trim();
      const int = (key) => {
        const raw = String(draft[key] ?? '').trim();
        return /^-?\d+$/.test(raw) ? Number(raw) : Number.NaN;
      };
      if (text('jlinkInstallDir') === '') errors.jlinkInstallDir = 'errRequired';
      for (const key of ['jlinkGdbPort', 'jlinkRttPort', 'jlinkSwoPort']) {
        const port = int(key);
        if (!Number.isInteger(port) || port < 1 || port > 65535) errors[key] = 'errPort';
      }
      for (const key of ['toolCallTimeoutMs', 'startupTimeoutMs']) {
        const timeout = int(key);
        if (!Number.isInteger(timeout) || timeout < 1000 || timeout > 3600000) errors[key] = 'errTimeout';
      }
      return errors;
    }

    function validateProfile(profile) {
      const errors = {};
      const text = (key) => String(profile[key] ?? '').trim();
      if (text('name') === '') errors.name = 'errRequired';
      if (text('device') === '') errors.device = 'errRequired';
      if (profile.interface !== 'SWD' && profile.interface !== 'JTAG') errors.interface = 'errInterface';
      const speed = Number(String(profile.speed ?? '').trim());
      if (!Number.isInteger(speed) || speed < 1 || speed > 100000) errors.speed = 'errSpeed';
      const mode = normalizeRttMode(profile.rttMode, profile.rttAddress);
      if (mode === 'address') {
        const address = text('rttAddress');
        const parsed = Number(address);
        if (address === '') errors.rttAddress = 'errRttAddrRequired';
        else if (!/^(0[xX][0-9a-fA-F]+|\d+)$/.test(address) || !Number.isSafeInteger(parsed) || parsed < 0) errors.rttAddress = 'errRttAddr';
      } else if (mode === 'range') {
        const ranges = text('rttSearchRanges');
        if (ranges === '') errors.rttSearchRanges = 'errRttRangeRequired';
        else if (normalizeRttSearchRanges(ranges) === '') errors.rttSearchRanges = 'errRttRange';
      }
      return errors;
    }

    function validateProfiles(profiles) {
      const byId = {};
      for (const profile of profiles) {
        const errors = validateProfile(profile);
        if (Object.keys(errors).length > 0) byId[profile.id] = errors;
      }
      return byId;
    }

    function cleanProfiles(profiles) {
      return profiles.map((profile) => {
        const mode = normalizeRttMode(profile.rttMode, profile.rttAddress);
        const ranges = normalizeRttSearchRanges(profile.rttSearchRanges);
        return {
          id: profile.id,
          name: String(profile.name ?? '').trim(),
          device: String(profile.device ?? '').trim(),
          interface: profile.interface === 'JTAG' ? 'JTAG' : 'SWD',
          speed: Number(String(profile.speed ?? '').trim()),
          serial: String(profile.serial ?? '').trim(),
          rttMode: mode,
          rttAddress: String(profile.rttAddress ?? '').trim(),
          rttSearchRanges: ranges || String(profile.rttSearchRanges ?? '').trim(),
          svdPath: String(profile.svdPath ?? '').trim(),
        };
      });
    }

    function buildOps(draft, profiles) {
      const text = (key) => String(draft[key] ?? '').trim();
      const num = (key) => Number(String(draft[key] ?? '').trim());
      return [
        { op: 'set', path: ['jlinkInstallDir'], value: text('jlinkInstallDir') },
        { op: 'set', path: ['gdbPath'], value: text('gdbPath') },
        { op: 'set', path: ['jlinkGdbPort'], value: num('jlinkGdbPort') },
        { op: 'set', path: ['jlinkRttPort'], value: num('jlinkRttPort') },
        { op: 'set', path: ['jlinkSwoPort'], value: num('jlinkSwoPort') },
        { op: 'set', path: ['toolCallTimeoutMs'], value: num('toolCallTimeoutMs') },
        { op: 'set', path: ['startupTimeoutMs'], value: num('startupTimeoutMs') },
        { op: 'set', path: ['jlinkProfiles'], value: JSON.stringify(cleanProfiles(profiles)) },
      ];
    }

    function rttModeFromProfile(profile) {
      return normalizeRttMode(profile && profile.rttMode, profile && profile.rttAddress);
    }

    function sessionSelectionsFromValue(value) {
      const map = parseJson(value && value.jlinkSessionProfiles ? value.jlinkSessionProfiles : '{}', {});
      return map && typeof map === 'object' && !Array.isArray(map) ? map : {};
    }

    function workspaceSelectionsFromValue(value) {
      const map = parseJson(value && value.jlinkWorkspaceProfiles ? value.jlinkWorkspaceProfiles : '{}', {});
      return map && typeof map === 'object' && !Array.isArray(map) ? map : {};
    }

    function runtimeFromValue(value) {
      const raw = parseJson(value && value.jlinkRuntimeJson ? value.jlinkRuntimeJson : '{}', {});
      const volumes = raw && typeof raw === 'object' ? (raw.volumes || raw) : {};
      return {
        probes: Array.isArray(raw && raw.probes) ? raw.probes : (Array.isArray(volumes.probes) ? volumes.probes : []),
        leases: volumes.leases && typeof volumes.leases === 'object' ? volumes.leases : {},
        sessions: volumes.sessions && typeof volumes.sessions === 'object' ? volumes.sessions : {},
        scanError: raw && raw.scanError ? String(raw.scanError) : '',
        scannedAt: raw && raw.scannedAt ? Number(raw.scannedAt) : 0,
      };
    }

    function ConfigPanel(props) {
      const t = typeof props.t === 'function' ? props.t : typeof props.tt === 'function' ? props.tt : (key) => ZH[key] ?? key;
      const form = props.configForm || props.form;
      const subscribe = React.useCallback((callback) => form.subscribe(callback), [form]);
      const getSnapshot = React.useCallback(() => form.getSnapshot(), [form]);
      const snapshot = React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
      const [draft, setDraft] = React.useState(null);
      const [profiles, setProfiles] = React.useState([]);
      const [editingId, setEditingId] = React.useState('');
      const [dirty, setDirty] = React.useState(false);
      const [saving, setSaving] = React.useState(false);
      const [errors, setErrors] = React.useState({});
      const [profileErrors, setProfileErrors] = React.useState({});
      const [notice, setNotice] = React.useState(null);
      const [picking, setPicking] = React.useState(null);
      const [scanning, setScanning] = React.useState(false);
      const lastRevision = React.useRef(undefined);
      const fileInputRef = React.useRef(null);
      const pendingFileTarget = React.useRef(null);

      const revision = snapshot ? snapshot.revision : undefined;
      const status = snapshot ? snapshot.status : 'loading';
      React.useEffect(() => {
        if (status === 'ready' && snapshot && snapshot.value) {
          if (!dirty || lastRevision.current === undefined) {
            const nextProfiles = profilesFromValue(snapshot.value);
            setDraft(draftFrom(snapshot.value));
            setProfiles(nextProfiles);
            setEditingId((current) => nextProfiles.some((profile) => profile.id === current) ? current : (nextProfiles[0] ? nextProfiles[0].id : ''));
            setDirty(false);
            setErrors({});
            setProfileErrors({});
          }
          lastRevision.current = snapshot.revision;
        }
      }, [revision, status]);

      if (props.view === 'summary') {
        const v = snapshot && snapshot.value ? snapshot.value : {};
        const list = profilesFromValue(v);
        const p = list[0] || { interface: 'SWD', speed: 4000, device: '' };
        return h('span', null, t('summary', {
          iface: p.interface || 'SWD',
          speed: p.speed === undefined || p.speed === '' ? 4000 : p.speed,
          device: p.device || '',
        }));
      }

      if (!form) return h('p', { className: 'dsh-jlink-cfg-note' }, t('unavailable'));

      const disabled = saving || picking !== null || !snapshot || snapshot.writable === false;
      const runtime = runtimeFromValue(snapshot && snapshot.value);
      const editing = profiles.find((profile) => profile.id === editingId) || profiles[0] || null;

      const applyGlobalValue = (key, value) => {
        setDraft((prev) => ({ ...prev, [key]: value }));
        setDirty(true);
        setNotice(null);
        setErrors((prev) => {
          if (prev[key] === undefined) return prev;
          const next = { ...prev };
          delete next[key];
          return next;
        });
      };

      const updateProfile = (id, patch) => {
        setProfiles((prev) => prev.map((profile) => profile.id === id ? { ...profile, ...patch } : profile));
        setDirty(true);
        setNotice(null);
        setProfileErrors((prev) => {
          if (!prev[id]) return prev;
          const next = { ...prev, [id]: { ...prev[id] } };
          for (const key of Object.keys(patch)) {
            if (key === 'rttMode') {
              delete next[id].rttAddress;
              delete next[id].rttSearchRanges;
            } else {
              const errorKey = key === 'name' ? 'name' : key === 'device' ? 'device' : key === 'interface' ? 'interface' : key === 'speed' ? 'speed' : key;
              delete next[id][errorKey];
            }
          }
          if (Object.keys(next[id]).length === 0) delete next[id];
          return next;
        });
      };

      const addProfile = () => {
        const source = editing || profiles[0] || { device: 'XMC4700-1536', interface: 'SWD', speed: 4000, serial: '', rttMode: 'auto', rttAddress: '', rttSearchRanges: '', svdPath: '' };
        const id = newProfileId();
        const created = {
          id,
          name: (source.name ? source.name + ' 副本' : 'New project'),
          device: source.device || 'XMC4700-1536',
          interface: source.interface || 'SWD',
          speed: String(source.speed || 4000),
          serial: source.serial || '',
          rttMode: normalizeRttMode(source.rttMode, source.rttAddress),
          rttAddress: source.rttAddress || '',
          rttSearchRanges: source.rttSearchRanges || '',
          svdPath: source.svdPath || '',
        };
        setProfiles((prev) => [...prev, created]);
        setEditingId(id);
        setDirty(true);
        setNotice(null);
      };

      const duplicateProfile = () => {
        if (!editing) return;
        const id = newProfileId();
        setProfiles((prev) => [...prev, { ...editing, id, name: editing.name + ' 副本' }]);
        setEditingId(id);
        setDirty(true);
        setNotice(null);
      };

      const removeProfile = () => {
        if (!editing || profiles.length <= 1) return;
        const remaining = profiles.filter((profile) => profile.id !== editing.id);
        setProfiles(remaining);
        setProfileErrors((prev) => {
          if (!prev[editing.id]) return prev;
          const next = { ...prev };
          delete next[editing.id];
          return next;
        });
        setEditingId(remaining[0].id);
        setDirty(true);
        setNotice(null);
      };

      const onDiscard = () => {
        if (!snapshot || !snapshot.value || picking !== null) return;
        const nextProfiles = profilesFromValue(snapshot.value);
        setDraft(draftFrom(snapshot.value));
        setProfiles(nextProfiles);
        setEditingId((current) => nextProfiles.some((profile) => profile.id === current) ? current : (nextProfiles[0] ? nextProfiles[0].id : ''));
        setDirty(false);
        setErrors({});
        setProfileErrors({});
        setNotice(null);
        pendingFileTarget.current = null;
      };

      const onChoose = async (target) => {
        if (saving || picking !== null) return;
        setNotice(null);
        if (target.kind === 'global' && GLOBAL_FIELDS[target.key] && GLOBAL_FIELDS[target.key].pick === 'file') {
          const input = fileInputRef.current;
          if (!input) {
            setNotice({ kind: 'error', key: 'errPickFileUnavailable' });
            return;
          }
          pendingFileTarget.current = target;
          input.accept = GLOBAL_FIELDS[target.key].accept || '';
          input.click();
          return;
        }
        if (target.kind === 'profile') {
          const field = PROFILE_FIELDS[target.key];
          if (!field || field.pick !== 'file') return;
          const input = fileInputRef.current;
          if (!input) {
            setNotice({ kind: 'error', key: 'errPickFileUnavailable' });
            return;
          }
          pendingFileTarget.current = target;
          input.accept = field.accept || '';
          input.click();
          return;
        }
        let pick;
        const bridge = globalThis.__DSH_DIRECTORY_PICKER__;
        if (bridge && typeof bridge.pick === 'function') pick = () => bridge.pick();
        else if (typeof props.pickDirectory === 'function') pick = props.pickDirectory;
        if (!pick) {
          setNotice({ kind: 'error', key: 'errPickUnavailable' });
          return;
        }
        setPicking(target.key);
        try {
          const path = await pick();
          if (path === undefined) {
            setNotice({ kind: 'error', key: 'errPickUnavailable' });
          } else if (typeof path === 'string' && path.trim() !== '') {
            applyGlobalValue(target.key, path);
          }
        } catch (error) {
          setNotice({ kind: 'error', text: t('errPickFailed') + (error && error.message ? error.message : String(error)) });
        } finally {
          setPicking(null);
        }
      };

      const onFilePicked = (event) => {
        const input = event.target;
        const file = input.files && input.files[0];
        const target = pendingFileTarget.current;
        pendingFileTarget.current = null;
        if (!file || !target) {
          input.value = '';
          return;
        }
        let path = '';
        try {
          const bridge = globalThis.__DSH_HOST_PATHS__;
          if (!bridge || typeof bridge.pathFor !== 'function') {
            setNotice({ kind: 'error', key: 'errPickFileUnavailable' });
            return;
          }
          path = bridge.pathFor(file);
        } catch (error) {
          setNotice({ kind: 'error', text: t('errPickFailed') + (error && error.message ? error.message : String(error)) });
          return;
        } finally {
          input.value = '';
        }
        if (typeof path !== 'string' || path.trim() === '') {
          setNotice({ kind: 'error', key: 'errPickFileUnavailable' });
          return;
        }
        if (target.kind === 'global') applyGlobalValue(target.key, path);
        else updateProfile(target.id, { [target.key]: path });
      };

      const onSave = async () => {
        if (!draft || saving || picking !== null) return;
        const globalErrors = validateGlobal(draft);
        const nextProfileErrors = validateProfiles(profiles);
        setErrors(globalErrors);
        setProfileErrors(nextProfileErrors);
        if (Object.keys(globalErrors).length > 0 || Object.keys(nextProfileErrors).length > 0) {
          setNotice({ kind: 'error', key: 'noticeInvalid' });
          const firstGlobal = Object.keys(globalErrors)[0];
          if (!firstGlobal && Object.keys(nextProfileErrors).length > 0) {
            const firstProfileId = Object.keys(nextProfileErrors)[0];
            setEditingId(firstProfileId);
          }
          if (firstGlobal && typeof document !== 'undefined') {
            const element = document.getElementById('dsh-jlink-cfg-' + firstGlobal);
            if (element) {
              element.focus();
              if (typeof element.scrollIntoView === 'function') element.scrollIntoView({ block: 'nearest' });
            }
          }
          return;
        }
        setSaving(true);
        setNotice(null);
        try {
          const accepted = await form.mutate(buildOps(draft, profiles), snapshot.revision);
          if (accepted) {
            setDirty(false);
            setNotice({ kind: 'ok', key: 'noticeSaved' });
          } else {
            setNotice({ kind: 'error', key: 'noticeRejected' });
          }
        } catch (error) {
          setNotice({ kind: 'error', text: t('errSave') + (error && error.message ? error.message : String(error)) });
        } finally {
          setSaving(false);
        }
      };

      const scanProbes = async () => {
        if (!snapshot || scanning) return;
        setScanning(true);
        setNotice(null);
        try {
          const nonce = String(Date.now()) + '-' + Math.random().toString(36).slice(2, 6);
          let accepted = await form.mutate([{ op: 'set', path: ['jlinkProbeScanNonce'], value: nonce }], snapshot.revision);
          if (!accepted) {
            const latest = form.getSnapshot();
            if (latest && latest.status === 'ready') {
              accepted = await form.mutate([{ op: 'set', path: ['jlinkProbeScanNonce'], value: String(Date.now()) }], latest.revision);
            }
          }
        } catch (error) {
          setNotice({ kind: 'error', text: t('errSave') + (error && error.message ? error.message : String(error)) });
        } finally {
          setScanning(false);
        }
      };

      const renderGlobalField = (key) => {
        const field = GLOBAL_FIELDS[key];
        const id = 'dsh-jlink-cfg-' + key;
        const hintId = id + '-hint';
        const errorId = id + '-error';
        const value = draft ? draft[key] : '';
        const common = {
          id,
          name: key,
          value,
          disabled,
          'aria-invalid': errors[key] ? 'true' : undefined,
          'aria-describedby': errors[key] ? hintId + ' ' + errorId : hintId,
          'aria-errormessage': errors[key] ? errorId : undefined,
          className: 'dsh-jlink-cfg-input',
          onChange: (event) => applyGlobalValue(key, event.target.value),
        };
        const control = h('input', {
          ...common,
          type: field.kind === 'number' ? 'number' : 'text',
          inputMode: field.kind === 'number' ? 'numeric' : undefined,
          min: field.min,
          max: field.max,
          step: field.step,
          autoComplete: 'off',
          spellCheck: false,
        });
        const controlNode = field.pick
          ? h('div', { className: 'dsh-jlink-cfg-path' }, [
            control,
            h('button', {
              key: 'pick',
              type: 'button',
              className: 'dsh-jlink-cfg-btn dsh-jlink-cfg-pick',
              disabled,
              'aria-label': t('chooseAria', { label: t('label_' + key) }),
              onClick: () => { void onChoose({ kind: 'global', key }); },
            }, picking === key ? t('choosing') : t('choose')),
          ])
          : control;
        return h('div', { key, className: 'dsh-jlink-cfg-field' }, [
          h('label', { key: 'label', htmlFor: id, className: 'dsh-jlink-cfg-label' }, t('label_' + key)),
          controlNode,
          h('p', { key: 'hint', id: hintId, className: 'dsh-jlink-cfg-hint' }, t('hint_' + key)),
          errors[key] ? h('p', { key: 'error', id: errorId, className: 'dsh-jlink-cfg-error', role: 'alert' }, t(errors[key])) : null,
        ]);
      };

      const renderProfileInput = (profile, key, placeholder) => {
        const field = PROFILE_FIELDS[key] || { kind: 'text' };
        const fieldErrors = profileErrors[profile.id] || {};
        const id = `dsh-jlink-profile-${profile.id}-${key}`;
        const hintId = id + '-hint';
        const errorId = id + '-error';
        const invalid = fieldErrors[key] ? 'true' : undefined;
        const common = {
          id,
          name: key,
          value: String(profile[key] ?? ''),
          disabled,
          'aria-invalid': invalid,
          'aria-describedby': invalid ? hintId + ' ' + errorId : hintId,
          'aria-errormessage': invalid ? errorId : undefined,
          className: 'dsh-jlink-cfg-input',
          onChange: (event) => updateProfile(profile.id, { [key]: event.target.value }),
        };
        let control;
        if (field.kind === 'select') {
          control = h('select', common, field.options.map((option) => h('option', { key: option, value: option }, option)));
        } else {
          control = h('input', {
            ...common,
            type: field.kind === 'number' ? 'number' : 'text',
            inputMode: field.kind === 'number' ? 'numeric' : undefined,
            min: field.min,
            max: field.max,
            step: field.step,
            placeholder: placeholder || '',
            autoComplete: 'off',
            spellCheck: false,
          });
        }
        const controlNode = field.pick
          ? h('div', { className: 'dsh-jlink-cfg-path' }, [
            control,
            h('button', {
              key: 'pick',
              type: 'button',
              className: 'dsh-jlink-cfg-btn dsh-jlink-cfg-pick',
              disabled,
              'aria-label': t('chooseAria', { label: t('label_' + key) }),
              onClick: () => { void onChoose({ kind: 'profile', id: profile.id, key }); },
            }, t('choose')),
          ])
          : control;
        const dictKey = key === 'device' ? 'jlinkDevice'
          : key === 'interface' ? 'jlinkInterface'
          : key === 'speed' ? 'jlinkSpeed'
          : key === 'serial' ? 'jlinkSerial'
          : key;
        const labelKey = key === 'name' ? 'label_profileName' : 'label_' + dictKey;
        const hintKey = key === 'name' ? 'hint_profileName' : 'hint_' + dictKey;
        return h('div', { key, className: 'dsh-jlink-cfg-field' }, [
          h('label', { key: 'label', htmlFor: id, className: 'dsh-jlink-cfg-label' }, t(labelKey)),
          controlNode,
          h('p', { key: 'hint', id: hintId, className: 'dsh-jlink-cfg-hint' }, t(hintKey)),
          fieldErrors[key] ? h('p', { key: 'error', id: errorId, className: 'dsh-jlink-cfg-error', role: 'alert' }, t(fieldErrors[key])) : null,
        ]);
      };

      const renderRttBlock = (profile) => {
        const mode = rttModeFromProfile(profile);
        const fieldErrors = profileErrors[profile.id] || {};
        const errorKey = mode === 'address' ? 'rttAddress' : mode === 'range' ? 'rttSearchRanges' : '';
        const activeError = errorKey && fieldErrors[errorKey] ? errorKey : '';
        const labelId = `dsh-jlink-profile-${profile.id}-rtt-label`;
        const hintId = `dsh-jlink-profile-${profile.id}-rtt-hint`;
        const errorId = `dsh-jlink-profile-${profile.id}-rtt-error`;
        const radios = RTT_MODES.map((option) => h('label', { key: option, className: 'dsh-jlink-cfg-mode' }, [
          h('input', {
            key: 'radio',
            type: 'radio',
            name: `dsh-jlink-rtt-mode-${profile.id}`,
            value: option,
            checked: mode === option,
            disabled,
            onChange: () => updateProfile(profile.id, { rttMode: option }),
          }),
          h('span', { key: 'text' }, t('rttMode' + option.charAt(0).toUpperCase() + option.slice(1))),
        ]));
        let input = null;
        if (mode === 'address' || mode === 'range') {
          const fieldKey = mode === 'address' ? 'rttAddress' : 'rttSearchRanges';
          const id = `dsh-jlink-profile-${profile.id}-${fieldKey}`;
          input = h('input', {
            key: 'input',
            id,
            name: fieldKey,
            type: 'text',
            value: String(profile[fieldKey] ?? ''),
            disabled,
            placeholder: fieldKey === 'rttAddress' ? '0x20000000' : '0x10000000 0x1000, 0x20000000 0x1000',
            autoComplete: 'off',
            spellCheck: false,
            'aria-label': t(fieldKey === 'rttAddress' ? 'label_jlinkRttAddress' : 'label_jlinkRttSearchRanges'),
            'aria-invalid': activeError === fieldKey ? 'true' : undefined,
            'aria-describedby': activeError === fieldKey ? hintId + ' ' + errorId : hintId,
            'aria-errormessage': activeError === fieldKey ? errorId : undefined,
            className: 'dsh-jlink-cfg-input',
            onChange: (event) => updateProfile(profile.id, { [fieldKey]: event.target.value }),
          });
        }
        return h('div', { key: 'rtt', className: 'dsh-jlink-cfg-field dsh-jlink-cfg-rtt' }, [
          h('span', { key: 'label', id: labelId, className: 'dsh-jlink-cfg-label' }, t('label_rttControlBlock')),
          h('div', { key: 'modes', className: 'dsh-jlink-cfg-modes', role: 'radiogroup', 'aria-labelledby': labelId }, radios),
          input,
          h('p', { key: 'hint', id: hintId, className: 'dsh-jlink-cfg-hint' }, t('hint_jlinkRttMode_' + mode)),
          activeError ? h('p', { key: 'error', id: errorId, className: 'dsh-jlink-cfg-error', role: 'alert' }, t(fieldErrors[activeError])) : null,
        ]);
      };

      let body;
      if (status === 'unavailable') {
        body = h('p', { className: 'dsh-jlink-cfg-note' }, t('unavailable'));
      } else if (status === 'loading' || !draft) {
        body = h('p', { className: 'dsh-jlink-cfg-note' }, t('loading'));
      } else {
        const message = notice ? (notice.text || t(notice.key)) : (!snapshot.writable ? t('readOnly') : t('footerHint'));
        const profileRows = profiles.map((profile) => {
          const isEditing = editing && profile.id === editing.id;
          const probeNote = profile.serial ? profile.serial : t('profileSerialAuto');
          return h('div', { key: profile.id, className: 'dsh-jlink-cfg-profile-row', 'data-active': isEditing ? 'true' : 'false' }, [
            h('button', {
              key: 'main',
              type: 'button',
              className: 'dsh-jlink-cfg-profile-main',
              onClick: () => setEditingId(profile.id),
            }, [
              h('span', { key: 'name', className: 'dsh-jlink-cfg-profile-name' }, profile.name || profile.device || profile.id),
              h('span', { key: 'meta', className: 'dsh-jlink-cfg-profile-meta' }, `${profile.device || t('label_jlinkDevice')} · ${profile.interface} · ${profile.speed} kHz · ${t('label_jlinkSerial')}: ${probeNote}`),
            ]),
          ]);
        });
        const probeNodes = runtime.probes.length > 0
          ? runtime.probes.map((probe) => {
            const busy = runtime.leases && runtime.leases[probe.serial];
            return h('span', { key: probe.serial, className: 'dsh-jlink-cfg-probe' }, [
              h('span', { key: 'dot', className: 'dsh-jlink-cfg-probe-dot', 'data-busy': busy ? 'true' : 'false' }),
              h('span', { key: 'text' }, `${probe.serial}${probe.product ? ' · ' + probe.product : ''}${busy ? ' · ' + t('probeBusy') : ' · ' + t('probeFree')}`),
            ]);
          })
          : h('span', null, t('probesEmpty'));

        body = h(React.Fragment, null, [
          h('div', { key: 'global', className: 'dsh-jlink-cfg-group' }, [
            h('h4', { key: 'title', className: 'dsh-jlink-cfg-group-title' }, t('groupGlobal')),
            h('p', { key: 'desc', className: 'dsh-jlink-cfg-group-desc' }, t('groupGlobalDesc')),
            h('div', { key: 'panel', className: 'dsh-jlink-cfg-panel' },
              h('div', { className: 'dsh-jlink-cfg-grid' }, GLOBAL_KEYS.map(renderGlobalField))),
          ]),
          h('div', { key: 'projects', className: 'dsh-jlink-cfg-group' }, [
            h('h4', { key: 'title', className: 'dsh-jlink-cfg-group-title' }, t('groupProjects')),
            h('p', { key: 'desc', className: 'dsh-jlink-cfg-group-desc' }, t('groupProjectsDesc')),
            h('div', { key: 'panel', className: 'dsh-jlink-cfg-panel' }, [
              h('div', { key: 'probes', className: 'dsh-jlink-cfg-probes' }, [
                h('div', { key: 'head', className: 'dsh-jlink-cfg-probes-head' }, [
                  h('span', { key: 'title', className: 'dsh-jlink-cfg-label' }, t('probesTitle')),
                  h('button', {
                    key: 'scan',
                    type: 'button',
                    className: 'dsh-jlink-cfg-btn',
                    disabled: disabled || scanning,
                    onClick: () => { void scanProbes(); },
                  }, scanning ? t('probeScanning') : t('probeScan')),
                ]),
                h('div', { key: 'list', className: 'dsh-jlink-cfg-probe-list' }, probeNodes),
                runtime.scanError ? h('p', { key: 'error', className: 'dsh-jlink-cfg-error', role: 'alert' }, t('probeScanError') + runtime.scanError) : null,
              ]),
              h('div', { key: 'profiles', className: 'dsh-jlink-cfg-profiles' }, [
                h('span', { key: 'label', className: 'dsh-jlink-cfg-label' }, `${t('projects')} · ${t('profileCount', { count: profiles.length })}`),
                ...profileRows,
              ]),
              h('div', { key: 'toolbar', className: 'dsh-jlink-cfg-toolbar' }, [
                h('button', { key: 'add', type: 'button', className: 'dsh-jlink-cfg-btn', disabled, onClick: addProfile }, t('addProfile')),
                h('button', { key: 'dup', type: 'button', className: 'dsh-jlink-cfg-btn', disabled: disabled || !editing, onClick: duplicateProfile }, t('duplicateProfile')),
                h('button', { key: 'del', type: 'button', className: 'dsh-jlink-cfg-btn', disabled: disabled || !editing || profiles.length <= 1, onClick: removeProfile }, t('removeProfile')),
              ]),
              editing ? h('div', { key: 'editor', className: 'dsh-jlink-cfg-subpanel' }, [
                h('h5', { key: 'title', className: 'dsh-jlink-cfg-label', style: { paddingTop: '12px' } }, t('groupProjectEdit')),
                h('div', { key: 'grid', className: 'dsh-jlink-cfg-grid' }, [
                  renderProfileInput(editing, 'name'),
                  renderProfileInput(editing, 'device'),
                  renderProfileInput(editing, 'interface'),
                  renderProfileInput(editing, 'speed'),
                  renderProfileInput(editing, 'serial'),
                  renderRttBlock(editing),
                  renderProfileInput(editing, 'svdPath'),
                ]),
              ]) : null,
            ]),
          ]),
          h('div', { key: 'foot', className: 'dsh-jlink-cfg-foot' }, [
            h('p', { key: 'status', className: 'dsh-jlink-cfg-status', 'data-kind': notice ? notice.kind : undefined, role: 'status' }, message),
            h('div', { key: 'actions', className: 'dsh-jlink-cfg-actions' }, [
              h('button', { key: 'discard', type: 'button', className: 'dsh-jlink-cfg-btn', onClick: onDiscard, disabled: !dirty || saving || picking !== null }, t('discard')),
              h('button', { key: 'save', type: 'button', className: 'dsh-jlink-cfg-btn dsh-jlink-cfg-btn-primary', onClick: onSave, disabled: !dirty || saving || picking !== null || !snapshot.writable }, saving ? t('saving') : t('save')),
            ]),
          ]),
        ]);
      }

      return h('div', { className: 'dsh-jlink-cfg', 'aria-busy': saving ? 'true' : undefined }, [
        h('style', { key: 'style' }, CSS),
        h('p', { key: 'intro', className: 'dsh-jlink-cfg-intro' }, t('intro')),
        h('div', { key: 'body' }, body),
        h('input', {
          key: 'file-picker',
          ref: fileInputRef,
          type: 'file',
          tabIndex: -1,
          'aria-hidden': 'true',
          style: { display: 'none' },
          onChange: onFilePicked,
        }),
      ]);
    }

    function basename(path) {
      const raw = String(path ?? '').trim();
      if (raw === '') return '';
      const parts = raw.split(/[\\/]/).filter(Boolean);
      return parts.length > 0 ? parts[parts.length - 1] : raw;
    }

    const SIDEBAR_CSS = `
.dsh-jlink-side { display: flex; flex-direction: column; gap: 14px; padding: 14px 14px 24px; color: var(--dsw-alias-label-primary); font-size: 13px; line-height: 1.5; overflow-x: hidden; }
.dsh-jlink-side-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
.dsh-jlink-side-title { margin: 0; font-size: 14px; font-weight: 600; line-height: 20px; color: var(--dsw-alias-label-primary); }
.dsh-jlink-side-sub { margin: 3px 0 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); }
.dsh-jlink-picker { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; width: 100%; min-width: 0; font-size: 13px; color: var(--dsw-alias-label-secondary); }
.dsh-jlink-picker-label { font-size: 12px; font-weight: 500; white-space: nowrap; }
.dsh-jlink-profile-select { position: relative; flex: 1 1 150px; min-width: 0; max-width: 100%; }
.dsh-jlink-profile-trigger { display: flex; align-items: center; justify-content: space-between; gap: 8px; box-sizing: border-box; width: 100%; height: 34px; padding: 0 10px; border: 0.5px solid var(--dsw-alias-border-l4); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-layer-3); color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; line-height: 1.5; text-align: left; cursor: pointer; }
.dsh-jlink-profile-trigger:hover:not(:disabled) { border-color: var(--dsw-alias-border-l2); }
.dsh-jlink-profile-trigger:focus-visible, .dsh-jlink-profile-select[data-open="true"] .dsh-jlink-profile-trigger { outline: none; border-color: var(--dsw-alias-state-business-primary); }
.dsh-jlink-profile-trigger:disabled { color: var(--dsw-alias-label-tertiary); cursor: default; }
.dsh-jlink-profile-value { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-jlink-profile-chevron { flex: none; color: var(--dsw-alias-label-tertiary); transition: transform 0.12s ease; }
.dsh-jlink-profile-select[data-open="true"] .dsh-jlink-profile-chevron { transform: rotate(180deg); }
.dsh-jlink-profile-menu { position: absolute; z-index: 50; top: calc(100% + 4px); left: 0; right: 0; display: flex; flex-direction: column; gap: 2px; box-sizing: border-box; max-height: 240px; padding: 4px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-overlay); overflow-y: auto; }
.dsh-jlink-profile-option { display: flex; align-items: center; box-sizing: border-box; width: 100%; height: 32px; padding: 0 10px; border: 0; border-radius: var(--dsw-radius-md); background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; line-height: 1.5; text-align: left; cursor: pointer; }
.dsh-jlink-profile-option:hover, .dsh-jlink-profile-option:focus-visible { outline: none; background: var(--dsw-alias-interactive-bg-hover); }
.dsh-jlink-profile-option[aria-selected="true"] { background: var(--dsw-alias-bg-layer-3); color: var(--dsw-alias-state-business-primary); font-weight: 500; }
.dsh-jlink-profile-option-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-jlink-picker-status { white-space: nowrap; font-size: 11px; color: var(--dsw-alias-label-tertiary); overflow: hidden; text-overflow: ellipsis; max-width: 130px; }
.dsh-jlink-picker-status[data-kind="ok"] { color: var(--dsw-alias-state-success-primary); }
.dsh-jlink-picker-status[data-kind="error"] { color: var(--dsw-alias-state-error-primary); }
.dsh-jlink-side-badge { display: inline-flex; align-items: center; gap: 5px; flex: none; padding: 2px 8px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 999px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 16px; white-space: nowrap; }
.dsh-jlink-side-badge::before { content: ""; width: 6px; height: 6px; border-radius: 50%; background: var(--dsw-alias-state-idle-primary); flex: none; }
.dsh-jlink-side-badge[data-kind="ok"]::before { background: var(--dsw-alias-state-success-primary); }
.dsh-jlink-side-badge[data-kind="error"]::before { background: var(--dsw-alias-state-error-primary); }
.dsh-jlink-side-badge[data-kind="connecting"]::before { background: var(--dsw-alias-state-business-primary); }
.dsh-jlink-side-picker { display: flex; flex-direction: column; gap: 4px; }
.dsh-jlink-side .dsh-jlink-picker-status { max-width: 100%; }
.dsh-jlink-side-card { display: flex; flex-direction: column; gap: 10px; padding: 12px; border: 0.5px solid var(--dsw-alias-border-l4); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-layer-2); }
.dsh-jlink-side-top { display: flex; align-items: flex-start; gap: 8px; flex-wrap: wrap; }
.dsh-jlink-side-profile { margin: 0; flex: 1 1 160px; min-width: 0; font-size: 14px; font-weight: 600; line-height: 20px; overflow-wrap: anywhere; }
.dsh-jlink-side-rows { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 4px 10px; margin: 0; }
.dsh-jlink-side-rows dt { margin: 0; color: var(--dsw-alias-label-tertiary); font-size: 12px; line-height: 18px; white-space: nowrap; }
.dsh-jlink-side-rows dd { margin: 0; min-width: 0; color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 18px; overflow-wrap: anywhere; }
.dsh-jlink-side-note { margin: 0; color: var(--dsw-alias-label-tertiary); font-size: 12px; line-height: 18px; overflow-wrap: anywhere; }
.dsh-jlink-side-error { margin: 0; color: var(--dsw-alias-state-error-primary); font-size: 12px; line-height: 18px; overflow-wrap: anywhere; }
.dsh-jlink-side-global { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; padding: 0 2px; }
.dsh-jlink-side-muted { flex: none; color: var(--dsw-alias-label-tertiary); font-size: 12px; }
.dsh-jlink-side-strong { min-width: 0; color: var(--dsw-alias-label-secondary); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-jlink-side-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.dsh-jlink-side-btn { height: 30px; padding: 0 12px; border: 0.5px solid var(--dsw-alias-border-l4); border-radius: var(--dsw-radius-md); background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; font-weight: 500; cursor: pointer; }
.dsh-jlink-side-btn:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
.dsh-jlink-side-btn:disabled { opacity: 0.45; cursor: default; }
.dsh-jlink-side-btn:focus-visible { outline: none; border-color: var(--dsw-alias-state-business-primary); }
.dsh-jlink-side-btn[data-active="true"] { border-color: var(--dsw-alias-state-business-primary); color: var(--dsw-alias-state-business-primary); }
.dsh-jlink-side-editor { display: flex; flex-direction: column; gap: 10px; padding-top: 12px; border-top: 0.5px solid var(--dsw-alias-border-l2); }
.dsh-jlink-side-editor-hint { margin: 0; color: var(--dsw-alias-label-tertiary); font-size: 12px; line-height: 18px; }
.dsh-jlink-side .dsh-jlink-cfg { gap: 16px; }
.dsh-jlink-side .dsh-jlink-cfg-grid { grid-template-columns: minmax(0, 1fr); column-gap: 0; }
.dsh-jlink-side .dsh-jlink-cfg-panel { padding: 0 10px; }
.dsh-jlink-side .dsh-jlink-cfg-group-title { font-size: 13px; }
.dsh-jlink-side .dsh-jlink-cfg-profile-row { flex-wrap: wrap; }
.dsh-jlink-side .dsh-jlink-cfg-actions { justify-content: flex-end; margin-left: 0; }
`;

    function SidebarPanel(props) {
      const t = typeof props.t === 'function' ? props.t : typeof props.tt === 'function' ? props.tt : (key) => ZH[key] ?? key;
      const form = props.configForm || props.form;
      const sessionId = String(props.sessionId ?? '');
      const subscribe = React.useCallback((callback) => form.subscribe(callback), [form]);
      const getSnapshot = React.useCallback(() => form.getSnapshot(), [form]);
      const snapshot = React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
      const rttOpen = React.useSyncExternalStore(
        React.useCallback((listener) => subscribeRttPanel(sessionId, listener), [sessionId]),
        React.useCallback(() => getRttPanelOpen(sessionId), [sessionId]),
        React.useCallback(() => false, [sessionId]),
      );
      const [editorOpen, setEditorOpen] = React.useState(false);
      const [scanning, setScanning] = React.useState(false);
      const [scanError, setScanError] = React.useState('');

      const status = snapshot ? snapshot.status : 'loading';
      const value = snapshot && snapshot.value ? snapshot.value : {};
      const profiles = profilesFromValue(value);
      const selectedId = String(sessionSelectionsFromValue(value)[sessionId] ?? '').trim();
      const selected = selectedId ? profiles.find((profile) => profile.id === selectedId) || null : null;
      const runtime = runtimeFromValue(value);
      const sessionState = runtime.sessions[sessionId] || null;
      const writable = snapshot && snapshot.writable !== false;

      let badgeKey = 'sidebarStatusOff';
      let badgeKind = '';
      if (selectedId) {
        if (!selected) {
          badgeKey = 'sidebarStatusError';
          badgeKind = 'error';
        } else if (sessionState && sessionState.status === 'connected') {
          badgeKey = 'sidebarStatusReady';
          badgeKind = 'ok';
        } else if (sessionState && sessionState.status === 'error') {
          badgeKey = 'sidebarStatusError';
          badgeKind = 'error';
        } else {
          badgeKey = 'sidebarStatusConnecting';
          badgeKind = 'connecting';
        }
      }

      const scanProbes = async () => {
        if (!snapshot || scanning) return;
        setScanning(true);
        setScanError('');
        try {
          const nonce = String(Date.now()) + '-' + Math.random().toString(36).slice(2, 6);
          let accepted = await form.mutate([{ op: 'set', path: ['jlinkProbeScanNonce'], value: nonce }], snapshot.revision);
          if (!accepted) {
            const latest = form.getSnapshot();
            if (latest && latest.status === 'ready') {
              accepted = await form.mutate([{ op: 'set', path: ['jlinkProbeScanNonce'], value: String(Date.now()) }], latest.revision);
            }
          }
          if (!accepted) setScanError(t('noticeRejected'));
        } catch (error) {
          setScanError(error && error.message ? error.message : String(error));
        } finally {
          setScanning(false);
        }
      };

      if (!form) return h('p', { className: 'dsh-jlink-side-note' }, t('unavailable'));
      if (status === 'unavailable') {
        return h('div', { className: 'dsh-jlink-side' }, [
          h('style', { key: 'style' }, SIDEBAR_CSS),
          h('p', { key: 'note', className: 'dsh-jlink-side-note' }, t('unavailable')),
        ]);
      }
      if (status === 'loading' || !snapshot) {
        return h('div', { className: 'dsh-jlink-side' }, [
          h('style', { key: 'style' }, SIDEBAR_CSS),
          h('p', { key: 'note', className: 'dsh-jlink-side-note' }, t('loading')),
        ]);
      }

      const errorText = selectedId && !selected
        ? t('sidebarProfileMissing')
        : (sessionState && sessionState.status === 'error' && sessionState.error ? String(sessionState.error) : '');
      const probeText = selected
        ? (sessionState && sessionState.probeSerial ? String(sessionState.probeSerial) : (selected.serial || t('profileSerialAuto')))
        : '';
      const portsText = sessionState && sessionState.ports
        ? `GDB ${sessionState.ports.gdbPort} · RTT ${sessionState.ports.rttPort} · SWO ${sessionState.ports.swoPort}`
        : t('sidebarNotSet');
      const rttMode = selected ? rttModeFromProfile(selected) : '';
      const rttText = rttMode === 'address'
        ? (selected.rttAddress || t('sidebarNotSet'))
        : rttMode === 'range'
          ? (selected.rttSearchRanges || t('sidebarNotSet'))
          : t('rttModeAuto');
      const rows = selected ? [
        [t('label_jlinkDevice'), selected.device || t('sidebarNotSet')],
        [t('label_jlinkInterface'), `${selected.interface} · ${selected.speed} kHz`],
        [t('label_rttControlBlock'), rttText],
        [t('sidebarProbe'), probeText],
        [t('sidebarPorts'), portsText],
        [t('label_svdPath'), selected.svdPath || t('sidebarNotSet')],
      ] : [];
      const gdbPath = String(value.gdbPath ?? '').trim();

      return h('div', { className: 'dsh-jlink-side' }, [
        h('style', { key: 'style' }, SIDEBAR_CSS),
        h('div', { key: 'head', className: 'dsh-jlink-side-head' }, [
          h('div', { key: 'titles' }, [
            h('h3', { key: 'title', className: 'dsh-jlink-side-title' }, t('sidebarTitle')),
            h('p', { key: 'sub', className: 'dsh-jlink-side-sub' }, t('sidebarSessionHint')),
          ]),
          h('span', { key: 'badge', className: 'dsh-jlink-side-badge', 'data-kind': badgeKind || undefined }, t(badgeKey)),
        ]),
        h('div', { key: 'picker', className: 'dsh-jlink-side-picker' },
          h(SessionProfilePicker, { configForm: form, tt: props.tt, sessionId })),
        h('div', { key: 'card', className: 'dsh-jlink-side-card' }, [
          h('div', { key: 'top', className: 'dsh-jlink-side-top' }, [
            h('p', { key: 'name', className: 'dsh-jlink-side-profile' }, selected ? (selected.name || selected.device || selected.id) : t('sidebarNoProfile')),
          ]),
          rows.length > 0
            ? h('dl', { key: 'rows', className: 'dsh-jlink-side-rows' }, rows.flatMap(([label, val], index) => [
              h('dt', { key: 'dt-' + index }, label),
              h('dd', { key: 'dd-' + index, title: typeof val === 'string' ? val : undefined }, val || t('sidebarNotSet')),
            ]))
            : h('p', { key: 'empty', className: 'dsh-jlink-side-note' }, t('sidebarNoProfileHint')),
          errorText ? h('p', { key: 'error', className: 'dsh-jlink-side-error', role: 'alert' }, errorText) : null,
        ]),
        h('div', { key: 'global', className: 'dsh-jlink-side-global' }, [
          h('span', { key: 'label', className: 'dsh-jlink-side-muted' }, t('sidebarGlobalLine')),
          h('span', { key: 'value', className: 'dsh-jlink-side-strong', title: gdbPath || undefined }, gdbPath ? basename(gdbPath) : t('sidebarNotSet')),
        ]),
        h('div', { key: 'actions', className: 'dsh-jlink-side-actions' }, [
          h('button', {
            key: 'scan',
            type: 'button',
            className: 'dsh-jlink-side-btn',
            disabled: scanning || !writable,
            onClick: () => { void scanProbes(); },
          }, scanning ? t('probeScanning') : t('probeScan')),
          h('button', {
            key: 'rtt',
            type: 'button',
            className: 'dsh-jlink-side-btn',
            'data-active': rttOpen ? 'true' : undefined,
            'aria-expanded': rttOpen ? 'true' : 'false',
            disabled: !selected,
            title: t('sidebarRttLogTitle'),
            onClick: () => setRttPanelOpen(sessionId, !rttOpen),
          }, t('sidebarRttLog')),
          h('button', {
            key: 'edit',
            type: 'button',
            className: 'dsh-jlink-side-btn',
            'aria-expanded': editorOpen ? 'true' : 'false',
            onClick: () => setEditorOpen((open) => !open),
          }, editorOpen ? t('sidebarHideEditor') : t('sidebarShowEditor')),
        ]),
        scanError ? h('p', { key: 'scan-error', className: 'dsh-jlink-side-error', role: 'alert' }, scanError) : null,
        editorOpen ? h('div', { key: 'editor', className: 'dsh-jlink-side-editor' }, [
          h('p', { key: 'hint', className: 'dsh-jlink-side-editor-hint' }, t('sidebarEditorHint')),
          h(ConfigPanel, { key: 'config-form', configForm: form, tt: props.tt, pickDirectory: props.pickDirectory }),
        ]) : null,
      ]);
    }

    const RTT_DOCK_CSS = `
.dsh-jlink-rtt-dock { position: fixed; left: 16px; right: 16px; bottom: 12px; z-index: 1000; display: flex; flex-direction: column; box-sizing: border-box; height: min(340px, 46vh); border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-overlay); color: var(--dsw-alias-label-primary); overflow: hidden; font-size: 12px; }
.dsh-jlink-rtt-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; min-height: 38px; padding: 6px 10px 6px 14px; border-bottom: 0.5px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); }
.dsh-jlink-rtt-title-wrap { display: flex; align-items: baseline; gap: 10px; min-width: 0; flex-wrap: wrap; }
.dsh-jlink-rtt-title { font-size: 13px; font-weight: 600; line-height: 20px; white-space: nowrap; }
.dsh-jlink-rtt-status { font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-tertiary); overflow-wrap: anywhere; }
.dsh-jlink-rtt-status[data-kind="ok"] { color: var(--dsw-alias-state-success-primary); }
.dsh-jlink-rtt-status[data-kind="waiting"] { color: var(--dsw-alias-state-business-primary); }
.dsh-jlink-rtt-status[data-kind="error"] { color: var(--dsw-alias-state-error-primary); }
.dsh-jlink-rtt-tools { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-left: auto; }
.dsh-jlink-rtt-count { color: var(--dsw-alias-label-tertiary); font-size: 11px; white-space: nowrap; }
.dsh-jlink-rtt-btn { height: 24px; padding: 0 9px; border: 0.5px solid var(--dsw-alias-border-l4); border-radius: var(--dsw-radius-md); background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 11px; line-height: 22px; cursor: pointer; }
.dsh-jlink-rtt-btn:hover { background: var(--dsw-alias-interactive-bg-hover); }
.dsh-jlink-rtt-btn:focus-visible { outline: none; border-color: var(--dsw-alias-state-business-primary); }
.dsh-jlink-rtt-body { flex: 1; min-height: 0; overflow: auto; padding: 10px 14px 14px; }
.dsh-jlink-rtt-pre { margin: 0; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace; font-size: 12px; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; word-break: break-word; color: var(--dsw-alias-label-primary); }
.dsh-jlink-rtt-empty { margin: 4px 0; color: var(--dsw-alias-label-tertiary); font-size: 12px; line-height: 18px; overflow-wrap: anywhere; }
@media (max-width: 700px) { .dsh-jlink-rtt-dock { left: 6px; right: 6px; bottom: 6px; height: 42vh; } }
`;

    function RttLogDock(props) {
      const t = typeof props.t === 'function' ? props.t : typeof props.tt === 'function' ? props.tt : (key) => ZH[key] ?? key;
      const sessionId = String(props.sessionId ?? '');
      const connection = props.connection;
      const open = React.useSyncExternalStore(
        React.useCallback((listener) => subscribeRttPanel(sessionId, listener), [sessionId]),
        React.useCallback(() => getRttPanelOpen(sessionId), [sessionId]),
        React.useCallback(() => false, [sessionId]),
      );
      const [lines, setLines] = React.useState([]);
      const [paused, setPaused] = React.useState(false);
      const [info, setInfo] = React.useState({
        active: false,
        upstreamConnected: false,
        clients: 0,
        publicPort: 0,
        serverError: '',
        error: '',
      });
      const initialRef = React.useRef(true);
      const nextSeqRef = React.useRef(0);
      const followRef = React.useRef(true);
      const bodyRef = React.useRef(null);
      const lineText = lines.map((line) => line.text).join('\n');

      React.useEffect(() => {
        if (!open) {
          initialRef.current = true;
          setPaused((current) => (current ? false : current));
          setLines((current) => (current.length > 0 ? [] : current));
          return undefined;
        }
        if (paused || !connection || !connection.rpc || typeof connection.rpc.call !== 'function') return undefined;
        const controller = new AbortController();
        let stopped = false;
        let timer = null;
        setInfo((current) => (current.error ? { ...current, error: '' } : current));
        const poll = async () => {
          if (stopped) return;
          const request = initialRef.current
            ? { sessionId, initial: true, tail: 200 }
            : { sessionId, sinceSeq: Math.max(0, nextSeqRef.current - 1), limit: 500 };
          try {
            const result = await connection.rpc.call(RTT_RPC_CHANNEL, 'read', request, controller.signal);
            if (stopped) return;
            if (result && result.ok) {
              const value = result.value || {};
              const incoming = Array.isArray(value.lines) ? value.lines : [];
              if (value.reset === true) setLines(incoming.slice(-1500));
              else if (incoming.length > 0) setLines((previous) => [...previous, ...incoming].slice(-1500));
              if (typeof value.nextSeq === 'number') nextSeqRef.current = value.nextSeq;
              initialRef.current = false;
              setInfo((previous) => {
                const next = {
                  active: value.active === true,
                  upstreamConnected: value.upstreamConnected === true,
                  clients: Number(value.clients) || 0,
                  publicPort: Number(value.publicPort) || 0,
                  serverError: String(value.serverError || ''),
                  error: '',
                };
                const unchanged = previous.active === next.active
                  && previous.upstreamConnected === next.upstreamConnected
                  && previous.clients === next.clients
                  && previous.publicPort === next.publicPort
                  && previous.serverError === next.serverError
                  && previous.error === '';
                return unchanged ? previous : next;
              });
            } else {
              const message = result && result.error && result.error.message ? result.error.message : 'RPC error';
              setInfo((previous) => (previous.error === message ? previous : { ...previous, error: message }));
            }
          } catch (error) {
            if (stopped) return;
            const message = error && error.message ? error.message : String(error);
            setInfo((previous) => (previous.error === message ? previous : { ...previous, error: message }));
          }
          if (!stopped) timer = setTimeout(poll, 160);
        };
        void poll();
        return () => {
          stopped = true;
          controller.abort();
          if (timer) clearTimeout(timer);
        };
      }, [open, paused, sessionId, connection]);

      React.useEffect(() => {
        if (!open) return;
        const body = bodyRef.current;
        if (body && followRef.current) body.scrollTop = body.scrollHeight;
      }, [open, lineText]);

      if (!open || typeof document === 'undefined') return null;
      const statusKey = info.error ? 'rttDockError' : !info.active ? 'rttDockInactive' : info.upstreamConnected ? 'rttDockReady' : 'rttDockWaiting';
      const statusKind = info.error ? 'error' : !info.active ? 'off' : info.upstreamConnected ? 'ok' : 'waiting';
      const statusText = info.error ? t('rttDockError') + info.error : t(statusKey);
      const countText = t('rttDockLines', { count: lines.length })
        + (info.clients > 0 ? ' · ' + t('rttDockClients', { count: info.clients }) : '')
        + (paused ? ' · ' + t('rttDockPause') : '');
      const header = h('header', { key: 'head', className: 'dsh-jlink-rtt-head' }, [
        h('div', { key: 'title', className: 'dsh-jlink-rtt-title-wrap' }, [
          h('strong', { key: 'name', className: 'dsh-jlink-rtt-title' }, t('rttDockTitle')),
          h('span', { key: 'status', className: 'dsh-jlink-rtt-status', 'data-kind': statusKind }, statusText),
        ]),
        h('div', { key: 'tools', className: 'dsh-jlink-rtt-tools' }, [
          h('span', { key: 'count', className: 'dsh-jlink-rtt-count' }, countText),
          h('button', {
            key: 'pause',
            type: 'button',
            className: 'dsh-jlink-rtt-btn',
            onClick: () => setPaused((current) => !current),
          }, paused ? t('rttDockResume') : t('rttDockPause')),
          h('button', {
            key: 'clear',
            type: 'button',
            className: 'dsh-jlink-rtt-btn',
            onClick: () => {
              setLines([]);
              followRef.current = true;
            },
          }, t('rttDockClear')),
          h('button', {
            key: 'close',
            type: 'button',
            className: 'dsh-jlink-rtt-btn',
            'aria-label': t('rttDockClose'),
            title: t('rttDockClose'),
            onClick: () => setRttPanelOpen(sessionId, false),
          }, '×'),
        ]),
      ]);
      const body = h('div', {
        key: 'body',
        ref: bodyRef,
        className: 'dsh-jlink-rtt-body',
        role: 'log',
        'aria-live': 'off',
        'aria-label': t('rttDockTitle'),
        onScroll: (event) => {
          const node = event.currentTarget;
          followRef.current = node.scrollHeight - node.scrollTop - node.clientHeight < 24;
        },
      }, lines.length === 0
        ? h('p', { key: 'empty', className: 'dsh-jlink-rtt-empty' }, t(info.active ? 'rttDockEmpty' : 'rttDockInactive'))
        : h('pre', { key: 'lines', className: 'dsh-jlink-rtt-pre' }, lineText));
      return ReactDOM.createPortal(
        h('section', {
          className: 'dsh-jlink-rtt-dock',
          role: 'region',
          'aria-label': t('rttDockTitle'),
          'data-paused': paused ? 'true' : undefined,
        }, [h('style', { key: 'style' }, RTT_DOCK_CSS), header, body]),
        document.body,
      );
    }

    function SessionProfileSelect(props) {
      const { value, options, disabled, ariaLabel } = props;
      const [open, setOpen] = React.useState(false);
      const rootRef = React.useRef(null);
      const triggerRef = React.useRef(null);
      const selected = options.find((option) => option.value === value) || options[0];

      React.useEffect(() => {
        if (!open) return undefined;
        const closeOutside = (event) => {
          if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false);
        };
        const closeOnEscape = (event) => {
          if (event.key === 'Escape') {
            setOpen(false);
            if (triggerRef.current) triggerRef.current.focus();
          }
        };
        document.addEventListener('mousedown', closeOutside);
        document.addEventListener('touchstart', closeOutside);
        document.addEventListener('keydown', closeOnEscape);
        return () => {
          document.removeEventListener('mousedown', closeOutside);
          document.removeEventListener('touchstart', closeOutside);
          document.removeEventListener('keydown', closeOnEscape);
        };
      }, [open]);

      return h('div', { ref: rootRef, className: 'dsh-jlink-profile-select', 'data-open': open ? 'true' : undefined }, [
        h('button', {
          key: 'trigger',
          ref: triggerRef,
          type: 'button',
          className: 'dsh-jlink-profile-trigger',
          disabled,
          'aria-label': ariaLabel,
          'aria-haspopup': 'listbox',
          'aria-expanded': open ? 'true' : 'false',
          onClick: () => setOpen((current) => !current),
          onKeyDown: (event) => {
            if (!open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
              event.preventDefault();
              setOpen(true);
            }
          },
        }, [
          h('span', { key: 'value', className: 'dsh-jlink-profile-value' }, selected ? selected.label : ''),
          h('svg', {
            key: 'chevron',
            className: 'dsh-jlink-profile-chevron',
            viewBox: '0 0 16 16',
            width: 14,
            height: 14,
            'aria-hidden': true,
          }, h('path', { d: 'M4 6l4 4 4-4', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' })),
        ]),
        open ? h('div', { key: 'menu', className: 'dsh-jlink-profile-menu', role: 'listbox', 'aria-label': ariaLabel },
          options.map((option) => h('button', {
            key: option.value || '__none__',
            type: 'button',
            role: 'option',
            'aria-selected': option.value === value ? 'true' : 'false',
            className: 'dsh-jlink-profile-option',
            onClick: () => {
              setOpen(false);
              if (option.value !== value) props.onChange(option.value);
            },
          }, h('span', { className: 'dsh-jlink-profile-option-text' }, option.label))))
          : null,
      ]);
    }

    function SessionProfilePicker(props) {
      const t = typeof props.t === 'function' ? props.t : typeof props.tt === 'function' ? props.tt : (key) => ZH[key] ?? key;
      const form = props.configForm || props.form;
      const sessionId = props.sessionId || '';
      const subscribe = React.useCallback((callback) => form.subscribe(callback), [form]);
      const getSnapshot = React.useCallback(() => form.getSnapshot(), [form]);
      const snapshot = React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
      const [busy, setBusy] = React.useState(false);
      const [localError, setLocalError] = React.useState('');
      const value = snapshot && snapshot.value ? snapshot.value : {};
      const profiles = profilesFromValue(value);
      const sessionMap = sessionSelectionsFromValue(value);
      const workspaceMap = workspaceSelectionsFromValue(value);
      const runtime = runtimeFromValue(value);
      const sessionStatus = runtime.sessions && runtime.sessions[sessionId] ? runtime.sessions[sessionId] : null;
      const selected = String(sessionMap[sessionId] ?? '').trim();
      const writable = snapshot && snapshot.writable !== false;
      const disabled = !snapshot || snapshot.status !== 'ready' || !writable || busy;

      const onChange = async (nextId) => {
        setLocalError('');
        setBusy(true);
        try {
          let latest = form.getSnapshot();
          if (!latest || latest.status !== 'ready') throw new Error('settings unavailable');
          const map = { ...sessionSelectionsFromValue(latest.value) };
          if (nextId) map[sessionId] = nextId;
          else delete map[sessionId];
          let accepted = await form.mutate([{ op: 'set', path: ['jlinkSessionProfiles'], value: JSON.stringify(map) }], latest.revision);
          if (!accepted) {
            latest = form.getSnapshot();
            if (latest && latest.status === 'ready') {
              accepted = await form.mutate([{ op: 'set', path: ['jlinkSessionProfiles'], value: JSON.stringify(map) }], latest.revision);
            }
          }
          if (!accepted) throw new Error(t('noticeRejected'));
        } catch (error) {
          setLocalError(error && error.message ? error.message : String(error));
        } finally {
          setBusy(false);
        }
      };

      let statusText = '';
      let statusKind = '';
      if (selected && sessionStatus) {
        if (sessionStatus.status === 'connected') {
          statusText = t('pickerStatusConnected') + (sessionStatus.probeSerial ? ' · ' + sessionStatus.probeSerial : '');
          statusKind = 'ok';
        } else if (sessionStatus.status === 'connecting') {
          statusText = t('pickerStatusConnecting');
        } else if (sessionStatus.status === 'error') {
          statusText = t('pickerStatusError');
          statusKind = 'error';
        }
      } else if (selected && !sessionStatus) {
        statusText = t('pickerStatusConnecting');
      }
      const tooltip = sessionStatus && sessionStatus.error ? sessionStatus.error : statusText;

      const options = [
        { value: '', label: t('pickerPlaceholder') },
        ...profiles.map((profile) => ({ value: profile.id, label: profile.name || profile.device || profile.id })),
      ];

      return h('div', { className: 'dsh-jlink-picker', title: tooltip || t('pickerTitle') }, [
        h('span', { key: 'label', className: 'dsh-jlink-picker-label' }, 'J-Link'),
        h(SessionProfileSelect, {
          key: 'select',
          value: selected,
          options,
          disabled,
          ariaLabel: t('pickerTitle'),
          onChange: (nextId) => { void onChange(nextId); },
        }),
        statusText ? h('span', { key: 'status', className: 'dsh-jlink-picker-status', 'data-kind': statusKind || undefined }, statusText) : null,
        localError ? h('span', { key: 'error', className: 'dsh-jlink-picker-status', 'data-kind': 'error' }, localError) : null,
      ]);
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh: ZH, en: EN }), 'jlink-mcp: config dictionaries');
        const boundT = ctx.locale.bind(NS);
        const pickDirectory = async () => {
          const remote = typeof ctx.get === 'function' ? ctx.get('remote') : undefined;
          const picker = remote && remote.directoryPicker;
          if (!picker || typeof picker.pick !== 'function') return undefined;
          const result = await picker.pick();
          if (result && result.ok === true) return result.value;
          throw new Error(result && result.error && result.error.message ? result.error.message : 'directory picker failed');
        };
        ctx.inject(['configForms'], (sub) => {
          const configForms = sub.configForms;
          if (!configForms || typeof configForms.get !== 'function') return;
          const form = configForms.get(SETTINGS_ID);
          if (!form) return;
          sub.effect(() => sub.slots.inject('plugins.bundle.config', () => sub.slots.register({
            name: 'plugins.bundle.config',
            key: BUNDLE,
            locale: NS,
            inject: () => ({ configForm: form, tt: boundT, pickDirectory }),
          }, ConfigPanel)), 'jlink-mcp: bundle config slot');
          sub.effect(() => sub.slots.inject('plugins.row.config', () => sub.slots.register({
            name: 'plugins.row.config',
            key: `${BUNDLE}#${SETTINGS_ID}`,
            locale: NS,
            inject: () => ({ configForm: form, tt: boundT, pickDirectory }),
          }, ConfigPanel)), 'jlink-mcp: row config slot');
          sub.inject(['sidebarRightTabs'], (side) => {
            const tabs = side.sidebarRightTabs;
            if (!tabs || typeof tabs.register !== 'function') return;
            side.effect(() => tabs.register({
              id: SIDEBAR_ID,
              kind: SIDEBAR_KIND,
              title: () => boundT('sidebarTabTitle'),
              guide: [{
                id: 'jlink-config',
                order: 35,
                title: () => boundT('sidebarTitle'),
                description: () => boundT('sidebarGuideDescription'),
                icon: JLinkIcon,
              }],
            }), 'jlink-mcp: sidebar tab type');
            side.effect(() => side.slots.inject('sidebar.right.pane.tab', () => side.slots.register({
              name: 'sidebar.right.pane.tab',
              key: SIDEBAR_ID,
              locale: NS,
              inject: (sessionId) => ({ configForm: form, tt: boundT, pickDirectory, sessionId }),
            }, SidebarPanel)), 'jlink-mcp: sidebar tab body');
          });
        });
        ctx.inject(['connection'], (connectionScope) => {
          const connection = connectionScope.connection;
          if (!connection || !connection.rpc || typeof connection.rpc.call !== 'function') return;
          connectionScope.effect(() => connectionScope.slots.inject('conversation.composer.dock', () => connectionScope.slots.register({
            name: 'conversation.composer.dock',
            id: '@local/dsh-jlink-mcp/rtt-log',
            order: 40,
            locale: NS,
          }, (slotProps) => h(RttLogDock, { key: String(slotProps.sessionId ?? ''), ...slotProps, connection, tt: boundT }))), 'jlink-mcp: rtt log dock');
        });
      },
    };
  },
});
