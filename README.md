# Mizly for LG, Samsung and Vizio TVs, and Xbox

[Mizly](https://github.com/Mizlytv/Mizly) on a TV: your Plex, Jellyfin, Emby and Silo on one shelf. It needs no server. Mizly itself runs inside the app, and the sign-ins to your media servers stay on the TV.

**This is a first version that hasn't been on a real TV yet.** It's tested in Chrome 88 and newer, with only the remote's keys.

| TV | System | File | How to install it for now |
|---|---|---|---|
| LG, from 2022 | webOS 22 | `Mizly-lg-(version).ipk` | Developer Mode on the TV, then LG's [webOS CLI](https://webostv.developer.lge.com/develop/tools/cli-installation) or Dev Manager |
| Samsung, from 2022 | Tizen 6.5 | `Mizly-samsung-(version).wgt` | Developer Mode on the TV. The file isn't signed yet: Samsung wants a certificate that names your TV, made in Tizen Studio |
| Vizio | Vizio OS | the folder `vizio` | Vizio TVs open apps from a web address, so it has to be on a server, and Vizio has to approve it |
| Xbox One, Series S and X | Xbox | `Mizly-xbox` (a folder) | See [Xbox](#xbox) |

LG's Developer Mode ends after some hours, and then the app has to be installed again unless you extend it. Store versions come later.

## Good to know

- Films play in the TV's own player. What the TV can't open, such as DTS sound on many, your media server converts.
- Arrows and OK move around, Back goes back, and play, pause, rewind and fast forward work in a film.
- On a Vizio, only servers with a secure address (https) work, because the app comes from one.
- The app can't look for servers on your network by itself, so you type the address or connect Plex.

## Xbox

**A first version that hasn't been on a real Xbox yet.** It's tested on a Windows computer, which opens the same app.

1. Make a developer account at [Microsoft's Partner Center](https://partner.microsoft.com/dashboard), and install **Xbox Dev Mode** from the Xbox's store. It switches the Xbox to Developer Mode, and back.
2. In Dev Home on the Xbox, turn on remote access. It shows an address to open on a computer.
3. There, choose **Add**, pick `Mizly-xbox.msix`, and add the other files from the folder as its dependencies.
4. In Dev Home, open Mizly's details and set its type to **App**.

- Films play in the Xbox's own player, as the untouched file. What it can't open, such as DTS or TrueHD sound, your media server converts.
- The stick or arrows move, **A** is OK, **B** goes back, **Menu** plays and pauses, and **LB** and **RB** skip. Hold A on a title for more.
- It finds Plex, Jellyfin and Emby on your network. For Silo, type the address.

## How it works

- `src/boot.ts`: starts Mizly's own server part, a Go program built as WebAssembly, and lets the page's calls end up there
- `src/files.ts`: the few files it keeps, in the TV's storage
- `src/keys.ts`, `src/plays.ts`: the remote's own keys, and what the TV plays
- `samsung-sign.sh`: signs the Samsung app. On `main`, GitHub does that with the secrets `SAMSUNG_CERT`, which is `author.p12` in base64, and `SAMSUNG_PASSWORD`. A new version in `package.json` then becomes a release
- `src/samsung.ts`: on a Samsung, films play in the TV's own player, AVPlay, which takes the original file with its 4K, HDR and Dolby sound
- `src/old.ts`: what older TVs' browsers lack
- `build.mjs`: takes Mizly's own pages, for older browsers and twice the size, because these TVs say 1920 by 1080 where Android says 960 by 540
- `pack.mjs`: makes the files to install
- `src/xbox.ts`, `xbox/`: the Xbox app. `Files.cs` gives the pages and asks the media servers, `Film.cs` plays, `Pad.cs` reads the controller, `Near.cs` looks for servers. The pages and the app
  talk the way they do in the Android app. Building it takes Windows: `xbox/build.ps1`, after `npm run build`

```sh
npm ci
npm run mizly   # gets Mizly and builds its server part (needs Go)
npm run build
npm test
npm run pack    # in release/
```

`MIZLY` in `package.json` says which Mizly goes in.

## License

[MIT](LICENSE)
