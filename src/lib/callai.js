const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const axios = require('axios');
const { ActiveCall, CallState, makeVoipClient } = require('@rexxhayanasi/elaina-baileys');
const { getFfmpegPath, requireFfmpeg } = require('./runtime');

const MODES = ['off', 'reject', 'text', 'voice'];
const MODE_ALIASES = {
    ai: 'text',
    gpt: 'text',
    jawab: 'text',
    tolak: 'reject',
    rejectcall: 'reject',
    auto: 'reject',
    mati: 'off',
    none: 'off',
    suara: 'voice',
    vn: 'voice',
    voicenote: 'voice',
    realtime: 'voice'
};
const DEFAULT_REJECT_MESSAGE = '🚫 *Auto Reject Call*\n\nMaaf, bot sedang tidak menerima panggilan. Silakan kirim pesan teks saja.';
const DEFAULT_VOICE_NOTE_MESSAGE = 'Halo! Maaf panggilan suara belum bisa diangkat otomatis. Kamu bisa kirim Voice Note aja di sini, nanti langsung aku balas pakai suara juga!';
const DEFAULT_FALLBACK_MESSAGE = '🤖 *AI Call Belum Aktif*\n\nKunci API AI belum dikonfigurasi. Silakan kirim pesan teks saja.';
const DEFAULT_PROMPT = 'Kamu adalah asisten WhatsApp yang ramah, singkat, dan membantu. Jawab maksimal 2 kalimat dalam Bahasa Indonesia.';
const DEFAULT_GREETING = 'Halo! Ada yang bisa saya bantu?';
const PROVIDER_DEFAULTS = {
    gemini: {
        model: 'gemini-flash-lite-latest',
        stt: 'gemini-flash-lite-latest',
        tts: 'gemini-3.8-flash-lite-tts',
        voice: 'Kore'
    },
    openai: {
        model: 'gpt-4o-mini',
        stt: 'whisper-1',
        tts: 'gpt-4o-mini-tts',
        voice: 'alloy'
    }
};

let voipClient = null;
let voipPromise = null;
let audioCounter = 0;
const processedCalls = new Set();
const processedVoiceNotes = new Set();
const sessions = new Map();

function normalizeMode(value) {
    const key = String(value || '').toLowerCase().trim();
    if (MODE_ALIASES[key]) return MODE_ALIASES[key];
    return MODES.includes(key) ? key : 'reject';
}

function normalizeProvider(value) {
    const key = String(value || '').toLowerCase().trim();
    return ['gemini', 'openai'].includes(key) ? key : 'openai';
}

function apiKeyFor(provider) {
    if (provider === 'gemini') {
        return process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || process.env.AI_API_KEY || '';
    }
    return process.env.OPENAI_API_KEY || process.env.AI_API_KEY || '';
}

function numberSetting(db, key, fallback) {
    const value = Number(db?.setting?.(key));
    return Number.isFinite(value) && value > 0 ? value : fallback;
}

function getSettings(db, config) {
    const provider = normalizeProvider(db?.setting?.('callAiProvider') || process.env.AI_PROVIDER || 'openai');
    const defaults = PROVIDER_DEFAULTS[provider];
    const fallbackMode = config?.features?.antiCall === false ? 'off' : 'reject';
    return {
        mode: normalizeMode(db?.setting?.('callMode') || process.env.CALL_MODE || fallbackMode),
        provider,
        apiKey: apiKeyFor(provider),
        model: String(db?.setting?.('callAiModel') || process.env.AI_MODEL || defaults.model).trim(),
        sttModel: String(db?.setting?.('callSttModel') || process.env.AI_STT_MODEL || defaults.stt).trim(),
        ttsModel: String(db?.setting?.('callTtsModel') || process.env.AI_TTS_MODEL || defaults.tts).trim(),
        voice: String(db?.setting?.('callVoice') || process.env.AI_VOICE || defaults.voice).trim(),
        message: String(db?.setting?.('callMessage') || DEFAULT_REJECT_MESSAGE),
        vnMessage: String(db?.setting?.('callVnMessage') || DEFAULT_VOICE_NOTE_MESSAGE).trim() || DEFAULT_VOICE_NOTE_MESSAGE,
        prompt: String(db?.setting?.('callPrompt') || DEFAULT_PROMPT),
        greeting: String(db?.setting?.('callGreeting') || DEFAULT_GREETING),
        durationMs: numberSetting(db, 'callDurationMs', 120000),
        sampleRate: numberSetting(db, 'callSampleRate', 16000)
    };
}

