# 🎉 Ourin-AI v1.0.0 - Initial Release

<div align="center">

![Ourin-AI Banner](https://img.shields.io/badge/Ourin--AI-v1.0.0-00FF00?style=for-the-badge&logo=whatsapp&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-18+-339933?style=for-the-badge&logo=node.js&logoColor=white)
![License](https://img.shields.io/badge/License-ISC-blue?style=for-the-badge)

**🤖 A powerful, beautiful, and customizable multi-device WhatsApp bot!**

[📖 Documentation](#-quick-start) • [🐛 Report Bug](https://github.com/Meon-XD/Meon-Botz/issues) • [💡 Request Feature](https://github.com/Meon-XD/Meon-Botz/issues)

</div>

---

## 🌟 Highlights

<table>
<tr>
<td width="50%">

### 🔌 Modular Plugin System
Every feature is a separate plugin. Add, remove, or modify features easily without touching the core code.

</td>
<td width="50%">

### 📱 Pairing Code Support
Log in without scanning a QR code. Just enter your WhatsApp number and the pairing code.

</td>
</tr>
<tr>
<td width="50%">

### 🎨 Premium UI Design
Menus with Unicode box drawing, verified badges, and a professional look.

</td>
<td width="50%">

### 🛡️ Anti-Crash System
Errors do not stop the bot. It keeps running and errors are logged for review.

</td>
</tr>
</table>

---

## ✨ What's New in v1.0.0

### 🚀 Core Features

| Feature | Description |
|---------|-------------|
| **WhatsApp Multi-Device** | Stable connection using the Baileys library |
| **Pairing Code** | Log in without a QR code; just enter the code |
| **Auto Reconnect** | Reconnects automatically when the connection drops |
| **Graceful Shutdown** | Data is saved safely when the bot stops |
| **Dev Mode** | Hot reload plugins without restarting the bot |

### 🎨 UI/UX Enhancements

| Feature | Description |
|---------|-------------|
| **Futuristic Console** | Logger with ASCII art and stylish colors |
| **Box-Style Logs** | Structured logs with Unicode box drawing |
| **Premium Menu** | Menu with verified badges and broadcast status |
| **Detailed Ping** | Full CPU, memory, and system information |
| **Rich Runtime** | Statistics and performance metrics |

### 🔌 Plugins Included

<details>
<summary><b>📂 Main Category (5 plugins)</b></summary>

| Plugin | Alias | Description |
|--------|-------|-------------|
| `menu` | - | Main menu with premium UI |
| `infobot` | `info` | Full bot information |
| `ping` | `p`, `speed` | Response time + system info |
| `runtime` | `uptime`, `rt` | Uptime with metrics |
| `owner` | `creator` | Owner contact |

</details>

<details>
<summary><b>👑 Owner Category (4 plugins)</b></summary>

| Plugin | Description |
|--------|-------------|
| `broadcast` | Send a message to all users |
| `listowner` | List owners |
| `listprem` | List premium users |
| `setmode` | Change the bot mode |

</details>

<details>
<summary><b>🛠️ Utility Category (2 plugins)</b></summary>

| Plugin | Alias | Description |
|--------|-------|-------------|
| `sticker` | `s`, `stiker` | Create stickers from images/videos |
| `profile` | `me` | View a user profile |

</details>

<details>
<summary><b>🎮 Fun Category (2 plugins)</b></summary>

| Plugin | Description |
|--------|-------------|
| `dice` | Roll dice |
| `flip` | Flip a coin |

</details>

### 📚 Libraries & Utilities

| Library | Description |
|---------|-------------|
| `serialize.js` | 50+ message properties for message handling |
| `sockHelper.js` | Helpers to send stickers, files, and contacts |
| `exif.js` | Sticker metadata handling (packname, author) |
| `colors.js` | Custom futuristic console logger |
| `database.js` | JSON database for users, groups, and stats |

---

## 📦 Installation

```bash
git clone https://github.com/username/ourin-ai.git
cd ourin-ai
npm install
npm start
```

Before starting, edit `config.js` and replace the owner number.

---

## 🔧 Requirements

| Requirement | Version |
|-------------|---------|
| Node.js | 18.0.0+ |
| NPM | 8.0.0+ |
| RAM | 512MB+ |

---

## 📸 Screenshots

<details>
<summary><b>🖥️ Console Output</b></summary>

```
╔══════════════════════════════════════════════════════════════╗
║    ██████╗ ██╗   ██╗██████╗ ██╗███╗   ██╗     █████╗ ██╗   ║
║   ██╔═══██╗██║   ██║██╔══██╗██║████╗  ██║    ██╔══██╗██║   ║
║   ██║   ██║██║   ██║██████╔╝██║██╔██╗ ██║    ███████║██║   ║
║   ╚██████╔╝╚██████╔╝██║  ██║██║██║ ╚████║    ██║  ██║██║   ║
╚══════════════════════════════════════════════════════════════╝

╭─────────────────────────────────────────────╮
│ ⚡ COMMAND EXECUTED
│ ├─ Cmd: .menu
│ ├─ User: John
│ ├─ Type: GRP
│ └─ Time: 14:30:30
╰─────────────────────────────────────────────╯
```

</details>

---

## 📋 Full Changelog

See [CHANGELOG.md](./CHANGELOG.md) for detailed changes.

---

## 🙏 Credits

- **[@rexxhayanasi/elaina-baileys](https://github.com/rexxhayanasi/elaina-baileys)** - WhatsApp Multi-Device Library
- **[Sharp](https://sharp.pixelplumbing.com/)** - Image Processing
- **[FFmpeg](https://ffmpeg.org/)** - Video Processing

---

## 📄 License

This project is licensed under the **ISC License** - see the `license` field in [package.json](./package.json) for details.

---

<div align="center">

**Made with ❤️ by the Ourin-AI Team**

⭐ Star this repo if you find it useful!

</div>
