// Starts Mizly inside the page, and lets the page's own calls to it end up there. After that come Mizly's usual pages, which notice nothing.
import "./old.ts"
import "./keys.ts"
import "./plays.ts"
import "./plex.ts"
import {limits} from "./samsung.ts"
import {fs} from "./files.ts"

type Ask = (method: string, path: string, headers: [string, string][], body: Uint8Array | null, head: (status: number, headers: [string, string][]) => void, data: (part: Uint8Array) => void, end: () => void) => (() => void) | null
declare const Go: new () => {env: Record<string, string>, importObject: WebAssembly.Imports, run(i: WebAssembly.Instance): Promise<void>}
const page = window as unknown as {fs: unknown, mizlyReady(): void, mizlyAsk: Ask, mizlyAgent?: string}

const real = window.fetch.bind(window)
const ready = new Promise<void>(ok => { page.mizlyReady = ok })
/** Whether an address means Mizly itself: /api/…, /play/… and /poster. */
const own = (url: string) => /^\/(api|play|poster|healthz)\b/.test(url)

/** What fetch does, but with Mizly in this page. */
async function ask(path: string, {method = "GET", headers, body, signal}: RequestInit = {}): Promise<Response> {
  await ready
  if (limits.length && /\/play$/.test(path) && typeof body === "string") { const o = JSON.parse(body); if (o.can?.includes("everything")) { o.can.push(...limits); body = JSON.stringify(o) } }
  const bytes = body == null ? null : new Uint8Array(await new Response(body).arrayBuffer())
  return new Promise((ok, no) => {
    let to: ReadableStreamDefaultController<Uint8Array> | undefined, over = false, stop: (() => void) | null = null
    const quit = () => { if (over) return; over = true; stop?.(); const e = new DOMException("Stopped", "AbortError"); no(e); try { to?.error(e) } catch {} }
    if (signal?.aborted) return quit()
    signal?.addEventListener("abort", quit)
    const stream = new ReadableStream<Uint8Array>({start: c => { to = c }, cancel: () => { over = true; stop?.() }})
    stop = page.mizlyAsk(method, path, [...new Headers(headers)], bytes,
      (status, h) => ok(new Response([204, 205, 304].includes(status) ? null : stream, {status, headers: h})),
      part => { if (!over) to!.enqueue(part) },
      () => { signal?.removeEventListener("abort", quit); if (!over) { over = true; to!.close() } })
  })
}
window.fetch = (what: RequestInfo | URL, how?: RequestInit) => typeof what === "string" && own(what) ? ask(what, how) : real(what, how)

// Pictures that a media server only gives with a sign-in come through Mizly too.
const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src")!
Object.defineProperty(HTMLImageElement.prototype, "src", {...src, set(this: HTMLImageElement, url: string) {
  arriving.delete(this)
  if (!own(url)) return src.set!.call(this, url.replace(/^\/(?!\/)/, ""))   // Mizly's own pictures lie next to this page
  const coming: Promise<void> = ask(url).then(async r => {
    const got = r.ok ? await r.blob() : null
    if (arriving.get(this) !== coming) return   // it shows another picture by now
    const at = got ? URL.createObjectURL(got) : ""
    if (at) for (const e of ["load", "error"]) this.addEventListener(e, () => URL.revokeObjectURL(at), {once: true})
    src.set!.call(this, at || "data:,")
  }).catch(() => { if (arriving.get(this) === coming) src.set!.call(this, "data:,") })
  arriving.set(this, coming)
}})
// The pages wait for a picture before they show it, and one that comes through Mizly has no address yet when they start to.
const arriving = new WeakMap<HTMLImageElement, Promise<void>>(), decode = HTMLImageElement.prototype.decode
HTMLImageElement.prototype.decode = async function () { await arriving.get(this); return decode.call(this) }

page.fs = fs
const agent = navigator.userAgent + (page.mizlyAgent ?? " MizlyApp/1.1.0 TV")   // how Mizly's pages know that arrows move around here
Object.defineProperty(navigator, "userAgent", {get: () => agent})

/** Loads the Go part. A file:// page can't fetch files the usual way on every TV, but can always ask with XMLHttpRequest. */
const file = (name: string) => new Promise<ArrayBuffer>((ok, no) => { const r = new XMLHttpRequest(); r.open("GET", name); r.responseType = "arraybuffer"; r.onload = () => r.response ? ok(r.response) : no(Error(name)); r.onerror = () => no(Error(name)); r.send() })
export const started = (async () => {
  const at = performance.now(), go = new Go()
  // No place to look for newer pages: they are part of this app, so it only ever asks the media servers.
  Object.assign(go.env, {MIZLY_LOCAL: "1", DATA_DIR: "/mizly", MIZLY_PAGES: " "})
  const {instance} = await WebAssembly.instantiate(await file("mizly.wasm"), go.importObject)
  void go.run(instance)
  await ready
  console.log(`Mizly is up after ${Math.round(performance.now() - at)} ms`)
})()
