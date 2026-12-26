import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer, createConnection } from 'node:net';
import { dirname, join } from 'node:path';
import { StringDecoder } from 'node:string_decoder';
import { fileURLToPath, pathToFileURL } from 'node:url';

// This bundle is linked from the workspace instead of living under the
// profile's node_modules, so resolve DSH's shipped packages from the
// installation anchor rather than walking up from the workspace directory.
const installAnchor = process.env.DSH_INSTALL_DIR
  ? join(process.env.DSH_INSTALL_DIR, 'package.json')
  : join(process.env.DSH_PROFILE_DIR || process.cwd(), 'package.json');
const installRequire = createRequire(installAnchor);
const schemaModule = installRequire('@deepseek-ai/schemastery');
const Schema = schemaModule && schemaModule.default ? schemaModule.default : schemaModule;

export const name = 'jlink-config';

export const inject = ['configEditor'];

/**
 * Settings carrier for the J-Link MCP bridge.
 *
 * Global machine settings and per-project target profiles live in this one
 * volatile settings namespace. The Host resolves a session's selected project
 * profile into a probe lease and mounts an agent-scoped MCP client instance,
 * so different sessions can use different probes concurrently without sharing
 * a global tool namespace.
 */
export const Config = Schema.object({
  // Global machine settings.
  jlinkInstallDir: Schema.string().default('C:\\Program Files\\SEGGER\\JLink_V976a').volatile(),
  jlinkGdbPort: Schema.number().step(1).min(1).max(65535).default(2331).volatile(),
  jlinkRttPort: Schema.number().step(1).min(1).max(65535).default(19021).volatile(),
  jlinkSwoPort: Schema.number().step(1).min(1).max(65535).default(2332).volatile(),
  gdbPath: Schema.string().default('D:\\tool\\arm-gnu-toolchain-15.2.rel1-mingw-w64-i686-arm-none-eabi\\bin\\arm-none-eabi-gdb.exe').volatile(),
  toolCallTimeoutMs: Schema.number().step(1).min(1000).max(3600000).default(60000).volatile(),
  startupTimeoutMs: Schema.number().step(1).min(1000).max(3600000).default(180000).volatile(),

  // Project profiles and per-session routing.
  jlinkProfiles: Schema.string().default('').volatile(),
  // Legacy storage retained so older saved settings still validate; profiles
  // are selected per session and this value no longer affects routing.
  jlinkDefaultProfileId: Schema.string().default('').volatile(),
  jlinkSessionProfiles: Schema.string().default('{}').volatile(),
  jlinkWorkspaceProfiles: Schema.string().default('{}').volatile(),
  jlinkProbeScanNonce: Schema.string().default('').volatile(),
  jlinkRuntimeJson: Schema.string().default('').volatile(),

  // Legacy single-project fields, kept so an older saved configuration migrates
  // into the first project profile without losing its target settings.
  jlinkDevice: Schema.string().default('XMC4700-1536').volatile(),
  jlinkInterface: Schema.string().default('SWD').volatile(),
  jlinkSpeed: Schema.number().step(1).min(1).max(100000).default(4000).volatile(),
  jlinkSerial: Schema.string().default('').volatile(),
  jlinkRttMode: Schema.string().default('').volatile(),
  jlinkRttAddress: Schema.string().default('').volatile(),
  jlinkRttSearchRanges: Schema.string().default('').volatile(),
  svdPath: Schema.string().default('').volatile(),
});

const TARGET_ROW_ID = 'jlink-config';
const RUNTIME_ENTRY = fileURLToPath(new URL('./runtime/jlink-mcp/node_modules/jlink-mcp/out/mcp/standalone.js', import.meta.url));
const DEBUG_SKILL_FILE = fileURLToPath(new URL('./skills/jlink-mcp-debug/SKILL.md', import.meta.url));
const DEBUG_SKILL_DIR = dirname(DEBUG_SKILL_FILE);
const RTT_MODES = ['auto', 'address', 'range'];
const RTT_HUB_CHANNEL = '/jlink-rtt';
const RTT_HUB_MAX_LINES = 4000;
const RTT_HUB_MAX_LINE_CHARS = 16000;

function stripRttAnsi(value) {
  return String(value ?? '')
    .replace(/\x1b\][^\x07]*(?:\x07|\x1b\\)/g, '')
    .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '')
    .replace(/\r/g, '');
}

function clampInteger(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(number)));
}

