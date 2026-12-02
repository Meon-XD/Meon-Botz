/**
 * @file src/connection.js
 * @description Handler koneksi WhatsApp menggunakan Baileys dengan Pairing Code support
 * @author Ourin-AI Team
 * @version 1.0.0
 */

const { 
    default: makeWASocket, 
    DisconnectReason, 
    useMultiFileAuthState,
    makeCacheableSignalKeyStore,
    fetchLatestBaileysVersion
} = require('@rexxhayanasi/elaina-baileys');
const { Boom } = require('@hapi/boom');
const pino = require('pino');
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const config = require('../config');
const colors = require('./lib/colors');
const { extendSocket } = require('./lib/sockHelper');
const { isLid, decodeAndNormalize } = require('./lib/lidHelper');

async function resolveLidJid(sock, jid) {
    if (!isLid(jid)) return jid;
    try {
        const pn = await sock.signalRepository?.lidMapping?.getPNForLID?.(jid);
        if (pn) {
            colors.logger.debug('LID', `Resolved ${jid} ke ${pn}`);
            return pn;
        }
    } catch {}
    colors.logger.debug('LID', `Mapping PN tidak tersedia untuk ${jid}, pakai LID apa adanya`);
    return jid;
}

/**
 * @typedef {Object} ConnectionState
 * @property {boolean} isConnected - Status koneksi
 * @property {Object|null} sock - Socket instance
 * @property {number} reconnectAttempts - Jumlah percobaan reconnect
 * @property {Date|null} connectedAt - Waktu koneksi berhasil
 */

/**
 * State koneksi global
 * @type {ConnectionState}
 */
const connectionState = {
    isConnected: false,
    isReady: false, // Flag to prevent premature message handling
    sock: null,
    reconnectAttempts: 0,
    reconnectTimer: null,
    stableTimer: null,
    connectedAt: null
};

/**
 * Logger instance dengan level minimal
 * @type {Object}
 */
const logger = pino({ 
    level: 'silent'
});

/**
 * Interface untuk input terminal
 * @type {readline.Interface|null}
 */
let rl = null;

/**
 * Suppress internal Baileys console logs
 */
const originalConsoleLog = console.log;
const originalConsoleError = console.error;

const suppressPatterns = [
    'Failed to decrypt message',
    'Bad MAC',
    'Session error',
    'Closing session',
    'SessionEntry',
    'Closing open session',
    '_chains',
    'chainKey',
    'registrationId',
    'currentRatchet',
    'ephemeralKeyPair',
    'indexInfo',
    'baseKey'
];

console.log = (...args) => {
    const message = args.join(' ');
    const shouldSuppress = suppressPatterns.some(pattern => message.includes(pattern));
    if (!shouldSuppress) {
        originalConsoleLog.apply(console, args);
    }
};

console.error = (...args) => {
    const message = args.join(' ');
    const shouldSuppress = suppressPatterns.some(pattern => message.includes(pattern));
    if (!shouldSuppress) {
        originalConsoleError.apply(console, args);
    }
};

/**
 * Membuat readline interface
 * @returns {readline.Interface}
 */
function createReadlineInterface() {
    if (rl) {
        rl.close();
    }
    rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
    });
    return rl;
}

/**
 * Prompt untuk input
 * @param {string} question - Pertanyaan
 * @returns {Promise<string>} Input dari user
 */
function askQuestion(question) {
    return new Promise((resolve) => {
        const interface = createReadlineInterface();
        interface.question(question, (answer) => {
            interface.close();
            resolve(answer.trim());
        });
    });
}

/**
 * Memulai koneksi WhatsApp
 * @param {Object} options - Opsi koneksi
 * @param {Function} [options.onMessage] - Callback untuk pesan baru
 * @param {Function} [options.onConnectionUpdate] - Callback untuk update koneksi
 * @param {Function} [options.onGroupUpdate] - Callback untuk update group
 * @returns {Promise<Object>} Socket connection
 * @example
 * const sock = await startConnection({
 *   onMessage: async (m) => {
 *     console.log('New message:', m.body);
 *   }
 * });
 */
