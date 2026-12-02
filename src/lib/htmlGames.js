const fs = require('fs');
const path = require('path');
const { getGame, buildHtmlDocument } = require('./gameCatalog');

const GAMES_DIR = path.join(__dirname, '..', '..', 'assets', 'games');

function readGameHtml(name) {
    const game = getGame(name);

    if (!game) {
        throw new Error(`Game tidak dikenal: ${name}`);
    }

    const source = fs.readFileSync(path.join(GAMES_DIR, game.file), 'utf8');
    return {
        game,
        source,
        html: buildHtmlDocument(source, game.title)
    };
}

async function sendDocumentGame(m, sock, name) {
    const { game, html } = readGameHtml(name);

    await sock.sendMessage(m.chat, {
        document: Buffer.from(html, 'utf-8'),
        mimetype: 'text/html',
        fileName: `${name}.html`,
        caption: `🎮 *${game.title} (versi web)*\nBuka file HTML di atas untuk bermain.`
    }, { quoted: m.raw });
}

async function sendNativeGame(m, sock, name) {
    const { game, source } = readGameHtml(name);

    try {
        const { sendHtmlApp } = await import('@rexxhayanasi/elaina-baileys');

        await sendHtmlApp(sock, m.chat, source, {
            title: game.title,
            label: game.label || game.title,
            height: game.height || 640,
            bypassDownload: true,
            verification: 'auto',
            guard: 'warn',
            quoted: m.raw
        });
    } catch (error) {
        console.error('[HTML-GAME]', name, error?.message || error);
        await sendDocumentGame(m, sock, name);
    }
}

module.exports = { readGameHtml, sendDocumentGame, sendNativeGame };
