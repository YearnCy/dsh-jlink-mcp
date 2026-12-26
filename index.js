import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// This bundle is linked from the workspace instead of living under the
// profile's node_modules, so resolve DSH's shipped schema package from the
// installation anchor rather than walking up from the workspace directory.
const installAnchor = process.env.DSH_INSTALL_DIR
  ? join(process.env.DSH_INSTALL_DIR, 'package.json')
  : join(process.env.DSH_PROFILE_DIR || process.cwd(), 'package.json');
const schemaModule = createRequire(installAnchor)('@deepseek-ai/schemastery');
const Schema = schemaModule && schemaModule.default ? schemaModule.default : schemaModule;

/**
 * Settings carrier for the J-Link MCP bridge.
 *
 * The fields are volatile, so the Plugins page can edit them live and this
 * plugin can mirror them into the `mcp-jlink` MCP client row without being
 * remounted. The MCP client reloads jlink-mcp when that row's config changes.
 */
export const name = 'jlink-config';

export const inject = ['configEditor'];

export const Config = Schema.object({
  jlinkInstallDir: Schema.string().default('C:\\Program Files\\SEGGER\\JLink_V976a').volatile(),
  jlinkDevice: Schema.string().default('XMC4700-1536').volatile(),
  jlinkInterface: Schema.string().default('SWD').volatile(),
  jlinkSpeed: Schema.number().step(1).min(1).max(100000).default(4000).volatile(),
  jlinkSerial: Schema.string().default('').volatile(),
  jlinkGdbPort: Schema.number().step(1).min(1).max(65535).default(2331).volatile(),
  jlinkRttPort: Schema.number().step(1).min(1).max(65535).default(19021).volatile(),
  jlinkSwoPort: Schema.number().step(1).min(1).max(65535).default(2332).volatile(),
  jlinkRttMode: Schema.string().default('').volatile(),
  jlinkRttAddress: Schema.string().default('').volatile(),
  jlinkRttSearchRanges: Schema.string().default('').volatile(),
  svdPath: Schema.string().default('').volatile(),
  gdbPath: Schema.string().default('D:\\tool\\arm-gnu-toolchain-15.2.rel1-mingw-w64-i686-arm-none-eabi\\bin\\arm-none-eabi-gdb.exe').volatile(),
  toolCallTimeoutMs: Schema.number().step(1).min(1000).max(3600000).default(60000).volatile(),
  startupTimeoutMs: Schema.number().step(1).min(1000).max(3600000).default(180000).volatile(),
});

const TARGET_ROW_ID = 'mcp-jlink';
const DEBUG_SKILL_FILE = fileURLToPath(new URL('./skills/jlink-mcp-debug/SKILL.md', import.meta.url));
const DEBUG_SKILL_DIR = dirname(DEBUG_SKILL_FILE);

function loadBundledDebugSkill() {
  const raw = readFileSync(DEBUG_SKILL_FILE, 'utf8');
  const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(raw);
  if (!frontmatter) throw new Error('bundled skill is missing YAML frontmatter');
  const meta = {};
  for (const line of frontmatter[1].split(/\r?\n/)) {
    const pair = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
    if (!pair) continue;
    let value = pair[2].trim();
    if (value.length >= 2 && ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")))) {
      value = value.slice(1, -1);
    }
    meta[pair[1]] = value;
  }
  for (const key of ['name', 'description']) {
    if (!meta[key]) throw new Error(`bundled skill frontmatter is missing "${key}"`);
  }
  return {
    name: meta.name,
    description: meta.description,
    ...(meta.whenToUse ? { whenToUse: meta.whenToUse } : {}),
    content: raw.slice(frontmatter[0].length).replace(/^\s*\n/, ''),
    source: 'bundled',
    path: DEBUG_SKILL_FILE,
    resourceBase: { kind: 'directory', path: DEBUG_SKILL_DIR },
    invocation: { modelInvocable: true, userInvocable: true },
  };
}

function normalizeRttMode(mode, address) {
  const raw = String(mode ?? '').trim().toLowerCase();
  if (raw === 'searchrange' || raw === 'search-range' || raw === 'search_ranges') return 'range';
  if (raw === 'auto' || raw === 'address' || raw === 'range') return raw;
  return String(address ?? '').trim() !== '' ? 'address' : 'auto';
}