function hasAi(settings) {
    return Boolean(settings.apiKey);
}

function memoryMb() {
    return Math.round(process.memoryUsage().rss / 1048576);
}

function log(ctx, level, ...args) {
    const logger = ctx?.logger;
    if (logger && typeof logger[level] === 'function') {
        try {
            logger[level]('CallAI', ...args);
        } catch {}
        return;
    }
    if (level === 'error') console.error('[CallAI]', ...args);
}

async function rejectCallOnly(call, ctx) {
    try {
        await ctx.sock.rejectCall(call.id, call.from);
    } catch (error) {
        log(ctx, 'warn', `Gagal menolak panggilan: ${error.message}`);
    }
}

async function sendText(ctx, to, text) {
    if (!to || !text) return;
    try {
        await ctx.sock.sendMessage(to, { text });
    } catch (error) {
        log(ctx, 'warn', `Gagal mengirim pesan: ${error.message}`);
    }
}

function toVoiceNote(buffer) {
    return new Promise((resolve, reject) => {
        const dir = path.join(os.tmpdir(), 'bot-callai');
        fs.mkdirSync(dir, { recursive: true });
        audioCounter += 1;
        const base = `vn-${Date.now()}-${audioCounter}`;
        const input = path.join(dir, `${base}.wav`);
        const output = path.join(dir, `${base}.ogg`);
        fs.writeFileSync(input, buffer);
        let ffmpegBin;
        try {
            ffmpegBin = requireFfmpeg();
        } catch (error) {
            try { fs.unlinkSync(input); } catch {}
            reject(error);
            return;
        }
        execFile(
            ffmpegBin,
            ['-y', '-loglevel', 'error', '-i', input, '-vn', '-c:a', 'libopus', '-b:a', '48k', '-ar', '48000', '-ac', '1', '-f', 'ogg', output],
            { timeout: 30000, maxBuffer: 16 * 1024 * 1024 },
            (error, _stdout, stderr) => {
                try {
                    if (error) {
                        reject(new Error(String(stderr || error.message || 'ffmpeg gagal').split('\n')[0]));
                        return;
                    }
                    resolve(fs.readFileSync(output));
                } catch (readError) {
                    reject(readError);
                } finally {
                    try { fs.unlinkSync(input); } catch {}
                    try { fs.unlinkSync(output); } catch {}
                }
            }
        );
    });
}

function decodeVoiceNote(buffer) {
    return new Promise((resolve, reject) => {
        const dir = path.join(os.tmpdir(), 'bot-callai');
        fs.mkdirSync(dir, { recursive: true });
        audioCounter += 1;
        const base = `in-${Date.now()}-${audioCounter}`;
        const input = path.join(dir, `${base}.bin`);
        const output = path.join(dir, `${base}.raw`);
        fs.writeFileSync(input, buffer);
        let ffmpegBin;
        try {
            ffmpegBin = requireFfmpeg();
        } catch (error) {
            try { fs.unlinkSync(input); } catch {}
            reject(error);
            return;
        }
        execFile(
            ffmpegBin,
            ['-y', '-loglevel', 'error', '-i', input, '-vn', '-ac', '1', '-ar', '16000', '-f', 'f32le', '-acodec', 'pcm_f32le', output],
            { timeout: 30000, maxBuffer: 16 * 1024 * 1024 },
            (error, _stdout, stderr) => {
                try {
                    if (error) {
                        reject(new Error(String(stderr || error.message || 'ffmpeg gagal').split('\n')[0]));
                        return;
                    }
                    const raw = fs.readFileSync(output);
                    const samples = new Float32Array(Math.floor(raw.length / 4));
                    for (let i = 0; i < samples.length; i += 1) {
                        samples[i] = raw.readFloatLE(i * 4);
                    }
                    resolve(samples);
                } catch (readError) {
                    reject(readError);
                } finally {
                    try { fs.unlinkSync(input); } catch {}
                    try { fs.unlinkSync(output); } catch {}
                }
            }
        );
    });
}

