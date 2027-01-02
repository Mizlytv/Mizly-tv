// The Xbox app's pages, with a stand-in for the app around them: its messages, its /net and its player. The app itself is built and opened on Windows.
import assert from "node:assert/strict"
import {readFileSync, mkdirSync} from "node:fs"
import {extname} from "node:path"
import {chromium} from "playwright"
import {jellyfin, asked} from "./jellyfin.mjs"
mkdirSync("test/pictures", {recursive: true})
const HOME = "http://mizly.localhost/", types = {".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".woff2": "font/woff2"}
const server = await jellyfin({open: false})   // allows no other pages, as real ones may not either
const b = await chromium.launch({executablePath: process.env.CHROME, args: ["--no-sandbox"]})
const page = await b.newPage({viewport: {width: 960, height: 540}})
page.setDefaultTimeout(20000)
page.on("pageerror", e => console.log("   PAGE ERROR", String(e.stack ?? e).slice(0, 400)))
await page.route(HOME + "**", async r => {
  const at = new URL(r.request().url())
  if (at.pathname === "/net") {
    const {origin, referer, host, "x-mizly-body": sent, ...headers} = r.request().headers()
    const got = await fetch(at.searchParams.get("to"), {method: r.request().method(), headers, body: sent && Buffer.from(sent, "base64")}).catch(() => null)
    if (!got) return r.fulfill({status: 502})
    const data = Buffer.from(await got.arrayBuffer())
    return r.fulfill({status: got.status, contentType: got.headers.get("content-type") ?? "", body: data})
  }
  const f = at.pathname === "/" ? "/index.html" : at.pathname
  try { await r.fulfill({body: readFileSync("dist-xbox" + f), contentType: types[extname(f)]}) } catch { await r.fulfill({status: 404}) }
})
await page.addInitScript(() => {
  const tells = [], said = window.xboxSaid = []
  const hear = window.xboxHear = (name, data = null) => tells.forEach(t => t({data: {name, data}}))
  const app = {near: () => hear("near", []), load: o => setTimeout(() => { hear("duration", 10); hear("loaded"); hear("ready"); window.xboxFilm = {at: o.start, paused: window.held}; hear("time-pos", o.start) }, 50), set: o => { if (o.name === "pause") { window.held = !!o.value; if (window.xboxFilm) xboxFilm.paused = !!o.value } if (o.name === "time") { xboxFilm.at = o.value; hear("ready") } }, stop: () => { window.xboxFilm = null }}
  setInterval(() => { if (window.xboxFilm && !xboxFilm.paused) hear("time-pos", xboxFilm.at += .1) }, 100)
  window.chrome = {webview: {postMessage: what => { const o = JSON.parse(what); said.push(o); app[o.do]?.(o) }, addEventListener: (_, tell) => tells.push(tell)}}
})
const has = what => page.locator(what).first().waitFor(), key = async k => { await page.keyboard.press(k); await page.waitForTimeout(120) }, said = what => page.evaluate(w => xboxSaid.filter(o => o.do === w), what)
const at = () => page.evaluate(() => (document.activeElement?.textContent ?? "").trim())
const go = async (k, what) => { for (let n = 0; n < 14; n++) { if (await page.evaluate(w => document.activeElement?.matches(w), what)) return; await key(k) } throw Error(`${k} never got to ${what}, but to ${await at()}`) }
try {
  await page.goto(HOME); await has(".first"); await page.waitForTimeout(500)
  for (let n = 0; n < 6 && !/Jellyfin/.test(await at()); n++) await key("ArrowDown")
  await key("Enter"); await has("main form input"); await go("ArrowDown", "main form input")
  assert.equal((await said("typing")).at(-1).on, true, "the app must know a field is chosen")
  for (const [n, v] of [server.address, "jake", "pw"].entries()) { if (n) await key("ArrowDown"); await page.keyboard.type(v) }
  await go("ArrowDown", "main form button.main"); await key("Enter"); await page.waitForFunction(() => /default settings/.test(document.activeElement?.textContent)); await key("Enter"); await has("section .row .card"); await page.waitForTimeout(800); await page.screenshot({path: "test/pictures/xbox-home.png"})
  await go("ArrowDown", ".card"); await key("Enter"); await has(".hero .main"); await page.waitForTimeout(300); await key("Enter")
  await page.waitForFunction(() => window.xboxFilm?.at > .5)
  const [film] = await said("load"); assert.match(film.url, new RegExp(`^http://${server.address}/`)); assert.ok(film.pick); assert.equal(await page.evaluate(() => document.querySelector("video").currentSrc), "")
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), "rgba(0, 0, 0, 0)", "the film is behind the page")
  await page.screenshot({path: "test/pictures/xbox-film.png"})
  await page.evaluate(() => xboxHear("key", 10252)); await page.waitForFunction(() => xboxFilm.paused); await page.evaluate(() => xboxHear("key", 10252)); await page.waitForFunction(() => !xboxFilm.paused)
  await page.evaluate(() => xboxHear("key", 461)); await page.waitForFunction(() => document.getElementById("player").hidden && !window.xboxFilm)
  for (let n = 0; n < 4 && !(await said("leave")).length; n++) { await page.evaluate(() => xboxHear("key", 461)); await page.waitForTimeout(300) }
  assert.equal((await said("leave")).length, 1, "Back on Home leaves the app")
  assert.ok(asked.some(a => a.includes("/sessions/playing/stopped")), "the server knows how far")
  console.log("ok, the Xbox pages")
} catch (e) { console.log("FAILED", String(e.stack).slice(0, 700)); console.log(asked.slice(-15).join("\n")); await page.screenshot({path: "test/pictures/xbox-problem.png"}); process.exitCode = 1 }
await b.close(); process.exit()
