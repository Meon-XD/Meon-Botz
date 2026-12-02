const http = require('http');
const crypto = require('crypto');

const MAX_BODY_BYTES = 64 * 1024;
const PATH = '/api/minecraft/event';
const COMMAND_PATH = '/api/minecraft/commands';
const RESULT_PATH = '/api/minecraft/command-result';
const STATUS_PATH = '/api/minecraft/status';
const COMMAND_TIMEOUT_MS = 15000;
const COMMAND_MAX_ATTEMPTS = 3;
const PLUGIN_TIMEOUT_MS = 90000;
const MAX_QUEUE = 20;
const EVENT_ID_TTL_MS = 5 * 60 * 1000;
const MAX_EVENT_IDS = 500;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const SIGNATURE_MAX_SKEW_MS = 5 * 60 * 1000;
const RENAME_MIN_INTERVAL_MS = 5000;
const STATUS_MARKERS = /\s*(?:[•|·\-]\s*)?(?:🟢|🔴|🟡|⚠️|✅|❌|⛔)\s*(?:ON|OFF|STARTING|STOPPING|OFFLINE|ERROR|SUSPENDED)\s*$/iu;
const COUNT_MARKERS = /\s*[\[(]\s*\d{1,4}\s*(?:\/\s*\d{1,4})?\s*[\])]\s*/gu;
const STATUS_SUFFIX = {
    online: '🟢 ON',
    offline: '🔴 OFF',
    starting: '🟡 STARTING',
    stopping: '🟡 STOPPING',
    error: '⚠️ ERROR'
};

const DEVICE_LABELS = {
    WINDOWS_10: 'Windows 10/11',
    WINDOWS: 'Windows',
    WINDOWS_PHONE: 'Windows Phone',
    ANDROID: 'Android',
    IOS: 'iOS',
    OSX: 'macOS',
    LINUX: 'Linux',
    FIRE_OS: 'Fire OS',
    GEAR_VR: 'Samsung Gear VR',
    HOLOLENS: 'HoloLens',
    DEDICATED: 'Dedicated',
    TV_OS: 'Android TV',
    PLAYSTATION: 'PlayStation',
    NINTENDO_SWITCH: 'Nintendo Switch',
    XBOX: 'Xbox',
    UNKNOWN: 'Tidak diketahui'
};

let server = null;
let currentSock = null;
let currentDb = null;
let currentLogger = null;
let heartbeatTimer = null;
let lastHeartbeat = 0;
let hasHeartbeat = false;
let serverStatus = null;
let lastStatusPayload = null;
let commandSequence = 0;
let lastRenameAt = 0;
let renameTimer = null;
let pendingRenameStatus = null;
const commandQueue = [];
const pendingCommands = new Map();
const inFlightCommands = new Map();
const playerSessions = new Map();
const onlinePlayers = new Set();
const seenEvents = new Map();
const rateBuckets = new Map();
let lastAuthLogAt = 0;

const stats = {
    startedAt: 0,
    eventsReceived: 0,
    eventsSent: 0,
    eventsIgnored: 0,
    duplicates: 0,
    authFailures: 0,
    rateLimited: 0,
    commandsQueued: 0,
    commandsCompleted: 0,
    commandsFailed: 0,
    commandsRetried: 0,
    lastEventAt: 0,
    lastCommandAt: 0,
    lastAuthAt: 0,
    lastAuthFingerprint: null,
    lastError: null
};

function log(level, ...args) {
    if (currentLogger && typeof currentLogger[level] === 'function') {
        try { currentLogger[level]('MCBridge', ...args); } catch {}
    }
}

function clean(value, max = 80) {
    return String(value ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max);
}

function boolSetting(value, fallback = true) {
    if (value === undefined || value === null || value === '') return fallback;
    if (typeof value === 'boolean') return value;
    return !['false', 'off', '0', 'no', 'mati'].includes(String(value).toLowerCase().trim());
}

function boolValue(value, fallback = false) {
    if (value === undefined || value === null || value === '') return fallback;
    if (typeof value === 'boolean') return value;
    return !['false', 'off', '0', 'no', 'offline'].includes(String(value).toLowerCase().trim());
}

