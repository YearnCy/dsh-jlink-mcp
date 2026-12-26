[English](README.md) | [中文](README.zh.md)

# J-Link debug bridge

DeepSeek Harness bundle that connects the open-source
[Klievan/jlink-mcp](https://github.com/Klievan/jlink-mcp) server (npm package
`jlink-mcp@0.8.0`) to the desktop profile with global machine settings, a list
of project profiles, J-Link probe enumeration and allocation, and an embedded
debug skill.

## Configuration page

Open **Settings → Plugins → J-Link debug bridge**. The bundle page shows the
same form as the **Configure** page of the `jlink-config` row.

### Global settings

These apply to this computer and are independent of a project:

- **J-Link installation directory** and **GDB executable**, each with a
  **Choose** button beside the field. The installation directory opens the
  native folder chooser; the GDB and SVD fields open a file chooser. After the
  selection is confirmed, the full path is filled into the field, and
  **Save and apply** remains the step that persists it. In the Desktop app the
  file chooser fills host paths through the application's path bridge; a plain
  browser tab cannot read the host path of a chosen file and asks for manual
  entry instead.
- **Base local ports**: GDB Server (`2331`), public RTT Hub telnet (`19021`)
  and SWO telnet (`2332`). Each MCP instance also uses a private RTT telnet
  port for its GDB Server upstream (`20021` by default). When several probes
  run at once, the Host assigns each instance a non-conflicting quartet
  starting from these base values.
- **Wait limits**: `toolCallTimeoutMs` and `startupTimeoutMs`.

### Project profiles

The **Projects and chips** list stores any number of profiles. Each profile has
a name, target device, SWD/JTAG interface, clock speed, optional probe serial
number, RTT control block parameters, and optional CMSIS-SVD file. The list
supports adding, duplicating, deleting and editing profiles. There is no
default profile: every session chooses its own profile from the right-sidebar
J-Link panel.

The RTT control block mirrors J-Link RTT Viewer:

- **Auto detection** takes no parameter.
- **Address** takes the exact control-block address (`_SEGGER_RTT`), such as
  `0x20000000`.
- **Search range** takes one or more `start size` pairs, such as
  `0x10000000 0x1000, 0x20000000 0x1000`.

The hint under the control changes with the selected mode, and only the
parameters for the active mode are required.

### Per-session selection and probes

Each conversation selects its own project profile from the picker in the
right-sidebar **J-Link** panel. When a session has a profile, the Host:

1. enumerates attached probes with `JLink.exe -NoGui 1` and `ShowEmuList`
   (probe-side only; it does not connect to or reset the target);
2. acquires the profile's pinned probe serial, or the first free detected probe
   when the serial is empty;
3. allocates a free local GDB/RTT/SWO port trio and mounts an agent-scoped
   `jlink` MCP client instance for that session.

The same probe is leased to one session at a time. A second session selecting a
profile that needs the same busy probe reports the conflict instead of opening
it twice. Two probes can be leased concurrently by two sessions, each with its
own MCP instance, ports and project settings. A probe is released when its
session changes profile or is disposed.

The **Refresh probes** button rescans connected probes and shows their serial,
product and busy/free state. Runtime lease information is stored in the live
`jlink-config` settings namespace so all session pickers see it.

### Right sidebar panel

Open the right sidebar's **More tools / start** list and choose **J-Link
debugging** under the `J-Link` chip. The per-session panel shows the selected
project profile, its target device, interface, speed, RTT control block,
probe serial and allocated GDB/RTT/SWO ports, plus the current session's
connection state and the global GDB executable. It can:

- switch the current session's project profile from the picker inside the
  panel;
- refresh connected probes;
- expand **Edit config** and edit the full global/project configuration in
  place. Saving still goes through the `jlink-config` settings namespace and
  reconciles affected J-Link instances;
- open or close **RTT log** for the current session. The live log drawer is
  closed by default, keeps its open state per session, and does not appear in
  other sessions. When open, it polls only the current session's RTT Hub for
  batched new lines and offers pause, clear, follow-tail and close controls.
  It is docked in the composer's below-card dock and takes layout space while
  open, so it never covers the message composer or its controls;
