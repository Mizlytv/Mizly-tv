// The whole app as a TV opens it, against a stand-in for Jellyfin. CHROME can point to an older browser, like the ones in TVs.
// HOSTED=1 opens it from a web address with a browser's usual rules, as on a Vizio.
import assert from "node:assert/strict"
import {createServer} from "node:http"
import {execFileSync} from "node:child_process"
import {existsSync, mkdirSync, readFileSync} from "node:fs"
import {extname, resolve} from "node:path"
import {chromium} from "playwright"
const film = {Id: "f1", Type: "Movie", Name: "Harbor Lights", ProductionYear: 2021, RunTimeTicks: 1e8, ImageTags: {Primary: "x"}, UserData: {}, MediaSources: [{Id: "f1", Container: "mp4", SupportsDirectPlay: true, MediaStreams: [{Type: "Video", Codec: "h264", Width: 640, Height: 360, Index: 0}]}]}
if (!existsSync("test/film.mp4")) execFileSync("ffmpeg", "-v error -f lavfi -i testsrc=s=640x360:r=24 -f lavfi -i sine=440 -t 10 -c:v libx264 -pix_fmt yuv420p -g 24 -c:a aac -movflags +faststart test/film.mp4".split(" "))
const asked = [], movie = readFileSync("test/film.mp4")
const jellyfin = createServer((q, r) => {
  const at = new URL(q.url, "http://x").pathname.toLowerCase(); asked.push(q.method + " " + at)
  r.setHeader("Access-Control-Allow-Origin", "*"); r.setHeader("Access-Control-Allow-Headers", "*"); if (q.method === "OPTIONS") return r.writeHead(204).end()
  const say = o => { r.setHeader("Content-Type", "application/json"); r.end(JSON.stringify(o)) }
  if (/\.(mp4|mkv)$|\/stream$|\/stream\./.test(at)) { const [, from] = q.headers.range?.match(/bytes=(\d+)-/) ?? [], n = Number(from ?? 0); r.writeHead(from ? 206 : 200, {"Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Content-Length": movie.length - n, ...(from && {"Content-Range": `bytes ${n}-${movie.length - 1}/${movie.length}`})}); return r.end(movie.subarray(n)) }
  if (at.endsWith("/logo")) return r.writeHead(404).end()
  if (at.includes("/images/")) { r.setHeader("Content-Type", "image/jpeg"); return r.end(Buffer.from("/9j/4AAQSkZJRgABAgAAAQABAAD//gAQTGF2YzYwLjMxLjEwMgD/2wBDAAgEBAQEBAUFBQUFBQYGBgYGBgYGBgYGBgYHBwcICAgHBwcGBgcHCAgICAkJCQgICAgJCQoKCgwMCwsODg4RERT/xABMAAEBAAAAAAAAAAAAAAAAAAAABQEBAQAAAAAAAAAAAAAAAAAAAAYQAQAAAAAAAAAAAAAAAAAAAAARAQAAAAAAAAAAAAAAAAAAAAD/wAARCAFUAlgDASIAAhEAAxEA/9oADAMBAAIRAxEAPwC4AmVuAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//2Q==", "base64")) }
  if (at === "/system/info/public") return say({ServerName: "Den", Version: "10.11", Id: "a".repeat(32)})
  if (at === "/users/authenticatebyname") return say({AccessToken: "secret-token", User: {Id: "u1", Name: "jake"}, ServerVersion: "10.11", Id: "a".repeat(32)})
  if (at.endsWith("/views") || at === "/userviews") return say({Items: [{Id: "l1", Name: "Movies", CollectionType: "movies"}]})
  if (at.endsWith("/playbackinfo")) return say({PlaySessionId: "p", MediaSources: film.MediaSources})
  if (/\/items\/f1$/.test(at)) return say(film)
  if (at.endsWith("/latest")) return say([film])
  if (/items/.test(at)) return say({Items: [film], TotalRecordCount: 1})
  say({Items: []})
}).listen(0, "127.0.0.1")
await new Promise(ok => jellyfin.once("listening", ok))
const step = async (what, run) => { const t = Date.now(); await run(); console.log("ok", what, Date.now() - t, "ms") }
mkdirSync("test/pictures", {recursive: true})
const site = createServer((q, r) => { try { const f = q.url === "/" ? "/index.html" : q.url; const data = readFileSync("dist" + f); r.setHeader("Content-Type", {".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm"}[extname(f)] ?? "application/octet-stream"); r.end(data) } catch { r.writeHead(404).end() } }).listen(0, "127.0.0.1")
await new Promise(ok => site.once("listening", ok))
const start = process.env.HOSTED ? `http://127.0.0.1:${site.address().port}/` : "file://" + resolve("dist/index.html")
const b = await chromium.launch({executablePath: process.env.CHROME, args: [...(process.env.HOSTED ? [] : ["--disable-web-security", "--allow-file-access-from-files"]), "--no-sandbox", "--autoplay-policy=no-user-gesture-required"]})
const page = await (await b.newContext({viewport: {width: 1920, height: 1080}, deviceScaleFactor: 1, serviceWorkers: "allow"})).newPage(); console.log("  ", (await page.evaluate(() => navigator.userAgent)).match(/Chrome\/\d+/)[0])
page.setDefaultTimeout(20000)
page.on("console", m => { if (!/ERR_|favicon/.test(m.text())) console.log("  ", m.type(), m.text().slice(0, 300)) }); page.on("pageerror", e => console.log("   PAGE ERROR", String(e.stack ?? e).slice(0, 400)))
const shot = name => page.screenshot({path: `test/pictures/${name}${process.env.CHROME ? "-old" : ""}.png`}).catch(() => {})
// Playwright's own ways to look and click need a newer browser. A TV only has the arrows and OK anyway.
const has = (what) => page.waitForFunction(w => [...document.querySelectorAll(w)].some(e => e.getClientRects().length), what)
const at = () => page.evaluate(() => { const e = document.activeElement; return e && e !== document.body ? (e.getAttribute("aria-label") || e.textContent || e.tagName).trim() : "" })
const key = async (k, wait = 120) => { await page.keyboard.press(k); await page.waitForTimeout(wait) }
/** Presses an arrow until something is chosen. */
const go = async (k, what, most = 14) => { for (let n = 0; n < most; n++) { if (await page.evaluate(w => document.activeElement?.matches(w), what)) return; await key(k) } throw Error(`${k} never got to ${what}, but to: ${await at()}`) }
try {
  await step("starts without any server", async () => { await page.goto(start); await has(".first"); await page.waitForTimeout(500); await shot("welcome") })
  await step("connects a media server", async () => {
    for (let n = 0; n < 6 && !/Jellyfin/.test(await at()); n++) await key("ArrowDown"); assert.match(await at(), /Jellyfin/)
    await key("Enter"); await has("main form input"); await go("ArrowDown", "main form input"); await shot("form")
    for (const [n, v] of [`127.0.0.1:${jellyfin.address().port}`, "jake", "pw"].entries()) { if (n) await key("ArrowDown"); await page.keyboard.type(v) }
    await go("ArrowDown", "main form button.main"); await key("Enter"); await has("section .row .card"); await page.waitForTimeout(800); await shot("home")
  })
  await step("remembers it the next time", async () => { await page.reload(); await has("section .row .card") })
  await step("the arrows reach the film, and it plays", async () => {
    await page.waitForTimeout(500); await go("ArrowDown", ".card"); await shot("focus")
    await key("Enter"); await has(".hero .main"); await has(".hero .scene"); await shot("title"); await key("Enter")
    await page.waitForFunction(() => document.querySelector("video").currentTime > .5); await shot("film")
  })
  await step("the remote's own keys pause, play and go back", async () => {
    const press = code => page.evaluate(c => { const e = new KeyboardEvent("keydown", {bubbles: true, cancelable: true}); Object.defineProperty(e, "keyCode", {value: c}); document.body.dispatchEvent(e) }, code)
    await press(19); assert.ok(await page.evaluate(() => document.querySelector("video").paused)); await press(415); await page.waitForFunction(() => !document.querySelector("video").paused)
    await press(461); await page.waitForFunction(() => document.getElementById("player").hidden); await press(10009); await page.waitForFunction(() => /^(#\/)?$/.test(location.hash))
  })
  await step("tells the server how far", async () => { for (let n = 0; n < 30 && !asked.some(a => a.includes("/sessions/playing/stopped")); n++) await page.waitForTimeout(100); assert.ok(asked.some(a => a.includes("/sessions/playing/stopped"))) })
  console.log("memory", Math.round(await page.evaluate(() => performance.memory.usedJSHeapSize / 1e6)), "MB in JS,", JSON.stringify(await page.evaluate(() => Object.keys(localStorage).map(k => [k, localStorage[k].length]))))
} catch (e) { console.log("FAILED", String(e.stack).slice(0, 600)); console.log(asked.slice(-25).join("\n")); await shot("problem"); process.exitCode = 1 }
await b.close(); jellyfin.close(); process.exit()