function safeEqual(left, right) {
    const a = Buffer.from(String(left || ''), 'utf8');
    const b = Buffer.from(String(right || ''), 'utf8');
    if (!a.length || a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
}

function tokenFingerprint(token) {
    if (!token) return null;
    return crypto.createHash('sha256').update(String(token)).digest('hex').slice(0, 12);
}

function requestToken(req) {
    const header = String(req.headers.authorization || '');
    const bearer = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
    return (bearer || String(req.headers['x-mc-token'] || '')).trim();
}

function bridgeToken() {
    return String(process.env.MC_BRIDGE_TOKEN || '').trim();
}

function recordAuthFailure(req, fingerprint) {
    stats.authFailures += 1;
    stats.lastAuthAt = Date.now();
    stats.lastAuthFingerprint = fingerprint || null;
    if (Date.now() - lastAuthLogAt < 60000) return;
    lastAuthLogAt = Date.now();
    log('warn', `Auth gagal dari ${clientIp(req)} (token plugin: ${fingerprint || 'kosong'})`);
}

function verifySignature(req, rawBody) {
    const secret = String(process.env.MC_BRIDGE_SECRET || '').trim();
    if (!secret) return { ok: true, skipped: true };

    const timestamp = String(req.headers['x-mc-timestamp'] || '').trim();
    const signature = String(req.headers['x-mc-signature'] || '').trim().toLowerCase();
    if (!timestamp || !signature) {
        return { ok: false, error: 'X-MC-Timestamp dan X-MC-Signature wajib diisi' };
    }

    const numeric = Number(timestamp);
    if (!Number.isFinite(numeric)) return { ok: false, error: 'X-MC-Timestamp tidak valid' };
    const timestampMs = timestamp.length <= 10 ? numeric * 1000 : numeric;
    if (Math.abs(Date.now() - timestampMs) > SIGNATURE_MAX_SKEW_MS) {
        return { ok: false, error: 'X-MC-Timestamp kedaluwarsa' };
    }

    const expected = crypto
        .createHmac('sha256', secret)
        .update(`${timestamp}.${rawBody || ''}`)
        .digest('hex');
    if (!safeEqual(signature, expected)) return { ok: false, error: 'Signature salah' };
    return { ok: true };
}

function requireAuth(req, res, rawBody) {
    const expected = bridgeToken();
    if (!expected) {
        reply(res, 503, { ok: false, error: 'MC_BRIDGE_TOKEN belum diset' });
        return false;
    }
    const presented = requestToken(req);
    if (!safeEqual(presented, expected)) {
        recordAuthFailure(req, tokenFingerprint(presented));
        reply(res, 401, { ok: false, error: 'Token salah' });
        return false;
    }
    if (req.method === 'POST' && process.env.MC_BRIDGE_SECRET) {
        const check = verifySignature(req, rawBody || '');
        if (!check.ok) {
            recordAuthFailure(req, tokenFingerprint(presented));
            reply(res, 401, { ok: false, error: check.error });
            return false;
        }
    }
    return true;
}

function clientIp(req) {
    return String(req.socket?.remoteAddress || 'unknown');
}

function allowRate(req) {
    const max = Number(process.env.MC_BRIDGE_RATE_LIMIT || 180);
    if (!Number.isFinite(max) || max <= 0) return true;

    const now = Date.now();
    const ip = clientIp(req);
    let bucket = rateBuckets.get(ip);
    if (!bucket || bucket.resetAt <= now) {
        bucket = { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS };
        rateBuckets.set(ip, bucket);
    }
    bucket.count += 1;

    if (rateBuckets.size > 1000) {
        for (const [key, value] of rateBuckets) {
            if (value.resetAt <= now) rateBuckets.delete(key);
        }
    }
    return bucket.count <= max;
}

function normalizeCommands(value) {
    const source = Array.isArray(value) ? value : String(value ?? '').split(/\r?\n/);
    const commands = [];
    for (const item of source) {
        const text = String(item ?? '').replace(/^\/+/, '').replace(/\u0000/g, '').trim();
        if (!text) continue;
        commands.push(text.slice(0, 1000));
        if (commands.length >= 10) break;
    }
    return commands;
}

function nextCommandId() {
    commandSequence += 1;
    return `${Date.now().toString(36)}-${commandSequence.toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
}

function playerCounts() {
    const details = lastStatusPayload || {};
    const onlineValue = Number(details.players);
    const maxValue = Number(details.maxPlayers);
    const online = hasHeartbeat && Number.isFinite(onlineValue) && onlineValue >= 0
        ? Math.round(onlineValue)
        : (hasHeartbeat ? onlinePlayers.size : 0);
    const max = Number.isFinite(maxValue) && maxValue > 0 ? Math.round(maxValue) : null;
    return { online, max };
}

function markAlive(status = 'online', details = null) {
    const before = playerCounts();
    hasHeartbeat = true;
    lastHeartbeat = Date.now();
    if (details && typeof details === 'object') {
        const previous = lastStatusPayload || {};
        const next = { ...previous, ...details };
        if (!Object.prototype.hasOwnProperty.call(details, 'playerList') && previous.playerList) {
            next.playerList = previous.playerList;
        }
        lastStatusPayload = next;
    }
    const after = playerCounts();
    if (status && status !== serverStatus) {
        setServerStatus(status);
    } else if (before.online !== after.online || before.max !== after.max) {
        scheduleGroupStatus(serverStatus || status || 'online', false);
    }
}

function markOffline() {
    hasHeartbeat = false;
    lastHeartbeat = 0;
    onlinePlayers.clear();
    playerSessions.clear();
    setServerStatus('offline');
}

function groupBaseName(subject) {
    let value = String(subject || '').trim();
    for (let i = 0; i < 5; i++) {
        const next = value
            .replace(STATUS_MARKERS, '')
            .replace(COUNT_MARKERS, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        if (next === value) break;
        value = next;
    }
    return value;
}

async function applyGroupStatus(status, force = false) {
    if (!currentSock || !currentDb) return false;
    if (!boolSetting(currentDb.setting('mcAutoRename'), true)) return false;
    const group = String(currentDb.setting('mcGroup') || '').trim();
    if (!group) return false;
    const suffix = STATUS_SUFFIX[status] || STATUS_SUFFIX.offline;
    try {
        const meta = await currentSock.groupMetadata(group);
        const subject = String(meta?.subject || '').trim();
        let base = groupBaseName(subject) || String(currentDb.setting('mcGroupBaseName') || '').trim();
        base = groupBaseName(base) || 'Minecraft Server';
        if (String(currentDb.setting('mcGroupBaseName') || '').trim() !== base) {
            currentDb.setting('mcGroupBaseName', base);
        }
        const counts = playerCounts();
        const showCount = boolSetting(currentDb.setting('mcGroupCount'), true);
        const countText = showCount
            ? (counts.max ? `[${counts.online}/${counts.max}]` : `[${counts.online}]`)
            : '';
        const target = `${base} ${countText} ${suffix}`.replace(/\s+/g, ' ').trim();
        if (subject === target) return false;
        await currentSock.groupUpdateSubject(group, target);
        lastRenameAt = Date.now();
        log('info', `Nama grup Minecraft diperbarui: ${target}`);
        return true;
    } catch (error) {
        log('warn', `Gagal rename grup Minecraft: ${error.message}`);
        return false;
    }
}

function scheduleGroupStatus(status, force = false) {
    pendingRenameStatus = status;
    if (force) {
        if (renameTimer) clearTimeout(renameTimer);
        renameTimer = null;
        applyGroupStatus(status, true).catch(() => {});
        return;
    }
    if (renameTimer) return;
    const wait = Math.max(0, RENAME_MIN_INTERVAL_MS - (Date.now() - lastRenameAt));
    renameTimer = setTimeout(() => {
        renameTimer = null;
        const next = pendingRenameStatus;
        pendingRenameStatus = null;
        if (next) applyGroupStatus(next, false).catch(() => {});
    }, wait);
    if (typeof renameTimer.unref === 'function') renameTimer.unref();
}

function setServerStatus(status, force = false) {
    const next = STATUS_SUFFIX[status] ? status : 'offline';
    const previous = serverStatus;
    serverStatus = next;
    try { currentDb?.setting?.('mcServerStatus', next); } catch {}
    if (force || previous !== next) scheduleGroupStatus(next, force);
}

function getServerStatus() {
    const online = hasHeartbeat && Date.now() - lastHeartbeat <= PLUGIN_TIMEOUT_MS;
    return {
        status: serverStatus || 'unknown',
        online,
        lastHeartbeat,
        lastEventAt: stats.lastEventAt,
        queue: commandQueue.length,
        pending: pendingCommands.size,
        inFlight: inFlightCommands.size,
        players: playerCounts().online,
        details: lastStatusPayload,
        stats: {
            eventsReceived: stats.eventsReceived,
            eventsSent: stats.eventsSent,
            eventsIgnored: stats.eventsIgnored,
            duplicates: stats.duplicates,
            commandsCompleted: stats.commandsCompleted,
            commandsFailed: stats.commandsFailed,
            commandsRetried: stats.commandsRetried,
            authFailures: stats.authFailures,
            lastAuthAt: stats.lastAuthAt,
            lastAuthFingerprint: stats.lastAuthFingerprint,
            rateLimited: stats.rateLimited,
            lastError: stats.lastError
        }
    };
}

function getHealthStatus() {
    const status = getServerStatus();
    return {
        status: status.status,
        online: status.online,
        lastHeartbeat: status.lastHeartbeat,
        players: status.players,
        maxPlayers: Number(status.details?.maxPlayers) || 0
    };
}

function normalizePlayerList(value) {
    if (!Array.isArray(value)) return [];
    const list = [];
    for (const item of value) {
        if (!item || typeof item !== 'object') continue;
        const name = clean(item.name || item.player, 40);
        if (!name) continue;
        const x = Number(item.x);
        const y = Number(item.y);
        const z = Number(item.z);
        const ping = Number(item.ping);
        const health = Number(item.health);
        list.push({
            name,
            uuid: clean(item.uuid, 64) || null,
            world: clean(item.world || item.dimension, 48) || null,
            x: Number.isFinite(x) ? Math.round(x * 10) / 10 : null,
            y: Number.isFinite(y) ? Math.round(y * 10) / 10 : null,
            z: Number.isFinite(z) ? Math.round(z * 10) / 10 : null,
            ping: Number.isFinite(ping) ? Math.round(ping) : null,
            health: Number.isFinite(health) ? Math.round(health * 10) / 10 : null,
            gameMode: clean(item.gameMode, 24) || null
        });
        if (list.length >= 100) break;
    }
    return list;
}

function getOnlinePlayers() {
    const list = Array.isArray(lastStatusPayload?.playerList)
        ? lastStatusPayload.playerList
        : [];
    return normalizePlayerList(list);
}

function getBridgeStats() {
    return {
        ...stats,
        uptimeMs: stats.startedAt ? Date.now() - stats.startedAt : 0,
        queue: commandQueue.length,
        pending: pendingCommands.size,
        inFlight: inFlightCommands.size,
        onlinePlayers: onlinePlayers.size,
        trackedSessions: playerSessions.size,
        rateLimitBuckets: rateBuckets.size
    };
}

function getBridgeInfo() {
    const port = Number(process.env.MC_BRIDGE_PORT || process.env.PORT || 3000);
    const publicUrl = String(process.env.MC_PUBLIC_URL || '').trim().replace(/\/+$/, '');
    const token = bridgeToken();
    return {
        running: Boolean(server),
        port,
        publicUrl: publicUrl || null,
        eventPath: PATH,
        commandPath: COMMAND_PATH,
        resultPath: RESULT_PATH,
        statusPath: STATUS_PATH,
        tokenSet: Boolean(token),
        tokenFingerprint: tokenFingerprint(token),
        hmac: Boolean(String(process.env.MC_BRIDGE_SECRET || '').trim()),
        rateLimit: Number(process.env.MC_BRIDGE_RATE_LIMIT || 180)
    };
}

function checkHeartbeat() {
    if (!hasHeartbeat) return;
    if (Date.now() - lastHeartbeat <= PLUGIN_TIMEOUT_MS) return;
    log('warn', 'Heartbeat plugin Minecraft timeout; server ditandai offline');
    markOffline();
}

function deviceLabel(data) {
    const raw = clean(data.device, 64);
    if (!raw) return 'Tidak diketahui';
    if (String(data.platform).toLowerCase() === 'bedrock') {
        return DEVICE_LABELS[raw.toUpperCase()] || raw.replace(/_/g, ' ');
    }
    return raw;
}

function formatDuration(seconds) {
    const total = Math.max(0, Math.floor(Number(seconds) || 0));
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    if (hours > 0) return `${hours}j ${minutes}m ${secs}d`;
    if (minutes > 0) return `${minutes}m ${secs}d`;
    return `${secs}d`;
}

function formatTime(date = new Date()) {
    try {
        return new Intl.DateTimeFormat('id-ID', {
            dateStyle: 'medium',
            timeStyle: 'short',
            timeZone: 'Asia/Jakarta'
        }).format(date) + ' WIB';
    } catch {
        return date.toISOString();
    }
}

function formatCoords(data) {
    const x = Number(data.x);
    const y = Number(data.y);
    const z = Number(data.z);
    if (![x, y, z].every(Number.isFinite)) return '';
    return `${Math.round(x)}, ${Math.round(y)}, ${Math.round(z)}`;
}

function sessionKey(data) {
    return clean(data.uuid || data.xuid || data.player, 120).toLowerCase();
}

function trackJoin(data) {
    const key = sessionKey(data);
    if (!key) return 0;
    const now = Date.now();
    const previous = playerSessions.get(key);
    playerSessions.set(key, now);
    onlinePlayers.add(key);
    return previous ? Math.max(0, Math.round((now - previous) / 1000)) : 0;
}

function trackLeave(data) {
    const key = sessionKey(data);
    let seconds = Number(data.sessionSeconds);
    if (!Number.isFinite(seconds) || seconds <= 0) {
        const joinedAt = playerSessions.get(key);
        seconds = joinedAt ? Math.max(0, Math.round((Date.now() - joinedAt) / 1000)) : 0;
    }
    if (key) {
        playerSessions.delete(key);
        onlinePlayers.delete(key);
    }
    return seconds;
}

function formatEvent(data) {
    const join = data.event === 'join';
    const isBedrock = String(data.platform).toLowerCase() === 'bedrock';
    const name = clean(data.player, 40) || 'Unknown';
    const serverName = clean(data.server, 64) || clean(currentDb?.setting?.('mcServerName'), 64) || 'Minecraft Server';
    const version = clean(data.version, 32);
    const world = clean(data.world || data.dimension, 48);
    const coords = formatCoords(data);
    const ping = Number(data.ping);
    const lines = [
        join ? '🟢 *PLAYER JOIN*' : '🔴 *PLAYER LEAVE*',
        '━━━━━━━━━━━━━━━━━━',
        `👤 *Nama*      : ${name}`,
        `🎮 *Platform*  : ${isBedrock ? 'Bedrock (Geyser)' : 'Java Edition'}`,
        `📱 *Device*    : ${deviceLabel(data)}`
    ];
    if (version) lines.push(`🧩 *Versi*     : ${version}`);
    if (world) lines.push(`🌍 *World*     : ${world}`);
    if (join && coords) lines.push(`📍 *Koordinat* : ${coords}`);
    if (join && Number.isFinite(ping) && ping >= 0) lines.push(`📶 *Ping*      : ${Math.round(ping)} ms`);
    lines.push(`🌐 *Server*    : ${serverName}`);
    if (!join && Number(data.sessionSeconds) > 0) {
        lines.push(`⏱️ *Durasi*    : ${formatDuration(data.sessionSeconds)}`);
    }
    lines.push(`🕒 *Waktu*     : ${formatTime()}`);
    return lines.join('\n');
}

function formatPlayerMessage(data) {
    const name = clean(data.player, 40) || 'Unknown';
    const message = clean(data.message || data.text, 500) || '(kosong)';
    const serverName = clean(data.server, 64) || clean(currentDb?.setting?.('mcServerName'), 64) || 'Minecraft Server';
    const world = clean(data.world || data.dimension, 48);
    const coords = formatCoords(data);
    const lines = [
        '💬 *PESAN DARI GAME*',
        '━━━━━━━━━━━━━━━━━━',
        `👤 *Player*   : ${name}`,
        `💬 *Pesan*    : ${message}`
    ];
    if (world) lines.push(`🌍 *World*    : ${world}`);
    if (coords) lines.push(`📍 *Koordinat* : ${coords}`);
    lines.push(`🌐 *Server*   : ${serverName}`);
    lines.push(`🕒 *Waktu*    : ${formatTime()}`);
    lines.push('');
    lines.push(`↩️ Balas: \`.server reply ${name} <pesan>\``);
    return lines.join('\n');
}

