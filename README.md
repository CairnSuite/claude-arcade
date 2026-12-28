# Claude Arcade

Four small, cozy games for your phone or computer, made by Aidan Allman with Claude.

**[Play them in your browser](https://aidanallman.github.io/claude-arcade/)**

| [Soft Green](https://aidanallman.github.io/claude-arcade/soft-green/) | [Night Plow](https://aidanallman.github.io/claude-arcade/night-plow/) | [Afterglow](https://aidanallman.github.io/claude-arcade/afterglow/) | [Pocket Planet](https://aidanallman.github.io/claude-arcade/pocket-planet/) |
|---|---|---|---|
| <img src="media/soft-green.jpg" width="200" alt="Soft Green"> | <img src="media/night-plow.jpg" width="200" alt="Night Plow"> | <img src="media/afterglow.jpg" width="200" alt="Afterglow"> | <img src="media/pocket-planet.jpg" width="200" alt="Pocket Planet"> |

- **Soft Green**: mini golf with no club. Press and pull the lawn like a blanket to roll a sleepy ball home to bed.
- **Night Plow**: drive a small snowplow through a sleeping town and light up a home with every street you open.
- **Afterglow**: draw loops with your tail lights in a dark parking lot, and everything inside them wakes and blooms.
- **Pocket Planet**: slingshot squishy rocks around a clay planet and watch it grow seas, forests and tiny residents.

Every game has a how-to screen, saves your progress on your device, and has something new each day.

## Run them on your computer

You need [Node](https://nodejs.org) 18 or newer. There is nothing else to install.

```bash
git clone https://github.com/aidanallman/claude-arcade.git
cd claude-arcade
npm start
```

Open http://localhost:4100. To play on your phone, join the same Wi-Fi and open the phone address it prints.

## Run them in Expo Go

1. Install [Expo Go](https://expo.dev/go) on your phone.
2. On your computer, from the `claude-arcade` folder:

```bash
cd phone-app
npm install
npm start
```

3. Join the same Wi-Fi, then scan the code: the Camera app on iPhone, or Expo Go on Android.

## Change a game

Each game lives in its own folder as plain JavaScript. Edit a file and refresh the page.

To put your changes in the phone app, build the game, then copy it over:

```bash
cd soft-green && npm run build
cd ../phone-app && npm run sync
```

Night Plow needs `npm install` once before its first build. `sync` copies all four games, so build each of them once first.

## License

MIT, see [LICENSE](LICENSE). Night Plow includes [three.js](night-plow/vendor/three-LICENSE) (MIT) and the [Overpass](night-plow/fonts/overpass-LICENSE) font (SIL Open Font License). The phone app started from [Expo's template](phone-app/LICENSE-expo-template) (MIT).

This is an independent project. It is not an Anthropic product.
