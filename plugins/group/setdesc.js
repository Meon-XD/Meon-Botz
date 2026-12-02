const { guardGroupManager, argumentText } = require('./_groupSettings');

const pluginConfig = {
    name: 'setdesc',
    alias: ['setgdesc', 'gantideskripsi'],
    category: 'group',
    description: 'Ubah deskripsi grup',
    usage: '!setdesc <deskripsi baru>',
    example: '!setdesc Grup ini untuk komunitas',
    cooldown: 5,
    limit: 0,
    isGroup: true,
    isEnabled: true
};

async function handler(m, { sock }) {
    if (!(await guardGroupManager(m))) return;
    const desc = argumentText(m);
    if (!desc) {
        await m.reply('❌ Gunakan: *.setdesc <deskripsi baru>*');
        return;
    }
    try {
        await sock.groupUpdateDescription(m.chat, desc);
        await m.reply('✅ Deskripsi grup berhasil diubah.');
    } catch (error) {
        console.error('[setdesc]', error.message);
        await m.reply('❌ Gagal mengubah deskripsi grup.');
    }
}

module.exports = { config: pluginConfig, handler };
