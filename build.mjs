// Makes the app's files in dist/: Mizly's own pages, for the older browsers in TVs, and what runs Mizly inside them.
import {build, transform} from "esbuild"
import {cpSync, mkdirSync, readFileSync, rmSync, writeFileSync} from "node:fs"
const MIZLY = "mizly", target = "chrome85"
rmSync("dist", {recursive: true, force: true}); mkdirSync("dist/lib", {recursive: true})
await build({entryPoints: ["src/boot.ts"], bundle: true, format: "iife", target, outfile: "dist/boot.js"})
let page = readFileSync(`${MIZLY}/web/index.html`, "utf8")
const scripts = [...page.matchAll(/<script src="\/([^"]+)"><\/script>\n/g)].map(m => m[1])
for (const f of scripts) f.startsWith("lib/") ? cpSync(`${MIZLY}/web/${f}`, `dist/${f}`) : writeFileSync(`dist/${f}`, (await transform(readFileSync(`${MIZLY}/web/${f}`, "utf8"), {target})).code)
// The pages are laid out for a TV of 960 by 540, as on Android. LG's and Samsung's say 1920 by 1080, so every size is doubled.
const twice = css => css.replace(/(\d*\.?\d+)px/g, (_, n) => n * 2 + "px") + `html{font-size:200%}
@supports not (aspect-ratio:1){.art{height:0;padding-bottom:150%;position:relative}.wide .art{padding-bottom:56.25%}.art>img,.art>span{position:absolute;top:0;left:0;width:100%;height:100%}}`
writeFileSync("dist/style.css", (await transform(twice(readFileSync(`${MIZLY}/web/style.css`, "utf8")), {target, loader: "css"})).code.replaceAll("url(/", "url("))
for (const f of ["font.woff2", "icon.svg"]) cpSync(`${MIZLY}/web/${f}`, `dist/${f}`)
page = page.replace(/<script src="\/lib/, `<script src="wasm_exec.js"></script>\n<script src="boot.js"></script>\n$&`).replaceAll(/(src|href)="\//g, '$1="')
writeFileSync("dist/index.html", page)
for (const f of ["wasm_exec.js", "mizly.wasm"]) cpSync("go/" + f, "dist/" + f)