async function sendVoiceNote(ctx, to, text, settings, quoted = null) {
    if (!to || !text) return;
    if (!hasAi(settings)) {
        await sendText(ctx, to, text);
        return;
    }
    try {
        const result = await synthesize(text, settings);
        if (!result?.buffer) throw new Error('Audio TTS kosong');
        const audio = await toVoiceNote(result.buffer);
        await ctx.sock.sendMessage(to, {
            audio,
            mimetype: 'audio/ogg; codecs=opus',
            ptt: true
        }, quoted ? { quoted } : undefined);
    } catch (error) {
        log(ctx, 'warn', `Gagal mengirim Voice Note: ${error.message}`);
        await sendText(ctx, to, text);
    }
}

function modelFor(settings, kind) {
    if (settings.model) return settings.model;
    if (kind === 'gemini') return 'gemini-flash-lite-latest';
    if (kind === 'openai') return 'gpt-4o-mini';
    return '';
}

async function askAi(settings, userText) {
    if (!hasAi(settings)) return '';

    if (settings.provider === 'gemini') {
        const model = modelFor(settings, 'gemini');
        const response = await axios.post(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
            {
                systemInstruction: { parts: [{ text: settings.prompt }] },
                contents: [{ role: 'user', parts: [{ text: userText }] }],
                generationConfig: { temperature: 0.8, maxOutputTokens: 200 }
            },
            {
                headers: { 'x-goog-api-key': settings.apiKey },
                timeout: 20000
            }
        );
        const parts = response.data?.candidates?.[0]?.content?.parts || [];
        return parts.map((part) => part?.text || '').join('').trim();
    }

    const response = await axios.post(
        'https://api.openai.com/v1/chat/completions',
        {
            model: modelFor(settings, 'openai'),
            messages: [
                { role: 'system', content: settings.prompt },
                { role: 'user', content: userText }
            ],
            max_tokens: 200,
            temperature: 0.8
        },
        {
            headers: { Authorization: `Bearer ${settings.apiKey}` },
            timeout: 20000
        }
    );
    return String(response.data?.choices?.[0]?.message?.content || '').trim();
}

function pcmToWav(samples, sampleRate) {
    const dataBytes = samples.length * 2;
    const buffer = Buffer.alloc(44 + dataBytes);
    buffer.write('RIFF', 0);
    buffer.writeUInt32LE(36 + dataBytes, 4);
    buffer.write('WAVE', 8);
    buffer.write('fmt ', 12);
    buffer.writeUInt32LE(16, 16);
    buffer.writeUInt16LE(1, 20);
    buffer.writeUInt16LE(1, 22);
    buffer.writeUInt32LE(sampleRate, 24);
    buffer.writeUInt32LE(sampleRate * 2, 28);
    buffer.writeUInt16LE(2, 32);
    buffer.writeUInt16LE(16, 34);
    buffer.write('data', 36);
    buffer.writeUInt32LE(dataBytes, 40);
    for (let i = 0; i < samples.length; i += 1) {
        const sample = Math.max(-1, Math.min(1, samples[i] || 0));
        buffer.writeInt16LE(Math.round(sample < 0 ? sample * 0x8000 : sample * 0x7fff), 44 + i * 2);
    }
    return buffer;
}

