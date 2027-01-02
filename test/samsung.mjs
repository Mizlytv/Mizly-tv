// The app on a Samsung, with a stand-in for its AVPlay that is as strict about when it may be asked what. The real one is only on a TV.
import assert from "node:assert/strict"
import {resolve} from "node:path"
import {chromium} from "playwright"
import {jellyfin, asked} from "./jellyfin.mjs"
const server = await jellyfin({film: {Container: "mkv", MediaStreams: [{Type: "Video", Codec: "hevc", Width: 3840, Height: 2160, Index: 0}, {Type: "Audio", Codec: "truehd", Language: "eng", Index: 1}, {Type: "Audio", Codec: "ac3", Language: "fre", Index: 2}, {Type: "Audio", Codec: "ac3", Language: "eng", DisplayTitle: "Commentary", Index: 3}, {Type: "Audio", Codec: "eac3", Language: "eng", Index: 4}, {Type: "Subtitle", Codec: "subrip", Language: "eng", Index: 5}]}})
const b = await chromium.launch({executablePath: process.env.CHROME, args: ["--disable-web-security", "--allow-file-access-from-files", "--no-sandbox"]})
const page = await (await b.newContext({viewport: {width: 1920, height: 1080}, deviceScaleFactor: 1})).newPage()
page.setDefaultTimeout(20000); page.on("pageerror", e => console.log("   PAGE ERROR", String(e.stack ?? e).slice(0, 400))); page.on("console", m => { if (/avplay/.test(m.text())) console.log("  ", m.text()) })
await page.addInitScript(() => {
  const said = window.tvSaid = [], tv = window.tv = {state: "NONE", at: 0, busy: false}
  let l = {}
  const only = (what, ...states) => { said.push(what); if (tv.busy) throw Error(what + " during a skip"); if (!states.includes(tv.state)) throw Error(what + " while " + tv.state) }
  const extra = o => JSON.stringify(o), tracks = [["VIDEO", {fourCC: "HEVC", Width: "3840", Height: "2160"}], ["AUDIO", {fourCC: "truehd", language: "eng"}], ["AUDIO", {fourCC: "AC3", language: "fre"}], ["AUDIO", {fourCC: "AC3", language: "eng"}], ["AUDIO", {fourCC: "EAC3", language: "eng", channels: "6", sample_rate: "48000"}], ["TEXT", {track_lang: "eng"}]].map(([type, o], index) => ({type, index, extra_info: extra(o)}))
  setInterval(() => { if (tv.state === "PLAYING" && !tv.busy) l.oncurrentplaytime?.(tv.at += 100) }, 100)
  window.webapis = {appcommon: {setScreenSaver: n => said.push("saver " + n), AppCommonScreenSaverState: {SCREEN_SAVER_OFF: 0, SCREEN_SAVER_ON: 1}}, avplay: {
    open: url => { only("open", "NONE"); tv.url = url; tv.state = "IDLE" }, close: () => { said.push("close"); tv.state = "NONE" }, stop: () => { said.push("stop"); tv.state = "IDLE"; tv.busy = false },
    setListener: o => { only("listener", "IDLE"); l = window.tvHear = o }, setDisplayRect: () => only("rect", "IDLE", "READY", "PLAYING", "PAUSED"), setDisplayMethod: () => only("method", "IDLE", "READY", "PLAYING", "PAUSED"),
    prepareAsync: (ok, no) => { only("prepare", "IDLE"); setTimeout(() => { if (window.tvFails) return no({name: "NotSupportedError"}); tv.state = "READY"; ok() }, 50) },
    getTotalTrackInfo: () => { only("tracks", "READY", "PLAYING", "PAUSED"); return tracks }, getDuration: () => 10000,
    seekTo: (ms, ok) => { only("seek " + ms, "READY", "PLAYING", "PAUSED"); tv.busy = true; setTimeout(() => { tv.busy = false; tv.at = ms; ok() }, 150) },
    play: () => { only("play", "READY", "PLAYING", "PAUSED"); tv.state = "PLAYING" }, pause: () => { only("pause", "PLAYING", "PAUSED"); tv.state = "PAUSED" },
    setSelectTrack: (type, n) => only(`${type} ${n}`, "PLAYING"), setSilentSubtitle: () => only("silent", "PLAYING", "PAUSED"), suspend() {}, restore() {}}}
})
const has = w => page.waitForFunction(w => [...document.querySelectorAll(w)].some(e => e.getClientRects().length), w), key = async k => { await page.keyboard.press(k); await page.waitForTimeout(120) }
const at = () => page.evaluate(() => (document.activeElement?.textContent ?? "").trim()), said = () => page.evaluate(() => tvSaid)
const go = async (k, what) => { for (let n = 0; n < 14; n++) { if (await page.evaluate(w => document.activeElement?.matches(w), what)) return; await key(k) } throw Error(`${k} never got to ${what}, but to ${await at()}`) }
const press = code => page.evaluate(c => { const e = new KeyboardEvent("keydown", {bubbles: true, cancelable: true}); Object.defineProperty(e, "keyCode", {value: c}); document.body.dispatchEvent(e) }, code)
try {
  await page.goto("file://" + resolve("dist/index.html")); await has(".first"); await page.waitForTimeout(500)
  for (let n = 0; n < 6 && !/Jellyfin/.test(await at()); n++) await key("ArrowDown")
  await key("Enter"); await has("main form input"); await go("ArrowDown", "main form input")
  for (const [n, v] of [server.address, "jake", "pw"].entries()) { if (n) await key("ArrowDown"); await page.keyboard.type(v) }
  await go("ArrowDown", "main form button.main"); await key("Enter"); await page.waitForFunction(() => /default settings/.test(document.activeElement?.textContent)); await key("Enter"); await has("section .row .card"); await page.waitForTimeout(800)
  await go("ArrowDown", ".card"); await key("Enter"); await has(".hero .main"); await page.waitForTimeout(300); await key("Enter")
  await page.waitForFunction(() => tv.at > 500 && document.querySelector("video").currentTime > .4)
  assert.match(await page.evaluate(() => tv.url), new RegExp(`^http://${server.address}/.*static=true`), "the file itself")
  assert.ok((await said()).includes("AUDIO 4"), "the English sound it can play, not the French or the commentary: " + await said())
  assert.equal(await page.evaluate(() => [document.documentElement, document.body, document.getElementById("player")].map(e => getComputedStyle(e).backgroundColor).join()), Array(3).fill("rgba(0, 0, 0, 0)").join(), "the film is behind the page")
  await page.evaluate(() => tvHear.onsubtitlechange("400", "{\\an8}Hello<br><i>there</i> <scr<b>ipt>&amp; you")); assert.equal(await page.evaluate(() => document.getElementById("words").textContent), "Hello\nthere ipt>& you")
  await page.screenshot({path: "test/pictures/samsung.png"}); await page.waitForFunction(() => !document.getElementById("words").textContent)
  await press(19); await page.waitForFunction(() => tv.state === "PAUSED"); await press(415); await page.waitForFunction(() => tv.state === "PLAYING")
  await press(417); await press(417); await page.waitForFunction(() => !tv.busy && tvSaid.filter(s => /^seek/.test(s)).length > 1 && tv.state === "PLAYING")
  await press(10009); await page.waitForFunction(() => document.getElementById("player").hidden && tv.state === "NONE" && !document.querySelector("object"))
  // What it can't open, the page plays.
  await page.evaluate(() => { window.tvFails = true }); await has(".hero .main"); await go("ArrowUp", ".hero .main"); await key("Enter")
  await page.waitForFunction(() => document.querySelector("video").getAttribute("src") || document.getElementById("people").textContent); assert.ok(asked.filter(a => a.endsWith("/playbackinfo")).length > 1)
  console.log("ok, on a Samsung")
} catch (e) { console.log("FAILED", String(e.stack).slice(0, 700)); console.log((await said()).slice(-20).join(", ")); console.log(asked.slice(-12).join("\n")); await page.screenshot({path: "test/pictures/samsung-problem.png"}); process.exitCode = 1 }
await b.close(); process.exit()
