// Every sentence the plugin says, in one place.
const en = {
  "device.name": "Obsidian on {device}",

  "command.insert": "Insert voice note",
  "command.insertDay": "Insert day's voice notes",
  "command.insertList": "Insert list of voice notes",
  "command.snapshot": "Replace day with snapshot",
  "command.copy": "Copy recording into vault",
  "command.pause": "Pause or continue",
  "command.refresh": "Refresh",

  "card.group": "Voice note: {name}",
  "card.noTitle": "Untitled",
  "card.play": "Play",
  "card.pause": "Pause",
  "card.stop": "Stop loading",
  "card.again": "Try again",
  "card.more": "More for this voice note",
  "card.position": "Position in the recording",
  "card.positionValue": "{at} of {length}",
  "card.speed": "Speed: {speed}",
  "card.loading": "Loading…",
  "card.loadingPart": "Loading… {part}%",
  "card.offline": "Can't reach your server. Press to try again.",
  "card.failed": "Can't play this recording. Press to try again.",
  "card.notReady": "The recording is not ready yet. Press to try again.",
  "card.waiting":
    "Not uploaded yet. Open the app on the device that recorded it.",
  "card.processing": "The server is still preparing it",
  "card.broken": "The server could not read this recording",
  "card.trash":
    "Deleted. You can restore it in the app, under Recently deleted.",
  "card.gone": "This voice note is not in your diary",
  "card.signIn": "To play it, open the plugin's settings and sign in.",
  "card.outdated": "Update this plugin to play it.",
  "card.password":
    "Change your password in the app, then sign in again in the plugin's settings.",
  "card.noId":
    "Can't tell which voice note this is. Remove it and insert the voice note again.",
  "card.copied": "Copied. It is below these voice notes.",
  "card.updating": "Saving the latest text…",

  "menu.copy": "Copy recording into vault",
  "menu.refresh": "Save the latest text in this note",
  "menu.addNote": "Insert description below",
  "menu.snapshot": "Replace with snapshot",
  "menu.remove": "Remove from this note",

  "many.count.one": "1 voice note, {length}",
  "many.count.other": "{count} voice notes, {length}",
  "day.more": "More for this day",
  "day.none": "No voice notes this day",
  "day.saving": "Saving a snapshot…",
  "many.loading": "Getting your voice notes…",
  "many.offline": "Can't check for new voice notes. Some may be missing.",
  "many.noList": "Can't get your voice notes from your server",
  "many.noList.more": "Check your connection, then open this note again.",
  "many.signIn":
    "To see your voice notes, open the plugin's settings and sign in.",
  "many.signedOut": "Your sign-in has ended",
  "many.signedOut.more":
    "Sign in again in the plugin's settings to see new voice notes.",
  "many.outdated": "Update this plugin to see new voice notes.",
  "many.password": "Your password must be changed",
  "many.password.more":
    "Change it in the app, then sign in again in the plugin's settings.",
  "day.missing": "No date found in this note's name",
  "day.missing.more":
    "In a template, leave it like this. In a daily note, set the name format in the plugin's settings. In any other note, add this line to the block: date: {today}",
  "day.template":
    "Each daily note made from this template shows its own day here.",
  "day.unknown": "“{line}” is not understood",
  "day.unknown.more": "Write the day like this: date: {today}",

  "list.more": "Show more",
  "list.none": "No voice notes like this",
  "list.noTag": "No voice note has the tag “{tag}”",
  "list.noTag.more": "For two tags, write two lines that begin with tag:",
  "list.empty":
    "Which voice notes should this block show? Write one or more of these lines in it:",
  "list.unknown": "“{line}” is not understood. Use one or more of these lines:",
  "list.twice": "“{line}” can be there only once",
  "list.twice.more": "For a range, use from: and to:",
  "list.backwards": "Nothing can be shown: from: is later than to:",

  "picker.placeholder": "Search by title, description, tag or date…",
  "picker.none": "Nothing found.",
  "picker.none.old": "Nothing found. The newest voice notes may be missing.",
  "picker.insert": "to insert",
  "picker.close": "to close",
  "picker.today": "Today, {date}",

  "copy.title": "Copying recording into vault",
  "copy.cancel": "Cancel",

  refreshed: "Up to date",

  "failed.signIn": "Sign in to your server in the plugin's settings first.",
  "failed.snapshot": "No snapshot was saved: {reason}",
  "failed.emptyDay":
    "No snapshot was saved: there are no voice notes this day.",
  "failed.refresh": "Can't check for new voice notes: {reason}",
  "failed.refreshText": "The latest text was not saved: {reason}",
  "failed.gone":
    "Nothing was changed: this voice note is no longer in your diary.",
  "failed.copy": "The recording was not copied: {reason}",
  "failed.block":
    "Nothing was changed: the plugin could not find this block in the note. If it is in a quote or a list, move it out first. If it is shown inside another note, open its own note.",
  "failed.left":
    "The note was not changed, but the copied file is still in your vault. You can delete it: {path}",
  "failed.moved":
    "Nothing was inserted: the note was closed before the recording was copied.",
  "failed.copyBlock": "The block could not be copied.",
  "failed.signOut":
    "Signed out here, but your server does not know it yet. In the app, under Devices, also sign out “{name}”.",

  "reason.offline": "your server can't be reached. Check your connection.",
  "reason.signedOut":
    "your sign-in has ended. Sign in again in the plugin's settings.",
  "reason.outdated":
    "this plugin is too old for your server. Update the plugin.",
  "reason.password":
    "your password has to be changed in the app. Then sign in again in the plugin's settings.",
  "reason.server": "your server answered with an error. Try again later.",
  "reason.notReady": "the recording is not ready on the server yet.",
  "reason.processing": "the server is still preparing it.",
  "reason.broken": "the server could not read this recording.",
  "reason.gone": "this voice note is no longer in your diary.",
  "reason.vault":
    "the file could not be written into the vault. Check the folder in the plugin's settings.",

  "signIn.failed.address":
    "There is no Simple Voice Diary server at this address. Use the same address as in the app.",
  "signIn.failed.empty": "Enter your username and password.",
  "signIn.failed.credentials": "Wrong username or password.",
  "signIn.failed.tooOld":
    "This plugin needs server version 0.1.10 or newer. Update the server first.",
  "signIn.failed.tooMany": "Too many attempts. Wait a minute and try again.",
  "signIn.failed.offline":
    "Can't reach your server. Check the address and your network or VPN. If the server has no https, begin the address with http:// (this does not work on iPhone or iPad).",
  "signIn.failed.signedOut": "Wrong username or password.",
  "signIn.failed.outdated":
    "This plugin is too old for your server. Update the plugin.",
  "signIn.failed.password":
    "Your password is a temporary one. Change it in the app, then sign in here.",
  "signIn.failed.device": "This device could not keep the sign-in. Try again.",
  "signIn.failed.server":
    "Your server answered with an error. Try again later.",

  "line.tag": "with this tag",
  "line.date": "of this day, month or year",
  "line.from": "from this day on",
  "line.to": "up to this day",
  "line.last": "also hours, weeks, months or years",
  "line.search": "with these words in the title or description",

  help: "How to use it",
  "help.copyBlock": "Copy block",
  "help.copied": "Copied",
  "help.guide": "Full guide",
  "help.daily": "Every daily note",
  "help.daily.desc":
    "Paste this block into your daily note template. You choose the template in Obsidian's settings, under Daily notes.",
  "help.list": "A list or a dashboard",
  "help.list.desc":
    "Paste this block into any note and change its lines. A voice note must match all of them.",
  "help.one": "One voice note",
  "help.one.desc": "Run this command while editing a note:",
  "help.snapshot": "Keep a day as text",
  "help.snapshot.desc":
    "Choose this in the menu above a day's voice notes, behind the three dots:",
  "help.keys": "All commands",
  "help.keys.desc":
    "Type “voice diary” in the command palette. You can set shortcuts in Obsidian's settings, under Hotkeys.",

  "settings.server": "Server",
  "settings.address": "Server address",
  "settings.address.desc":
    "The address of your Simple Voice Diary server, the same as in the app. iPhone and iPad need https.",
  "settings.address.plain": "Not encrypted. Fine on your own network.",
  "settings.address.example": "https://diary.example.com",
  "settings.username": "Username",
  "settings.password": "Password",
  "settings.password.desc": "Used once to sign in, and not kept.",
  "settings.signIn": "Sign in",
  "settings.signingIn": "Signing in…",
  "settings.signOut": "Sign out",
  "settings.signedIn":
    "Signed in as {name}. This plugin can only read and play your diary, never change it.",
  "settings.ended":
    "Your sign-in has ended: this device was signed out in the app, or your password was changed. Sign in again.",
  "settings.deleteList": "Delete list of voice notes",
  "settings.upToDate": "Up to date",
  "settings.asking": "Checking…",
  "settings.notAsked": "Not checked yet",
  "settings.problem": "Not up to date",
  "settings.asked": "Last checked at {time}.",
  "settings.check": "Look for new voice notes",
  "settings.check.desc":
    "While a note that shows voice notes is open. It always looks when you open one or come back to Obsidian.",
  "settings.check.0": "Never",
  "settings.check.1": "Every minute",
  "settings.check.5": "Every 5 minutes",
  "settings.check.15": "Every 15 minutes",
  "settings.refresh": "Refresh",
  "settings.recordings": "Recordings",
  "settings.recordings.choice": "When you insert a voice note",
  "settings.play": "Play from the server",
  "settings.play.desc":
    "The vault stays small. Playing needs a connection to your server.",
  "settings.copy": "Copy recording into vault",
  "settings.copy.desc":
    "The recording is saved as an audio file in your vault. It plays offline and without this plugin, in Obsidian's own player instead of a card.",
  "settings.copy.size":
    "10 minutes a day: about 1.8 GB a year (Hi-Fi: about 5 GB)",
  "settings.recordings.note":
    "For the command “Insert voice note”. The voice notes of a day or a list always play from the server. To copy one later, use “Copy recording into vault” behind its three dots.",
  "settings.folder": "Folder for copied recordings",
  "settings.folder.placeholder": "Same as other attachments",
  "settings.speed": "Playback speed",
  "settings.speed.desc":
    "For all cards. The speed key on a card changes it only until Obsidian restarts.",
  "settings.daily": "Daily notes",
  "settings.daily.name": "How your daily notes are named",
  "settings.daily.today":
    "The plugin reads the day from the note's name. Today's note: {name}",
  "settings.daily.same": "As in Obsidian's daily notes",
  "settings.daily.YYYY-MM-DD": "2026-12-28",
  "settings.daily.DD.MM.YYYY": "28.12.2026",
  "settings.daily.MM-DD-YYYY": "12-28-2026",
  "settings.daily.own": "Custom format",
  "settings.daily.format": "Custom format",
  "settings.daily.format.desc":
    "YYYY is the year, MM the month and DD the day, as in Obsidian's daily notes. Today's note: {name}",
  "settings.daily.notWhole":
    "The format must contain the year, the month and the day. Use numbers: names of days and months do not work in every language.",
} as const;

export type TextKey = keyof typeof en;

export function t(
  key: TextKey,
  values: Record<string, string | number> = {},
): string {
  return en[key].replace(/\{(\w+)\}/g, (all, name: string) =>
    String(values[name] ?? all),
  );
}

/** `28 December`, or `Monday, 28 December`, with the year when it is another one. */
export function dayText(date: string, today: string, weekday = true): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
    ...(weekday ? { weekday: "long" } : {}),
    ...(date.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }),
  })
    .format(new Date(`${date}T00:00:00Z`))
    .replace(/^(\p{L}+) (?=\d)/u, "$1, ");
}
