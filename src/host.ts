// What the pages say to the Xbox app around them, and hear from it.
import {VERSION} from "./version.ts"
type Host = {postMessage(what: string): void, addEventListener(name: "message", tell: (e: {data: {name: string, data?: unknown}}) => void): void}
const page = window as unknown as {chrome: {webview: Host}, ReactNativeWebView: object, mizlyAgent: string, mizlyHear?(what: object): void}
const host = page.chrome.webview, say = (o: object) => host.postMessage(JSON.stringify(o))
page.mizlyAgent = ` MizlyApp/${VERSION}+exo TV`
page.ReactNativeWebView = {postMessage: (what: string) => { if (what.startsWith("own?")) host.postMessage(what.slice(4)) }}
window.close = () => say({do: "leave"})
host.addEventListener("message", ({data}) => {
  if (data.name !== "key") return page.mizlyHear?.(data)
  const e = new KeyboardEvent("keydown", {bubbles: true, cancelable: true})   // a remote's key, for keys.ts
  Object.defineProperty(e, "keyCode", {value: data.data}); (document.activeElement ?? document.body).dispatchEvent(e)
})
// The controller's A opens the Xbox's keyboard in a field, and is OK everywhere else.
const typing = () => say({do: "typing", on: !!document.activeElement?.matches("input:not([type=checkbox],[type=range],[type=radio])")})
addEventListener("focusin", typing); addEventListener("focusout", () => setTimeout(typing))
