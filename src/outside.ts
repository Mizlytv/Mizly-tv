// A web page may only ask servers that allow it. On Xbox the app asks for it instead, as on LG and Samsung, where the TV has no such rule.
const real = window.fetch.bind(window)
window.fetch = (what: RequestInfo | URL, how?: RequestInit) => typeof what === "string" && /^https?:/.test(what) && !what.startsWith(location.origin + "/") ? real("/net?to=" + encodeURIComponent(what), {...how, mode: "same-origin", credentials: "omit"}) : real(what, how)
export {}
