// A stand-in for Jellyfin, with one film.
import {createServer} from "node:http"
import {execFileSync} from "node:child_process"
import {existsSync, readFileSync} from "node:fs"
const film = {Id: "f1", Type: "Movie", Name: "Harbor Lights", ProductionYear: 2021, RunTimeTicks: 1e8, ImageTags: {Primary: "x"}, UserData: {}, Trickplay: {f1: {320: {Width: 320, Height: 180, TileWidth: 2, TileHeight: 2, ThumbnailCount: 10, Interval: 1000}}}, MediaSources: [{Id: "f1", Container: "mp4", SupportsDirectPlay: true, MediaStreams: [{Type: "Video", Codec: "h264", Width: 640, Height: 360, Index: 0}]}]}
if (!existsSync("test/film.mp4")) execFileSync("ffmpeg", "-v error -f lavfi -i testsrc=s=640x360:r=24 -f lavfi -i sine=440 -t 10 -c:v libx264 -pix_fmt yuv420p -g 24 -c:a aac -movflags +faststart test/film.mp4".split(" "))
export const asked = [], movie = readFileSync("test/film.mp4")
/** open: whether it lets any web page ask it things. looks: whether it has small pictures to skip by. */
export async function jellyfin({open = true, host = "127.0.0.1", port = 0, film: other, looks = false} = {}) {
if (!looks) delete film.Trickplay
else if (!existsSync("test/tile.jpg")) execFileSync("ffmpeg", "-v error -f lavfi -i testsrc=s=640x360 -frames:v 1 test/tile.jpg".split(" "))   // not on Windows, which has no ffmpeg
Object.assign(film.MediaSources[0], other)
const server = createServer((q, r) => {
  const at = new URL(q.url, "http://x").pathname.toLowerCase(); asked.push(q.method + " " + at)
  if (open) { r.setHeader("Access-Control-Allow-Origin", "*"); r.setHeader("Access-Control-Allow-Headers", "*") } if (q.method === "OPTIONS") return r.writeHead(204).end()
  const say = o => { r.setHeader("Content-Type", "application/json"); r.end(JSON.stringify(o)) }
  if (/\.(mp4|mkv)$|\/stream$|\/stream\./.test(at)) { const [, from] = q.headers.range?.match(/bytes=(\d+)-/) ?? [], n = Number(from ?? 0); r.writeHead(from ? 206 : 200, {"Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Content-Length": movie.length - n, ...(from && {"Content-Range": `bytes ${n}-${movie.length - 1}/${movie.length}`})}); return r.end(movie.subarray(n)) }
  if (at.includes("/trickplay/320/")) { r.setHeader("Content-Type", "image/jpeg"); return r.end(readFileSync("test/tile.jpg")) }
  if (at.endsWith("/logo")) return r.writeHead(404).end()
  if (at.includes("/images/")) { r.setHeader("Content-Type", "image/jpeg"); return r.end(Buffer.from("/9j/4AAQSkZJRgABAgAAAQABAAD//gAQTGF2YzYwLjMxLjEwMgD/2wBDAAgEBAQEBAUFBQUFBQYGBgYGBgYGBgYGBgYHBwcICAgHBwcGBgcHCAgICAkJCQgICAgJCQoKCgwMCwsODg4RERT/xABMAAEBAAAAAAAAAAAAAAAAAAAABQEBAQAAAAAAAAAAAAAAAAAAAAYQAQAAAAAAAAAAAAAAAAAAAAARAQAAAAAAAAAAAAAAAAAAAAD/wAARCAFUAlgDASIAAhEAAxEA/9oADAMBAAIRAxEAPwC4AmVuAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//2Q==", "base64")) }
  if (at === "/system/info/public") return say({ServerName: "Den", Version: "10.11", Id: "a".repeat(32)})
  if (at === "/users/authenticatebyname") return say({AccessToken: "secret-token", User: {Id: "u1", Name: "jake"}, ServerVersion: "10.11", Id: "a".repeat(32)})
  if (at.endsWith("/views") || at === "/userviews") return say({Items: [{Id: "l1", Name: "Movies", CollectionType: "movies"}]})
  if (at.endsWith("/playbackinfo")) return say({PlaySessionId: "p", MediaSources: film.MediaSources})
  if (/\/items\/f1$/.test(at)) return say(film)
  if (at.endsWith("/latest")) return say([film])
  if (/items/.test(at)) return say({Items: [film], TotalRecordCount: 1})
  say({Items: []})
}).listen(port, host)
await new Promise(ok => server.once("listening", ok))
return {address: `127.0.0.1:${server.address().port}`, close: () => server.close()}
}