- report busy, connecting, unavailable, missing-profile and probe-scan errors
  in the panel.

Older saved settings with the single-project fields (`jlinkDevice`,
`jlinkInterface`, `jlinkSpeed`, `jlinkSerial`, `jlinkRttMode`, `jlinkRttAddress`,
`jlinkRttSearchRanges`, `svdPath`) are migrated into one project profile.

Saving writes the live `jlink-config` settings namespace (volatile fields).
The Host reconciles open sessions, allocates probes and reloads only the
affected J-Link MCP instances; current debug connections drop and the probe is
reacquired. The configuration is persisted in the profile's patch layer, not in
this bundle's files.

Conditional breakpoints, watchpoints and auto-continue after a hit are not
stored here: the AI sends those GDB commands during a session through
`gdb_command`.

The Host passes the profile's RTT mode to its MCP instance as `JLINK_RTT_ADDR`
(address mode), `JLINK_RTT_SEARCH_RANGES` (search-range mode), or neither (auto
detection). A probe serial is always passed as `JLINK_SERIAL` for the leased
probe.

#### RTT Hub and live log drawer

Each active session has one Host-side **RTT Hub** that is the sole reader of
its GDB Server's private RTT telnet port. The Hub continuously drains the target
RTT ring into a bounded 4000-line host ring and fans the raw byte stream out
to independent downstream clients on the public RTT port:

- `jlink-mcp` RTT tools connect to the public port through `JLINK_RTT_PORT`;
- J-Link RTT Viewer can attach in **Existing Session** mode to the session's
  public RTT telnet port (`--connection localport 19021` by default);
- J-Link RTT Client can connect there with `-rtttelnetport 19021`;
- the DSH **RTT log** drawer polls the Host RPC channel `/jlink-rtt` at a low
  UI refresh rate and never owns an upstream RTT connection.

The GDB Server TCP side uses `JLINK_RTT_SERVER_PORT` (allocated as
`public + 1000`), while `JLINK_RTT_PORT` remains the public Hub port used by
RTT tools and external viewers. Downstream input is forwarded to the same
upstream RTT channel. The drawer is host-side only: closing it, pausing it or
having the page hidden never stops the Hub or consumes a target RTT copy.

## MCP tools

48 tools exposed under the session-local `jlink` namespace, covering:

- J-Link GDB Server lifecycle, persistent GDB sessions and `gdb_command`
  (conditional breakpoints, watchpoints, raw GDB expressions), call stacks,
  locals and registers;
- target reset, halt, resume, instruction stepping, flash programming and
  memory access;
- RTT logging, CMSIS-SVD peripheral decoding and Cortex-M fault diagnosis.

Tools are registered with `toolLoading: on-demand`; a session that selected a
profile loads the ones it needs with `mcp__jlink__load_tools`, then calls e.g.
`mcp__jlink__check_setup` or `mcp__jlink__gdb_connect`. Sessions without a
selected profile do not receive J-Link MCP tools.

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
- Initial project profile: `XMC4700-1536`, SWD at `4000 kHz`, RTT in **Auto detection**
  mode, serial empty (first free probe)
- Base ports: GDB Server `2331`, RTT `19021`, SWO `2332`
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
npm registry are not used at runtime. Node.js 18+ is still required. The
standalone path is resolved relative to the plugin entry, so the bundle can be
installed in another directory.
The npm package and its dependencies are MIT/open-source; the SEGGER J-Link
Software and Documentation Pack and GDB remain separate prerequisites.

## Limits

- Requires the proprietary SEGGER J-Link Software and Documentation Pack and a
  physical J-Link probe; the bundle itself contains no hardware code.
- Probe enumeration uses `ShowEmuList`; it lists connected J-Link debuggers and
  does not connect to the target. Multiple probes can be leased concurrently,
  but one probe serves one debugging session at a time.
- Probe enumeration was verified with two attached J-Link probes. Per-session
  MCP mounting and tool registration were exercised without target hardware;
  actual target debugging (reset, flashing, breakpoints, RTT and the GDB
  bridge) remains unverified on hardware. The local search-range patch has
  passed syntax checks only and has not been tested against a probe.
- Breakpoints stop the CPU; use RTT for continuous logs.
