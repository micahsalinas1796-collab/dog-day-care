# Willa

A gorilla horror heist that runs in the browser: VR headset, computer or phone. Every character is a gorilla.

Find gold in a dark bunker, carry it to the crusher, hit the quota and ride the elevator out. The map is new every night. There is also a mode where you play the monster.

## Run it

    bun install
    bun run dev            # http://localhost:3000
    bun run build          # normal build in dist/
    bun run build:single   # one HTML file in dist/single/willa.html

VR (WebXR) and the optional microphone need the page to be served over HTTPS.

## Where things are

- `src/game/game.ts`: rules, player movement, VR arm-swing movement, headset panels
- `src/game/actors.ts`: monsters and crew
- `src/game/gorilla.ts`: sculpts and animates the gorillas in code
- `src/game/world.ts`: map generation, collision, pathfinding
- `src/game/net.ts`: live co-op over the Claude artifact `room` capability (host-run world, up to 6 players)
- `src/game/computer.ts`: lobby computer, fur colour and codes
- `src/audio/audio.ts`: all sound, synthesised; microphone loudness
- `src/App.tsx`: menus and on-screen display
