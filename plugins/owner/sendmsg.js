const { executeCommands } = require('../../src/lib/mcBridge');

const pluginConfig = {
    name: 'sendmsg',
    alias: ['mcsay', 'mcmessage'],
    category: 'owner',
    description: 'Kirim pesan chat ke server Minecraft lewat plugin bridge',
    usage: '.sendmsg <pesan>',
    example: '.sendmsg Halo semua',
    isOwner: false,
    isPremium: true,
    isGroup: true,
    isPrivate: false,
    cooldown: 3,
    limit: 0,
    isEnabled: true
};

function clean(value, max = 220) {
    return String(value || '').replace(/[\r\n\t\u0000]+/g, ' ').trim().slice(0, max);
}

async function groupName(m, sock) {
    const cached = clean(m.groupMetadata?.subject || m.groupName, 40);
    if (cached) return cached;
    try {
        const meta = await sock.groupMetadata(m.chat);
        return clean(meta?.subject, 40) || 'Grup';
    } catch {
        return 'Grup';
    }
}

async function handler(m, { sock }) {
    const text = clean(m.args.join(' '));
    if (!text) {
        await m.reply(`❌ Tulis pesan yang ingin dikirim.\n\nContoh: ${m.prefix || '.'}sendmsg Halo semua`);
        return;
    }
    const label = await groupName(m, sock);
    const component = [
        { text: `[${label}] `, color: 'gray' },
        { text, color: 'white' }
    ];
    try {
        const result = await executeCommands([`tellraw @a ${JSON.stringify(component)}`]);
        if (!result.success) throw new Error(result.output || 'Plugin menolak command');
        await m.reply(`✅ Pesan terkirim ke server:\n\n[${label}] ${text}`);
    } catch (error) {
        await m.reply(`❌ Gagal mengirim pesan ke server.\n\n${error.message}`);
    }
}

module.exports = {
    config: pluginConfig,
    handler
};
