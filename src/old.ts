// What Mizly's pages use that the browsers in older TVs don't have yet.
import "core-js/stable"

const lacks = <T extends object>(on: T, name: string, make: unknown) => { if (!(name in on)) Object.defineProperty(on, name, {value: make, configurable: true, writable: true}) }
lacks(Element.prototype, "checkVisibility", function (this: Element) { return this.isConnected && this.getClientRects().length > 0 && getComputedStyle(this).visibility === "visible" })
lacks(Element.prototype, "replaceChildren", function (this: Element, ...to: (Node | string)[]) { while (this.lastChild) this.removeChild(this.lastChild); this.append(...to) })
lacks(AbortSignal, "timeout", (ms: number) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal })
lacks(AbortSignal, "any", (all: AbortSignal[]) => { const c = new AbortController(); for (const s of all) { if (s.aborted) c.abort(); s.addEventListener("abort", () => c.abort(), {once: true}) } return c.signal })
lacks(crypto, "randomUUID", () => "10000000-1000-4000-8000-100000000000".replace(/[018]/g, c => (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16)))