/**
 * One RTT reader per session. It is the only upstream client of the GDB
 * Server RTT telnet port, keeps a bounded line ring for the UI, and fans the
 * raw byte stream out to jlink-mcp, RTT Viewer/RTT Client and the sidebar
 * drawer without opening additional J-Link connections.
 */
export function createRttHub({ sessionId, publicPort, upstreamPort, log }) {
  const sockets = new Set();
  const pendingInput = [];
  const state = {
    disposed: false,
    upstreamConnected: false,
    serverError: '',
    lastUpstreamError: '',
    nextSeq: 1,
    firstSeq: 1,
    lines: [],
    totalBytes: 0,
  };
  let decoder = new StringDecoder('utf8');
  let lineBuffer = '';
  let upstream = null;
  let upstreamConnecting = false;
  let reconnectTimer = null;
  let server = null;
  let serverRetryTimer = null;
  const warn = typeof log === 'function' ? log : () => {};

  const snapshotMeta = () => ({
    active: true,
    upstreamConnected: state.upstreamConnected,
    clients: sockets.size,
    publicPort,
    nextSeq: state.nextSeq,
    firstSeq: state.firstSeq,
    buffered: state.lines.length,
    serverError: state.serverError,
  });

  const commitLine = (raw) => {
    if (state.disposed) return;
    const text = stripRttAnsi(raw);
    if (text === '') return;
    state.lines.push({
      seq: state.nextSeq++,
      text: text.length > RTT_HUB_MAX_LINE_CHARS ? text.slice(0, RTT_HUB_MAX_LINE_CHARS) + '…' : text,
    });
    while (state.lines.length > RTT_HUB_MAX_LINES) {
      state.lines.shift();
      state.firstSeq += 1;
    }
  };

  const consumeText = (text) => {
    lineBuffer += text;
    let index;
    while ((index = lineBuffer.indexOf('\n')) >= 0) {
      const line = lineBuffer.slice(0, index);
      lineBuffer = lineBuffer.slice(index + 1);
      commitLine(line);
    }
    if (lineBuffer.length > RTT_HUB_MAX_LINE_CHARS) {
      commitLine(lineBuffer.slice(0, RTT_HUB_MAX_LINE_CHARS) + '…');
      lineBuffer = '';
    }
  };

  const writeDownstream = (chunk) => {
    for (const socket of [...sockets]) {
      if (socket.destroyed) {
        sockets.delete(socket);
        continue;
      }
      if (socket.writableLength > 4 * 1024 * 1024) continue;
      try {
        socket.write(chunk);
      } catch {
        sockets.delete(socket);
        try { socket.destroy(); } catch {}
      }
    }
  };

  const forwardInput = (chunk) => {
    if (upstream && state.upstreamConnected) {
      try {
        upstream.write(chunk);
        return;
      } catch {}
    }
    pendingInput.push(Buffer.from(chunk));
    while (pendingInput.length > 32) pendingInput.shift();
  };

  const scheduleReconnect = () => {
    if (state.disposed || reconnectTimer) return;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connectUpstream();
    }, 600);
    if (typeof reconnectTimer.unref === 'function') reconnectTimer.unref();
  };

  function connectUpstream() {
    if (state.disposed || upstream || upstreamConnecting) return;
    upstreamConnecting = true;
    let socket;
    try {
      socket = createConnection({ host: '127.0.0.1', port: upstreamPort });
    } catch (error) {
      upstreamConnecting = false;
      state.lastUpstreamError = error && error.message ? error.message : String(error);
      scheduleReconnect();
      return;
    }
    upstream = socket;
    socket.setNoDelay(true);
    socket.on('connect', () => {
      if (state.disposed || upstream !== socket) {
        try { socket.destroy(); } catch {}
        return;
      }
      upstreamConnecting = false;
      state.upstreamConnected = true;
      state.lastUpstreamError = '';
      for (const chunk of pendingInput.splice(0)) {
        try { socket.write(chunk); } catch {}
      }
    });
    socket.on('data', (chunk) => {
      if (state.disposed) return;
      state.totalBytes += chunk.length;
      writeDownstream(chunk);
      consumeText(decoder.write(chunk));
    });
    socket.on('error', (error) => {
      if (upstream === socket) state.lastUpstreamError = error && error.message ? error.message : String(error);
    });
    socket.on('close', () => {
      if (upstream === socket) {
        upstream = null;
        upstreamConnecting = false;
        state.upstreamConnected = false;
        if (lineBuffer.trim() !== '') {
          commitLine(lineBuffer);
          lineBuffer = '';
        }
        try { decoder.end(); } catch {}
        decoder = new StringDecoder('utf8');
      }
      scheduleReconnect();
    });
  }

  const scheduleServerRetry = () => {
    if (state.disposed || serverRetryTimer) return;
    serverRetryTimer = setTimeout(() => {
      serverRetryTimer = null;
      startServer();
    }, 800);
    if (typeof serverRetryTimer.unref === 'function') serverRetryTimer.unref();
  };

  function startServer() {
    if (state.disposed || server) return;
    const next = createServer((socket) => {
      if (state.disposed || server !== next) {
        try { socket.destroy(); } catch {}
        return;
      }
      socket.setNoDelay(true);
      sockets.add(socket);
      socket.on('data', forwardInput);
      const drop = () => { sockets.delete(socket); };
      socket.on('close', drop);
      socket.on('error', drop);
    });
    server = next;
    next.on('listening', () => {
      if (server === next) state.serverError = '';
    });
    next.on('error', (error) => {
      if (server === next) server = null;
      state.serverError = error && error.message ? error.message : String(error);
      warn(`RTT hub for ${sessionId} failed on port ${publicPort}`, error);
      try { next.close(); } catch {}
      scheduleServerRetry();
    });
    try {
      next.listen(publicPort, '127.0.0.1');
    } catch (error) {
      if (server === next) server = null;
      state.serverError = error && error.message ? error.message : String(error);
      try { next.close(); } catch {}
      scheduleServerRetry();
    }
  }
  startServer();
  connectUpstream();

  const read = (payload = {}) => {
    const status = snapshotMeta();
    const limit = clampInteger(payload.limit, 1, 500, 500);
    if (payload.initial === true) {
      const tail = clampInteger(payload.tail, 1, 500, 200);
      return {
        ...status,
        reset: true,
        dropped: 0,
        lines: state.lines.slice(-tail),
        nextSeq: state.nextSeq,
      };
    }
    const since = clampInteger(payload.sinceSeq, 0, Number.MAX_SAFE_INTEGER, 0);
    if (since >= state.nextSeq - 1) {
      return { ...status, reset: false, dropped: 0, lines: [], nextSeq: state.nextSeq };
    }
    if (state.lines.length === 0) {
      return {
        ...status,
        reset: false,
        dropped: Math.max(0, state.nextSeq - 1 - since),
        lines: [],
        nextSeq: state.nextSeq,
      };
    }
    const oldest = state.lines[0].seq;
    if (since < oldest - 1) {
      const lines = state.lines.slice(-Math.min(limit, state.lines.length));
      const firstReturned = lines[0].seq;
      const dropped = Math.max(0, firstReturned - 1 - since);
      return { ...status, reset: true, dropped, lines, nextSeq: state.nextSeq };
    }
    const start = state.lines.findIndex((line) => line.seq > since);
    const index = start < 0 ? state.lines.length : start;
    const lines = state.lines.slice(index, index + limit);
    return {
      ...status,
      reset: false,
      dropped: 0,
      lines,
      nextSeq: lines.length > 0 ? lines[lines.length - 1].seq + 1 : state.nextSeq,
    };
  };

  const send = (data) => {
    const text = String(data ?? '');
    if (!text) return { sent: false, ...snapshotMeta() };
    let sent = false;
    try {
      forwardInput(Buffer.from(text, 'utf8'));
      sent = true;
    } catch {}
    return { sent, ...snapshotMeta() };
  };

  const dispose = () => {
    if (state.disposed) return;
    state.disposed = true;
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (serverRetryTimer) {
      clearTimeout(serverRetryTimer);
      serverRetryTimer = null;
    }
    if (upstream) {
      const socket = upstream;
      upstream = null;
      try { socket.destroy(); } catch {}
    }
    for (const socket of sockets) {
      try { socket.destroy(); } catch {}
    }
    sockets.clear();
    pendingInput.length = 0;
    if (server) {
      try { server.close(); } catch {}
      server = null;
    }
    state.lines = [];
  };

  return { read, send, dispose, snapshotMeta };
}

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
  if (RTT_MODES.includes(raw)) return raw;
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

