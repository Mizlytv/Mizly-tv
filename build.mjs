// Makes the app's files in dist/: Mizly's own pages, for the older browsers in TVs, and what runs Mizly inside them.
// "node build.mjs xbox" makes them for Xbox, in dist-xbox/. It has a new browser, and says 960 by 540 itself.
import {build, transform} from "esbuild"
import {cpSync, mkdirSync, readFileSync, rmSync, writeFileSync} from "node:fs"
const XBOX = process.argv[2] === "xbox", OUT = XBOX ? "dist-xbox" : "dist", MIZLY = "mizly", target = XBOX ? "chrome115" : "chrome85"
rmSync(OUT, {recursive: true, force: true}); mkdirSync(OUT + "/lib", {recursive: true})
await build({entryPoints: [XBOX ? "src/xbox.ts" : "src/boot.ts"], bundle: true, format: "iife", target, outfile: OUT + "/boot.js"})
let page = readFileSync(`${MIZLY}/server/web/index.html`, "utf8").replace('<script id="hls" async ', "<script ")   // here it lies next to the page, so nothing waits for it
const scripts = [...page.matchAll(/<script src="\/([^"]+)"><\/script>\n/g)].map(m => m[1])
for (const f of scripts) f.startsWith("lib/") ? cpSync(`${MIZLY}/server/web/${f}`, `${OUT}/${f}`) : writeFileSync(`${OUT}/${f}`, (await transform(readFileSync(`${MIZLY}/server/web/${f}`, "utf8").replaceAll('"ExoPlayer"', XBOX ? '"Xbox"' : '"Samsung"'), {target})).code)
// The pages are laid out for a TV of 960 by 540, as on Android. LG's and Samsung's say 1920 by 1080, so every size is doubled.
const twice = css => css.replace(/(\d*\.?\d+)px/g, (_, n) => n * 2 + "px") + `html{font-size:200%}
@supports not (aspect-ratio:1){.art{height:0;padding-bottom:150%;position:relative}.wide .art{padding-bottom:56.25%}.art>img,.art>span{position:absolute;top:0;left:0;width:100%;height:100%}}
dialog{height:fit-content;align-content:start}
[data-tv] #stats:not([hidden]){top:176px;left:96px;max-width:calc(100% - 192px)}
#words{position:absolute;left:5%;right:5%;bottom:8%;text-align:center;white-space:pre-line;font-size:52px;line-height:1.3;color:#fff;text-shadow:0 0 6px #000,0 0 6px #000,0 3px 6px #000;pointer-events:none}#player:not(.quiet) #words{bottom:27%}
@supports not (accent-color:auto){[data-tv] :focus,[data-tv] .card:focus .art{outline:0;box-shadow:0 0 0 8px var(--ground),0 0 0 14px #fff}[data-tv] .card:focus{box-shadow:none}}`   // before Chrome 94 an outline has square corners
/** One selector for each that :is() stands for, which came with Chrome 88. */
const spread = selector => {
  const from = selector.indexOf(":is("), parts = [""]
  if (from < 0) return selector
  let deep = 1, at = from + 4
  for (; deep; at++) { const c = selector[at]; deep += c === "(" ? 1 : c === ")" ? -1 : 0; if (c === "," && deep === 1) parts.push(""); else if (deep) parts[parts.length - 1] += c }
  return parts.map(p => spread(selector.slice(0, from) + p + selector.slice(at))).join(",")
}
/** The same looks in words that Chrome 85 to 94 knows, which Samsung's TVs of 2022 and 2023 have. A blur shows as a black square over a film there, so none. */
const mixes = new Set()
/** What one of the names for a mixed color is, from the numbers of the theme's color and of the poster's. */
const mixOf = (name, ground, glow) => {
  const [, kind, n] = name.match(/^--([a-z]+)(\d+)$/), to = (from, part) => ground.map((c, i) => Math.round(c + (from[i] - c) * part))
  return kind === "white" ? `rgb(${to([255, 255, 255], n / 100)})` : kind === "glow" ? `rgb(${to(glow, n / 100)})` : `rgba(${kind === "rail" ? to([0, 0, 0], .35) : ground},${n / 100})`
}
const older = css => {
  const parts = hex => (hex.length === 4 ? [...hex.slice(1)].map(c => c + c) : hex.slice(1).match(/../g)).map(c => parseInt(c, 16)), named = name => (mixes.add(name), `var(${name})`)
  css = css.replace(/color-mix\(in srgb,var\(--ground\),#fff (\d+)%\)/g, (_, n) => named(`--white${n}`)).replace(/color-mix\(in srgb,var\(--ground\) (\d+)%,transparent\)/g, (_, n) => named(`--solid${n}`))
    .replace(/color-mix\(in srgb,var\(--rail\) (\d+)%,transparent\)/g, (_, n) => named(`--rail${n}`)).replace(/color-mix\(in srgb,var\(--glow\) (\d+)%,var\(--ground\)\)/g, (_, n) => named(`--glow${n}`))
    .replace(/--ground:(#\w+)/g, (all, hex) => all + [...mixes].map(name => `;${name}:${mixOf(name, parts(hex), [38, 38, 43])}`).join(""))
    .replace(/([{;])(translate|rotate|scale):([^;}]+)/g, (_, before, how, to) => `${before}transform:${to === "none" ? to : `${how}(${to.trim().replace(/\s+/g, ",")})`}`)
    .replace(/(transition:[^;}]*?)\b(translate|rotate|scale)\b/g, "$1transform").replace(/(-webkit-)?backdrop-filter:[^;}]+;?/g, "").replace(/([\d.]+)dvh/g, "$1vh")
    .replace(/:not\(([^()]*,[^()]*)\)/g, (_, all) => all.split(",").map(one => `:not(${one})`).join("")).replace(/[^{}]*:is\([^{}]*(?=\{)/g, spread)
    .replace("[data-own]:has(body.watching),", "[data-own].watching,")   // samsung.ts puts it there; one selector it doesn't know makes a browser drop the whole rule
  const left = css.match(/color-mix|:is\(|[{;](translate|rotate|scale):/)
  if (left) throw Error(`TVs don't know ${left[0]}`)
  return css
}
writeFileSync(OUT + "/style.css", (await transform((XBOX ? String : css => older(twice(css)))(readFileSync(`${MIZLY}/server/web/style.css`, "utf8")), {target, loader: "css"})).code.replaceAll("url(/", "url("))
writeFileSync(OUT + "/words.js", `window.mizlyWords = ${JSON.stringify(readFileSync(`${MIZLY}/server/web/lang.txt`, "utf8"))}\n` + readFileSync(OUT + "/words.js", "utf8"))   // a TV's app may not read a file of its own
// Those older ones can't mix the colors of a theme and a poster in their style sheet, so the page does it whenever one of the two changes.
if (!XBOX) writeFileSync(OUT + "/themes.js", readFileSync(OUT + "/themes.js", "utf8") + `
;{ const s = document.documentElement.style, mixOf = ${mixOf}
const mix = () => { const now = getComputedStyle(document.documentElement), ground = now.getPropertyValue("--ground").trim(), glow = (now.getPropertyValue("--glow").match(/\\d+/g) || [38, 38, 43]).slice(0, 3).map(Number)
  for (const name of ${JSON.stringify([...mixes])}) set.call(s, name, mixOf(name, [1, 3, 5].map(n => parseInt(ground.slice(n, n + 2), 16)), glow)) }
const {setProperty: set, removeProperty: remove} = s, tells = name => name === "--ground" || name === "--glow"
s.setProperty = (name, ...rest) => { set.call(s, name, ...rest); if (tells(name)) mix() }
s.removeProperty = name => { const was = remove.call(s, name); if (tells(name)) mix(); return was }
applyPrefs() }`)
for (const f of ["font.woff2", "icon.svg"]) cpSync(`${MIZLY}/server/web/${f}`, `${OUT}/${f}`)
page = page.replace(/<script src="\/lib/, `<script src="wasm_exec.js"></script>\n<script src="boot.js"></script>\n$&`).replaceAll(/(src|href)="\//g, '$1="')
writeFileSync(OUT + "/index.html", page)
for (const f of ["wasm_exec.js", "mizly.wasm"]) cpSync("go/" + f, `${OUT}/${f}`)