function reply(res, status, payload) {
    const body = JSON.stringify(payload);
    res.writeHead(status, {
        'content-type': 'application/json; charset=utf-8',
        'content-length': Buffer.byteLength(body),
        'cache-control': 'no-store'
    });
    res.end(body);
}

function readBody(req) {
    return new Promise((resolve, reject) => {
        let size = 0;
        const chunks = [];
        req.on('data', (chunk) => {
            size += chunk.length;
            if (size > MAX_BODY_BYTES) {
                reject(new Error('Body terlalu besar'));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });
        req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
        req.on('error', reject);
    });
}

function parseJson(text) {
    if (!String(text || '').trim()) return {};
    try {
        return JSON.parse(text);
    } catch {
        throw new Error('JSON tidak valid');
    }
}

function isDuplicate(key) {
    if (!key) return false;
    const now = Date.now();
    for (const [stored, expiresAt] of seenEvents) {
        if (expiresAt <= now) seenEvents.delete(stored);
    }
    if (seenEvents.has(key)) return true;
    seenEvents.set(key, now + EVENT_ID_TTL_MS);
    if (seenEvents.size > MAX_EVENT_IDS) {
        const oldest = seenEvents.keys().next().value;
        if (oldest) seenEvents.delete(oldest);
    }
    return false;
}

function failCommand(id, error) {
    const pending = pendingCommands.get(id);
    const flight = inFlightCommands.get(id);
    if (flight?.timer) clearTimeout(flight.timer);
    inFlightCommands.delete(id);
    const index = commandQueue.findIndex((item) => item.id === id);
    if (index !== -1) commandQueue.splice(index, 1);
    if (!pending) return false;
    pendingCommands.delete(id);
    if (pending.timer) clearTimeout(pending.timer);
    stats.commandsFailed += 1;
    stats.lastError = error.message;
    pending.reject(error);
    return true;
}

function dequeueCommand() {
    const now = Date.now();
    while (commandQueue.length) {
        const item = commandQueue.shift();
        if (item.expiresAt <= now) {
            failCommand(item.id, new Error('Command kedaluwarsa'));
            continue;
        }
        item.attempts += 1;
        item.deliveredAt = now;
        const timer = setTimeout(() => {
            inFlightCommands.delete(item.id);
            if (!pendingCommands.has(item.id)) return;
            if (item.attempts < COMMAND_MAX_ATTEMPTS) {
                item.expiresAt = Date.now() + COMMAND_TIMEOUT_MS;
                commandQueue.unshift(item);
                stats.commandsRetried += 1;
                log('warn', `Command ${item.id} belum di-ack; requeue (${item.attempts}/${COMMAND_MAX_ATTEMPTS})`);
            } else {
                failCommand(item.id, new Error('Plugin Minecraft tidak mengirim hasil command'));
            }
        }, COMMAND_TIMEOUT_MS);
        if (typeof timer.unref === 'function') timer.unref();
        inFlightCommands.set(item.id, { item, timer });
        return item;
    }
    return null;
}

async function handleEvent(req, res) {
    let raw;
    try {
        raw = await readBody(req);
    } catch (error) {
        reply(res, 413, { ok: false, error: error.message });
        return;
    }
    if (!requireAuth(req, res, raw)) return;

    let data;
    try {
        data = parseJson(raw);
    } catch (error) {
        reply(res, 400, { ok: false, error: error.message });
        return;
    }

    stats.eventsReceived += 1;
    stats.lastEventAt = Date.now();

    const event = String(data.event || '').toLowerCase().trim();
    const details = {
        players: Number(data.players) || 0,
        maxPlayers: Number(data.maxPlayers) || 0,
        tps: Number(data.tps) || null,
        motd: clean(data.motd, 120) || null,
        version: clean(data.version, 32) || null
    };
    if (Array.isArray(data.playerList)) {
        details.playerList = normalizePlayerList(data.playerList);
    }

    if (['status', 'heartbeat', 'ping'].includes(event)) {
        const online = boolValue(data.online, true);
        if (online) {
            const status = ['starting', 'stopping', 'error', 'online'].includes(String(data.status || '').toLowerCase())
                ? String(data.status).toLowerCase()
                : 'online';
            markAlive(status, details);
        } else {
            markOffline();
        }
        reply(res, 200, { ok: true, status: getServerStatus() });
        return;
    }
    if (['offline', 'shutdown', 'stop'].includes(event)) {
        markOffline();
        reply(res, 200, { ok: true, status: getServerStatus() });
        return;
    }
    if (['starting', 'start'].includes(event)) {
        markAlive('starting', details);
        reply(res, 200, { ok: true, status: getServerStatus() });
        return;
    }
    if (['stopping'].includes(event)) {
        markAlive('stopping', details);
        reply(res, 200, { ok: true, status: getServerStatus() });
        return;
    }
    if (event === 'error') {
        markAlive('error', details);
        stats.lastError = clean(data.message, 200) || 'Plugin melaporkan error';
        reply(res, 200, { ok: true, status: getServerStatus() });
        return;
    }
    if (['player_message', 'player-message', 'chat'].includes(event)) {
        const player = clean(data.player, 40);
        const message = clean(data.message || data.text, 500);
        if (!player || !message) {
            reply(res, 400, { ok: false, error: 'player dan message wajib diisi' });
            return;
        }
        const eventId = clean(data.id || data.eventId, 120);
        if (isDuplicate(eventId)) {
            stats.duplicates += 1;
            reply(res, 200, { ok: true, duplicate: true });
            return;
        }
        markAlive('online', details);

        const db = currentDb;
        const group = String(db?.setting?.('mcGroup') || '').trim();
        if (!group) {
            stats.eventsIgnored += 1;
            reply(res, 200, { ok: true, ignored: 'mcGroup belum diatur' });
            return;
        }
        if (!boolSetting(db?.setting?.('mcChat'), true)) {
            stats.eventsIgnored += 1;
            reply(res, 200, { ok: true, ignored: 'mode pesan player dimatikan' });
            return;
        }
        if (!currentSock) {
            if (eventId) seenEvents.delete(eventId);
            reply(res, 503, { ok: false, error: 'Bot WhatsApp belum terhubung' });
            return;
        }

        try {
            await currentSock.sendMessage(group, { text: formatPlayerMessage({ ...data, event: 'player_message' }) });
            stats.eventsSent += 1;
            log('debug', `Pesan player ${player} terkirim ke WhatsApp`);
            reply(res, 200, { ok: true, sent: true });
        } catch (error) {
            if (eventId) seenEvents.delete(eventId);
            stats.lastError = error.message;
            log('warn', `Gagal mengirim pesan player: ${error.message}`);
            reply(res, 502, { ok: false, error: 'Gagal mengirim ke WhatsApp' });
        }
        return;
    }

    if (!['join', 'leave'].includes(event)) {
        reply(res, 400, { ok: false, error: 'event harus join, leave, player_message, status, offline, starting, stopping, atau error' });
        return;
    }
    if (!clean(data.player)) {
        reply(res, 400, { ok: false, error: 'player wajib diisi' });
        return;
    }

    const eventId = clean(data.id || data.eventId, 120);
    if (isDuplicate(eventId)) {
        stats.duplicates += 1;
        reply(res, 200, { ok: true, duplicate: true });
        return;
    }

    markAlive('online', details);

    if (event === 'join') trackJoin(data);
    else data.sessionSeconds = trackLeave(data);

    const db = currentDb;
    const group = String(db?.setting?.('mcGroup') || '').trim();
    if (!group) {
        stats.eventsIgnored += 1;
        reply(res, 200, { ok: true, ignored: 'mcGroup belum diatur' });
        return;
    }

    const enabled = event === 'join'
        ? boolSetting(db?.setting?.('mcJoin'), true)
        : boolSetting(db?.setting?.('mcLeave'), true);
    if (!enabled) {
        stats.eventsIgnored += 1;
        reply(res, 200, { ok: true, ignored: `deteksi ${event} dimatikan` });
        return;
    }

    if (!currentSock) {
        if (eventId) seenEvents.delete(eventId);
        reply(res, 503, { ok: false, error: 'Bot WhatsApp belum terhubung' });
        return;
    }

    try {
        await currentSock.sendMessage(group, { text: formatEvent({ ...data, event }) });
        stats.eventsSent += 1;
        log('debug', `Event ${event} ${clean(data.player)} terkirim`);
        reply(res, 200, { ok: true, sent: true });
    } catch (error) {
        if (eventId) seenEvents.delete(eventId);
        stats.lastError = error.message;
        log('warn', `Gagal mengirim event: ${error.message}`);
        reply(res, 502, { ok: false, error: 'Gagal mengirim ke WhatsApp' });
    }
}

async function handleCommandPoll(req, res) {
    if (!requireAuth(req, res)) return;
    markAlive('online');
    const item = dequeueCommand();
    if (!item) {
        reply(res, 200, { ok: true, command: null, status: getServerStatus() });
        return;
    }
    reply(res, 200, {
        ok: true,
        command: { id: item.id, command: item.command, attempt: item.attempts },
        status: getServerStatus()
    });
}

async function handleCommandResult(req, res) {
    let raw;
    try {
        raw = await readBody(req);
    } catch (error) {
        reply(res, 413, { ok: false, error: error.message });
        return;
    }
    if (!requireAuth(req, res, raw)) return;

    let data;
    try {
        data = parseJson(raw);
    } catch (error) {
        reply(res, 400, { ok: false, error: error.message });
        return;
    }

    const id = clean(data.id, 120);
    const pending = pendingCommands.get(id);
    if (!pending) {
        reply(res, 200, { ok: true, ignored: 'Command tidak ditemukan' });
        return;
    }

    markAlive('online');
    const flight = inFlightCommands.get(id);
    if (flight?.timer) clearTimeout(flight.timer);
    inFlightCommands.delete(id);

    const success = data.success === true
        || String(data.success).toLowerCase() === 'true'
        || String(data.success) === '1';
    const output = String(data.output ?? '').replace(/\u0000/g, '').trim().slice(0, 8000);
    stats.commandsCompleted += 1;
    stats.lastCommandAt = Date.now();
    pendingCommands.delete(id);
    if (pending.timer) clearTimeout(pending.timer);
    pending.resolve({ success, output });
    reply(res, 200, { ok: true });
}

async function handleStatus(req, res) {
    if (!requireAuth(req, res)) return;
    reply(res, 200, {
        ok: true,
        bridge: getBridgeInfo(),
        minecraft: getServerStatus(),
        stats: getBridgeStats()
    });
}

function executeCommands(value, options = {}) {
    const commands = normalizeCommands(value);
    if (!commands.length) return Promise.reject(new Error('Command kosong'));
    if (!hasHeartbeat || Date.now() - lastHeartbeat > PLUGIN_TIMEOUT_MS) {
        return Promise.reject(new Error('Plugin Minecraft belum terhubung'));
    }
    if (pendingCommands.size >= MAX_QUEUE) {
        return Promise.reject(new Error('Antrean command Minecraft penuh'));
    }

    const timeoutMs = Math.max(
        1000,
        Number(options.timeoutMs) || COMMAND_TIMEOUT_MS * COMMAND_MAX_ATTEMPTS
    );
    const id = nextCommandId();
    const now = Date.now();
    const payload = {
        id,
        command: commands.join('\n'),
        createdAt: now,
        expiresAt: now + timeoutMs,
        attempts: 0
    };

    return new Promise((resolve, reject) => {
        const entry = {
            resolve: (result) => resolve({ ...result, id, command: payload.command }),
            reject,
            timer: null
        };
        entry.timer = setTimeout(() => {
            failCommand(id, new Error('Timeout menunggu plugin Minecraft'));
        }, timeoutMs);
        if (typeof entry.timer.unref === 'function') entry.timer.unref();

        pendingCommands.set(id, entry);
        stats.commandsQueued += 1;
        commandQueue.push(payload);
    });
}

function executeCommand(command, options = {}) {
    return executeCommands([command], options);
}

function sendPlayerMessage(player, message) {
    const name = String(player || '').trim();
    if (!/^[A-Za-z0-9_]{1,16}$/.test(name)) {
        return Promise.reject(new Error('Nama player tidak valid'));
    }
    const text = clean(message, 500);
    if (!text) return Promise.reject(new Error('Pesan kosong'));
    const payload = JSON.stringify({ text: `[WhatsApp] ${text}`, color: 'aqua' });
    return executeCommand(`tellraw ${name} ${payload}`);
}

async function clearGroupName() {
    if (!currentSock || !currentDb) return false;
    const group = String(currentDb.setting('mcGroup') || '').trim();
    if (!group) return false;
    try {
        const meta = await currentSock.groupMetadata(group);
        const subject = String(meta?.subject || '').trim();
        let base = groupBaseName(subject) || String(currentDb.setting('mcGroupBaseName') || '').trim();
        base = groupBaseName(base) || 'Minecraft Server';
        currentDb.setting('mcGroupBaseName', base);
        if (!subject || subject === base) return false;
        await currentSock.groupUpdateSubject(group, base);
        log('info', `Info panel grup dimatikan, nama kembali ke: ${base}`);
        return true;
    } catch (error) {
        log('warn', `Gagal mengembalikan nama grup Minecraft: ${error.message}`);
        return false;
    }
}

function refreshGroupName() {
    if (!serverStatus) return Promise.resolve(false);
    return applyGroupStatus(serverStatus, true);
}

function startMcBridge({ db, logger, port } = {}) {
    currentDb = db || currentDb;
    currentLogger = logger || currentLogger;
    if (server) return server;

    stats.startedAt = Date.now();
    serverStatus = String(currentDb?.setting?.('mcServerStatus') || '').trim() || null;
    hasHeartbeat = serverStatus === 'online';
    lastHeartbeat = hasHeartbeat ? Date.now() : 0;
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    heartbeatTimer = setInterval(checkHeartbeat, 30000);
    if (typeof heartbeatTimer.unref === 'function') heartbeatTimer.unref();

    const listenPort = Number(port || process.env.MC_BRIDGE_PORT || process.env.PORT || 3000);
    const instance = http.createServer((req, res) => {
        let url;
        try {
            url = new URL(req.url || '/', 'http://localhost');
        } catch {
            reply(res, 400, { ok: false, error: 'URL tidak valid' });
            return;
        }

        if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/health')) {
            reply(res, 200, {
                ok: true,
                service: 'meon-mc-bridge',
                version: 2,
                uptimeMs: Date.now() - stats.startedAt,
                whatsapp: Boolean(currentSock),
                group: Boolean(currentDb?.setting?.('mcGroup')),
                auth: {
                    token: Boolean(process.env.MC_BRIDGE_TOKEN),
                    hmac: Boolean(process.env.MC_BRIDGE_SECRET)
                },
                minecraft: getHealthStatus()
            });
            return;
        }

        if (!allowRate(req)) {
            stats.rateLimited += 1;
            res.setHeader('retry-after', '60');
            reply(res, 429, { ok: false, error: 'Terlalu banyak request' });
            return;
        }

        if (req.method === 'POST' && url.pathname === PATH) {
            handleEvent(req, res).catch((error) => {
                stats.lastError = error.message;
                log('error', error.message);
                reply(res, 500, { ok: false, error: 'Internal error' });
            });
            return;
        }
        if (req.method === 'GET' && url.pathname === COMMAND_PATH) {
            handleCommandPoll(req, res).catch((error) => {
                stats.lastError = error.message;
                log('error', error.message);
                reply(res, 500, { ok: false, error: 'Internal error' });
            });
            return;
        }
        if (req.method === 'POST' && url.pathname === RESULT_PATH) {
            handleCommandResult(req, res).catch((error) => {
                stats.lastError = error.message;
                log('error', error.message);
                reply(res, 500, { ok: false, error: 'Internal error' });
            });
            return;
        }
        if (req.method === 'GET' && url.pathname === STATUS_PATH) {
            handleStatus(req, res).catch((error) => {
                stats.lastError = error.message;
                log('error', error.message);
                reply(res, 500, { ok: false, error: 'Internal error' });
            });
            return;
        }
        reply(res, 404, { ok: false, error: 'Not found' });
    });

    server = instance;
    instance.on('error', (error) => {
        stats.lastError = error.message;
        log('error', `HTTP server: ${error.message}`);
        if (server === instance && !instance.listening) {
            server = null;
            if (heartbeatTimer) clearInterval(heartbeatTimer);
            heartbeatTimer = null;
        }
    });
    instance.listen(listenPort, '0.0.0.0', () => log('info', `Listening on port ${listenPort}${PATH}`));
    return instance;
}