function parseJson(text, fallback) {
  try {
    const value = JSON.parse(text);
    return value === null || value === undefined ? fallback : value;
  } catch {
    return fallback;
  }
}

function parseProfilesConfig(configValue, legacy) {
  const stored = parseJson(legacy.jlinkProfiles, null);
  let profiles = Array.isArray(stored) ? stored : [];
  if (profiles.length === 0) {
    const rttAddress = legacy.jlinkRttAddress;
    profiles = [{
      id: 'default',
      name: legacy.jlinkDevice || 'Default project',
      device: legacy.jlinkDevice || 'XMC4700-1536',
      interface: legacy.jlinkInterface === 'JTAG' ? 'JTAG' : 'SWD',
      speed: legacy.jlinkSpeed,
      serial: legacy.jlinkSerial,
      rttMode: normalizeRttMode(legacy.jlinkRttMode, rttAddress),
      rttAddress,
      rttSearchRanges: legacy.jlinkRttSearchRanges,
      svdPath: legacy.svdPath,
    }];
  }
  const seen = new Set();
  profiles = profiles.map((raw, index) => {
    const item = raw && typeof raw === 'object' ? raw : {};
    let id = String(item.id ?? '').trim() || `profile-${index + 1}`;
    while (seen.has(id)) id = `${id}-${index + 1}`;
    seen.add(id);
    const device = String(item.device ?? '').trim();
    const interfaceName = String(item.interface ?? '').toUpperCase() === 'JTAG' ? 'JTAG' : 'SWD';
    const speed = Number(item.speed);
    const rttAddress = String(item.rttAddress ?? '').trim();
    return {
      id,
      name: String(item.name ?? '').trim() || device || `Project ${index + 1}`,
      device: device || 'XMC4700-1536',
      interface: interfaceName,
      speed: Number.isInteger(speed) && speed >= 1 && speed <= 100000 ? speed : 4000,
      serial: String(item.serial ?? '').trim(),
      rttMode: normalizeRttMode(item.rttMode, rttAddress),
      rttAddress,
      rttSearchRanges: String(item.rttSearchRanges ?? '').trim(),
      svdPath: String(item.svdPath ?? '').trim(),
    };
  });
  return { profiles };
}

