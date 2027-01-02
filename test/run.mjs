// The whole app as a TV opens it, against a stand-in for Jellyfin. CHROME can point to an older browser, like the ones in TVs.
// HOSTED=1 opens it from a web address with a browser's usual rules, as on a Vizio.
import assert from "node:assert/strict"
import {createServer} from "node:http"
import {mkdirSync, readFileSync, readdirSync} from "node:fs"
import {extname, join, relative, resolve} from "node:path"
import {chromium} from "playwright"
import {asked, jellyfin} from "./jellyfin.mjs"
const den = await jellyfin({looks: true})
const step = async (what, run) => { const t = Date.now(); await run(); console.log("ok", what, Date.now() - t, "ms") }
mkdirSync("test/pictures", {recursive: true})
const types = {".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm"}
const files = new Map(readdirSync("dist", {recursive: true, withFileTypes: true}).filter(f => f.isFile()).map(f => { const at = join(f.parentPath, f.name); return ["/" + relative("dist", at), readFileSync(at)] }))
const site = createServer((q, r) => { const f = q.url === "/" ? "/index.html" : q.url, data = files.get(f); if (!data) return r.writeHead(404).end(); r.setHeader("Content-Type", types[extname(f)] ?? "application/octet-stream"); r.end(data) }).listen(0, "127.0.0.1")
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
  await step("Plex: shows a code, and goes on once it's approved", async () => {
    let approved = false
    await page.route(/^https:\/\/(clients\.)?plex\.tv\//, r => {
      const u = r.request().url(), cors = {"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*"}
      if (r.request().method() === "OPTIONS") return r.fulfill({status: 204, headers: cors})
      return r.fulfill({headers: cors, json: /resources/.test(u) ? [{name: "Shed", clientIdentifier: "s1", provides: "server", owned: true, accessToken: "t", connections: []}] : {id: 7, code: "K7MQ", authToken: approved ? "yes" : null}})
    })
    for (let n = 0; n < 6 && !/Plex/.test(await at()); n++) await key("ArrowDown"); await key("Enter")
    await page.waitForFunction(() => document.querySelector(".code")?.textContent === "K7MQ"); await page.waitForTimeout(400); await shot("plex"); approved = true
    await page.waitForFunction(() => /Shed/.test(document.querySelector("main").innerText)); await shot("plex-servers")
    await page.unrouteAll({behavior: "ignoreErrors"}); await page.goto("about:blank"); await page.goto(start); await has(".first"); await page.waitForTimeout(500)
  })
  await step("connects a media server", async () => {
    for (let n = 0; n < 6 && !/Jellyfin/.test(await at()); n++) await key("ArrowDown"); assert.match(await at(), /Jellyfin/)
    await key("Enter"); await has("main form input"); await go("ArrowDown", "main form input"); await shot("form")
    for (const [n, v] of [den.address, "jake", "pw"].entries()) { if (n) await key("ArrowDown"); await page.keyboard.type(v) }
    await go("ArrowDown", "main form button.main"); await key("Enter"); await page.waitForFunction(() => /default settings/.test(document.activeElement?.textContent)); await shot("ready"); await key("Enter"); await has("section .row .card"); await page.waitForTimeout(800); await shot("home")
  })
  await step("remembers it the next time", async () => { await page.reload(); await has("section .row .card") })
  await step("the arrows reach the film, and it plays", async () => {
    await page.waitForTimeout(500); await go("ArrowDown", ".card"); await shot("focus")
    await key("Enter"); await has(".hero .main"); await has(".hero .scene"); await shot("title"); await key("Enter")
    await page.waitForFunction(() => document.querySelector("video").currentTime > .5); await shot("film")
  })
  await step("left and right show what's there first", async () => {
    await page.waitForFunction(() => !!strip); await key("ArrowRight", 0)
    await page.waitForFunction(() => { const i = document.querySelector("#peek i"), r = i.getBoundingClientRect(); return /blob:/.test(i.style.backgroundImage) && Math.abs(r.width / r.height - 16 / 9) < .05 }); await shot("skipping")
    await page.waitForFunction(() => document.getElementById("peek").hidden && document.querySelector("video").currentTime > 8)
    await page.evaluate(() => { document.querySelector("video").currentTime = 1 }); await page.waitForTimeout(500)
  })
  await step("the remote's own keys pause, play and go back", async () => {
    const press = code => page.evaluate(c => { const e = new KeyboardEvent("keydown", {bubbles: true, cancelable: true}); Object.defineProperty(e, "keyCode", {value: c}); document.body.dispatchEvent(e) }, code)
    await press(19); assert.ok(await page.evaluate(() => document.querySelector("video").paused)); await press(415); await page.waitForFunction(() => !document.querySelector("video").paused)
    await press(461); await page.waitForFunction(() => document.getElementById("player").hidden); await press(10009); await page.waitForFunction(() => /^(#\/)?$/.test(location.hash))
  })
  await step("wears a theme, and speaks another language", async () => {
    await page.evaluate(() => { setPref("theme", "ember"); setPref("lang", "de"); location.hash = "#/settings/appearance" }); await page.waitForTimeout(700); await page.reload()
    await page.waitForFunction(() => document.querySelector("#side a")?.textContent === "Start" && getComputedStyle(document.body).backgroundColor === "rgb(23, 16, 13)", null, {timeout: 20000}); await shot("german")
    await page.evaluate(() => { setPref("lang", "en"); setPref("theme", "charcoal") }); await page.waitForTimeout(700)
  })
  await step("tells the server how far", async () => { for (let n = 0; n < 30 && !asked.some(a => a.includes("/sessions/playing/stopped")); n++) await page.waitForTimeout(100); assert.ok(asked.some(a => a.includes("/sessions/playing/stopped"))) })
  console.log("memory", Math.round(await page.evaluate(() => performance.memory.usedJSHeapSize / 1e6)), "MB in JS,", JSON.stringify(await page.evaluate(() => Object.keys(localStorage).map(k => [k, localStorage[k].length]))))
} catch (e) { console.log("FAILED", String(e.stack).slice(0, 600)); console.log(asked.slice(-25).join("\n")); await shot("problem"); process.exitCode = 1 }
await b.close(); den.close(); process.exit()
