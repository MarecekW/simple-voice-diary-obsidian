// The plugin's code runs in a window; its timers are asked for by that name.
Object.assign(globalThis, { window: globalThis });