function readGlobal(config) {
  const text = (ref) => String(ref.get() ?? '').trim();
  const integer = (ref, fallback) => {
    const value = Number(ref.get());
    return Number.isFinite(value) ? Math.trunc(value) : fallback;
  };
  return {
    installDir: text(config.jlinkInstallDir),
    gdbPort: integer(config.jlinkGdbPort, 2331),
    rttPort: integer(config.jlinkRttPort, 19021),
    swoPort: integer(config.jlinkSwoPort, 2332),
    gdbPath: text(config.gdbPath),
    toolCallTimeoutMs: integer(config.toolCallTimeoutMs, 60000),
    startupTimeoutMs: integer(config.startupTimeoutMs, 180000),
  };
}

function readModel(config) {
  const text = (ref) => String(ref.get() ?? '').trim();
  const global = readGlobal(config);
  const legacy = {
    jlinkProfiles: text(config.jlinkProfiles),
    jlinkDevice: text(config.jlinkDevice),
    jlinkInterface: text(config.jlinkInterface),
    jlinkSpeed: Math.trunc(Number(config.jlinkSpeed.get())) || 4000,
    jlinkSerial: text(config.jlinkSerial),
    jlinkRttMode: text(config.jlinkRttMode),
    jlinkRttAddress: text(config.jlinkRttAddress),
    jlinkRttSearchRanges: text(config.jlinkRttSearchRanges),
    svdPath: text(config.svdPath),
  };
  const { profiles } = parseProfilesConfig(text(config.jlinkProfiles), legacy);
  const sessionProfiles = parseJson(text(config.jlinkSessionProfiles), {});
  const workspaceProfiles = parseJson(text(config.jlinkWorkspaceProfiles), {});
  const probeScanNonce = text(config.jlinkProbeScanNonce);
  const sessionMap = sessionProfiles && typeof sessionProfiles === 'object' && !Array.isArray(sessionProfiles) ? sessionProfiles : {};
  const workspaceMap = workspaceProfiles && typeof workspaceProfiles === 'object' && !Array.isArray(workspaceProfiles) ? workspaceProfiles : {};
  const signature = JSON.stringify([global, profiles, sessionMap, workspaceMap]);
  return { global, profiles, sessionProfiles: sessionMap, workspaceProfiles: workspaceMap, probeScanNonce, signature };
}

