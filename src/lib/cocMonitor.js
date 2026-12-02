const { logger } = require('./colors');
const {
    CocApiError,
    getCocState,
    saveCocState,
    getApiConfig,
    fetchClanBundle,
    resolveCwlWar,
    processCocSnapshot,
    formatClanSummary
} = require('./coc');

let monitorTimer = null;
let pollInFlight = false;
let monitorSock = null;
let monitorConfig = null;

function getOwnerJids(config) {
    const numbers = Array.isArray(config.owner?.number) ? config.owner.number : [config.owner?.number];
    return numbers
        .filter(Boolean)
        .map((number) => String(number).replace(/[^0-9]/g, ''))
        .filter(Boolean)
        .map((number) => `${number}@s.whatsapp.net`);
}

function resolveTargets(state, config) {
    const targets = [];
    const target = String(state.target || 'both').toLowerCase();

    if (['group', 'both'].includes(target) && state.groupJid && state.notifyChannels?.group !== false) {
        targets.push(state.groupJid);
    }
    if (['owner', 'both'].includes(target) && state.notifyChannels?.owner !== false) {
        targets.push(...getOwnerJids(config));
    }

    return [...new Set(targets)];
}

async function broadcast(sock, state, config, messages) {
    if (!sock || !messages?.length) return;
    const targets = resolveTargets(state, config);
    if (!targets.length) {
        logger.warn('CoC', 'Tidak ada target notifikasi. Atur group/owner.');
        return;
    }

    for (const message of messages) {
        for (const jid of targets) {
            try {
                await sock.sendMessage(jid, {
                    text: message.text,
                    mentions: message.mentions || []
                });
            } catch (error) {
                logger.error('CoC', `Gagal kirim ke ${jid}: ${error.message}`);
            }
        }
    }
}

async function pollCocNow(options = {}) {
    const { sock = monitorSock, config = monitorConfig, notify = true, force = false } = options;
    const state = getCocState();

    if (!force && !state.enabled) {
        return { skipped: true, reason: 'disabled', state };
    }
    if (!state.clanTag) {
        throw new CocApiError('Clan tag belum diatur. Gunakan .coc set clan <tag>', 'CONFIG_ERROR');
    }

    const api = getApiConfig();
    if (!api.token) {
        throw new CocApiError('COC_API_TOKEN belum diisi di .env', 'CONFIG_ERROR');
    }

    try {
        const payload = await fetchClanBundle(state.clanTag);

        if (payload.war?.state === 'notInWar') {
            try {
                const cwl = await resolveCwlWar(state.clanTag, state.snapshot?.cwl || {});
                if (cwl?.war) {
                    cwl.war.cwl = {
                        round: cwl.round,
                        season: cwl.season,
                        warTag: cwl.warTag
                    };
                    payload.war = cwl.war;
                    payload.cwl = {
                        warTag: cwl.warTag,
                        season: cwl.season,
                        round: cwl.round
                    };
                }
            } catch (error) {
                logger.warn('CoC CWL', error.message);
            }
        }

        const messages = processCocSnapshot(state, payload);

        if (payload.cwl) {
            state.snapshot.cwl = payload.war.state === 'warEnded'
                ? { warTag: '', season: '', round: 0 }
                : payload.cwl;
        } else if (payload.war?.state === 'notInWar') {
            state.snapshot.cwl = { warTag: '', season: '', round: 0 };
        }

        state.lastPollAt = new Date().toISOString();
        state.lastError = null;
        saveCocState(state);

        if (notify && messages.length) {
            await broadcast(sock, state, config, messages);
        }

        return {
            skipped: false,
            state,
            payload,
            messages,
            summary: formatClanSummary(payload.clan)
        };
    } catch (error) {
        state.lastError = error.message;
        saveCocState(state);
        throw error;
    }
}

async function runPoll() {
    if (pollInFlight) return;
    pollInFlight = true;
    try {
        const state = getCocState();
        if (state.enabled && state.clanTag) {
            await pollCocNow({ sock: monitorSock, config: monitorConfig, notify: true });
        }
    } catch (error) {
        logger.warn('CoC', error.message);
    } finally {
        pollInFlight = false;
        scheduleNext();
    }
}

function getPollDelay() {
    try {
        const state = getCocState();
        if (!state.enabled || !state.clanTag) return 60_000;

        const warState = state.snapshot?.war?.state;
        const raidState = state.snapshot?.raid?.state;
        const isActive = ['preparation', 'inWar'].includes(warState) || raidState === 'ongoing';
        const minutes = isActive
            ? (Number(state.activeIntervalMinutes) || 1)
            : (Number(state.intervalMinutes) || 5);

        return Math.max(1, minutes) * 60_000;
    } catch {
        return 60_000;
    }
}

function scheduleNext(delay = null) {
    if (monitorTimer) clearTimeout(monitorTimer);
    const wait = delay === null ? getPollDelay() : Math.max(0, delay);
    monitorTimer = setTimeout(runPoll, wait);
    monitorTimer.unref?.();
}

function startCocMonitor(sock, config) {
    monitorSock = sock;
    monitorConfig = config;
    scheduleNext(1000);
    logger.info('CoC', 'Monitor aktif');
}

function stopCocMonitor() {
    if (monitorTimer) clearTimeout(monitorTimer);
    monitorTimer = null;
}

function wakeCocMonitor(delay = 1000) {
    if (!monitorSock || !monitorConfig) return;
    scheduleNext(delay);
}

module.exports = {
    pollCocNow,
    startCocMonitor,
    stopCocMonitor,
    wakeCocMonitor,
    resolveTargets,
    getOwnerJids
};
