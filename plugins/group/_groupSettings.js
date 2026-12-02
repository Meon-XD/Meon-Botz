/**
 * @file plugins/group/_groupSettings.js
 * @description Helper command pengaturan grup
 */

/**
 * Pastikan pengirim admin/owner dan bot admin
 * @param {Object} m - Serialized message
 * @returns {Promise<boolean>} True jika boleh lanjut
 */
async function guardGroupManager(m) {
    if (!m.isAdmin && !m.isOwner) {
        await m.reply('🛡️ Command ini khusus admin grup.');
        return false;
    }
    if (!m.isBotAdmin) {
        await m.reply('🤖 Jadikan bot admin grup terlebih dahulu.');
        return false;
    }
    return true;
}

/**
 * Ambil teks argumen setelah command
 * @param {Object} m - Serialized message
 * @returns {string} Teks argumen
 */
function argumentText(m) {
    return String(m.fullArgs || m.text || '').trim();
}

module.exports = {
    guardGroupManager,
    argumentText
};