async function startConnection(options = {}) {
    const sessionConfig = config.session?.path || 'sesi';
    const sessionPath = path.isAbsolute(sessionConfig)
        ? sessionConfig
        : path.join(process.cwd(), sessionConfig);
    
    if (!fs.existsSync(sessionPath)) {
        fs.mkdirSync(sessionPath, { recursive: true });
    }
    
    const { state, saveCreds } = await useMultiFileAuthState(sessionPath);
    
    const { version, isLatest } = await fetchLatestBaileysVersion();
    colors.logger.info('Connection', `Menggunakan WA v${version.join('.')}, isLatest: ${isLatest}`);
    
    const usePairingCode = config.session?.usePairingCode === true;
    const pairingNumber = config.session?.pairingNumber || '';
    
    const sock = makeWASocket({
        version,
        logger,
        printQRInTerminal: !usePairingCode && (config.session?.printQRInTerminal ?? true),
        auth: {
            creds: state.creds,
            keys: makeCacheableSignalKeyStore(state.keys, logger)
        },
        browser: ['Ubuntu', 'Chrome', '20.0.0'],
        syncFullHistory: false,
        generateHighQualityLinkPreview: true,
        markOnlineOnConnect: true,
        defaultQueryTimeoutMs: undefined
    });
    
    connectionState.sock = sock;
    
    // Extend socket with helper methods
    extendSocket(sock);
    
    let pairingRequested = false;
    const requestPairingCode = async () => {
        if (pairingRequested || !usePairingCode || state.creds.registered) return;
        pairingRequested = true;

        let phoneNumber = pairingNumber;

        if (!phoneNumber) {
            console.log('');
            colors.logger.warn('Pairing', 'Nomor pairing tidak diset di config!');
            console.log('');
            phoneNumber = await askQuestion(colors.cyan('📱 Masukkan nomor WhatsApp (contoh: 6281234567890): '));
        }

        phoneNumber = phoneNumber.replace(/[^0-9]/g, '');

        if (!phoneNumber.startsWith('62')) {
            if (phoneNumber.startsWith('0')) {
                phoneNumber = '62' + phoneNumber.slice(1);
            } else {
                phoneNumber = '62' + phoneNumber;
            }
        }

        colors.logger.info('Pairing', `Meminta pairing code untuk ${phoneNumber}...`);

        try {
            const code = await sock.requestPairingCode(phoneNumber);
            console.log('');
            colors.logger.info('Pairing', `KODE PAIRING: ${code}`);
            colors.logger.info('Pairing', 'Masukkan di WhatsApp > Perangkat Tertaut > Tautkan dengan nomor telepon.');
            console.log('');
        } catch (error) {
            pairingRequested = false;
            const status = error?.output?.statusCode;
            const reason = status ? `status ${status}` : (error?.name || 'error');
            colors.logger.error('Pairing', `Gagal mendapatkan pairing code (${reason}): ${error?.message || 'tanpa pesan'}`);
            if (error?.data) {
                try {
                    colors.logger.error('Pairing', `Detail: ${JSON.stringify(error.data).slice(0, 500)}`);
                } catch {}
            }
        }
    };

    setTimeout(() => {
        if (!pairingRequested && usePairingCode && !state.creds.registered) {
            void requestPairingCode();
        }
    }, 7000).unref?.();

    sock.ev.on('creds.update', saveCreds);
    
    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;
        
        if (qr) {
            if (usePairingCode) {
                void requestPairingCode();
            } else {
                colors.logger.info('QR', 'QR Code diterima, silakan scan!');
            }
        }
        
        if (connection === 'close') {
            connectionState.isConnected = false;
            connectionState.isReady = false;

            if (connectionState.reconnectTimer) {
                clearTimeout(connectionState.reconnectTimer);
                connectionState.reconnectTimer = null;
            }
            if (connectionState.stableTimer) {
                clearTimeout(connectionState.stableTimer);
                connectionState.stableTimer = null;
            }
            
            const statusCode = lastDisconnect?.error?.output?.statusCode;
            const shouldReconnect = (lastDisconnect?.error instanceof Boom)
                ? statusCode !== DisconnectReason.loggedOut
                : true;
            
            colors.logger.warn('Connection', `Terputus. Status: ${statusCode}. Reconnect: ${shouldReconnect}`);

            if (statusCode === 440) {
                colors.logger.error('Connection', 'Konflik sesi (440): pastikan hanya SATU instance bot berjalan dan tidak ada proses node lain memakai folder sesi yang sama.');
            }
            
            if (shouldReconnect) {
                connectionState.reconnectAttempts++;
                const maxAttempts = config.session?.maxReconnectAttempts || 10;
                
                if (connectionState.reconnectAttempts <= maxAttempts) {
                    const baseDelay = config.session?.reconnectInterval || 5000;
                    const attempt = Math.max(0, connectionState.reconnectAttempts - 1);
                    const backoff = Math.min(baseDelay * (2 ** Math.min(attempt, 4)), 60000);
                    const delay = Math.round(backoff * (0.8 + Math.random() * 0.4));
                    colors.logger.info('Connection', `Menyambung ulang dalam ${delay}ms... (${connectionState.reconnectAttempts}/${maxAttempts})`);
                    
                    connectionState.reconnectTimer = setTimeout(() => {
                        connectionState.reconnectTimer = null;
                        startConnection(options).catch((error) => {
                            colors.logger.error('Connection', 'Reconnect gagal:', error.message);
                        });
                    }, delay);
                } else {
                    colors.logger.error('Connection', 'Maksimum percobaan reconnect tercapai. Restart manual diperlukan.');
                }
            } else {
                colors.logger.info('Connection', 'Logged out. Hapus folder session dan restart.');
                connectionState.reconnectAttempts = 0;
            }
        }
        
        if (connection === 'open') {
            if (connectionState.reconnectTimer) {
                clearTimeout(connectionState.reconnectTimer);
                connectionState.reconnectTimer = null;
            }

            if (connectionState.stableTimer) {
                clearTimeout(connectionState.stableTimer);
            }
            connectionState.stableTimer = setTimeout(() => {
                connectionState.reconnectAttempts = 0;
                connectionState.stableTimer = null;
            }, 60000);

            connectionState.isConnected = true;
            connectionState.isReady = true;
            connectionState.connectedAt = new Date();
            
            // Set bot number for auto-owner
            const botNumber = sock.user?.id?.split(':')[0] || sock.user?.id?.split('@')[0];
            if (botNumber) {
                config.setBotNumber(botNumber);
                colors.logger.info('Bot', `Bot number set: ${botNumber}`);
            }
            
            console.log('');
            colors.logger.success('Connection', 'Terhubung ke WhatsApp!');
            colors.logger.info('Bot', `Nama: ${config.bot?.name || 'Ourin-AI'}`);
            colors.logger.info('Bot', `Nomor: ${botNumber || 'Unknown'}`);
            console.log('');
        }
        
        if (options.onConnectionUpdate) {
            await options.onConnectionUpdate(update, sock);
        }
    });
    
    sock.ev.on('messages.upsert', async ({ messages, type }) => {
        if (type !== 'notify') return;
        
        // Wait for connection to be ready
        if (!connectionState.isReady) {
            colors.logger.debug('Skip', 'Connection not ready yet');
            return;
        }
        
        for (const msg of messages) {
            if (!msg.message) continue;
            
            // Filter non-user messages
            const jid = msg.key.remoteJid || '';
            
            // Skip status broadcast
            if (jid === 'status@broadcast') continue;
            
            // Skip newsletter/channel messages
            if (jid.endsWith('@newsletter')) {
                colors.logger.debug('Skip', 'Newsletter message filtered');
                continue;
            }
            
            // Balas tetap ke JID asli (boleh @lid); PN hanya disimpan di *Alt
            // supaya owner/admin detection memakai nomor asli.
            let remoteJidAlt = jid;
            if (isLid(jid)) {
                remoteJidAlt = await resolveLidJid(sock, jid);
            }
            
            let participantAlt = msg.key.participant;
            if (participantAlt && isLid(participantAlt)) {
                participantAlt = await resolveLidJid(sock, participantAlt);
            }
            
            // Skip broadcast lists
            if (jid.endsWith('@broadcast')) {
                colors.logger.debug('Skip', 'Broadcast message filtered');
                continue;
            }
            
            // Skip undefined/invalid JIDs
            if (!jid || jid === 'undefined' || jid.length < 5) {
                colors.logger.debug('Skip', 'Invalid JID filtered');
                continue;
            }
            
            if (options.onMessage) {
                try {
                    const normalizedMsg = {
                        ...msg,
                        key: {
                            ...msg.key,
                            remoteJid: jid,
                            remoteJidAlt,
                            participantAlt
                        }
                    };
                    await options.onMessage(normalizedMsg, sock);
                } catch (error) {
                    colors.logger.error('Message', error.message);
                }
            }
        }
    });
    
    sock.ev.on('group-participants.update', async (update) => {
        if (options.onGroupUpdate) {
            await options.onGroupUpdate(update, sock);
        }
    });
    
    sock.ev.on('groups.update', async (updates) => {
        for (const update of updates) {
            colors.logger.debug('Group', `Updated: ${update.id}`);
        }
    });
    
    sock.ev.on('call', async (calls) => {
        for (const call of calls) {
            if (call.status !== 'offer') continue;
            try {
                const replyJid = call.from;
                const normalizedCall = { ...call, replyJid };
                if (typeof options.onCall === 'function') {
                    await options.onCall(normalizedCall, sock);
                } else if (config.features?.antiCall) {
                    colors.logger.warn('Call', `Menolak panggilan dari ${call.from}`);
                    await sock.rejectCall(call.id, call.from);
                    await sock.sendMessage(replyJid, {
                        text: '🚫 *Auto Reject Call*\n\nMaaf, bot tidak menerima panggilan. Silakan kirim pesan teks saja.'
                    });
                }
            } catch (error) {
                colors.logger.error('Call', error.message);
            }
        }
    });
    
    return sock;
}