function profileEnv(profile, global, probeSerial, ports) {
  const rttMode = normalizeRttMode(profile.rttMode, profile.rttAddress);
  return {
    JLINK_INSTALL_DIR: global.installDir,
    JLINK_DEVICE: profile.device,
    JLINK_INTERFACE: profile.interface,
    JLINK_SPEED: String(profile.speed),
    JLINK_SERIAL: probeSerial,
    JLINK_GDB_PORT: String(ports.gdbPort),
    JLINK_RTT_PORT: String(ports.rttPort),
    JLINK_RTT_SERVER_PORT: String(ports.rttServerPort),
    JLINK_SWO_PORT: String(ports.swoPort),
    JLINK_RTT_ADDR: rttMode === 'address' ? parseRttAddress(profile.rttAddress) : '',
    JLINK_RTT_SEARCH_RANGES: rttMode === 'range' ? normalizeRttSearchRanges(profile.rttSearchRanges) : '',
    SVD_PATH: profile.svdPath,
    GDB_PATH: global.gdbPath,
  };
}

function mcpConfigFor(env, global) {
  return {
    serverName: 'jlink',
    transport: 'stdio',
    command: process.platform === 'win32' ? 'node' : 'node',
    args: [RUNTIME_ENTRY],
    env,
    toolLoading: 'on-demand',
    startupTimeoutMs: global.startupTimeoutMs,
    toolCallTimeoutMs: global.toolCallTimeoutMs,
    closeTimeoutMs: 5000,
    failOnStartupError: false,
  };
}