function providerModel(settings, kind) {
    const key = kind === 'stt' ? 'sttModel' : kind === 'tts' ? 'ttsModel' : 'model';
    const value = String(settings[key] || '').trim();
    const defaults = PROVIDER_DEFAULTS[settings.provider];
    if (!value) return defaults[kind];
    if (settings.provider === 'gemini' && /^(gpt-|whisper)/i.test(value)) return defaults[kind];
    if (settings.provider === 'openai' && /^gemini-/i.test(value)) return defaults[kind];
    return value;
}

async function transcribe(samples, sampleRate, settings) {
    if (!hasAi(settings) || !samples.length) return '';
    const wav = pcmToWav(samples, sampleRate);

    if (settings.provider === 'gemini') {
        const response = await axios.post(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(providerModel(settings, 'stt'))}:generateContent`,
            {
                contents: [{
                    role: 'user',
                    parts: [
                        { inlineData: { mimeType: 'audio/wav', data: wav.toString('base64') } },
                        { text: 'Transkripkan audio panggilan ini ke teks Bahasa Indonesia. Kembalikan hanya ucapan pemanggil, tanpa penjelasan.' }
                    ]
                }]
            },
            {
                headers: { 'x-goog-api-key': settings.apiKey },
                timeout: 25000
            }
        );
        const parts = response.data?.candidates?.[0]?.content?.parts || [];
        return parts.map((part) => part?.text || '').join('').trim();
    }

    const form = new FormData();
    form.append('file', new Blob([wav], { type: 'audio/wav' }), 'speech.wav');
    form.append('model', providerModel(settings, 'stt'));
    const response = await axios.post('https://api.openai.com/v1/audio/transcriptions', form, {
        headers: { Authorization: `Bearer ${settings.apiKey}` },
        timeout: 25000
    });
    return String(response.data?.text || '').trim();
}

async function synthesize(text, settings) {
    if (!hasAi(settings)) return null;

    if (settings.provider === 'gemini') {
        const response = await axios.post(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(providerModel(settings, 'tts'))}:generateContent`,
            {
                contents: [{
                    role: 'user',
                    parts: [{ text: String(text).slice(0, 600) }]
                }],
                generationConfig: {
                    responseModalities: ['AUDIO'],
                    speechConfig: {
                        voiceConfig: { voice: settings.voice || PROVIDER_DEFAULTS.gemini.voice }
                    }
                }
            },
            {
                headers: { 'x-goog-api-key': settings.apiKey },
                timeout: 25000
            }
        );
        const parts = response.data?.candidates?.[0]?.content?.parts || [];
        const inline = parts.find((part) => part?.inlineData?.data);
        if (!inline) throw new Error('Gemini TTS tidak mengembalikan audio');
        return { buffer: Buffer.from(inline.inlineData.data, 'base64'), ext: 'wav' };
    }

    const response = await axios.post(
        'https://api.openai.com/v1/audio/speech',
        {
            model: providerModel(settings, 'tts'),
            voice: settings.voice,
            input: String(text).slice(0, 600),
            response_format: 'mp3'
        },
        {
            headers: { Authorization: `Bearer ${settings.apiKey}` },
            responseType: 'arraybuffer',
            timeout: 25000
        }
    );
    return { buffer: Buffer.from(response.data), ext: 'mp3' };
}

function audioFile(buffer, callId, ext = 'mp3') {
    const dir = path.join(os.tmpdir(), 'bot-callai');
    fs.mkdirSync(dir, { recursive: true });
    const safeId = String(callId || 'call').replace(/[^\w-]/g, '').slice(0, 40);
    const safeExt = String(ext).replace(/[^a-z0-9]/gi, '').toLowerCase() || 'mp3';
    audioCounter += 1;
    const file = path.join(dir, `${safeId}-${Date.now()}-${audioCounter}.${safeExt}`);
    fs.writeFileSync(file, buffer);
    return file;
}

