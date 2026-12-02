const { guardGroupManager, argumentText } = require('./_groupSettings');

const pluginConfig = {
    name: 'setname',
    alias: ['setgname', 'gantiNamaGrup'.toLowerCase()],
    category: 'group',
    description: 'Ubah nama grup',
    usage: '!setname <nama baru>',
    example: '!setname Grup Baru',
    cooldown: 5,
    limit: 0,
    isGroup: true,
    isEnabled: true
};

async function handler(m, { sock }) {
    if (!(await guardGroupManager(m))) return;
    const name = argumentText(m);
    if (!name) {
        await m.reply('❌ Gunakan: *.setname <nama baru>*');
        return;
    }
    try {
        await sock.groupUpdateSubject(m.chat, name);
        await m.reply(`✅ Nama grup diubah menjadi *${name}*.`);
    } catch (error) {
        console.error('[setname]', error.message);
        await m.reply('❌ Gagal mengubah nama grup.');
    }
}

module.exports = { config: pluginConfig, handler };
