# Diaton

**Key and BPM for people who mix**, as a [Spicetify](https://spicetify.app) extension: key and tempo in
every Spotify track row, a scale popover on each key, a key and tempo filter, a set builder that
exports to Rekordbox, and optional lossless downloads through a bridge you run yourself.

![Diaton's key popover open on a playlist](crate/img/popover.png)

## Install

Search for **Diaton** in the Spicetify Marketplace, or download `diaton.js` from the
[latest release](https://github.com/akarm13/spicetify-extensions/releases/latest) and run:

```sh
spicetify config extensions diaton.js
spicetify apply
```

Everything about using it is in **[crate/README.md](crate/README.md)**.

## This repository

```
manifest.json         Spicetify Marketplace entry
crate/                the extension (it was called Crate up to 3.1.0)
├── src/              source (TypeScript, built with Spicetify Creator)
├── test/             node:test unit tests
├── showcase/         renders the screenshots from the real components
├── bridge/           the download helper and remote bridge (Python)
├── img/              screenshots and the Marketplace preview
└── docs/             design system, bridge setup, harmonic-mixing notes
```

```sh
cd crate
npm ci
npm test && npm run typecheck
python3 -m unittest discover -s bridge -p 'test_*.py'
npm run build-local   # -> crate/dist/diaton.js
```

Releases are cut by pushing a `v*` tag that matches `crate/package.json`. The release workflow
publishes `diaton.js` as a release asset and to the `dist` branch, which is what the Marketplace
loads.

| Document                                                       | Contents                                                 |
| -------------------------------------------------------------- | -------------------------------------------------------- |
| [crate/docs/DESIGN.md](crate/docs/DESIGN.md)                   | Design system: principles, tokens, contrast guarantee    |
| [crate/docs/HELPER.md](crate/docs/HELPER.md)                   | Setting up downloads with the local helper               |
| [crate/docs/BRIDGE.md](crate/docs/BRIDGE.md)                   | Running downloads on another machine, and the HTTP API   |
| [crate/docs/HARMONIC-MIXING.md](crate/docs/HARMONIC-MIXING.md) | How far to trust harmonic mixing, and Spotify's key data |
| [crate/CHANGELOG.md](crate/CHANGELOG.md)                       | Release notes                                            |

## Credentials

The local helper needs no credentials in Diaton at all. A remote bridge's URL and token live in
Diaton's own settings, in Spicetify's local storage. The Tidal session stays in tiddl's own file on
whichever machine runs the downloads; nothing secret is committed.

## License

MIT. See [LICENSE](LICENSE).