function parseRttAddress(value) {
  const raw = String(value ?? '').trim();
  if (!/^(0[xX][0-9a-fA-F]+|\d+)$/.test(raw)) return '';
  const number = Number(raw);
  return Number.isSafeInteger(number) && number >= 0 ? String(number) : '';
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

function readSettings(config) {
  const text = (ref) => String(ref.get() ?? '').trim();
  const integer = (ref, fallback) => {
    const value = Number(ref.get());
    return Number.isFinite(value) ? Math.trunc(value) : fallback;
  };
  const iface = text(config.jlinkInterface).toUpperCase() === 'JTAG' ? 'JTAG' : 'SWD';
  const rttAddress = text(config.jlinkRttAddress);
  const rttMode = normalizeRttMode(text(config.jlinkRttMode), rttAddress);
  return {
    installDir: text(config.jlinkInstallDir),
    device: text(config.jlinkDevice),
    iface,
    speed: integer(config.jlinkSpeed, 4000),
    serial: text(config.jlinkSerial),
    gdbPort: integer(config.jlinkGdbPort, 2331),
    rttPort: integer(config.jlinkRttPort, 19021),
    swoPort: integer(config.jlinkSwoPort, 2332),
    rttMode,
    rttAddress: rttMode === 'address' ? parseRttAddress(rttAddress) : '',
    rttSearchRanges: rttMode === 'range' ? normalizeRttSearchRanges(text(config.jlinkRttSearchRanges)) : '',
    svdPath: text(config.svdPath),
    gdbPath: text(config.gdbPath),
    toolCallTimeoutMs: integer(config.toolCallTimeoutMs, 60000),
    startupTimeoutMs: integer(config.startupTimeoutMs, 180000),
  };
}

function desiredEnv(settings) {
  return {
    JLINK_INSTALL_DIR: settings.installDir,
    JLINK_DEVICE: settings.device,
    JLINK_INTERFACE: settings.iface,
    JLINK_SPEED: String(settings.speed),
    JLINK_SERIAL: settings.serial,
    JLINK_GDB_PORT: String(settings.gdbPort),
    JLINK_RTT_PORT: String(settings.rttPort),
    JLINK_SWO_PORT: String(settings.swoPort),
    JLINK_RTT_ADDR: settings.rttAddress,
    JLINK_RTT_SEARCH_RANGES: settings.rttSearchRanges,
    SVD_PATH: settings.svdPath,
    GDB_PATH: settings.gdbPath,
  };
}

function applyToRow(current, settings) {
  return {
    ...current,
    env: {
      ...(current.env && typeof current.env === 'object' ? current.env : {}),
      ...desiredEnv(settings),
    },
    toolCallTimeoutMs: settings.toolCallTimeoutMs,
    startupTimeoutMs: settings.startupTimeoutMs,
  };
}

function differsFromRow(current, settings) {
  if (Number(current.toolCallTimeoutMs) !== settings.toolCallTimeoutMs) return true;
  if (Number(current.startupTimeoutMs) !== settings.startupTimeoutMs) return true;
  const env = current.env && typeof current.env === 'object' ? current.env : {};
  for (const [key, value] of Object.entries(desiredEnv(settings))) {
    if (String(env[key] ?? '') !== value) return true;
  }
  return false;
}

export function apply(ctx, config) {
  // Both events below can fire in an async context descended from the HMR
  // transaction that applies the settings document. Mirroring into mcp-jlink
  // calls configEditor.editRow, which needs its own HMR transaction, so schedule
  // that work with the HMR transaction context exited.
  const outsideTransaction = (callback) => {
    const hmr = typeof ctx.get === 'function' ? ctx.get('hmr') : undefined;
    const transactions = hmr && hmr.executing;
    if (transactions && typeof transactions.exit === 'function') {
      transactions.exit(callback);
    } else {
      callback();
    }
  };

  const warn = (message, error) => {
    const detail = error && error.message ? error.message : String(error);
    if (ctx.logger && typeof ctx.logger.warn === 'function') {
      ctx.logger.warn('[jlink-config] %s: %s', message, detail);
    } else {
      console.warn(`[jlink-config] ${message}:`, detail);
    }
  };

  ctx.inject(['skills'], (sub) => {
    sub.effect(() => {
      try {
        return sub.skills.register(loadBundledDebugSkill());
      } catch (error) {
        warn('could not register the bundled debug skill', error);
        return () => {};
      }
    }, 'jlink-mcp: bundled debug skill');
  });

  const findTargetRow = () => {
    for (const entry of ctx.loader.entries()) {
      if (entry.options && entry.options.id === TARGET_ROW_ID) return entry;
    }
    return undefined;
  };

  const sync = async () => {
    const entry = findTargetRow();
    if (entry === undefined) return;
    const settings = readSettings(config);
    const current = entry.options.config ?? {};
    if (!differsFromRow(current, settings)) return;
    await ctx.configEditor.editRow(entry, (currentConfig) => applyToRow(currentConfig, settings));
  };

  let tail = Promise.resolve();
  const scheduleSync = () => {
    const run = () => sync().catch((error) => {
      warn('could not apply settings to mcp-jlink', error);
    });
    tail = tail.then(run, run);
  };

  ctx.on('loader/volatile-update', () => { outsideTransaction(() => { scheduleSync(); }); });
  // Settings-form saves resolve the volatile refs before the Loader reconciles,
  // so they emit no loader/volatile-update. The settings service announces the
  // changed document revision after the write instead.
  ctx.on('settings/document-updated', (namespace) => {
    if (namespace === 'jlink-config') outsideTransaction(() => { scheduleSync(); });
  });

  // Reconcile a settings override saved in an earlier run with the MCP row.
  // When both already agree this is a no-op.
  ctx.effect(() => {
    const timer = setTimeout(() => { outsideTransaction(() => { scheduleSync(); }); }, 0);
    return () => { clearTimeout(timer); };
  }, 'jlink-config: initial sync');
}