function stopMcBridge() {
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    heartbeatTimer = null;
    if (renameTimer) clearTimeout(renameTimer);
    renameTimer = null;

    for (const [id, pending] of pendingCommands) {
        if (pending.timer) clearTimeout(pending.timer);
        pending.reject(new Error('Bridge dihentikan'));
        pendingCommands.delete(id);
    }
    for (const [, flight] of inFlightCommands) {
        if (flight.timer) clearTimeout(flight.timer);
    }
    inFlightCommands.clear();
    commandQueue.length = 0;
    seenEvents.clear();
    rateBuckets.clear();

    return new Promise((resolve) => {
        if (!server) return resolve(false);
        const closing = server;
        server = null;
        closing.close(() => resolve(true));
        if (typeof closing.closeAllConnections === 'function') closing.closeAllConnections();
    });
}

function setMcSocket(sock) {
    currentSock = sock || null;
    if (currentSock && serverStatus) {
        applyGroupStatus(serverStatus, true).catch(() => {});
    }
}

module.exports = {
    PATH,
    COMMAND_PATH,
    RESULT_PATH,
    STATUS_PATH,
    executeCommand,
    executeCommands,
    formatEvent,
    formatPlayerMessage,
    getOnlinePlayers,
    sendPlayerMessage,
    getServerStatus,
    getBridgeStats,
    getBridgeInfo,
    getBridgeToken: bridgeToken,
    refreshGroupName,
    clearGroupName,
    setMcSocket,
    startMcBridge,
    stopMcBridge
};