/**
 * Mendapatkan status koneksi
 * @returns {ConnectionState} State koneksi saat ini
 */
function getConnectionState() {
    return connectionState;
}

/**
 * Mendapatkan socket instance
 * @returns {Object|null} Socket atau null jika tidak terkoneksi
 */
function getSocket() {
    return connectionState.sock;
}

/**
 * Cek apakah bot terkoneksi
 * @returns {boolean} True jika terkoneksi
 */
function isConnected() {
    return connectionState.isConnected;
}

/**
 * Mendapatkan uptime dalam milliseconds
 * @returns {number} Uptime dalam ms atau 0 jika tidak terkoneksi
 */
function getUptime() {
    if (!connectionState.connectedAt) return 0;
    return Date.now() - connectionState.connectedAt.getTime();
}

/**
 * Logout dan hapus session
 * @returns {Promise<boolean>} True jika berhasil
 */
async function logout() {
    try {
        if (connectionState.reconnectTimer) {
            clearTimeout(connectionState.reconnectTimer);
            connectionState.reconnectTimer = null;
        }
        if (connectionState.stableTimer) {
            clearTimeout(connectionState.stableTimer);
            connectionState.stableTimer = null;
        }

        const sessionConfig = config.session?.path || 'sesi';
        const sessionPath = path.isAbsolute(sessionConfig)
            ? sessionConfig
            : path.join(process.cwd(), sessionConfig);
        
        if (connectionState.sock) {
            await connectionState.sock.logout();
        }
        
        if (fs.existsSync(sessionPath)) {
            fs.rmSync(sessionPath, { recursive: true, force: true });
        }
        
        connectionState.isConnected = false;
        connectionState.sock = null;
        connectionState.connectedAt = null;
        
        colors.logger.success('Connection', 'Logged out dan session dihapus');
        return true;
    } catch (error) {
        colors.logger.error('Connection', 'Logout error:', error.message);
        return false;
    }
}

module.exports = {
    startConnection,
    getConnectionState,
    getSocket,
    isConnected,
    getUptime,
    logout
};
