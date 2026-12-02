const { getDatabase } = require('../../src/lib/database');
const { MODES, getSettings, normalizeMode, statusText } = require('../../src/lib/callai');

const pluginConfig = {
    name: 'callmode',
    alias: ['aicall', 'callai', 'setcall'],
    category: 'owner',
    description: 'Atur mode panggilan: reject, AI teks, auto-reject + balas VN',
    usage: '.callmode <mode|message|vnmessage|prompt|greeting|model|stt|tts|voice|status>',
    example: '.callmode voice',
    isOwner: true,
    isPremium: false,
    isGroup: false,
    isPrivate: false,
    cooldown: 3,
    limit: 0,
    isEnabled: true
};

const SETTING_BY_SUB = {
    message: 'callMessage',
    vnmessage: 'callVnMessage',
    prompt: 'callPrompt',
    greeting: 'callGreeting',
    model: 'callAiModel',
    stt: 'callSttModel',
    tts: 'callTtsModel',
    voice: 'callVoice'
};

async function handler(m, { config: botConfig, logger }) {
    const db = getDatabase();
    const sub = String(m.args?.[0] || 'status').toLowerCase();
    const settings = getSettings(db, botConfig);
    const prefix = m.prefix || '.';

    if (!sub || sub === 'status' || sub === 'help') {
        await m.reply(statusText(settings, prefix));
        return;
    }

    if (MODES.includes(sub) || ['ai', 'gpt', 'jawab', 'tolak', 'mati', 'suara', 'vn', 'voicenote', 'realtime'].includes(sub)) {
        const mode = normalizeMode(sub);
        db.setting('callMode', mode);
        await m.reply(`✅ Mode panggilan diubah ke *${mode}*.\n\nKetik ${prefix}callmode untuk melihat status.`);
        return;
    }

    const settingKey = SETTING_BY_SUB[sub];
    if (settingKey) {
        const value = m.args.slice(1).join(' ').trim();
        if (!value) {
            await m.reply(`❌ Nilai kosong.\n\nContoh: ${prefix}callmode ${sub} <nilai>`);
            return;
        }
        db.setting(settingKey, value);
        await m.reply(`✅ ${sub} berhasil disimpan.`);
        return;
    }

    await m.reply(`❌ Perintah tidak dikenal: *${sub}*\n\n${statusText(settings, prefix)}`);
}

module.exports = {
    config: pluginConfig,
    handler
};