async function speak(session, text, settings, ctx, call) {
    if (!text) return;
    try {
        const result = await synthesize(text, settings);
        if (result?.buffer) {
            const file = audioFile(result.buffer, call.id, result.ext);
            session.files.push(file);
            session.active.enqueue(file);
            return;
        }
    } catch (error) {
        log(ctx, 'warn', `Gagal TTS: ${error.message}`);
    }
    await sendText(ctx, call.replyJid || call.from, text);
}

async function ensureVoip(ctx) {
    if (voipClient) return voipClient;
    if (!voipPromise) {
        log(ctx, 'debug', `Memuat VoIP, RSS=${memoryMb()}MB`);
        voipPromise = makeVoipClient(ctx.sock, {
            logger: (...args) => log(ctx, 'debug', args.map((item) => String(item)).join(' ')),
            debug: false,
            ffmpegPath: getFfmpegPath() || process.env.FFMPEG_PATH || 'ffmpeg'
        }).then((client) => {
            log(ctx, 'debug', `VoIP siap, RSS=${memoryMb()}MB`);
            voipClient = client;
            return client;
        }).catch((error) => {
            voipPromise = null;
            throw error;
        });
    }
    return voipPromise;
}

function attachAudio(session, settings, ctx, call) {
    const sampleRate = session.sampleRate;
    let chunks = [];
    let busy = false;

    const scheduleFlush = (delay = 850) => {
        clearTimeout(session.audioTimer);
        session.audioTimer = setTimeout(() => void flush(), delay);
    };

    const flush = async () => {
        clearTimeout(session.audioTimer);
        session.audioTimer = null;
        if (busy) {
            scheduleFlush(300);
            return;
        }
        if (!chunks.length) return;
        busy = true;
        const samplesList = chunks;
        chunks = [];
        const total = samplesList.reduce((sum, item) => sum + item.length, 0);
        const merged = new Float32Array(total);
        let offset = 0;
        for (const item of samplesList) {
            merged.set(item, offset);
            offset += item.length;
        }
        try {
            const speech = await transcribe(merged, sampleRate, settings);
            if (speech) {
                const answer = await askAi(settings, `Pemanggil berkata: ${speech}\nBalas singkat dan natural.`);
                await speak(session, answer || 'Baik, saya mengerti.', settings, ctx, call);
            }
        } catch (error) {
            log(ctx, 'warn', `Gagal memproses audio: ${error.message}`);
        } finally {
            busy = false;
        }
    };

    session.active.on('audio', (pcm) => {
        if (!pcm || !pcm.length) return;
        let sum = 0;
        for (let i = 0; i < pcm.length; i += 1) sum += (pcm[i] || 0) * (pcm[i] || 0);
        const rms = Math.sqrt(sum / pcm.length);
        if (rms <= 0.012) return;
        const copy = new Float32Array(pcm.length);
        copy.set(pcm);
        chunks.push(copy);
        scheduleFlush(chunks.length > 240 ? 0 : 850);
    });
}

