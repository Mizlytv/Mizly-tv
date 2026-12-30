// The remote's keys that aren't on a keyboard. Mizly's pages do the arrows and OK themselves.
type TVs = {
  tizen?: {application: {getCurrentApplication(): {exit(): void}}, tvinputdevice?: {registerKey(name: string): void}}
  webOSSystem?: {platformBack?(): void}
  appBack?(): boolean
}
const tv = window as unknown as TVs
/** Out of the app, the way each TV wants it. */
const leave = () => tv.tizen ? tv.tizen.application.getCurrentApplication().exit() : tv.webOSSystem?.platformBack ? tv.webOSSystem.platformBack() : window.close()
const click = (id: string) => document.getElementById(id)!.click()
const video = () => document.getElementById("video") as HTMLVideoElement

const back = () => { if (tv.appBack?.()) return; if (/^(#\/)?$/.test(location.hash)) leave(); else history.back() }
const play = () => void video().play().catch(() => {}), pause = () => video().pause()
const KEYS: Record<number, () => void> = {
  461: back, 10009: back,   // LG, Samsung
  415: play, 19: pause, 10252: () => video().paused ? play() : pause(), 413: () => click("close"), 412: () => click("rewind"), 417: () => click("forward"),
}
for (const name of ["MediaPlay", "MediaPause", "MediaPlayPause", "MediaStop", "MediaRewind", "MediaFastForward"]) try { tv.tizen?.tvinputdevice?.registerKey(name) } catch {}   // Samsung only passes on what an app asks for
addEventListener("keydown", e => {
  const act = KEYS[e.keyCode]
  if (!act || act !== back && document.getElementById("player")!.hidden) return
  e.preventDefault(); e.stopImmediatePropagation(); act()
}, true)
