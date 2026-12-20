# The Last Index

A full-immersion spatial puzzle game for Apple Vision Pro, built with Swift 6, SwiftUI and RealityKit. Requires visionOS 2.0 or later.

You are Archivist 07. The city of Pelagos has folded in on itself, and three thousand residents now share an address. Keep the last four stations on the life-support grid running long enough to carry the city's records out in a crystal.

![The Scriptorium, with a floating journal, an astrolabe and the empty carry crystal](Documentation/Scriptorium.jpg)

[Watch two crossings with sound](Documentation/Crossing.mp4) · [View the flooded Cistern](Documentation/Cistern.jpg) · [See the earlier water and object demo](Documentation/Cistern.mp4)

The 18-second crossing preview shows the Scriptorium, the Cistern and the Meridian. At nine seconds it skips ahead to the flooded room. Both videos use the game's RealityKit scenes with scripted input, hidden controls and a stereo mix of the game sounds. The water demo predates the lighting pass and reveals how to start the flood.

## Run the game

1. Open [LastIndex.xcodeproj](LastIndex.xcodeproj) in Xcode with the visionOS SDK installed. Select the **LastIndex** scheme.
2. Choose **Apple Vision Pro** under visionOS Simulators, or choose your paired headset. For a headset, select your Apple development team under **LastIndex → Signing & Capabilities** and change the bundle identifier if your team needs a unique one.
3. Press **Run**. Face the direction you want the table to appear, then choose **Begin passage**. You can stay seated or standing in one place.

All art and audio ship in the app. Play works offline. The Xcode project is ready to open. The separate Swift package runs the puzzle, gesture and water-contact tests.

### Meta Quest 3

The [Quest](Quest) folder contains a WebXR port that runs in the Meta Quest Browser with controllers or hand tracking. It uses the same art, audio and baked lighting. See [Quest/README.md](Quest/README.md) to play it on a headset or a computer.

## At the table

- Look at an object, pinch and hold, then move your hand to carry it. Release over a mint rim to dock. A coral rim means the current scale or room conditions prevent docking. You can still click or pinch the labels to lift and place.
- Use two pinches to stretch or compress the object, or tap **−** and **+**. The three settings are ¼×, 1× and 4×. The held preview uses a smaller range to keep the object and controls in view.
- The **Scriptorium** teaches scale. The **Cistern** introduces water pressure and displacement. The **Meridian** folds scale across a change in gravity. The **Confluence** connects both systems. Gravity moves the instruments while your horizon stays level.
- When life support comes online, choose **Serialize** and then **Cross passage**. Inspect the carry crystal on your right or the four diamonds on the console to read what Archivist 07 preserved.
- Open the floating book or **Fragments** for nine records left by the citizens. The collapse advances between chambers, so you can take your time reading. **Clue** responds to the current state of the room.
- Progress saves on the device after each successful action. **Pause** lets you recenter, turn off sound, reduce motion, return to the title or reset an unfinished room. Resetting a room keeps your earlier archives and recovered fragments.

## Cross passage

After you serialize a room and close its fragment, choose **Cross passage** or pinch the open arch. The rings align and the carry crystal rises out of its mount. Look around as the arch sweeps past. Each chamber leaves a different trace in the corridor. You can still see pages from the library on your way to the Cistern.

![The carry crystal travels among violet light, brass rings and tiny ripples from the Cistern](Documentation/Crossing.jpg)

The crossing takes about 4.8 seconds. The game saves your destination at departure and returns control when the crystal lands. You can stay seated throughout. **Pause → Reduce motion** or the visionOS Reduce Motion setting replaces the journey with a short dissolve and a chime from the arch.

## In the Cistern

Listen as the water rises against Archivist 07’s hollow brass casing. Dip the tide bell beside the desk, then change its size and try again. The larger bell gives a lower, more resonant note. The lantern in the Confluence has a glassier sound.

