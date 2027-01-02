// Connects Plex with a short code, typed at plex.tv/link on a phone. Mizly's pages go to Plex's website instead, but that can't come back to an app that is a file on the TV.
type Kid = Node | string
declare const qrCode: (text: string) => Node
declare const el: (tag: string, props: object, ...kids: Kid[]) => HTMLElement, bar: (title: string, back: string) => HTMLElement, show: (...kids: Kid[]) => void
declare const api: <T>(path: string, body?: object) => Promise<T>, me: {id: string}

async function byCode() {
  const pin = await fetch("https://plex.tv/api/v2/pins", {method: "POST", headers: {Accept: "application/json", "X-Plex-Product": "Mizly", "X-Plex-Client-Identifier": "mizly-" + me.id}, signal: AbortSignal.timeout(10000)})
    .then(r => r.ok ? r.json() as Promise<{id: number, code: string}> : null).catch(() => null)
  if (!pin) throw Error("Plex's website isn't answering. Try again in a moment")
  const {key} = await api<{key: string}>("/api/connect/plex", {id: pin.id, code: pin.code})
  return () => {
    const code = el("p", {className: "code", ariaLabel: pin.code.split("").join(" ")}, pin.code), says = el("p", {role: "status"}, "Waiting for you to approve it")
    show(bar("Connect to Plex", "#/connect"), el("div", {className: "lobby typed scan"}, el("div", {}, el("p", {}, "Type these letters at plex.tv/link"), code, says), el("figure", {}, qrCode("https://plex.tv/link"), el("figcaption", {}, "Or scan this with your phone"))))
    const look = async () => {
      if (!code.isConnected) return
      try { if ((await api<{approved: boolean}>("/api/connect/plex/" + key)).approved) { if (code.isConnected) location.replace("#/connect/plex/" + key); return } }
      catch (e) { if (code.isConnected && (e as {status?: number}).status! < 500) return void says.replaceWith(el("p", {className: "bad", role: "alert"}, (e as Error).message), el("button", {className: "main", onclick: () => dispatchEvent(new Event("hashchange"))}, "New code")) }   // a lost connection isn't the end of it
      setTimeout(look, 3000)
    }
    setTimeout(look, 3000)
  }
}
// The pages' scripts come after this one, and would put theirs back.
addEventListener("DOMContentLoaded", () => { (window as unknown as {startPlex: typeof byCode}).startPlex = byCode })
