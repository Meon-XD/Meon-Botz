const { getGame } = require('./gameCatalog');
const { sendDocumentGame, sendNativeGame } = require('./htmlGames');

const webWords = ['web', 'file', 'html', 'browser', 'document', 'doc'];

function createWebGamePlugin(name) {
    const game = getGame(name);

    if (!game) {
        throw new Error(`Game tidak dikenal: ${name}`);
    }

    return {
        config: {
            name,
            alias: game.alias,
            category: 'game',
            description: game.description,
            usage: `.${name} [web]`,
            example: `.${name}`,
            isOwner: false,
            isPremium: false,
            isGroup: false,
            isPrivate: false,
            cooldown: 2,
            limit: 0,
            isEnabled: true
        },
        handler: async (m, { sock }) => {
            const first = String(m.args?.[0] || '').toLowerCase();

            if (webWords.includes(first)) {
                await sendDocumentGame(m, sock, name);
                return;
            }

            await sendNativeGame(m, sock, name);
        }
    };
}

module.exports = { createWebGamePlugin };