async function handleVoice(call, ctx, settings) {
    log(ctx, 'debug', `Memori sebelum VoIP: RSS=${memoryMb()}MB`);
    const client = await ensureVoip(ctx);
    log(ctx, 'debug', `Memori setelah VoIP: RSS=${memoryMb()}MB`);
    if (!client._engine) throw new Error('Mesin VoIP belum siap');

    const active = new ActiveCall(call.id, client._engine, settings.durationMs);
    active._audioSource = 'silence';
    active._endWhenQueueEmpty = false;
    active._audioStartDelayMs = 300;
    client._activeCall = active;

    const sampleRate = Number(client._captureSampleRate) || settings.sampleRate;
    const session = { active, files: [], sampleRate, audioTimer: null };
    let acceptTimer = null;
    let acceptAttempts = 0;
    sessions.set(call.id, session);

    active.once('ended', (reason) => {
        clearTimeout(session.audioTimer);
        clearInterval(acceptTimer);
        sessions.delete(call.id);
        if (client._activeCall === active) client._activeCall = null;
        for (const file of session.files) {
            try { fs.unlinkSync(file); } catch {}
        }
        log(ctx, 'debug', `Panggilan berakhir (${reason}), RSS=${memoryMb()}MB`);
    });

    attachAudio(session, settings, ctx, call);

    active.once('connected', () => {
        clearInterval(acceptTimer);
        void (async () => {
            log(ctx, 'debug', `Call connected, RSS=${memoryMb()}MB`);
            const greeting = await askAi(settings, 'Seseorang baru saja menelepon bot. Sapa dia dengan ramah dan singkat.');
            await speak(session, greeting || settings.greeting, settings, ctx, call);
        })();
    });

    const tryAccept = () => {
        if (active._ended || active.state >= CallState.Active) return;
        try {
            client.acceptCall(true);
            acceptAttempts += 1;
            log(ctx, 'debug', `Accept #${acceptAttempts}, state=${active.state}, RSS=${memoryMb()}MB`);
        } catch (error) {
            log(ctx, 'warn', `Gagal accept: ${error.message}`);
        }
    };

    log(ctx, 'debug', `Memori sebelum accept: RSS=${memoryMb()}MB`);
    tryAccept();
    acceptTimer = setInterval(() => {
        if (active._ended || active.state >= CallState.Active || acceptAttempts >= 3) {
            clearInterval(acceptTimer);
            return;
        }
        tryAccept();
    }, 700);
    return active;
}

async function handleText(call, ctx, settings) {
    await rejectCallOnly(call, ctx);
    let answer = '';
    if (hasAi(settings)) {
        try {
            answer = await askAi(settings, `Seseorang dengan nomor ${call.from} menelepon bot. Balas seperti asisten WhatsApp.`);
        } catch (error) {
            log(ctx, 'warn', `Gagal AI teks: ${error.message}`);
        }
    }
    await sendText(ctx, call.replyJid || call.from,answer || `${settings.message}\n\n${DEFAULT_FALLBACK_MESSAGE}`);
}

async function handleVoiceNote(call, ctx, settings) {
    await rejectCallOnly(call, ctx);
    await sendVoiceNote(ctx, call.replyJid || call.from, settings.vnMessage, settings);
    return null;
}

async function handleVoiceNoteMessage(m, ctx = {}) {
    if (!m || m.fromMe || m.isGroup) return false;
    if (!m.isAudio) return false;
    if (!(m.ptt || /ogg|opus|mpeg|mp4|webm|wav/i.test(String(m.mimetype || '')))) return false;

    const settings = getSettings(ctx.db, ctx.config);
    if (settings.mode !== 'voice' || !hasAi(settings)) return false;

    const key = String(m.id || `${m.sender}:${Date.now()}`);
    if (processedVoiceNotes.has(key)) return false;
    processedVoiceNotes.add(key);
    setTimeout(() => processedVoiceNotes.delete(key), 60000);

    let buffer;
    try {
        buffer = await m.download();
    } catch (error) {
        log(ctx, 'warn', `Gagal mengunduh voice note: ${error.message}`);
        return false;
    }
    if (!buffer?.length) return false;

    log(ctx, 'debug', `Voice note masuk dari ${m.sender}, RSS=${memoryMb()}MB`);
    const to = m.chat || m.sender;
    let speech = '';
    try {
        const samples = await decodeVoiceNote(buffer);
        speech = await transcribe(samples, 16000, settings);
    } catch (error) {
        log(ctx, 'warn', `Gagal transkrip voice note: ${error.message}`);
    }
    if (!speech) {
        await sendText(ctx, to, 'Maaf, voice note kamu belum bisa aku dengar. Coba kirim teks ya!');
        return true;
    }

    let answer = '';
    try {
        answer = await askAi(settings, `Pengguna mengirim voice note: "${speech}"\nBalas singkat, ramah, dan natural dalam Bahasa Indonesia.`);
    } catch (error) {
        log(ctx, 'warn', `Gagal AI voice note: ${error.message}`);
    }
    log(ctx, 'debug', `Voice note diproses: "${speech.slice(0, 80)}"`);
    await sendVoiceNote(ctx, to, answer || settings.greeting, settings, m.raw);
    return true;
}

