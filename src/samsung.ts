// Samsung's own player, AVPlay, shows the untouched file: 4K, HDR and Dolby sound as they are, without the media server converting anything.
// What it can't play it says, and then the page plays it, with the media server's help if needed. The names it tells are mpv's, as on every device.
type Track = {index: number, type: "VIDEO" | "AUDIO" | "TEXT", extra_info: string}
type AVPlay = {
  open(url: string): void, close(): void, stop(): void, play(): void, pause(): void, suspend(): void, restore(): void, getDuration(): number, getTotalTrackInfo(): Track[], setSilentSubtitle(on: boolean): void
  prepareAsync(ok: () => void, no: (e: {name?: string}) => void): void, seekTo(ms: number, ok: () => void, no: () => void): void, setSelectTrack(type: Track["type"], index: number): void
  setDisplayRect(x: number, y: number, w: number, h: number): void, setDisplayMethod(how: string): void, setListener(l: Record<string, (...what: never[]) => void>): void
}
type Load = {url: string, start: number, pick?: {audio: number, sub: number}}
const page = window as unknown as {webapis?: {avplay?: AVPlay, appcommon?: {setScreenSaver(state: number): void, AppCommonScreenSaverState: Record<"SCREEN_SAVER_ON" | "SCREEN_SAVER_OFF", number>}}, mizlyAgent?: string, mizlyHear?(what: object): void, ReactNativeWebView?: object}
const av = page.webapis?.avplay
/** Asks for something the player may refuse at this moment, and says whether it did it. */
const may = (run: () => void) => { try { run(); return true } catch (e) { console.warn("avplay", e); return false } }
const about = (t?: Track): Record<string, string | undefined> => { try { return JSON.parse(t!.extra_info) } catch { return {} } }
/** What a subtitle says without its markup. The browser reads it in a page of its own, where nothing runs or loads. */
const plain = (says: string) => new DOMParser().parseFromString(says.replace(/<br\s*\/?>/gi, "\n").replace(/\{\\[^}]*\}/g, ""), "text/html").body.textContent!.trim()
const tell = (name: string, data: unknown = null) => page.mizlyHear?.({name, data})

