// The real Xbox app, on Windows: connects to a stand-in for Jellyfin and plays a film in the Xbox's own player. MIZLY_APP says how to open it.
import assert from "node:assert/strict"
import {execFileSync, spawn} from "node:child_process"
import {mkdirSync} from "node:fs"
import {chromium} from "playwright"
import {asked, jellyfin} from "./jellyfin.mjs"
mkdirSync("test/pictures", {recursive: true})
const den = await jellyfin({open: false}), wait = ms => new Promise(ok => setTimeout(ok, ms)), say = (what) => console.log(`::notice::${what}`)
const screen = name => { try { execFileSync("powershell", ["-NoProfile", "-Command", `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $s=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $b=New-Object System.Drawing.Bitmap $s.Width,$s.Height; [System.Drawing.Graphics]::FromImage($b).CopyFromScreen(0,0,0,0,$b.Size); $b.Save("$PWD\\test\\pictures\\${name}.png")`]) } catch {} }
let b, page, why = ""
try {
  spawn("explorer.exe", [process.env.MIZLY_APP], {detached: true, stdio: "ignore"}).unref()
  for (let n = 0; n < 12 && !b; n++) { await wait(1500); b = await chromium.connectOverCDP("http://127.0.0.1:9222", {timeout: 9000}).catch(e => { why = String(e); return null }) }
  screen("windows-start"); assert.ok(b, "the app's web view never answered: " + why + " " + await fetch("http://127.0.0.1:9222/json/list").then(r => r.text(), String))
  page = b.contexts()[0].pages()[0]; page.setDefaultTimeout(30000)
  page.on("pageerror", e => console.log("::error::page: " + String(e.stack ?? e).replace(/\s+/g, " ").slice(0, 400)))
  const key = async k => { await page.keyboard.press(k); await wait(150) }, at = () => page.evaluate(() => (document.activeElement?.textContent ?? "").trim())
  const go = async (k, what) => { for (let n = 0; n < 14; n++) { if (await page.evaluate(w => document.activeElement?.matches(w), what)) return; await key(k) } throw Error(`${k} never got to ${what}, but to ${await at()}`) }
  await page.locator(".first").waitFor(); await wait(500); say(`starts, ${await page.evaluate(() => navigator.userAgent.match(/Chrome\/\d+/)[0] + ", " + innerWidth + " by " + innerHeight)}`)
  for (let n = 0; n < 6 && !/Jellyfin/.test(await at()); n++) await key("ArrowDown")
  await key("Enter"); await page.locator("main form input").first().waitFor(); await go("ArrowDown", "main form input")
  for (const [n, v] of [den.address, "jake", "pw"].entries()) { if (n) await key("ArrowDown"); await page.keyboard.type(v) }
  await go("ArrowDown", "main form button.main"); await key("Enter"); await page.locator("section .row .card").first().waitFor(); await wait(800); screen("windows-home"); say("connects a media server")
  await go("ArrowDown", ".card"); await key("Enter"); await page.locator(".hero .main").waitFor(); await wait(400); await key("Enter")
  await page.waitForFunction(() => document.querySelector("video").currentTime > 1.5); await wait(400); screen("windows-film")
  const film = await page.evaluate(() => { const v = document.querySelector("video"); return {own, src: v.currentSrc, w: v.videoWidth, h: v.videoHeight, length: v.duration, at: v.currentTime} }); say("plays " + JSON.stringify(film))
  assert.deepEqual([film.own, film.src, film.w, film.h], [true, "", 640, 360], "the Xbox's own player has to show it")
  const pixel = await page.evaluate(() => getComputedStyle(document.body).backgroundColor); assert.equal(pixel, "rgba(0, 0, 0, 0)")
  await page.evaluate(() => { document.querySelector("video").currentTime = 7 }); await page.waitForFunction(() => document.querySelector("video").currentTime > 7.5 && !document.querySelector("video").seeking); say("skips")
  await page.evaluate(() => document.querySelector("video").pause()); await wait(300); const [one, two] = [await page.evaluate(() => document.querySelector("video").currentTime), (await wait(700), await page.evaluate(() => document.querySelector("video").currentTime))]; assert.ok(two - one < .3, "pause pauses"); await page.evaluate(() => document.querySelector("video").play())
  await page.waitForFunction(() => document.querySelector("video").ended || document.getElementById("player").hidden); say("gets to the end")
  await page.reload(); await page.locator("section .row .card").first().waitFor(); say("remembers the server")
} catch (e) { console.log("::error::" + String(e.stack ?? e).replace(/\s+/g, " ").slice(0, 700)); console.log("::error::asked: " + asked.slice(-12).join(", ")); screen("windows-problem"); process.exitCode = 1 }
process.exit()