async function handleIncomingCall(call, ctx = {}) {
    if (!call || call.status !== 'offer') return null;
    const db = ctx.db;
    const settings = getSettings(db, ctx.config);
    if (settings.mode === 'off') return null;

    const callKey = `${call.id || ''}:${call.from || ''}`;
    if (processedCalls.has(callKey)) return null;
    processedCalls.add(callKey);
    setTimeout(() => processedCalls.delete(callKey), 60000);

    log(ctx, 'debug', `Panggilan masuk dari ${call.from} (${settings.mode})`);

    if (call.isGroup) {
        await rejectCallOnly(call, ctx);
        await sendText(ctx, call.replyJid || call.from,settings.message);
        return null;
    }

    if (settings.mode === 'reject') {
        await rejectCallOnly(call, ctx);
        await sendText(ctx, call.replyJid || call.from,settings.message);
        return null;
    }

    if (settings.mode === 'text') {
        await handleText(call, ctx, settings);
        return null;
    }

    if (settings.mode === 'voice') {
        log(ctx, 'debug', 'Mode Voice Note: panggilan ditolak, lalu bot mengirim VN.');
        await handleVoiceNote(call, ctx, settings);
        return null;
    }

    await rejectCallOnly(call, ctx);
    await sendText(ctx, call.replyJid || call.from, settings.message);
    return null;
}

function statusText(settings, prefix = '.') {
    const provider = settings.provider.toUpperCase();
    const configured = settings.apiKey ? '✅ Ada' : '❌ Belum ada';
    const modeLabel = settings.mode === 'voice' ? 'voice (auto-reject + VN)' : settings.mode;
    return [
        '📞 *AI CALL SETTINGS*',
        '',
        '╭─「 ⚙️ *STATUS* 」',
        `│ Mode         : ${modeLabel}`,
        `│ Provider AI  : ${provider}`,
        `│ API Key      : ${configured}`,
        `│ Model        : ${settings.model || (settings.provider === 'gemini' ? modelFor(settings, 'gemini') : modelFor(settings, 'openai'))}`,
        `│ STT / TTS    : ${settings.sttModel} / ${settings.ttsModel}`,
        `│ Voice        : ${settings.voice}`,
        '╰────────────',
        '',
        '╭─「 📝 *PESAN DEFAULT* 」',
        settings.message.split('\n').map((line) => `│ ${line}`).join('\n'),
        '╰────────────',
        '',
        '╭─「 🎙️ *PESAN VN* 」',
        settings.vnMessage.split('\n').map((line) => `│ ${line}`).join('\n'),
        '╰────────────',
        '',
        '╭─「 🛠️ *PERINTAH* 」',
        `│ • ${prefix}callmode reject|text|voice|off`,
        `│ • ${prefix}callmode message <teks>`,
        `│ • ${prefix}callmode vnmessage <teks>`,
        `│ • ${prefix}callmode prompt <teks>`,
        `│ • ${prefix}callmode greeting <teks>`,
        `│ • ${prefix}callmode model <nama>`,
        `│ • ${prefix}callmode stt <nama>`,
        `│ • ${prefix}callmode tts <nama>`,
        `│ • ${prefix}callmode voice <nama>`,
        '╰────────────',
        '',
        '🔑 Key diisi lewat Railway Variables:',
        '`GEMINI_API_KEY` (Gemini) atau `OPENAI_API_KEY` (OpenAI)'
    ].join('\n');
}

module.exports = {
    MODES,
    DEFAULT_REJECT_MESSAGE,
    DEFAULT_VOICE_NOTE_MESSAGE,
    DEFAULT_FALLBACK_MESSAGE,
    DEFAULT_PROMPT,
    DEFAULT_GREETING,
    getSettings,
    handleIncomingCall,
    handleVoiceNoteMessage,
    normalizeMode,
    statusText
};
