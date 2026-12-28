<div align="center">

<img src="docs/icon.png" alt="App icon" width="128" height="128" />

<h1>Simple Voice Diary Integration</h1>

Your voice notes in your Obsidian notes, ready to play.<br/>
A plugin for [Obsidian](https://obsidian.md) and your own [Simple Voice Diary](https://github.com/MarecekW/simple-voice-diary) server.

<br/>

<a href="https://community.obsidian.md/plugins/simple-voice-diary-integration">
  <img alt="Add to Obsidian" src="https://img.shields.io/badge/Add_to_Obsidian-7c3aed?style=for-the-badge&logo=obsidian&logoColor=white" width="230" />
</a>

<br/>
<br/>

<img alt="Obsidian 1.16.2+" src="https://img.shields.io/badge/Obsidian-1.16.2%2B-6c4fc4?style=for-the-badge" />
&nbsp;
<img alt="Server 0.1.10+" src="https://img.shields.io/badge/Server-0.1.10%2B-1d63ed?style=for-the-badge" />
&nbsp;
<img alt="License MIT" src="https://img.shields.io/badge/License-MIT-3aa55d?style=for-the-badge" />

<br/>
<br/>

<img src="docs/screenshots/day.png" alt="A daily note with the day's voice notes in it, one of them playing, on a Mac and on an Android phone" width="640" />

</div>

<br/>

## ✨ Features

|     |                                                                                                                    |
| --- | ------------------------------------------------------------------------------------------------------------------ |
| 🗓️  | **The day in your daily note**: put one block into your template, and every daily note shows its day's voice notes |
| 📋  | **Lists for dashboards**: every voice note with a tag, from a month or with a word in it, always up to date        |
| 🔎  | **Any voice note, anywhere**: search by title, description, tag or date and insert it at the cursor                |
| ▶️  | **Plays in the note**, at 1× to 2×, and goes on when you open another note                                         |
| 📸  | **Snapshot of a day**: saves the titles, times and descriptions in your note as text                               |
| 💾  | **Copy into the vault** when you want the audio file too: it plays without the server and without the plugin       |
| 🎨  | **Looks like the app**: the same cards, colours and tags                                                           |
| 🔒  | **Read-only**: the plugin can never change or delete anything in your diary                                        |

<br/>

## 📦 Installing

You need **your own Simple Voice Diary server**, version 0.1.10 or newer, and an account on it. You record with the diary's [own apps](https://github.com/MarecekW/simple-voice-diary#-installing-the-apps), and the plugin shows and plays what is there.

1. Open [**Simple Voice Diary Integration**](https://community.obsidian.md/plugins/simple-voice-diary-integration) and press **Add to Obsidian**, or search for "Simple Voice Diary" in Obsidian's settings, under Community plugins.
2. Install it and switch it on.
3. [Sign in](#-signing-in) in the plugin's settings.

Obsidian offers new versions there too. To install by hand instead, put `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/MarecekW/simple-voice-diary-obsidian/releases/latest) into `.obsidian/plugins/simple-voice-diary-integration/` in your vault.

It needs Obsidian 1.16.2 or newer. It is tested on macOS and Android. Windows, Linux, iPhone and iPad should work but are not tested.

<br/>

## 🔑 Signing in

In the plugin's settings, enter your server's address and the username and password of the app. Do it once on each device: only the address and the preferences travel with your vault.

- The password is used once and never saved. The device gets a sign-in of its own, kept in Obsidian's keychain. It can only read the diary and play it, never change or delete anything.
- You see it in the app under Devices, and can sign it out there. Changing your password in the app signs it out too.
- On an iPhone or iPad the server's address must begin with `https`.

<br/>

## 📖 How to use it

The commands below are in Obsidian's command palette: `Cmd+P` on a Mac, `Ctrl+P` elsewhere, or a swipe down on a phone.

- **The day's voice notes in a daily note.** Put this into your daily note template, and every daily note shows the voice notes of its day:

  ````text
  ```voice-daily
  ```
  ````

  The day comes from the note's name, read the way Obsidian's daily notes are named. Choose another way in the plugin's settings, such as `28.12.2026` or `12-28-2026`. In any other note, write the day into the block yourself, such as `date: 2026-12-28`. The command **Insert day's voice notes** puts the block into one note.

- **A snapshot of a day.** **Replace with snapshot**, behind the three dots above the day's voice notes, saves their titles, times and descriptions in your note. The recordings stay on your server.
  - Later voice notes are not added. To see the day as it is in your diary again, remove them and run **Insert day's voice notes**.
  - A card shows the title and description as they are in your diary now. **Save the latest text in this note**, in its menu, saves them in the note too.
- **A list, for a dashboard.** Put this into any note to see, for example, your music of the last 30 days:

  ````text
  ```voice-list
  tag: music
  last: 30 days
  ```
  ````

  Write one or more of these lines. A voice note must match all of them:

  | Line                                    | Shows                                                       |
  | --------------------------------------- | ----------------------------------------------------------- |
  | `tag: music`                            | Voice notes with this tag. Two `tag:` lines: with both tags |
  | `date: 2026-12`                         | A day (`2026-12-28`), a month or a year (`2026`)            |
  | `from: 2026-12-01`<br/>`to: 2026-12-31` | A range, either end included. One of them is enough         |
  | `last: 30 days`                         | Up to now. Also `hours`, `weeks`, `months` and `years`      |
  | `search: garden`                        | Words in the title or the description                       |

  The newest come first, 20 at a time. The command **Insert list of voice notes** puts in a block to start from.

  <img src="docs/screenshots/mac-dashboard.png" alt="A dashboard note: all voice notes tagged music, and those of the last 7 days" width="400" />

- **One voice note anywhere.** The command **Insert voice note** searches titles, descriptions, tags and dates. The title, time, tags and description (called Note in the app) are saved in your note as text, so you can read them without the plugin and without the server.

  <img src="docs/screenshots/mac-search.png" alt="Searching for a voice note to insert" width="400" />

- **Play from the server, or copy into the vault.** Choose in the plugin's settings what **Insert voice note** does.
  - A voice note played from the server goes on playing when you open another note. The command **Pause or continue** works from anywhere.
  - A copied recording is an ordinary attachment and plays with the plugin off. Ten minutes a day come to about 1.8 GB a year (Hi-Fi: about 5 GB), so by default nothing is copied.
  - Any voice note can be copied later from its menu.

New voice notes appear by themselves. The plugin looks for them when you open a note that shows voice notes, when you come back to Obsidian, and every minute while such a note is open. Choose how often in the plugin's settings.

The tags of your diary stay in your diary: the cards show them and **Insert voice note** finds by them, but they do not become Obsidian tags.

Your notes change only when you press something.

<br/>

## 🛡️ Privacy

The plugin talks to the server whose address you entered, and to nothing else. Before it sends its sign-in, it checks each time that your server is still the one that answers. No telemetry, no ads.

The titles, descriptions, tags and times of your voice notes are kept on the device, outside the vault, for searching and for reading without a connection. Signing out deletes them. A recording is fetched only when you play or copy it.

For a copy of the whole diary, use the export in the app's settings.

<br/>

## 👋 If you stop using it

Sign out in the plugin's settings first. In your notes, copied recordings go on playing, and a voice note stays as a block of text with its title, time and description. The blocks for a day and for a list show nothing without the plugin, so save a snapshot of the days you want to keep.

<br/>

## 🛠️ Developing

<details>
<summary><strong>Building and releasing (click to expand)</strong></summary>

<br/>

```sh
git clone https://github.com/MarecekW/simple-voice-diary-obsidian.git
cd simple-voice-diary-obsidian
npm ci
npm run check
```

The code it shares with the diary (the search, the dates, the colours, the types of the server's answers) comes from the diary's own release archive, which npm installs like a package and holds to its checksum. To move to a newer one: `npm install -D https://github.com/MarecekW/simple-voice-diary/archive/refs/tags/v<version>.tar.gz`.

`demo-vault/` is a small vault of invented notes: `npm run build -- demo-vault/.obsidian/plugins/simple-voice-diary-integration` puts the plugin into it. `node scripts/demo-server.mjs` runs a server with the entries they show. It needs ffmpeg, and the diary's repository beside this one with its server built (`npm run build -w server` there). Never try a build in a vault you care about.

`npm run version:bump -- patch` (or `minor`, `major`) writes the version everywhere it stands. A release is a tag equal to that version, on the commit that carries it.

</details>

<br/>

## 📜 License

Released under the [MIT](LICENSE) license. Obsidian is a trademark of its owner. This plugin is not made by them.
