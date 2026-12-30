// What the TV plays. Its video element hands files to the TV's own player, which opens MKV and Dolby Digital, but the browser around it doesn't always say so.
const answers = HTMLMediaElement.prototype.canPlayType
if (/web0s|webos|tizen/i.test(navigator.userAgent)) HTMLMediaElement.prototype.canPlayType = function (type: string) {
  return answers.call(this, type) || (/matroska/.test(type) ? answers.call(this, type.replace("x-matroska", "mp4")) : "")
}
export {}