The water rooms request optional hand tracking so each index fingertip can stir the surface. A gentle touch creates a small ring. A sweep throws spray, and lifting a wet hand leaves a trail of drops. The game uses those positions locally and does not save them. With access off, the water still reacts to the archivist's casing and the objects you carry.

Look through the arches between transfers. The empty ferries still run, and another section of the skyline loses power after each passage.

## Performance and verification

The game ships with five baked lighting textures, one for each chamber and one for the starting table. The offline baker traces soft shadows and ambient occlusion against the static room geometry and combines them with colored lamp light, window light and surface finishes. The headset samples the finished texture directly. The water and movable instruments remain separate, so they leave no permanent shadows. They do not cast live shadows into the bake.

The next room loads during the crossing. The renderer hides the previous room before revealing the next. If the destination takes longer to load, the corridor remains in view until it is ready. Only interactive objects need collision shapes.

The wave surface and whitecaps use two reusable meshes, updated at most 30 times per second during the flood. The largest chamber builds 45 model entities and about 177,000 triangles, including hidden layers and excluding the separate passage effects and SwiftUI controls. These counts describe scene complexity. Frame timing, memory pressure, thermal behavior and gaze targeting still need a session on first-generation hardware. For a device check, profile a Release build in Instruments while flooding the Confluence, reversing gravity and crossing to the next room.

Run these commands from the repository root on a Mac with Xcode and an Apple Vision Pro simulator installed.

```sh
swift test
xcodebuild -project LastIndex.xcodeproj -scheme LastIndex \
  -destination 'platform=visionOS Simulator,name=Apple Vision Pro' \
  -parallel-testing-enabled NO test
xcodebuild -project LastIndex.xcodeproj -scheme LastIndex \
  -destination 'generic/platform=visionOS' -configuration Release \
  CODE_SIGNING_ALLOWED=NO build
```

The rules tests check the escape path, saved state, gravity and water interactions, and whether every reachable puzzle state can still lead to a solution. They also check passage timing, reduced motion and delayed loads. The UI suite uses isolated saves and plays through the ending with the spatial controls. It also checks the field guide, carry crystal, journal, clues, restoration after relaunch and room reset.

On a Mac with Metal and RealityRenderer support, `Scripts/render.sh` renders the chambers and the ending to `/tmp/last-index-*.png` and prints geometry counts. It verifies the lightmaps, delays the destination in all five crossings, and checks the handoff after each delay. It also replays a grab, a rejected placement, a resize and a successful drop on the game's RealityKit models, then verifies flood and fingertip contact events.

## Rebuilding the lighting

The baked assets are included. Run [Scripts/bake.sh](Scripts/bake.sh) on a Mac after changing static geometry, materials or lights. To rebuild only the Cistern, run `Scripts/bake.sh 1`. The four rooms and the table are numbered 0 through 4. Keep each `VaultN.png` together with the matching `VaultN.uvmap` file. Changing the order of faces also requires a fresh bake. Run [Scripts/render.sh](Scripts/render.sh) to inspect the results.

[Atmosphere.swift](Scripts/Atmosphere.swift) generates the window shafts, corridor texture and flares. [Crossing.py](Scripts/Crossing.py) synthesizes the latch, rushing air and arrival chord. Both run from the repository root.

## Project layout

- [Game/Engine](Game/Engine) contains the puzzle rules, saved state, hints and writing.
- [Game/World](Game/World) builds and animates the architecture, models and instruments.
- [Game/Interface](Game/Interface) contains the title, spatial gestures, console and journal.
- [Scripts](Scripts) contains the procedural icon, material and audio generators and the Mac renderer. The score and water sound generators use Python 3 and FFmpeg.
- [Art sources](Documentation/Art.md) documents the two original paintings and their generation prompts.
- [Quest](Quest) contains the WebXR port for Meta Quest 3.
- [project.yml](project.yml) is the XcodeGen specification. Run `xcodegen generate` if you change the project structure.