if (av) {
  page.mizlyAgent = " MizlyApp/1.1.0+exo TV"   // the pages then hand films over, as they do to Android's own player
  let film = 0, opened = false, paused = true, skipping = false, next: number | null = null, until = 0, now = 0
  const hole = Object.assign(document.createElement("object"), {type: "application/avplayer"}), words = Object.assign(document.createElement("div"), {id: "words"})
  hole.style.cssText = "position:fixed;top:0;left:0;width:100%;height:100%;z-index:-1"
  const awake = (on: boolean) => may(() => { const c = page.webapis!.appcommon!; c.setScreenSaver(c.AppCommonScreenSaverState[on ? "SCREEN_SAVER_OFF" : "SCREEN_SAVER_ON"]) })

  const stop = () => {
    if (!film) return
    film = 0; opened = skipping = false; next = null; words.textContent = ""
    may(() => av.stop()); may(() => av.close()); hole.remove(); awake(false); document.documentElement.classList.remove("watching")
  }
  const fail = (why: string) => { if (film) { stop(); tell("failed", (/CONNECTION/.test(why) ? "network " : "") + why) } }
  const go = () => { if (opened && !skipping) may(() => paused ? av.pause() : av.play()) }
  // It takes nothing else during a skip, so what comes meanwhile waits for its end.
  const skip = (to: number, then: () => void) => {
    if (skipping) { next = to; return }
    const mine = film, done = () => { if (mine !== film) return; skipping = false; if (next !== null) { const n = next; next = null; return skip(n, then) } then() }
    skipping = true; words.textContent = ""
    if (!may(() => av.seekTo(Math.round(to * 1000), done, done))) done()
  }
  let films = 0
  const load = ({url, start, pick}: Load) => {
    stop()
    const mine = film = ++films
    document.documentElement.classList.add("watching"); document.body.append(hole); document.getElementById("player")!.append(words)
    const ready = () => {
      if (mine !== film) return
      const all = av.getTotalTrackInfo(), of = (type: Track["type"]) => all.filter(t => t.type === type).sort((a, b) => a.index - b.index), sounds = of("AUDIO"), texts = of("TEXT"), picture = about(of("VIDEO")[0])
      const sound = sounds[(pick?.audio || 1) - 1], text = texts[(pick?.sub || 0) - 1]
      if (pick?.audio && !sound || pick?.sub && !text) return fail(sound ? "no such subtitles" : "no such sound")
      opened = true; awake(true)
      tell("duration", av.getDuration() / 1000)
      tell("video-params", {w: Number(picture.Width) || 0, h: Number(picture.Height) || 0}); tell("video-codec", picture.fourCC?.replace(/^video\/(x-)?/, "")); tell("hwdec-current", "AVPlay")
      const s = about(sound)
      tell("audio-codec-name", s.fourCC?.replace(/^audio\/(x-)?/, "")); tell("audio-params", {samplerate: Number(s.sample_rate) || 0, "channel-count": Number(s.channels) || 0}); tell("audio-decoder", sound ? `Track ${sounds.indexOf(sound) + 1} of ${sounds.length}` : "")
      tell("loaded")
      const begin = () => {
        // Tracks can only be chosen while it plays.
        may(() => av.play())
        if (sounds.length > 1) may(() => av.setSelectTrack("AUDIO", sound.index))
        may(() => av.setSilentSubtitle(!text))   // the film before may have left it the other way
        if (text) may(() => av.setSelectTrack("TEXT", text.index))
        if (paused) may(() => av.pause())
        if (document.hidden) may(() => av.suspend())
        tell("ready")
      }
      start ? skip(start, begin) : begin()
    }
    try {
      av.open(url)
      av.setListener({
        oncurrentplaytime: (ms: number) => { now = ms; if (until && ms >= until) { until = 0; words.textContent = "" } if (opened && !skipping) tell("time-pos", ms / 1000) },
        onbufferingstart: () => { if (opened && !skipping) tell("paused-for-cache", true) }, onbufferingcomplete: () => { if (opened && !skipping) tell("paused-for-cache", false) },
        onstreamcompleted: () => { if (opened) tell("eof-reached", true) }, onerror: (why: string) => fail(why),
        onsubtitlechange: (ms: string, says: string) => { words.textContent = plain(says); until = now + Number(ms) },
      })
      av.setDisplayRect(0, 0, 1920, 1080); av.setDisplayMethod("PLAYER_DISPLAY_MODE_LETTER_BOX")   // it always counts in 1920 by 1080
      av.prepareAsync(ready, e => { if (mine === film) fail(e?.name ?? "couldn't open") })
    } catch (e) { fail(String((e as Error)?.name ?? e)) }
  }
  // shortcut: it only plays at whole speeds, so a watch party on a Samsung catches up by skipping, not by going a little faster.
  const set = (name: string, value: number | boolean) => {
    if (name === "pause") { paused = !!value; go() }
    if (name === "time" && opened) skip(value as number, () => { go(); tell("ready") })
  }
  page.ReactNativeWebView = {postMessage: (what: string) => {
    if (!what.startsWith("own?")) return
    const o = JSON.parse(what.slice(4))
    if (o.do === "load") load(o); else if (o.do === "stop") stop(); else if (o.do === "set") set(o.name, o.value); else if (o.do === "near") setTimeout(tell, 0, "near", [])
  }}
  // Samsung wants the player let go of while another app is in front.
  document.addEventListener("visibilitychange", () => {
    if (!film) return
    if (!document.hidden) return void (opened && may(() => av.restore()))
    paused = true; if (opened) { may(() => av.pause()); may(() => av.suspend()) }   // one that's still opening stops as soon as it's there
    tell("pause", true)
  })
}
/** What Mizly has to know about this player when it picks how to play. */
export const limits = av ? ["simple sound", "no dolby vision"] : []
