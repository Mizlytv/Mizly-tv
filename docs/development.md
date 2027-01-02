# Working on Mizly for LG, Samsung, Vizio and Xbox

- `src/boot.ts`: starts Mizly's own server part, a Go program built as WebAssembly, and lets the page's calls end up there
- `src/files.ts`: the few files it keeps, in the TV's storage
- `src/keys.ts`, `src/plays.ts`: the remote's own keys, and what the TV plays
- `src/samsung.ts`: on a Samsung, films play in the TV's own player, AVPlay, which takes the original file with its 4K, HDR and Dolby sound
- `src/old.ts`: what older TVs' browsers lack
- `build.mjs`: takes Mizly's own pages, for older browsers and twice the size, because these TVs say 1920 by 1080 where Android says 960 by 540
- `pack.mjs`: makes the files to install
- `samsung-sign.sh`: signs the Samsung app. On `main`, GitHub does that with the secrets `SAMSUNG_CERT`, which is `author.p12` in base64, and `SAMSUNG_PASSWORD`. A new version in `package.json` then becomes a release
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
