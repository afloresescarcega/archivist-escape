# The Last Index for Meta Quest 3

**[Play it in your headset's browser](https://afloresescarcega.github.io/archivist-escape/)**

This folder ports the visionOS game to Quest 3 as a WebXR app. It runs in the Meta Quest Browser as a full immersive-vr session, with the same four chambers, harder locks you work by hand, and the same crossings, water, writing, art and sound. It also runs on a computer screen with a mouse.

The port reuses the original assets directly. Vite serves `../Game/Resources`, so the textures, baked lighting and sound effects are the same files the visionOS app ships. The [music](#music) is new here. The procedural architecture is a line-for-line TypeScript port of the Swift generators. The tests check that every lit layer produces exactly the vertex counts recorded in the baked lightmaps.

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

To play without a computer, open the published link above. Every push to `main` that touches the game [rebuilds it for GitHub Pages](../.github/workflows/pages.yml). In the Quest Browser, open the page menu and choose **Install** to add it to your app library. The page must be reachable when the game loads.

### On Apple Vision Pro

The same link should open in Safari on visionOS 2 or later. Look at an object and pinch to take hold of it. Safari never tells a page where you're looking, so objects don't light up before you pinch. Allow hand tracking when Safari asks if you want to stir the water, touch residents or cup a hand to your ear. This has been tested only with simulated pinches, not on a headset.

## At the table

The rooms have no buttons or menus. You take hold of things and move them.

| To do this | With hands | With controllers |
| --- | --- | --- |
| Carry an object | Pinch it, near or far, and move | Point, hold the trigger and move |
| Change its scale | Pinch with the other hand and stretch | Flick the thumbstick, or stretch with both |
| Ring it | Shake it, or tap it while you hold it | Same |
| Turn the valve or the hourglass | Pinch, then circle your hand or roll your wrist | Same, with the trigger |
| Study something outside | Take the reading glass from under the book and hold it up to a window | Same |
| Open the book, carry crystal or pause seal | Pinch and pull it toward you | Same, or tip the controller down |
| Save a room | Carry the crystal from the arch to the brass cradle on your right | Same |
| Cross to the next room | Pull the open arch over you | Same |
| Put a page away | Grab it and toss it | Same |
| Hear a clue | Cup a hand to your ear, and again for more | Hold a controller to your ear |

A page of settings and the farewell still have a few controls, such as sound and **Recenter**. The seal at the near edge of the table opens the settings. To leave, choose **Return to title** there or press the Meta button.

## The machines

This version has harder rooms than the visionOS game. The rules are in [src/engine/archive.ts](src/engine/archive.ts) and [src/engine/hands.ts](src/engine/hands.ts).

- **Listening locks.** The Scriptorium, the Meridian and the Confluence show a row of rings above the right mount. Ring the object at each of those sizes, in the order the bead runs, to open the lock. Reversed gravity reverses the phrase.
- **The skipping valve.** The wheel in the water rooms cracks like a safe. Crank it until it skips, then turn back at once to catch the pin. Three catches in a row open the intake. Turn back too early and a pin slips. One full turn drains the room.
- **The gravity glass.** Turn the hourglass over to reverse gravity.
- **Charge that runs down.** The Meridian's spring and the Confluence's roof lock hold for 40 seconds. The ticking speeds up as they fade. The spring waits until you lift the weight off its plate. If you run out of time, wind it again.

## Play with it

These interactions exist only in this version so far.

- **Throw and catch.** Let go of an object mid-swing. It tumbles, rebounds where the fold begins and settles, and a mount that would accept it will catch it. Grab it again in flight if you're quick.
- **Meet the residents.** Twenty-four people linger as small lights, six to a room. Point at one to call it closer, then select or touch it. Some are out from the start. Others wait for a scale, high water, reversed gravity or a ring. They hum so you can find them by ear, and a third whisper at your ear hints at whoever is missing. Once a room's life support is on, everyone still hiding comes out, and the plaque on the table says where to look.
- **Conduct them.** Ring an object and the residents you've met sing back in the order you met them. Scale changes their octave and tempo. Reversed gravity runs the song backwards. A full room ends on a chord.
- **Look outside.** Each room's windows show something the game never explains. Hold the reading glass steady on it for a second and Archivist 07 logs what's there. Carry an object in your other hand and watch what the light across the water does. The fourth whisper at your ear says where to look.
- **Stir the water.** Select open water to send out a ripple. Controllers disturb the surface as fingertips do.

Controllers tick when you find something to use, and pulse when you lift, ring or greet. They click with each tooth of the valve and jump when it skips. The carry crystal keeps the tally of voices, and everyone you met is there at the end. They stay with you if you finish and begin again. **Start over** clears them. With **Reduce motion** on, objects don't fly and lights hold still, but ringing and singing still work.

## On a computer

Open the page in a desktop browser without WebXR, then choose **Begin passage**. Drag empty space to look around. Drag an object to carry it, scroll to resize it, let go mid-swing to throw it and click it in hand to ring it. Drag around the valve or the hourglass to turn it, and drag the book, the arch or the seal down to pull it. Hold Space to raise the reading glass at the pointer, press H to listen for a clue and Esc to pause.

During development, add `?emulate` to the address to run an emulated Quest 3 with Meta's [Immersive Web Emulation Runtime](https://github.com/meta-quest/immersive-web-emulation-runtime). This exercises the headset code path, including controllers and hand input, in a desktop browser. It is only included in development builds.

## Music

The title page, each room, the starting table and the place beyond the last door have their own piece, all built on one melody. The Scriptorium gives it to a clarinet and piano. In the Cistern, horns play it at half speed. The Meridian turns it upside down, then plays it backwards. The Confluence sets it against its own reflection, and it arrives whole at the end.

Four layers play over any room: `flood` for high water, `inverted` for reversed gravity, `tension` while a spring runs down and `sealed` once a room is saved. The music drops back while you read a page.

Every piece shares one tempo, key and 12-bar chord cycle, and they all run against one clock. A crossing fades between rooms on the same bar and chord. [src/engine/score.ts](src/engine/score.ts) picks the pieces and [src/music.ts](src/music.ts) plays them, keeping only the current room, its layers and the next room in memory.

GarageBand plays all the instruments. The files in [Scripts/Music](../Scripts/Music) open in it as MIDI, one track per part. To change the music, edit [score.py](../Scripts/Music/score.py) and run it from the repository root on a Mac with GarageBand installed, the screen unlocked and Accessibility access for your terminal. It takes about two minutes and leaves untitled projects in `~/Music/GarageBand`, which you can delete.

```sh
uv run --with numpy,scipy,soundfile,pyloudnorm,mido Scripts/Music/score.py
```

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
- [src/engine/vigil.ts](src/engine/vigil.ts) lists every sight outside the windows, and [src/world/outside.ts](src/world/outside.ts) builds them along with the final scene. The tests check that the architecture never hides one from the seat. Both files spoil the ending.
- [src/ui](src/ui) draws the plaque, folio and labels on canvas panels in 3D, in place of the SwiftUI attachments.
- [src/stage.ts](src/stage.ts) runs the WebXR session, recentering, controller, hand and mouse input, and room handoff.
- [src/main.ts](src/main.ts) is the title page that the Quest Browser shows before the immersive session.

## Differences from visionOS

- On visionOS, gaze targets objects. On Quest, a controller or hand ray does the targeting.
- The sights outside the windows, the reading glass and the place beyond the last door exist only in this version.
- The visionOS app plays one 40-second loop everywhere instead of the score above.
- Audio is spatialized with Web Audio HRTF panning, without RealityKit's room reverb.
- A plaque of engraved text replaces the console. It and the folio are canvas textures instead of SwiftUI views. Their text uses the headset's serif and sans-serif system fonts.
- Progress saves in the browser's local storage for the site you play from.
