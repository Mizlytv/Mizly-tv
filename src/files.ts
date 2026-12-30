// The few files that Mizly keeps, in the TV's own storage. Mizly is a Go program, and in a page Go asks for files the way Node does.
type Done = (wrong: Error | null, got?: unknown) => void
const KEPT = "mizly:", files = new Map<string, Uint8Array>(), open = new Map<number, {name: string, at: number, dirty: boolean}>()
let next = 100

const text = (b: Uint8Array) => { let s = ""; for (const n of b) s += String.fromCharCode(n); return btoa(s) }
for (let n = 0; n < localStorage.length; n++) {
  const key = localStorage.key(n)!
  if (key.startsWith(KEPT)) files.set(key.slice(KEPT.length), Uint8Array.from(atob(localStorage.getItem(key)!), c => c.charCodeAt(0)))
}
/** Writes a file to the TV, but not the new pages, which are too big for that and come again by themselves. */
const keep = (name: string) => { const data = files.get(name); if (data && data.length < 1e6 && !name.endsWith(".new")) localStorage.setItem(KEPT + name, text(data)); else localStorage.removeItem(KEPT + name) }

const wrong = (code: string) => Object.assign(new Error(code), {code})
const folder = (name: string) => name === "/" || name === "/mizly"
const about = (size: number, isFolder: boolean) => ({dev: 0, ino: 0, mode: isFolder ? 0o40700 : 0o100600, nlink: 1, uid: 0, gid: 0, rdev: 0, size, blksize: 4096, blocks: 0, atimeMs: 0, mtimeMs: 0, ctimeMs: 0, isDirectory: () => isFolder})
const stat = (name: string, done: Done) => folder(name) ? done(null, about(0, true)) : files.has(name) ? done(null, about(files.get(name)!.length, false)) : done(wrong("ENOENT"))
const fine = (...a: unknown[]) => (a[a.length - 1] as Done)(null)
const constants = {O_WRONLY: 1, O_RDWR: 2, O_CREAT: 64, O_TRUNC: 512, O_APPEND: 1024, O_EXCL: 128, O_DIRECTORY: 65536}

let line = ""
const say = (b: Uint8Array) => { line += new TextDecoder().decode(b); const all = line.split("\n"); line = all.pop()!; for (const l of all) console.log(l); return b.length }

export const fs = {
  constants, stat, lstat: stat, mkdir: fine, chmod: fine, fchmod: fine, chown: fine, fchown: fine, lchown: fine, utimes: fine,
  writeSync: (_: number, b: Uint8Array) => say(b),
  open(name: string, flags: number, _: number, done: Done) {
    if (!files.has(name) && !folder(name)) { if (!(flags & constants.O_CREAT)) return done(wrong("ENOENT")); files.set(name, new Uint8Array()) }
    if (flags & constants.O_TRUNC) files.set(name, new Uint8Array())
    open.set(++next, {name, at: 0, dirty: !!(flags & (constants.O_CREAT | constants.O_TRUNC))}); done(null, next)
  },
  fstat: (n: number, done: Done) => stat(open.get(n)?.name ?? "", done),
  read(n: number, to: Uint8Array, offset: number, length: number, place: number | null, done: Done) {
    const f = open.get(n); if (!f) return done(wrong("EBADF"))
    const from = place ?? f.at, part = files.get(f.name)!.subarray(from, from + length)
    to.set(part, offset); if (place === null) f.at += part.length
    done(null, part.length)
  },
  write(n: number, from: Uint8Array, offset: number, length: number, place: number | null, done: Done) {
    if (n < 3) return done(null, say(from.subarray(offset, offset + length)))
    const f = open.get(n); if (!f) return done(wrong("EBADF"))
    const at = place ?? f.at, old = files.get(f.name)!, now = new Uint8Array(Math.max(old.length, at + length))
    now.set(old); now.set(from.subarray(offset, offset + length), at); files.set(f.name, now); f.dirty = true
    if (place === null) f.at += length
    done(null, length)
  },
  fsync: fine,
  close(n: number, done: Done) { const f = open.get(n); open.delete(n); try { if (f?.dirty && files.has(f.name)) keep(f.name) } catch { return done(wrong("ENOSPC")) } done(null) },
  rename(from: string, to: string, done: Done) {
    if (!files.has(from)) return done(wrong("ENOENT"))
    files.set(to, files.get(from)!); files.delete(from)
    try { keep(to); keep(from) } catch { return done(wrong("ENOSPC")) } done(null)
  },
  unlink(name: string, done: Done) { if (!files.delete(name)) return done(wrong("ENOENT")); keep(name); done(null) },
  rmdir: fine, readdir: (_: string, done: Done) => done(null, []), truncate: fine, ftruncate: fine, link: fine, symlink: fine, readlink: (_: string, done: Done) => done(wrong("EINVAL")),
}
