# The Last Index for Meta Quest 3

This folder ports the visionOS game to Quest 3 as a WebXR app. It runs in the Meta Quest Browser as a full immersive-vr session, with the same four chambers, crossings, water, writing, art and sound. It also runs on a computer screen with a mouse.

The port reuses the original assets directly. Vite serves `../Game/Resources`, so the textures, baked lighting and audio are the same files the visionOS app ships. The procedural architecture is a line-for-line TypeScript port of the Swift generators. The tests check that every lit layer produces exactly the vertex counts recorded in the baked lightmaps.

## Play on a Quest 3

You need Node 22.12 or later on a computer on the same Wi-Fi network as the headset.

```sh
cd Quest
npm install
npm run dev
```

1. Vite prints a **Network** address, such as `https://192.168.1.20:5173`. Open it in the Meta Quest Browser.
2. The development server uses a self-signed certificate because WebXR requires HTTPS. Choose **Advanced → Proceed** once.
3. Face the direction you want the table to appear, then choose **Begin passage**. You can stay seated or standing in one place.

To play without a computer, run `npm run build` and upload `dist/` to any HTTPS static host. In the Quest Browser, open the page menu and choose **Install** to add it to your app library. The game needs the host to be reachable when it loads.

## At the table

| visionOS | Quest 3 controllers | Quest 3 hands |
| --- | --- | --- |
| Look and pinch an object, then move your hand | Point and hold the trigger, then move | Point and pinch, then move |
| Two-handed pinch to stretch or compress | Flick the thumbstick up or down while holding | Pinch with the other hand and stretch |
| Tap a label, the book, the crystal or the arch | Point and pull the trigger | Point and pinch |
| Pause → Recenter | Pause → Recenter, or hold the Meta button | Pause → Recenter |

The **−** and **+** buttons on the console also change scale. The water rooms read each index fingertip when you use hand tracking, so you can stir the surface as on visionOS. To leave, choose **Pause → Return to title** or press the Meta button.

## On a computer

Open the page in a desktop browser without WebXR, then choose **Begin passage**. Drag to look around and click to use controls. Drag an object to carry it and scroll to resize it. Press Esc to pause.

During development, add `?emulate` to the address to run an emulated Quest 3 with Meta's [Immersive Web Emulation Runtime](https://github.com/meta-quest/immersive-web-emulation-runtime). This exercises the headset code path, including controllers and hand input, in a desktop browser. It is only included in development builds.

## Commands

```sh
npm test          # rules, water contact, grip and lightmap geometry checks
npm run build     # type-check and build dist/
npm run preview   # serve dist/ over HTTPS on the local network
npm run lightmaps # re-encode the baked UV maps after running Scripts/bake.sh (Mac only)
```

After you rebake lighting with `Scripts/bake.sh`, run `npm run lightmaps`. Browsers can't decode the LZFSE `.uvmap` files, so this script re-encodes them as gzip files in `lightmaps/`.

## Layout

- [src/engine](src/engine) holds the puzzle rules, writing, grip and water contact logic, ported from `Game/Engine`.
- [src/world](src/world) builds the rooms, water and passage corridor, ported from `Game/World`. A web worker builds each room so a crossing never stalls the headset.
- [src/ui](src/ui) draws the console, folio and labels on canvas panels in 3D, in place of the SwiftUI attachments.
- [src/stage.ts](src/stage.ts) runs the WebXR session, recentering, controller, hand and mouse input, and room handoff.
- [src/main.ts](src/main.ts) is the title page that the Quest Browser shows before the immersive session.

## Differences from visionOS

- On visionOS, gaze targets objects. On Quest, a controller or hand ray does the targeting.
- Audio is spatialized with Web Audio HRTF panning, without RealityKit's room reverb.
- The console and folio are canvas textures instead of SwiftUI views. Their text uses the headset's serif and sans-serif system fonts.
- Progress saves in the browser's local storage for the site you play from.
