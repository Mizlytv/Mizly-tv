// Makes the files to install, in release/: an .ipk for LG, a .wgt for Samsung, and a folder to put on a web server for Vizio.
import {execFileSync} from "node:child_process"
import {cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync} from "node:fs"
import {join} from "node:path"
const size = folder => readdirSync(folder, {recursive: true, withFileTypes: true}).reduce((n, f) => n + (f.isFile() ? statSync(join(f.parentPath, f.name)).size : 0), 0)
const run = (what, args, cwd) => execFileSync(what, args, {cwd, stdio: "inherit"})
rmSync("release", {recursive: true, force: true}); mkdirSync("release")
for (const tv of ["webos", "tizen"]) { cpSync("dist", `release/${tv}`, {recursive: true}); cpSync(tv, `release/${tv}`, {recursive: true}) }
// Only a Samsung has this file, which brings its own player.
writeFileSync("release/tizen/index.html", readFileSync("release/tizen/index.html", "utf8").replace("<script", '<script src="$WEBAPIS/webapis/webapis.js"></script>\n<script'))
// LG's Full HD TVs show apps at 1280 by 720, and its store wants a file of its own for them. Every size is two thirds there.
cpSync("release/webos", "release/webos-hd", {recursive: true})
writeFileSync("release/webos-hd/style.css", readFileSync("release/webos-hd/style.css", "utf8").replace(/(\d*\.?\d+)px/g, (_, n) => +(n * 2 / 3).toFixed(3) + "px").replace(/font-size: ?200%/, "font-size:133.3333%"))
writeFileSync("release/webos-hd/appinfo.json", readFileSync("release/webos-hd/appinfo.json", "utf8").replace("1920x1080", "1280x720"))
// LG's own tool does the same: a Debian package with the app in /usr/palm.
const app = JSON.parse(readFileSync("webos/appinfo.json", "utf8"))
for (const [from, name] of [["webos", "lg"], ["webos-hd", "lg-full-hd"]]) {
  const to = `release/ipk-${name}`, tar = (file, ...what) => run("tar", ["--owner=0", "--group=0", "--numeric-owner", "-czf", file, ...what], to)
  mkdirSync(`${to}/usr/palm/applications`, {recursive: true}); mkdirSync(`${to}/usr/palm/packages/${app.id}`, {recursive: true})
  cpSync(`release/${from}`, `${to}/usr/palm/applications/${app.id}`, {recursive: true})
  writeFileSync(`${to}/usr/palm/packages/${app.id}/packageinfo.json`, JSON.stringify({id: app.id, version: app.version, app: app.id}, null, 2) + "\n")
  writeFileSync(`${to}/debian-binary`, "2.0\n")
  writeFileSync(`${to}/control`, `Package: ${app.id}\nVersion: ${app.version}\nSection: misc\nPriority: optional\nArchitecture: all\nInstalled-Size: ${size(`release/${from}`)}\nMaintainer: Mizly\nDescription: ${app.title}\nwebOS-Package-Format-Version: 2\nwebOS-Packager-Version: x.y.x\n`)
  tar("control.tar.gz", "control"); tar("data.tar.gz", "usr")
  run("ar", ["rcD", `../Mizly-${name}-${app.version}.ipk`, "debian-binary", "control.tar.gz", "data.tar.gz"], to)
}
run("zip", ["-qr9", `../Mizly-samsung-${app.version}.wgt`, "."], "release/tizen")
cpSync("dist", "release/vizio", {recursive: true})
