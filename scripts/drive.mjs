// Drives the separate Obsidian (or the one on a phone, forwarded by adb) over its debugging
// port:  import { open } from "./drive.mjs"
export async function open(
  port = 9337,
  match = "app://obsidian.md/index.html",
  touch = false,
) {
  const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = pages.find((p) => p.type === "page" && p.url.startsWith(match));
  if (page === undefined) throw new Error("Obsidian's window is not there");
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((done, fail) => {
    ws.onopen = done;
    ws.onerror = fail;
  });
  let n = 0;
  const waiting = new Map();
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    waiting.get(m.id)?.(m);
    waiting.delete(m.id);
  };
  const send = (method, params = {}) =>
    new Promise((done) => {
      waiting.set(++n, done);
      ws.send(JSON.stringify({ id: n, method, params }));
    });
  const run = async (js) => {
    const { result } = await send("Runtime.evaluate", {
      expression: `(async () => { ${js} })()`,
      awaitPromise: true,
      returnByValue: true,
    });
    if (result.exceptionDetails)
      throw new Error(
        result.exceptionDetails.exception?.description ?? "failed",
      );
    return result.result.value;
  };
  // Only ever the demo vault.
  const vault = await run("return app.vault.getName()");
  if (!vault.endsWith("demo-vault"))
    throw new Error(`Not the demo vault: ${vault}`);
  // A real press, which counts as the user's own.
  const press = async (js) => {
    const at = await run(
      `const e = ${js}; e.scrollIntoView({ block: "center" }); await new Promise((d) => setTimeout(d, 200)); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2];`,
    );
    if (touch) {
      await send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x: at[0], y: at[1] }],
      });
      await send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
      return;
    }
    for (const type of ["mousePressed", "mouseReleased"])
      await send("Input.dispatchMouseEvent", {
        type,
        x: at[0],
        y: at[1],
        button: "left",
        clickCount: 1,
      });
  };
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const shot = async (file) => {
    const { result } = await send("Page.captureScreenshot");
    (await import("node:fs")).writeFileSync(
      file,
      Buffer.from(result.data, "base64"),
    );
  };
  return { run, press, wait, shot, send, close: () => ws.close() };
}
