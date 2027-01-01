// The real Xbox app, on Windows: connects to a stand-in for Jellyfin and plays a film in the Xbox's own player. MIZLY_APP says how to open it.
import assert from "node:assert/strict"
import {execFileSync, spawn} from "node:child_process"
import {mkdirSync} from "node:fs"
import {createServer} from "node:http"
import {asked, jellyfin} from "./jellyfin.mjs"
mkdirSync("test/pictures", {recursive: true})
const den = await jellyfin({open: false}), wait = ms => new Promise(ok => setTimeout(ok, ms)), say = (what) => console.log(`::notice::${what}`)
const screen = name => { try { execFileSync("powershell", ["-NoProfile", "-Command", `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $s=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $b=New-Object System.Drawing.Bitmap $s.Width,$s.Height; [System.Drawing.Graphics]::FromImage($b).CopyFromScreen(0,0,0,0,$b.Size); $b.Save("$PWD\\test\\pictures\\${name}.png")`]) } catch {} }
// Windows lets nothing on the computer into an app, so the test build of the app comes and asks what to do.
let next, said, came = 0
createServer((q, r) => {
  came++
  if (q.method === "GET") return void (next = o => { next = undefined; r.end(JSON.stringify(o)) })
  let all = ""; q.on("data", d => all += d); q.on("end", () => { r.end(); said?.(all) })
}).listen(9333, "127.0.0.1")
const tell = async o => { for (let n = 0; n < 200 && !next; n++) await wait(50); assert.ok(next, "the app stopped answering"); return new Promise((ok, no) => { said = ok; next(o); setTimeout(no, 20000, Error("the app didn't answer " + JSON.stringify(o).slice(0, 200))) }) }
setTimeout(() => { console.log("::error::took too long"); screen("windows-problem"); process.exit(1) }, 240000).unref()
const written = arg => arg === undefined ? "" : JSON.stringify(arg).replace(/[<>\/\u2028\u2029]/g, c => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"))   // safe inside code
const run = async (what, arg) => { const got = JSON.parse(await tell({js: `(() => { try { return {is: (${what})(${written(arg)})} } catch (e) { return {wrong: String(e)} } })()`})); if (got?.wrong) throw Error(got.wrong); return got?.is }
const until = async (what, arg, most = 30000) => { for (const t = Date.now(); Date.now() - t < most; await wait(120)) if (await run(what, arg).catch(() => false)) return; throw Error("never: " + what + " " + (arg ?? "")) }
const has = what => until(w => [...document.querySelectorAll(w)].some(e => e.getClientRects().length), what)
const CODES = {ArrowDown: 40, ArrowUp: 38, ArrowLeft: 37, ArrowRight: 39, Enter: 13}, key = async k => { await tell({key: k, code: CODES[k]}); await wait(150) }
try {
  spawn("explorer.exe", [process.env.MIZLY_APP], {detached: true, stdio: "ignore"}).unref()
  for (let n = 0; n < 60 && !came; n++) await wait(1000)
  screen("windows-start"); assert.ok(came, "the app never came")
  const at = () => run(() => (document.activeElement?.textContent ?? "").trim())
  const go = async (k, what) => { for (let n = 0; n < 14; n++) { if (await run(w => document.activeElement?.matches(w), what)) return; await key(k) } throw Error(`${k} never got to ${what}, but to ${await at()}`) }
  await has(".first"); await wait(500); say(`starts, ${await run(() => navigator.userAgent.match(/Chrome\/\d+/)[0] + ", " + innerWidth + " by " + innerHeight)}`)
  for (let n = 0; n < 6 && !/Jellyfin/.test(await at()); n++) await key("ArrowDown")
  await key("Enter"); await has("main form input"); await go("ArrowDown", "main form input")
  for (const [n, v] of [den.address, "jake", "pw"].entries()) { if (n) await key("ArrowDown"); await run(v => document.execCommand("insertText", false, v), v) }
  await go("ArrowDown", "main form button.main"); await key("Enter"); await until(() => /default settings/.test(document.activeElement?.textContent)); await key("Enter"); await has("section .row .card"); await wait(800); screen("windows-home"); say("connects a media server")
  await go("ArrowDown", ".card"); await key("Enter"); await has(".hero .main"); await wait(400); await key("Enter")
  await until(() => document.querySelector("video").currentTime > 1.5); await wait(400); screen("windows-film")
  const film = await run(() => { const v = document.querySelector("video"); return {own, src: v.currentSrc, w: v.videoWidth, h: v.videoHeight, length: v.duration, at: v.currentTime} }); say("plays " + JSON.stringify(film))
  assert.deepEqual([film.own, film.src, film.w, film.h], [true, "", 640, 360], "the Xbox's own player has to show it")
  const pixel = await run(() => getComputedStyle(document.body).backgroundColor); assert.equal(pixel, "rgba(0, 0, 0, 0)")
  assert.equal(await run(() => { const zoomed = OWN.zoom && borderless; OWN.set("zoom", 1.5); return zoomed }), true); await wait(500); screen("windows-closer"); await run(() => { fit() }); say("fills the screen, " + await run(() => closer().toFixed(2)))
  await run(() => { document.querySelector("video").currentTime = 7 }); await until(() => document.querySelector("video").currentTime > 7.5 && !document.querySelector("video").seeking); say("skips")
  await run(() => document.querySelector("video").pause()); await wait(300); const [one, two] = [await run(() => document.querySelector("video").currentTime), (await wait(700), await run(() => document.querySelector("video").currentTime))]; assert.ok(two - one < .3, "pause pauses"); await run(() => document.querySelector("video").play())
  await until(() => document.querySelector("video").ended || document.getElementById("player").hidden); say("gets to the end")
  await run(() => { location.hash = "#/"; setTimeout(() => location.reload(), 100) }); await wait(1500); await has("section .row .card"); say("remembers the server")
} catch (e) { console.log("::error::" + String(e.stack ?? e).replace(/\s+/g, " ").slice(0, 700)); console.log("::error::asked: " + asked.slice(-12).join(", ")); screen("windows-problem"); process.exitCode = 1 }
process.exit()
