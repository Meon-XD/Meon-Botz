const gameCatalog = {
    catur: {
        file: 'catur.html',
        title: '♟️ Chess',
        label: '♟️ Chess',
        description: 'Catur mini app HTML di WhatsApp',
        alias: [],
        height: 640
    },
    xozo: {
        file: 'tictactoe.html',
        title: 'XOZO — TIC TAC TOE',
        label: 'Fiora Sylvie',
        description: 'Tic Tac Toe melawan robot sebagai mini app HTML di WhatsApp',
        alias: ['tictactoe', 'ttt'],
        height: 640
    },
    dinorun: {
        file: 'dinorun.html',
        title: 'DINO RUN',
        label: 'VEMZO DINO RUN 🦖✨',
        description: 'Runner dino HTML interaktif di WhatsApp',
        alias: ['dino'],
        height: 640
    },
    flappy: {
        file: 'flappy.html',
        title: 'FLAPPY BIRD',
        label: 'Flappy Bird • Fitur By: Anita Putri Azzahra',
        description: 'Flappy Bird HTML interaktif di WhatsApp',
        alias: ['flappybird'],
        height: 480
    },
    pinzo: {
        file: 'pinzo.html',
        title: 'PINZO — PIANO 7 TUTS',
        label: 'Piano 7 Tuts',
        description: 'Piano 7 tuts HTML interaktif di WhatsApp',
        alias: [],
        height: 520
    },
    pixzo: {
        file: 'pixzo.html',
        title: 'PIXZO — PIXEL MAZE',
        label: 'PIXEL MAZE',
        description: 'Labirin piksel HTML interaktif di WhatsApp',
        alias: [],
        height: 640
    },
    kjzo: {
        file: 'kjzo.html',
        title: 'KJZO — VEMZO CHASE RUNNER',
        label: 'VEMZO CHASE RUNNER',
        description: 'Chase runner bertema VEMZO sebagai mini app HTML',
        alias: [],
        height: 640
    },
    zonic: {
        file: 'zonic.html',
        title: 'ZONIC — SPEED ADVENTURE',
        label: '🔵 ZONIC SPEED ADVENTURE',
        description: 'Petualangan kecepatan Zonic sebagai mini app HTML',
        alias: ['sonicvemzo'],
        height: 640
    },
    zonicv2: {
        file: 'zonicv2.html',
        title: 'ZONIC V2 — EMERALD COAST RUN',
        label: '🌀 ZONIC V2 — SPEED ADVENTURE',
        description: 'Zonic V2 dengan laser dan boss sebagai mini app HTML',
        alias: ['sonicv2', 'speedydashv2'],
        height: 640
    }
};

function getGame(name) {
    return gameCatalog[name] || null;
}

function buildHtmlDocument(html, title) {
    if (/<!doctype|<html[\s>]/i.test(html)) return html;

    return '<!DOCTYPE html><html lang="id"><head><meta charset="utf-8">'
        + '<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">'
        + `<title>${title}</title></head><body>${html}</body></html>`;
}

module.exports = { gameCatalog, getGame, buildHtmlDocument };
