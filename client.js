/*
 * J-Link MCP configuration page.
 *
 * Registered on the bundle page and on the `jlink-config` row page of
 * @local/dsh-jlink-mcp. Values come from the Host settings namespace
 * `jlink-config`; saving writes that namespace and the Host half mirrors the
 * values into the mcp-jlink row, which reloads jlink-mcp with the new env.
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-jlink-mcp',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const BUNDLE = '@local/dsh-jlink-mcp';
    const SETTINGS_ID = 'jlink-config';
    const NS = 'jlinkMcpConfig';

    const ZH = {
      summary: '{iface} · {speed} kHz · {device}',
      intro: '保存后 DSH 会重新加载 jlink-mcp 服务，并用新参数重启 J-Link GDB Server；当前调试连接会断开，需要重新连接目标。',
      loading: '正在读取 J-Link 配置…',
      unavailable: 'J-Link 配置暂不可用。请确认插件已启用并且 Host 设置服务已就绪。',
      readOnly: '当前设置文档为只读，无法保存。',
      groupProbe: '探针与目标',
      groupProbeDesc: '连接 J-Link 探针和芯片的参数。修改接口或速率会重启 GDB Server。',
      groupTarget: 'RTT 与寄存器符号',
      groupTargetDesc: '可选文件与地址。填写后 AI 可以按外设寄存器名和位域解读，并在复位后恢复 RTT 采集。',
      groupGdb: 'GDB 行为',
      groupGdbDesc: 'GDB 程序路径和等待上限。条件断点、观察点以及断点命中后的自动继续等行为由 AI 在调试会话中通过 gdb_command 发送给 GDB；这里控制使用哪个 GDB，以及单次工具调用的等待时间。',
      label_jlinkInstallDir: 'J-Link 安装目录',
      hint_jlinkInstallDir: '包含 JLink.exe 和 JLinkGDBServerCL.exe 的目录。',
      label_jlinkDevice: '目标设备',
      hint_jlinkDevice: 'J-Link 设备列表中的精确名称。XMC4700 的 1.5 MB Flash 型号为 XMC4700-1536。',
      label_jlinkInterface: '调试接口',
      hint_jlinkInterface: 'SWD 使用两根信号线；目标板只引出 JTAG 或需要多核调试时选 JTAG。',
      label_jlinkSpeed: '时钟速率（kHz）',
      hint_jlinkSpeed: 'SWD/JTAG 时钟，常用 4000；线缆较长或信号质量差时降低，例如 1000。',
      label_jlinkSerial: '探针序列号',
      hint_jlinkSerial: '连接多个 J-Link 时填写；留空自动选择。',
      label_jlinkGdbPort: 'GDB Server 端口',
      hint_jlinkGdbPort: 'JLinkGDBServerCL 监听端口，默认 2331。',
      label_jlinkRttPort: 'RTT telnet 端口',
      hint_jlinkRttPort: 'RTT 日志的 telnet 端口，默认 19021。',
      label_jlinkSwoPort: 'SWO telnet 端口',
      hint_jlinkSwoPort: 'SWO 输出端口，默认 2332。',
      label_rttControlBlock: 'RTT 控制块',
      rttModeAuto: '自动检测',
      rttModeAddress: '指定地址',
      rttModeRange: '搜索范围',
      label_jlinkRttAddress: 'RTT 控制块地址',
      label_jlinkRttSearchRanges: 'RTT 控制块搜索范围',
      hint_jlinkRttMode_auto: 'J-Link 自动查找 RTT 控制块，不需要填写地址或范围；复位或烧录后可能无法自动恢复采集。',
      hint_jlinkRttMode_address: '输入 RTT 控制块的地址，通常是固件中 _SEGGER_RTT 符号的地址，例如 0x20000000。复位或烧录后按此地址重新开始采集。',
      hint_jlinkRttMode_range: '输入一个或多个 RTT 控制块可能所在的地址范围。语法：<起始地址 [十六进制]> <范围大小>[, <另一个起始地址> <范围大小>, ...] 示例：0x10000000 0x1000, 0x20000000 0x1000。',
      label_svdPath: 'CMSIS-SVD 文件',
      hint_svdPath: '可选，SVD 或 XML 文件的完整路径，用于外设寄存器按位域解码。',
      label_gdbPath: 'GDB 程序',
      hint_gdbPath: 'arm-none-eabi-gdb 或 gdb-multiarch 的完整路径。留空则使用 PATH 中的 arm-none-eabi-gdb。',
      label_toolCallTimeoutMs: '单次工具等待上限（毫秒）',
      hint_toolCallTimeoutMs: '限制一次 MCP 工具调用等待多久，例如 gdb_command 等待命中断点或继续执行。默认 60000。',
      label_startupTimeoutMs: '服务启动超时（毫秒）',
      hint_startupTimeoutMs: '等待 MCP 服务完成首次连接的时间。首次通过 npx 下载可能较慢，默认 180000。',
      save: '保存并应用',
      saving: '正在保存…',
      discard: '撤销修改',
      footerHint: '保存会重启 J-Link 服务并断开当前调试连接，需要重新连接目标。',
      noticeSaved: '已保存并提交；DSH 正在按新配置重新加载 J-Link 服务，当前调试连接会断开。',
      noticeInvalid: '请先修正标出的字段。',
      noticeRejected: '保存被拒绝，设置可能已在别处更新；你的修改仍保留，可再次保存。',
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
      errPortConflict: 'GDB、RTT 和 SWO 端口不能相同。',
      errSave: '保存失败：',
    };

    const EN = {
      summary: '{iface} · {speed} kHz · {device}',
      intro: 'Saving reloads the jlink-mcp service and restarts J-Link GDB Server with the new settings. The current debug connection drops and must reconnect to the target.',
      loading: 'Reading J-Link settings…',
      unavailable: 'J-Link settings are unavailable. Check that the plugin is enabled and the Host settings service is ready.',
      readOnly: 'The settings document is read-only; changes cannot be saved.',
      groupProbe: 'Probe and target',
      groupProbeDesc: 'Connection settings for the J-Link probe and chip. Changing the interface or speed restarts GDB Server.',
      groupTarget: 'RTT and register symbols',
      groupTargetDesc: 'Optional files and address. They let the AI decode peripheral registers by name and recover RTT collection after a reset.',
      groupGdb: 'GDB behaviour',
      groupGdbDesc: 'GDB executable and wait limits. Conditional breakpoints, watchpoints and auto-continue after a hit are sent to GDB by the AI through gdb_command during a debug session; here you choose which GDB runs and how long one tool call may wait.',
      label_jlinkInstallDir: 'J-Link installation directory',
      hint_jlinkInstallDir: 'Directory containing JLink.exe and JLinkGDBServerCL.exe.',
      label_jlinkDevice: 'Target device',
      hint_jlinkDevice: 'Exact name in the J-Link device list. The 1.5 MB Flash XMC4700 part is XMC4700-1536.',
      label_jlinkInterface: 'Debug interface',
      hint_jlinkInterface: 'SWD uses two signal wires; choose JTAG when the board only exposes JTAG or needs multi-core debugging.',
      label_jlinkSpeed: 'Clock speed (kHz)',
      hint_jlinkSpeed: 'SWD/JTAG clock, commonly 4000. Lower it for long cables or poor signal quality, for example 1000.',
      label_jlinkSerial: 'Probe serial number',
      hint_jlinkSerial: 'Set when several J-Link probes are connected; leave empty to pick automatically.',
      label_jlinkGdbPort: 'GDB Server port',
      hint_jlinkGdbPort: 'Port JLinkGDBServerCL listens on, default 2331.',
      label_jlinkRttPort: 'RTT telnet port',
      hint_jlinkRttPort: 'Telnet port for RTT logs, default 19021.',
      label_jlinkSwoPort: 'SWO telnet port',
      hint_jlinkSwoPort: 'Port for SWO output, default 2332.',
      label_rttControlBlock: 'RTT control block',
      rttModeAuto: 'Auto detection',
      rttModeAddress: 'Address',
      rttModeRange: 'Search range',
      label_jlinkRttAddress: 'RTT control block address',
      label_jlinkRttSearchRanges: 'RTT control block search ranges',
      hint_jlinkRttMode_auto: 'J-Link locates the RTT control block automatically; no address or range is needed. After a reset or flash it may not be able to recover collection automatically.',
      hint_jlinkRttMode_address: 'Address of the RTT control block, usually the firmware symbol _SEGGER_RTT, for example 0x20000000. Collection restarts at this address after a reset or flash.',
      hint_jlinkRttMode_range: 'Enter one or more address ranges where the RTT control block may be located. Syntax: <RangeStart [Hex]> <RangeSize>[, <Range1Start [Hex]> <RangeSize>, ...]. Example: 0x10000000 0x1000, 0x20000000 0x1000.',
      label_svdPath: 'CMSIS-SVD file',
      hint_svdPath: 'Optional full path to an SVD or XML file for decoding peripheral register fields.',
      label_gdbPath: 'GDB executable',
      hint_gdbPath: 'Full path to arm-none-eabi-gdb or gdb-multiarch. Leave empty to use arm-none-eabi-gdb from PATH.',
      label_toolCallTimeoutMs: 'Tool wait limit (ms)',
      hint_toolCallTimeoutMs: 'Maximum time one MCP tool call may wait, such as gdb_command waiting for a breakpoint or for execution to continue. Default 60000.',
      label_startupTimeoutMs: 'Server startup timeout (ms)',
      hint_startupTimeoutMs: 'Time allowed for the MCP service to make its first connection. The first npx download can be slow; default 180000.',
      save: 'Save and apply',
      saving: 'Saving…',
      discard: 'Discard changes',
      footerHint: 'Saving restarts the J-Link service and drops the current debug connection; reconnect to the target.',
      noticeSaved: 'Saved and submitted. DSH is reloading the J-Link service with the new settings; the current debug connection drops.',
      noticeInvalid: 'Fix the highlighted fields first.',
      noticeRejected: 'The save was rejected; the settings may have changed elsewhere. Your edits are kept and can be saved again.',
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
      errPortConflict: 'GDB, RTT and SWO ports must differ.',
      errSave: 'Save failed: ',
    };

    const FIELDS = {
      jlinkInstallDir: { kind: 'text', pick: 'directory' },
      jlinkDevice: { kind: 'text' },
      jlinkInterface: { kind: 'select', options: ['SWD', 'JTAG'] },
      jlinkSpeed: { kind: 'number', min: 1, max: 100000, step: 1 },
      jlinkSerial: { kind: 'text' },
      jlinkGdbPort: { kind: 'number', min: 1, max: 65535, step: 1 },
      jlinkRttPort: { kind: 'number', min: 1, max: 65535, step: 1 },
      jlinkSwoPort: { kind: 'number', min: 1, max: 65535, step: 1 },
      jlinkRttMode: { kind: 'radio' },
      jlinkRttAddress: { kind: 'text', placeholder: '0x20000000' },
      jlinkRttSearchRanges: { kind: 'text', placeholder: '0x10000000 0x1000, 0x20000000 0x1000' },
      svdPath: { kind: 'text', pick: 'file', accept: '.svd,.xml' },
      gdbPath: { kind: 'text', pick: 'file' },
      toolCallTimeoutMs: { kind: 'number', min: 1000, max: 3600000, step: 1 },
      startupTimeoutMs: { kind: 'number', min: 1000, max: 3600000, step: 1 },
    };

    const GROUPS = [
      { id: 'probe', titleKey: 'groupProbe', descKey: 'groupProbeDesc', keys: ['jlinkInstallDir', 'jlinkDevice', 'jlinkInterface', 'jlinkSpeed', 'jlinkSerial', 'jlinkGdbPort', 'jlinkRttPort', 'jlinkSwoPort'] },
      { id: 'target', titleKey: 'groupTarget', descKey: 'groupTargetDesc', keys: ['jlinkRttBlock', 'svdPath'] },
      { id: 'gdb', titleKey: 'groupGdb', descKey: 'groupGdbDesc', keys: ['gdbPath', 'toolCallTimeoutMs', 'startupTimeoutMs'] },
    ];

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
.dsh-jlink-cfg-actions { display: flex; gap: 8px; justify-content: flex-end; margin-left: auto; }
.dsh-jlink-cfg-btn { height: 32px; padding: 0 14px; border: 0.5px solid var(--dsw-alias-border-l4); border-radius: var(--dsw-radius-md); background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; font-weight: 500; cursor: pointer; }
.dsh-jlink-cfg-btn:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
.dsh-jlink-cfg-btn-primary { border-color: transparent; background: var(--dsw-alias-button-primary-fill); color: var(--dsw-alias-label-primary-foreground); }
.dsh-jlink-cfg-btn-primary:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover); }
.dsh-jlink-cfg-btn:disabled { opacity: 0.45; cursor: default; }
.dsh-jlink-cfg-btn:focus-visible { outline: none; border-color: var(--dsw-alias-state-business-primary); }
.dsh-jlink-cfg-note { margin: 0; font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-secondary); }
@media (max-width: 560px) { .dsh-jlink-cfg-grid { grid-template-columns: minmax(0, 1fr); } }
`;

    const RTT_MODES = ['auto', 'address', 'range'];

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

    function draftFrom(value) {
      const draft = {};
      for (const key of Object.keys(FIELDS)) {
        const raw = value ? value[key] : undefined;
        draft[key] = raw === undefined || raw === null ? '' : String(raw);
      }
      draft.jlinkRttMode = normalizeRttMode(draft.jlinkRttMode, draft.jlinkRttAddress);
      return draft;
    }

    function validateDraft(draft) {
      const errors = {};
      const text = (key) => String(draft[key] ?? '').trim();
      const int = (key) => {
        const raw = String(draft[key] ?? '').trim();
        return /^-?\d+$/.test(raw) ? Number(raw) : Number.NaN;
      };
      if (text('jlinkInstallDir') === '') errors.jlinkInstallDir = 'errRequired';
      if (text('jlinkDevice') === '') errors.jlinkDevice = 'errRequired';
      if (text('jlinkInterface') !== 'SWD' && text('jlinkInterface') !== 'JTAG') errors.jlinkInterface = 'errInterface';
      const speed = int('jlinkSpeed');
      if (!Number.isInteger(speed) || speed < 1 || speed > 100000) errors.jlinkSpeed = 'errSpeed';
      const ports = {};
      for (const key of ['jlinkGdbPort', 'jlinkRttPort', 'jlinkSwoPort']) {
        const port = int(key);
        if (!Number.isInteger(port) || port < 1 || port > 65535) errors[key] = 'errPort';
        else ports[key] = port;
      }
      const portValues = Object.values(ports);
      if (new Set(portValues).size !== portValues.length) {
        for (const key of Object.keys(ports)) errors[key] = 'errPortConflict';
      }
      const rttMode = normalizeRttMode(draft.jlinkRttMode, draft.jlinkRttAddress);
      if (rttMode === 'address') {
        const rttAddress = text('jlinkRttAddress');
        const address = Number(rttAddress);
        if (rttAddress === '') errors.jlinkRttAddress = 'errRttAddrRequired';
        else if (!/^(0[xX][0-9a-fA-F]+|\d+)$/.test(rttAddress) || !Number.isSafeInteger(address) || address < 0) errors.jlinkRttAddress = 'errRttAddr';
      } else if (rttMode === 'range') {
        const ranges = text('jlinkRttSearchRanges');
        if (ranges === '') errors.jlinkRttSearchRanges = 'errRttRangeRequired';
        else if (normalizeRttSearchRanges(ranges) === '') errors.jlinkRttSearchRanges = 'errRttRange';
      }
      for (const key of ['toolCallTimeoutMs', 'startupTimeoutMs']) {
        const timeout = int(key);
        if (!Number.isInteger(timeout) || timeout < 1000 || timeout > 3600000) errors[key] = 'errTimeout';
      }
      return errors;
    }

    function buildOps(draft) {
      const text = (key) => String(draft[key] ?? '').trim();
      const num = (key) => Number(String(draft[key] ?? '').trim());
      return [
        { op: 'set', path: ['jlinkInstallDir'], value: text('jlinkInstallDir') },
        { op: 'set', path: ['jlinkDevice'], value: text('jlinkDevice') },
        { op: 'set', path: ['jlinkInterface'], value: text('jlinkInterface') },
        { op: 'set', path: ['jlinkSpeed'], value: num('jlinkSpeed') },
        { op: 'set', path: ['jlinkSerial'], value: text('jlinkSerial') },
        { op: 'set', path: ['jlinkGdbPort'], value: num('jlinkGdbPort') },
        { op: 'set', path: ['jlinkRttPort'], value: num('jlinkRttPort') },
        { op: 'set', path: ['jlinkSwoPort'], value: num('jlinkSwoPort') },
        { op: 'set', path: ['jlinkRttMode'], value: normalizeRttMode(draft.jlinkRttMode, draft.jlinkRttAddress) },
        { op: 'set', path: ['jlinkRttAddress'], value: text('jlinkRttAddress') },
        { op: 'set', path: ['jlinkRttSearchRanges'], value: normalizeRttSearchRanges(text('jlinkRttSearchRanges')) || text('jlinkRttSearchRanges') },
        { op: 'set', path: ['svdPath'], value: text('svdPath') },
        { op: 'set', path: ['gdbPath'], value: text('gdbPath') },
        { op: 'set', path: ['toolCallTimeoutMs'], value: num('toolCallTimeoutMs') },
        { op: 'set', path: ['startupTimeoutMs'], value: num('startupTimeoutMs') },
      ];
    }

    function ConfigPanel(props) {
      const t = typeof props.t === 'function' ? props.t : typeof props.tt === 'function' ? props.tt : (key) => ZH[key] ?? key;
      const form = props.configForm || props.form;
      const subscribe = React.useCallback((callback) => form.subscribe(callback), [form]);
      const getSnapshot = React.useCallback(() => form.getSnapshot(), [form]);
      const snapshot = React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
      const [draft, setDraft] = React.useState(null);
      const [dirty, setDirty] = React.useState(false);
      const [saving, setSaving] = React.useState(false);
      const [errors, setErrors] = React.useState({});
      const [notice, setNotice] = React.useState(null);
      const [picking, setPicking] = React.useState(null);
      const lastRevision = React.useRef(undefined);
      const fileInputRef = React.useRef(null);
      const pendingFileField = React.useRef(null);

      const revision = snapshot ? snapshot.revision : undefined;
      const status = snapshot ? snapshot.status : 'loading';
      React.useEffect(() => {
        if (status === 'ready' && snapshot && snapshot.value) {
          // A revision change from elsewhere must not discard edits the user
          // has not saved yet; a clean form (or a confirmed save, which clears
          // `dirty` first) follows the latest accepted snapshot.
          if (!dirty || lastRevision.current === undefined) {
            setDraft(draftFrom(snapshot.value));
            setDirty(false);
            setErrors({});
          }
          lastRevision.current = snapshot.revision;
        }
      }, [revision, status]);

      if (props.view === 'summary') {
        const v = snapshot && snapshot.value ? snapshot.value : {};
        return h('span', null, t('summary', {
          iface: v.jlinkInterface || 'SWD',
          speed: v.jlinkSpeed === undefined ? 4000 : v.jlinkSpeed,
          device: v.jlinkDevice || '',
        }));
      }

      if (!form) return h('p', { className: 'dsh-jlink-cfg-note' }, t('unavailable'));

      const disabled = saving || picking !== null || !snapshot || snapshot.writable === false;
      const PORT_KEYS = ['jlinkGdbPort', 'jlinkRttPort', 'jlinkSwoPort'];
      const applyFieldValue = (key, value) => {
        setDraft((prev) => ({ ...prev, [key]: value }));
        setDirty(true);
        setNotice(null);
        setErrors((prev) => {
          const clear = PORT_KEYS.includes(key) ? PORT_KEYS
            : key === 'jlinkRttMode' ? ['jlinkRttMode', 'jlinkRttAddress', 'jlinkRttSearchRanges']
            : [key];
          let changed = false;
          const next = { ...prev };
          for (const target of clear) {
            if (next[target] !== undefined) {
              delete next[target];
              changed = true;
            }
          }
          return changed ? next : prev;
        });
      };
      const setField = (key) => (event) => { applyFieldValue(key, event.target.value); };

      const onChoose = async (key) => {
        const field = FIELDS[key];
        if (!field || !field.pick || saving || picking !== null) return;
        setNotice(null);
        if (field.pick === 'file') {
          const input = fileInputRef.current;
          if (!input) {
            setNotice({ kind: 'error', key: 'errPickFileUnavailable' });
            return;
          }
          pendingFileField.current = key;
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
        setPicking(key);
        try {
          const path = await pick();
          if (path === undefined) {
            setNotice({ kind: 'error', key: 'errPickUnavailable' });
          } else if (typeof path === 'string' && path.trim() !== '') {
            applyFieldValue(key, path);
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
        const key = pendingFileField.current;
        pendingFileField.current = null;
        if (!file || !key) {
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
        applyFieldValue(key, path);
      };

      const onDiscard = () => {
        if (!snapshot || !snapshot.value || picking !== null) return;
        setDraft(draftFrom(snapshot.value));
        setDirty(false);
        setErrors({});
        setNotice(null);
        pendingFileField.current = null;
      };

      const onSave = async () => {
        if (!draft || saving || picking !== null) return;
        const found = validateDraft(draft);
        setErrors(found);
        if (Object.keys(found).length > 0) {
          setNotice({ kind: 'error', key: 'noticeInvalid' });
          const first = Object.keys(found)[0];
          if (first && typeof document !== 'undefined') {
            const element = document.getElementById('dsh-jlink-cfg-' + first);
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
          const accepted = await form.mutate(buildOps(draft), snapshot.revision);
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

      const renderRttBlock = () => {
        const mode = normalizeRttMode(draft ? draft.jlinkRttMode : 'auto', draft ? draft.jlinkRttAddress : '');
        const errorKey = mode === 'address' ? 'jlinkRttAddress' : mode === 'range' ? 'jlinkRttSearchRanges' : '';
        const activeError = errorKey && errors[errorKey] ? errorKey : '';
        const labelId = 'dsh-jlink-cfg-rtt-label';
        const hintId = 'dsh-jlink-cfg-rtt-hint';
        const errorId = 'dsh-jlink-cfg-rtt-error';
        const radios = RTT_MODES.map((option) => h('label', { key: option, className: 'dsh-jlink-cfg-mode' }, [
          h('input', {
            key: 'radio',
            type: 'radio',
            name: 'dsh-jlink-rtt-mode',
            value: option,
            checked: mode === option,
            disabled,
            onChange: setField('jlinkRttMode'),
          }),
          h('span', { key: 'text' }, t('rttMode' + option.charAt(0).toUpperCase() + option.slice(1))),
        ]));
        let input = null;
        if (mode === 'address' || mode === 'range') {
          const fieldKey = mode === 'address' ? 'jlinkRttAddress' : 'jlinkRttSearchRanges';
          const field = FIELDS[fieldKey];
          input = h('input', {
            key: 'input',
            id: 'dsh-jlink-cfg-' + fieldKey,
            name: fieldKey,
            type: 'text',
            value: draft ? draft[fieldKey] : '',
            disabled,
            placeholder: field.placeholder || '',
            autoComplete: 'off',
            spellCheck: false,
            'aria-label': t('label_' + fieldKey),
            'aria-invalid': activeError === fieldKey ? 'true' : undefined,
            'aria-describedby': activeError === fieldKey ? hintId + ' ' + errorId : hintId,
            'aria-errormessage': activeError === fieldKey ? errorId : undefined,
            className: 'dsh-jlink-cfg-input',
            onChange: setField(fieldKey),
          });
        }
        return h('div', { key: 'jlinkRttBlock', className: 'dsh-jlink-cfg-field dsh-jlink-cfg-rtt' }, [
          h('span', { key: 'label', id: labelId, className: 'dsh-jlink-cfg-label' }, t('label_rttControlBlock')),
          h('div', { key: 'modes', className: 'dsh-jlink-cfg-modes', role: 'radiogroup', 'aria-labelledby': labelId }, radios),
          input,
          h('p', { key: 'hint', id: hintId, className: 'dsh-jlink-cfg-hint' }, t('hint_jlinkRttMode_' + mode)),
          activeError ? h('p', { key: 'error', id: errorId, className: 'dsh-jlink-cfg-error', role: 'alert' }, t(errors[activeError])) : null,
        ]);
      };

      const renderField = (key) => {
        if (key === 'jlinkRttBlock') return renderRttBlock();
        const field = FIELDS[key];
        const id = 'dsh-jlink-cfg-' + key;
        const hintId = id + '-hint';
        const errorId = id + '-error';
        const value = draft ? draft[key] : '';
        const invalid = errors[key] ? 'true' : undefined;
        const common = {
          key: 'control',
          id,
          name: key,
          value,
          disabled,
          'aria-invalid': invalid,
          'aria-describedby': errors[key] ? hintId + ' ' + errorId : hintId,
          'aria-errormessage': errors[key] ? errorId : undefined,
          className: 'dsh-jlink-cfg-input',
          onChange: setField(key),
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
            placeholder: field.placeholder || '',
            autoComplete: 'off',
            spellCheck: false,
          });
        }
        const controlNode = field.pick
          ? h('div', { key: 'control-row', className: 'dsh-jlink-cfg-path' }, [
            control,
            h('button', {
              key: 'pick',
              type: 'button',
              className: 'dsh-jlink-cfg-btn dsh-jlink-cfg-pick',
              disabled: disabled || (picking !== null && picking !== key),
              'aria-label': t('chooseAria', { label: t('label_' + key) }),
              onClick: () => { void onChoose(key); },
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

      let body;
      if (status === 'unavailable') {
        body = h('p', { className: 'dsh-jlink-cfg-note' }, t('unavailable'));
      } else if (status === 'loading' || !draft) {
        body = h('p', { className: 'dsh-jlink-cfg-note' }, t('loading'));
      } else {
        const message = notice ? (notice.text || t(notice.key)) : (!snapshot.writable ? t('readOnly') : t('footerHint'));
        body = h(React.Fragment, null, [
          ...GROUPS.map((group) => h('div', { key: group.id, className: 'dsh-jlink-cfg-group' }, [
            h('h4', { key: 'title', className: 'dsh-jlink-cfg-group-title' }, t(group.titleKey)),
            h('p', { key: 'desc', className: 'dsh-jlink-cfg-group-desc' }, t(group.descKey)),
            h('div', { key: 'panel', className: 'dsh-jlink-cfg-panel' },
              h('div', { className: 'dsh-jlink-cfg-grid' }, group.keys.map(renderField))),
          ])),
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
        });
      },
    };
  },
});
