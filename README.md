# J-Link debug bridge

DeepSeek Harness bundle that connects the open-source
[Klievan/jlink-mcp](https://github.com/Klievan/jlink-mcp) server (npm package
`jlink-mcp@0.8.0`) to the desktop profile and adds a configuration page for the
probe and GDB.

## Configuration page

Open **Settings → Plugins → J-Link debug bridge**. The bundle page shows the
same form as the **Configure** page of the `jlink-config` row.

Editable settings:

- **Probe and target**: J-Link installation directory, target device,
  SWD/JTAG interface, clock speed in kHz, probe serial number, GDB Server /
  RTT / SWO ports.
- **RTT and register symbols**: RTT control-block mode and its mode-specific
  parameters, plus the CMSIS-SVD file path. The three modes mirror J-Link RTT
  Viewer: **Auto detection** takes no parameter; **Address** takes the exact
  control-block address (`_SEGGER_RTT`), such as `0x20000000`; **Search range**
  takes one or more `start size` pairs, such as
  `0x10000000 0x1000, 0x20000000 0x1000`. The hint under the control changes
  with the selected mode, and only the parameters for the active mode are
  required.
- **GDB behaviour**: GDB executable, per-tool wait limit
  (`toolCallTimeoutMs`), and MCP startup timeout.

The J-Link installation directory, CMSIS-SVD file and GDB executable each
have a **Choose** button beside the field. The installation directory opens
the native folder chooser; the SVD and GDB fields open a file chooser. After
the selection is confirmed, the full path is filled into the field, and
**Save and apply** remains the step that persists it. In the Desktop app the
file chooser fills host paths through the application's path bridge; a plain
browser tab cannot read the host path of a chosen file and asks for manual
entry instead.

Saving writes the live `jlink-config` settings namespace (volatile fields).
The Host half mirrors the values into the `mcp-jlink` MCP client row through
`ctx.configEditor.editRow`, and DSH reloads `jlink-mcp` with the new
environment. The current debug connection drops; reconnect the probe after
saving. The configuration is persisted in the profile's patch layer, not in
this bundle's files.

Conditional breakpoints, watchpoints and auto-continue after a hit are not
stored here: the AI sends those GDB commands during a session through
`gdb_command`. The page configures the GDB executable and how long one tool
call may wait.

The Host mirrors the RTT mode into the `mcp-jlink` environment as
`JLINK_RTT_ADDR` (address mode), `JLINK_RTT_SEARCH_RANGES` (search-range mode),
or neither (auto detection). A saved `jlinkRttAddress` from an older version
is treated as address mode when `jlinkRttMode` is absent.

## MCP tools

48 tools exposed under the `jlink` namespace, covering:

- J-Link GDB Server lifecycle, persistent GDB sessions and `gdb_command`
  (conditional breakpoints, watchpoints, raw GDB expressions), call stacks,
  locals and registers;
- target reset, halt, resume, instruction stepping, flash programming and
  memory access;
- RTT logging, CMSIS-SVD peripheral decoding and Cortex-M fault diagnosis.

Tools are registered with `toolLoading: on-demand`; load the ones a session
needs with `mcp__jlink__load_tools`, then call e.g.
`mcp__jlink__check_setup` or `mcp__jlink__gdb_connect`.

## Bundled debug skill

The plugin embeds `skills/jlink-mcp-debug/SKILL.md` and registers it through
`ctx.skills.register()` whenever the Host `skills` service is available. DSH's
normal skill catalog then advertises `jlink-mcp-debug` once in every new
session before the first request, and the model loads the full instructions on
demand with the `skill` tool when a task involves `mcp__jlink__*`. No
project-local `.dsh/skills` file or extra skill-directory configuration is
needed. The `skills` directory is part of the package `files` list. The bundled
instructions do not contain project-specific paths, ELF files or verified
breakpoints; configure those in the plugin settings or project notes for each
target.

## Defaults on this machine

- `JLINK_INSTALL_DIR`: `C:\Program Files\SEGGER\JLink_V976a`
- `JLINK_DEVICE`: `XMC4700-1536` (matches the 0x180000-byte flash region in
  `linker_script.ld`)
- `SWD` at `4000 kHz`; GDB Server port `2331`, RTT port `19021`, SWO port
  `2332`; RTT control block in **Auto detection** mode
- GDB: Arm GNU Toolchain 15.2.Rel1
  `D:\tool\arm-gnu-toolchain-15.2.rel1-mingw-w64-i686-arm-none-eabi\bin\arm-none-eabi-gdb.exe`
  (GDB 16.3.90, build arm-15.86), independent of S32DS and DAVE.

The server is vendored under `runtime/jlink-mcp/` at `jlink-mcp@0.8.0`
with its dependency tree locked by `package-lock.json`; the bundled standalone
entry additionally carries a local RTT search-range patch. It reads
`JLINK_RTT_SEARCH_RANGES` and applies the ranges to the GDB Server with
`SetRTTSearchRanges`, then restarts the control-block scan with `SetRTTAddr 0`.
The upstream package itself does not support search ranges. The server is started over
stdio with `node` running
`runtime/jlink-mcp/node_modules/jlink-mcp/out/mcp/standalone.js`; `npx` and the
npm registry are not used at runtime. Node.js 18+ is still required, and the
`args` path in `cordis.patch.yml` must be updated if the bundle directory moves.
The npm package and its dependencies are MIT/open-source; the SEGGER J-Link
Software and Documentation Pack and GDB remain separate prerequisites.

## Limits

- Requires the proprietary SEGGER J-Link Software and Documentation Pack and a
  physical J-Link probe; the bundle itself contains no hardware code.
- MCP handshake and tool discovery were smoke-tested during setup. No probe was
  connected, so reset, flashing, breakpoints, RTT and the GDB bridge remain
  unverified on hardware. The local search-range patch has passed syntax
  checks only and has not been tested against a probe.
- Breakpoints stop the CPU; use RTT for continuous logs.
