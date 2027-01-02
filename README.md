<div align="center">

# Mizly for LG, Samsung and Vizio TVs, and Xbox

Your Plex, Jellyfin, Emby and Silo in one app on your TV.<br>Without an account and without a server.

[How to install it](#install) · [mizly.org](https://mizly.org) · [All the apps](https://github.com/Mizlytv) · [Report a problem](https://github.com/Mizlytv/Mizly/issues/new)

<img src="docs/app.webp" width="880" alt="Mizly on a TV: a film with its picture, and a row that the remote is on">

</div>

> [!NOTE]
> These are first versions that haven't been on a real TV or Xbox yet, and they aren't in the stores. Do you have an Android TV, Fire TV or Roku? Those apps are [ready](https://github.com/Mizlytv).

## Install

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

1. Make a developer account at [Microsoft's Partner Center](https://partner.microsoft.com/dashboard), and install **Xbox Dev Mode** from the Xbox's store. It switches the Xbox to Developer Mode, and back.
2. In Dev Home on the Xbox, turn on remote access. It shows an address to open on a computer.
3. There, choose **Add**, pick `Mizly-xbox.msix`, and add the other files from the folder as its dependencies.
4. In Dev Home, open Mizly's details and set its type to **App**.

- Films play in the Xbox's own player, as the untouched file. What it can't open, such as DTS or TrueHD sound, your media server converts.
- The stick or arrows move, **A** is OK, **B** goes back, **Menu** plays and pauses, and **LB** and **RB** skip. Hold A on a title for more.
- It finds Plex, Jellyfin and Emby on your network. For Silo, type the address.

[Working on these apps](docs/development.md)

## License

Mizly doesn't come with any films, and isn't made or endorsed by Plex, Jellyfin, Emby or Silo.

[MIT](LICENSE)
