const { executeCommands } = require('../../src/lib/mcBridge');

const pluginConfig = {
    name: 'sendwarn',
    alias: ['mcwarn', 'warning'],
    category: 'owner',
    description: 'Kirim peringatan title ke semua player Minecraft lewat plugin bridge',
    usage: '.sendwarn <pesan>',
    example: '.sendwarn Server akan restart',
    isOwner: false,
    isPremium: true,
    isGroup: true,
    isPrivate: false,
    cooldown: 3,
    limit: 0,
    isEnabled: true
};

function clean(value, max = 180) {
    return String(value || '').replace(/[\r\n\t\u0000]+/g, ' ').trim().slice(0, max);
}

async function handler(m) {
    const text = clean(m.args.join(' '));
    if (!text) {
        await m.reply(`❌ Tulis pesan peringatan.\n\nContoh: ${m.prefix || '.'}sendwarn Server restart 5 menit lagi`);
        return;
    }
    const title = { text: '⚠ PERINGATAN', color: 'red', bold: true };
    const subtitle = { text, color: 'yellow' };
    try {
        const result = await executeCommands([
            'title @a times 10 100 20',
            `title @a title ${JSON.stringify(title)}`,
            `title @a subtitle ${JSON.stringify(subtitle)}`
        ]);
        if (!result.success) throw new Error(result.output || 'Plugin menolak command');
        await m.reply(`✅ Peringatan dikirim ke server:\n\n${text}`);
    } catch (error) {
        await m.reply(`❌ Gagal mengirim peringatan.\n\n${error.message}`);
    }
}

module.exports = {
    config: pluginConfig,
    handler
};
