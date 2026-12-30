// A web page may only ask servers that allow it. On Xbox the app asks for it instead, as on LG and Samsung, where the TV has no such rule.
const real = window.fetch.bind(window)
async function outside(to: string, {body, headers, ...how}: RequestInit = {}) {
  const all = new Headers(headers)
  // Xbox's web view falls over when the app reads what a page sends, so that goes along in a header. It's never more than a sign-in or a moment in a film.
  if (body != null) { let text = ""; for (const n of new Uint8Array(await new Response(body).arrayBuffer())) text += String.fromCharCode(n); all.set("X-Mizly-Body", btoa(text)) }
  return real("/net?to=" + encodeURIComponent(to), {...how, headers: all, mode: "same-origin", credentials: "omit"})
}
window.fetch = (what: RequestInfo | URL, how?: RequestInit) => typeof what === "string" && /^https?:/.test(what) && !what.startsWith(location.origin + "/") ? outside(what, how) : real(what, how)
export {}