export function apply(ctx, config) {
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

  ctx.inject(['connection', 'webServer'], (scope) => {
    const connection = scope.connection;
    if (!connection || !connection.rpc || typeof connection.rpc.handle !== 'function') return;
    connection.rpc.handle(RTT_HUB_CHANNEL, async (method, payload, _signal, peer) => {
      if (!peer || peer.principal?.kind !== 'owner') {
        return {
          ok: false,
          error: { code: 'jlink-rtt/forbidden', message: 'RTT log access requires owner access.', details: {} },
        };
      }
      try {
        if (method === 'read') {
          const body = payload && typeof payload === 'object' ? payload : {};
          const hub = rttHubs.get(String(body.sessionId ?? ''));
          if (!hub) {
            return {
              ok: true,
              value: {
                active: false,
                upstreamConnected: false,
                clients: 0,
                publicPort: 0,
                nextSeq: 0,
                firstSeq: 0,
                buffered: 0,
                serverError: '',
                reset: body.initial === true,
                dropped: 0,
                lines: [],
              },
            };
          }
          return { ok: true, value: hub.read(body) };
        }
        if (method === 'send') {
          const body = payload && typeof payload === 'object' ? payload : {};
          const hub = rttHubs.get(String(body.sessionId ?? ''));
          if (!hub) return { ok: true, value: { sent: false, active: false } };
          return { ok: true, value: hub.send(body.data) };
        }
        return {
          ok: false,
          error: { code: 'jlink-rtt/unknown-method', message: `Unknown RTT hub method: ${String(method)}`, details: {} },
        };
      } catch (error) {
        return {
          ok: false,
          error: {
            code: 'jlink-rtt/failed',
            message: error && error.message ? error.message : String(error),
            details: {},
          },
        };
      }
    });
  });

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

  const findRow = (id) => {
    for (const entry of ctx.loader.entries()) {
      if (entry.options && entry.options.id === id) return entry;
    }
    return undefined;
  };

  let mcpModulePromise;
  const getMcpModule = () => {
    if (!mcpModulePromise) {
      mcpModulePromise = import(pathToFileURL(installRequire.resolve('@deepseek-ai/dsh-mcp-client')).href)
        .catch((error) => {
          mcpModulePromise = undefined;
          throw error;
        });
    }
    return mcpModulePromise;
  };

  const agentStates = new Map();
  const rttHubs = new Map();
  const leaseOwners = new Map();
  const sessionOps = new Map();
  let currentModel = null;
  let lastScanNonce = null;
  let scanGeneration = 0;
  let probeCache = { at: 0, probes: [], error: '', ok: false };

  const enqueue = (sessionId, task) => {
    const previous = sessionOps.get(sessionId) ?? Promise.resolve();
    const next = previous.catch(() => {}).then(task).catch((error) => {
      warn(`session ${sessionId} J-Link operation failed`, error);
    });
    sessionOps.set(sessionId, next);
    void next.finally(() => {
      if (sessionOps.get(sessionId) === next) sessionOps.delete(sessionId);
    });
  };

  const scanProbes = async (force = false) => {
    if (!force && Date.now() - probeCache.at < 3000) return probeCache;
    const installDir = (currentModel ? currentModel.global.installDir : readGlobal(config).installDir) || '';
    const exe = join(installDir, process.platform === 'win32' ? 'JLink.exe' : 'JLinkExe');
    const generation = ++scanGeneration;
    const result = await new Promise((resolve) => {
      let stdout = '';
      let stderr = '';
      let settled = false;
      let timer;
      let child;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try { child?.kill(); } catch {}
        resolve(value);
      };
      try {
        child = spawn(exe, ['-NoGui', '1'], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
      } catch (error) {
        finish({ ok: false, error: error && error.message ? error.message : String(error), probes: [] });
        return;
      }
      timer = setTimeout(() => { finish({ ok: false, error: 'probe enumeration timed out', probes: [] }); }, 15000);
      child.on('error', (error) => { finish({ ok: false, error: error && error.message ? error.message : String(error), probes: [] }); });
      child.stdout.on('data', (chunk) => { stdout += String(chunk); });
      child.stderr.on('data', (chunk) => { stderr += String(chunk); });
      child.stdin.on('error', () => {});
      child.on('exit', () => {
        const probes = [];
        const linePattern = /J-Link\[(\d+)\]:\s*Connection:\s*([^,]+),\s*Serial number:\s*([^,]+),\s*ProductName:\s*([^,\r\n]+)(?:,\s*Nickname:\s*([^\r\n]+))?/g;
        let match;
        while ((match = linePattern.exec(stdout)) !== null) {
          probes.push({
            serial: match[3].trim(),
            connection: match[2].trim(),
            product: match[4].trim(),
            nickname: (match[5] || '').trim(),
          });
        }
        finish({ ok: true, probes, error: probes.length === 0 ? (stdout.includes('Cannot connect to the probe') ? 'no J-Link probe found' : '') : '' });
      });
      try {
        child.stdin.write('ShowEmuList\nexit\n');
        child.stdin.end();
      } catch (error) {
        finish({ ok: false, error: error && error.message ? error.message : String(error), probes: [] });
      }
    });
    if (generation !== scanGeneration) return probeCache;
    probeCache = { at: Date.now(), probes: result.probes, ok: result.ok, error: result.error || '' };
    return probeCache;
  };

  const buildRuntimeSnapshot = () => {
    const sessions = {};
    for (const [sessionId, state] of agentStates) {
      sessions[sessionId] = {
        profileId: state.profileId,
        probeSerial: state.probeSerial || '',
        ports: state.ports || null,
        status: state.status,
        error: state.error || '',
      };
    }
    const leases = {};
    for (const [serial, sessionId] of leaseOwners) leases[serial] = sessionId;
    return {
      scannedAt: probeCache.at || 0,
      scanError: probeCache.error || '',
      probes: probeCache.probes || [],
      volumes: {
        probes: probeCache.probes || [],
        leases,
        sessions,
      },
    };
  };

  let runtimeWriteTail = Promise.resolve();
  let lastRuntimeJson = null;
  const queueRuntimeWrite = (force = false) => {
    const snapshot = buildRuntimeSnapshot();
    const json = JSON.stringify(snapshot);
    if (!force && json === lastRuntimeJson) return;
    runtimeWriteTail = runtimeWriteTail.then(async () => {
      const entry = findRow(TARGET_ROW_ID);
      if (!entry) return;
      const current = entry.options.config ?? {};
      if (String(current.jlinkRuntimeJson ?? '') === json) {
        lastRuntimeJson = json;
        return;
      }
      await new Promise((resolve, reject) => {
        outsideTransaction(() => {
          Promise.resolve(ctx.configEditor.editRow(entry, (currentConfig) => ({
            ...currentConfig,
            jlinkRuntimeJson: json,
          }))).then(resolve, reject);
        });
      });
      lastRuntimeJson = json;
    }).catch((error) => {
      warn('could not persist J-Link runtime state', error);
    });
  };

  const allocatePorts = (global, exceptSessionId) => {
    const used = new Set();
    for (const [id, state] of agentStates) {
      if (id === exceptSessionId || !state.ports) continue;
      used.add(state.ports.gdbPort);
      used.add(state.ports.rttPort);
      used.add(state.ports.rttServerPort);
      used.add(state.ports.swoPort);
    }
    for (let offset = 0; offset < 100; offset += 1) {
      const candidate = {
        gdbPort: global.gdbPort + offset,
        rttPort: global.rttPort + offset,
        rttServerPort: global.rttPort + 1000 + offset,
        swoPort: global.swoPort + offset,
      };
      if (candidate.gdbPort > 65535 || candidate.rttPort > 65535 || candidate.rttServerPort > 65535 || candidate.swoPort > 65535) break;
      const values = [candidate.gdbPort, candidate.rttPort, candidate.rttServerPort, candidate.swoPort];
      if (new Set(values).size === values.length && values.every((port) => !used.has(port))) return candidate;
    }
    throw new Error('no free local ports available for the J-Link MCP instance');
  };

  const releaseState = async (sessionId, state, options = {}) => {
    const hub = state?.rttHub || rttHubs.get(sessionId);
    if (hub) {
      try { hub.dispose(); } catch (error) { warn(`could not dispose RTT hub for ${sessionId}`, error); }
      if (rttHubs.get(sessionId) === hub) rttHubs.delete(sessionId);
    }
    try { await state?.fiber?.dispose?.(); } catch (error) { warn(`could not dispose J-Link MCP instance for ${sessionId}`, error); }
    if (state?.probeSerial && leaseOwners.get(state.probeSerial) === sessionId) leaseOwners.delete(state.probeSerial);
    if (options.removeState !== false) agentStates.delete(sessionId);
  };

  const desiredProfileFor = (model, sessionId) => {
    const profileId = String(model.sessionProfiles[sessionId] ?? '').trim();
    if (!profileId) return { profileId: '', profile: null };
    const profile = model.profiles.find((item) => item.id === profileId);
    return { profileId, profile: profile || null };
  };

  const desiredEnvSignature = (profile, global, probeSerial, ports) => JSON.stringify(profileEnv(profile, global, probeSerial, ports));

  const ensureAgentInternal = async (agent) => {
    const sessionId = agent.id;
    const model = currentModel || readModel(config);
    const { profileId, profile } = desiredProfileFor(model, sessionId);
    const existing = agentStates.get(sessionId);
    if (!profileId) {
      if (existing) await releaseState(sessionId, existing);
      if (existing) queueRuntimeWrite();
      return;
    }
    if (!profile) {
      if (existing) await releaseState(sessionId, existing);
      agentStates.set(sessionId, { profileId, probeSerial: '', ports: null, status: 'error', error: `profile "${profileId}" no longer exists` });
      queueRuntimeWrite();
      return;
    }
    if (existing && existing.status === 'connected' && existing.fiber && existing.profileId === profileId) {
      existing.agent = agent;
      const sameEnv = desiredEnvSignature(profile, model.global, existing.probeSerial, existing.ports) === existing.envSignature;
      if (sameEnv) {
        // Keep a healthy lease. Refresh only the cached display state.
        queueRuntimeWrite();
        return;
      }
    }
    if (existing) await releaseState(sessionId, existing);

    const connecting = { agent, profileId, probeSerial: '', ports: null, status: 'connecting', error: '' };
    agentStates.set(sessionId, connecting);
    queueRuntimeWrite();

    try {
      const scan = await scanProbes(false);
      const selectedSerial = profile.serial;
      let probeSerial = '';
      if (selectedSerial) {
        if (!scan.probes.some((probe) => probe.serial === selectedSerial)) {
          throw new Error(`J-Link probe ${selectedSerial} is not connected`);
        }
        const owner = leaseOwners.get(selectedSerial);
        if (owner && owner !== sessionId) throw new Error(`J-Link probe ${selectedSerial} is busy (session ${owner})`);
        probeSerial = selectedSerial;
      } else {
        const free = scan.probes.find((probe) => !leaseOwners.has(probe.serial));
        if (!free) throw new Error(scan.probes.length === 0 ? 'no J-Link probe detected' : 'no free J-Link probe available');
        probeSerial = free.serial;
      }
      const ports = allocatePorts(model.global, sessionId);
      const env = profileEnv(profile, model.global, probeSerial, ports);
      const rttHub = createRttHub({
        sessionId,
        publicPort: ports.rttPort,
        upstreamPort: ports.rttServerPort,
        log: (message, error) => warn(message, error),
      });
      rttHubs.set(sessionId, rttHub);
      connecting.rttHub = rttHub;
      leaseOwners.set(probeSerial, sessionId);
      connecting.probeSerial = probeSerial;
      connecting.ports = ports;
      connecting.envSignature = JSON.stringify(env);
      const mcpModule = await getMcpModule();
      const fiber = agent.ctx.plugin(mcpModule, mcpConfigFor(env, model.global));
      await fiber.await();
      // The session may have changed selection or been disposed while the MCP
      // client was starting. In that case, tear the instance down immediately.
      const latest = agentStates.get(sessionId);
      if (!latest || latest !== connecting) {
        if (connecting.rttHub) {
          try { connecting.rttHub.dispose(); } catch (error) { warn(`could not dispose stale RTT hub for ${sessionId}`, error); }
          if (rttHubs.get(sessionId) === connecting.rttHub) rttHubs.delete(sessionId);
          connecting.rttHub = null;
        }
        await fiber.dispose().catch((error) => warn(`could not dispose stale J-Link MCP instance for ${sessionId}`, error));
        if (leaseOwners.get(probeSerial) === sessionId && agentStates.get(sessionId) !== connecting) leaseOwners.delete(probeSerial);
        queueRuntimeWrite();
        return;
      }
      connecting.fiber = fiber;
      connecting.status = 'connected';
      queueRuntimeWrite();
    } catch (error) {
      if (connecting.rttHub) {
        try { connecting.rttHub.dispose(); } catch (hubError) { warn(`could not dispose RTT hub for ${sessionId}`, hubError); }
        if (rttHubs.get(sessionId) === connecting.rttHub) rttHubs.delete(sessionId);
        connecting.rttHub = null;
      }
      if (leaseOwners.get(connecting.probeSerial) === sessionId) leaseOwners.delete(connecting.probeSerial);
      connecting.status = 'error';
      connecting.error = error && error.message ? error.message : String(error);
      queueRuntimeWrite();
    }
  };

  const ensureAgent = (agent) => {
    enqueue(agent.id, () => ensureAgentInternal(agent));
  };

  ctx.on('agent/created', async (payload) => {
    const agent = payload && payload.agent ? payload.agent : payload;
    if (!agent || !agent.id || !agent.ctx) return;
    await new Promise((resolve) => {
      enqueue(agent.id, async () => {
        try { await ensureAgentInternal(agent); } finally { resolve(); }
      });
    });
  });

  ctx.on('agent/disposed', (payload) => {
    const agent = payload && payload.agent ? payload.agent : payload;
    const sessionId = agent && agent.id;
    if (!sessionId) return;
    enqueue(sessionId, async () => {
      const state = agentStates.get(sessionId);
      if (state) {
        await releaseState(sessionId, state);
        queueRuntimeWrite();
      }
    });
  });

  let reconcileTail = Promise.resolve();
  const scheduleReconcile = () => {
    const run = async () => {
      const model = readModel(config);
      const nonce = model.probeScanNonce;
      const nonceChanged = nonce !== lastScanNonce;
      const modelChanged = !currentModel || currentModel.signature !== model.signature;
      if (!modelChanged && !nonceChanged) return;
      currentModel = model;
      lastScanNonce = nonce;
      if (nonceChanged || probeCache.at === 0) {
        await scanProbes(true);
      }
      if (modelChanged) {
        const liveAgents = new Map();
        for (const state of agentStates.values()) if (state.agent) liveAgents.set(state.agent.id, state.agent);
        if (ctx.get('agents') && typeof ctx.get('agents').list === 'function') {
          for (const agent of ctx.get('agents').list()) liveAgents.set(agent.id, agent);
        }
        for (const agent of liveAgents.values()) ensureAgent(agent);
      }
      queueRuntimeWrite();
    };
    reconcileTail = reconcileTail.then(run, run).catch((error) => {
      warn('could not reconcile J-Link configuration', error);
    });
  };

  ctx.on('loader/volatile-update', () => { outsideTransaction(() => { scheduleReconcile(); }); });
  ctx.on('settings/document-updated', (namespace) => {
    if (namespace === 'jlink-config') outsideTransaction(() => { scheduleReconcile(); });
  });

  ctx.effect(() => {
    const timer = setTimeout(() => {
      outsideTransaction(() => { scheduleReconcile(); });
    }, 0);
    const scanTimer = setInterval(() => {
      // Refresh the probe list shown in the settings and session pickers while
      // the plugin is mounted. Enumeration does not connect to a target.
      if (currentModel) {
        outsideTransaction(() => {
          scanProbes(false).then(() => queueRuntimeWrite()).catch((error) => warn('probe refresh failed', error));
        });
      }
    }, 10000);
    return () => {
      clearTimeout(timer);
      clearInterval(scanTimer);
      for (const [sessionId, state] of [...agentStates]) {
        void releaseState(sessionId, state, { removeState: false });
      }
      agentStates.clear();
      for (const hub of [...rttHubs.values()]) {
        try { hub.dispose(); } catch {}
      }
      rttHubs.clear();
      leaseOwners.clear();
    };
  }, 'jlink-config: resource pool');
}
