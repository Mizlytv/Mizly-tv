// What the TV plays. Its video element hands files to the TV's own player, which opens MKV and Dolby Digital, but the browser around it doesn't always say so.
const answers = HTMLMediaElement.prototype.canPlayType
// How wide the TV's own picture is, so a title that's there in 4K and in 1080p comes in the right one. Where nobody says, Mizly takes the sharpest.
type Bridge = {onservicecallback: (says: string) => void, call(address: string, what: string): void}
const tv = window as unknown as {mizlyPanel?: number, PalmServiceBridge?: new () => Bridge, webapis?: {productinfo?: {isUdPanelSupported(): boolean}}}
try {
  if (tv.webapis?.productinfo) tv.mizlyPanel = tv.webapis.productinfo.isUdPanelSupported() ? 3840 : 1920
  else if (tv.PalmServiceBridge) {
    const lg = new tv.PalmServiceBridge()
    lg.onservicecallback = says => { const {UHD} = JSON.parse(says) as {UHD?: string}; if (UHD) tv.mizlyPanel = UHD === "true" ? 3840 : 1920 }
    lg.call("luna://com.webos.service.tv.systemproperty/getSystemInfo", JSON.stringify({keys: ["UHD"]}))
  }
} catch (e) { console.warn("the screen", e) }

if (/web0s|webos|tizen/i.test(navigator.userAgent)) HTMLMediaElement.prototype.canPlayType = function (type: string) {
  return answers.call(this, type) || (/matroska/.test(type) ? answers.call(this, type.replace("x-matroska", "mp4")) : "")
}
export {}
