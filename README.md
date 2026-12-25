# The Last Index

A full-immersion spatial puzzle game for Apple Vision Pro, built with Swift 6, SwiftUI and RealityKit. Requires visionOS 2.0 or later.

You are Archivist 07. The city of Pelagos has folded in on itself, and three thousand residents now share an address. Keep the last four stations on the life-support grid running long enough to carry the city's records out in a crystal.

![The Scriptorium, with a floating journal, an astrolabe and the empty carry crystal](Documentation/Scriptorium.jpg)

[Watch two crossings with sound](Documentation/Crossing.mp4) · [View the flooded Cistern](Documentation/Cistern.jpg) · [See the earlier water and object demo](Documentation/Cistern.mp4)

The 18-second crossing preview shows the Scriptorium, the Cistern and the Meridian. At nine seconds it skips ahead to the flooded room. Both videos use the game's RealityKit scenes with scripted input and a stereo mix of the game sounds. They predate the hand-worked machines, the residents and the score. The water demo also predates the lighting pass.

## Run the game

1. Open [LastIndex.xcodeproj](LastIndex.xcodeproj) in Xcode with the visionOS SDK installed. Select the **LastIndex** scheme.
2. Choose **Apple Vision Pro** under visionOS Simulators, or choose your paired headset. For a headset, select your Apple development team under **LastIndex → Signing & Capabilities** and change the bundle identifier if your team needs a unique one.
3. Press **Run**. Face the direction you want the table to appear, then choose **Begin passage**. You can stay seated or standing in one place.

All art and audio ship in the app. Play works offline. The Xcode project is ready to open. The separate Swift package tests the rules, the gestures and the water, and plays the whole game with simulated hands.

### Meta Quest 3

The [Quest](Quest) folder contains a WebXR port that runs in the Meta Quest Browser with controllers or hand tracking. It has the same rooms, puzzles, residents, music and ending. See [Quest/README.md](Quest/README.md) to play it on a headset or a computer.

## At the table

The rooms have no buttons or menus. You take hold of things and move them.

| To do this | Do this |
| --- | --- |
| Carry an object | Look at it, pinch and move your hand. Release over a mint rim to dock it. A coral rim means its scale or the room won't allow it. |
| Change its scale | Pinch with your other hand and stretch or squeeze. The sizes are ¼×, 1× and 4×. |
| Ring it | Shake it, or tap it while it floats. |
| Turn the valve or the hourglass | Pinch, then circle your hand or roll your wrist. |
| Study something outside | Take the reading glass from under the book and hold it up to a window. |
| Open the book, the carry crystal or the brass seal | Pinch it and pull it toward you. |
| Save a room | Carry the crystal from the arch to the brass cradle on your right. |
| Cross to the next room | Pull the open arch over you. |
| Put a page away | Grab it and toss it. |
| Hear a clue | Cup a hand to your ear, or pinch the plaque on the table. Do it again to hear more. |

The seal at the near edge of the table pauses the game. Its page has the few controls that remain: sound, **Reduce motion**, **Recenter**, **Reset chamber** and **Return to title**. Resetting a room keeps your earlier archives and recovered fragments. Progress saves on the device after each step.

The book holds nine records left by the citizens. The collapse advances between chambers, so you can take your time reading.

## The machines

The **Scriptorium** teaches scale. The **Cistern** introduces water pressure and displacement. The **Meridian** folds scale across a change in gravity. The **Confluence** connects both systems. Gravity moves the instruments while your horizon stays level.

- **Listening locks.** The Scriptorium, the Meridian and the Confluence show a row of rings above the right mount. Ring the object at each of those sizes, in the order the bead runs, to open the lock. Reversed gravity reverses the phrase.
- **The skipping valve.** The wheel in the water rooms cracks like a safe. Crank it until it skips, then turn back at once to catch the pin. Three catches in a row open the intake. Turn back too early and a pin slips. One full turn drains the room.
- **The gravity glass.** Turn the hourglass over to reverse gravity.
- **Charge that runs down.** The Meridian's spring and the Confluence's roof lock hold for 40 seconds. The ticking speeds up as they fade. The spring waits until you lift the weight off its plate. If you run out of time, wind it again.

## Play with it

- **Throw and catch.** Let go of an object mid-swing. It tumbles, rebounds where the fold begins and settles, and a mount that would accept it will catch it.
- **Meet the residents.** Twenty-four people linger as small lights, six to a room. Touch one or pinch it to hear from them. Hold the pinch to call one closer. Some wait for a scale, high water, reversed gravity or a ring. Once a room's life support is on, everyone still hiding comes out, and the plaque says where to look.
- **Conduct them.** Ring an object and the residents you've met sing back in the order you met them. Scale changes their octave and tempo. Reversed gravity runs the song backwards.
- **Look outside.** Each room's windows show something the game never explains. Hold the reading glass steady on it for a second and Archivist 07 logs what's there.
- **Listen.** Every room has its own piece of music, with layers for high water, reversed gravity, a fading spring and a saved archive. See [Music](Quest/README.md#music).

## Cross passage

After you save a room and toss its page away, take hold of the open arch and pull it over you. The rings align and the carry crystal rises out of its mount. Look around as the arch sweeps past. Each chamber leaves a different trace in the corridor. You can still see pages from the library on your way to the Cistern.

![The carry crystal travels among violet light, brass rings and tiny ripples from the Cistern](Documentation/Crossing.jpg)

The crossing takes about 4.8 seconds. The game saves your destination at departure and returns control when the crystal lands. You can stay seated throughout. **Reduce motion** on the seal's page, or the visionOS Reduce Motion setting, replaces the journey with a short dissolve and a chime from the arch. It also keeps objects from flying when you let go, and holds the residents still.

## In the Cistern

Listen as the water rises against Archivist 07’s hollow brass casing. Dip the tide bell beside the desk, then change its size and try again. The larger bell gives a lower, more resonant note. The lantern in the Confluence has a glassier sound.

The game asks for optional hand tracking so each index fingertip can stir the surface. A gentle touch creates a small ring. A sweep throws spray, and lifting a wet hand leaves a trail of drops. Pinching open water sends out a ripple. Hand tracking also lets you touch the residents and cup a hand to your ear. The game uses those positions locally and does not save them. With access off, the water still reacts to the archivist's casing and the objects you carry, and a pinch does everything else.

Look through the arches between transfers. The empty ferries still run, and another section of the skyline loses power after each passage.

## With VoiceOver

Every object, machine and resident has a label. Activate one to use it. Swipe up or down on the object you're carrying to change its size, and on the valve to turn it. When the valve skips, swipe back. The plaque offers the same clues as a hand at your ear, and the game reads its messages and captions aloud.

## Performance and verification

The game ships with five baked lighting textures, one for each chamber and one for the starting table. The offline baker traces soft shadows and ambient occlusion against the static room geometry and combines them with colored lamp light, window light and surface finishes. The headset samples the finished texture directly. The water and movable instruments remain separate, so they leave no permanent shadows. They do not cast live shadows into the bake.

The next room loads during the crossing. The renderer hides the previous room before revealing the next. If the destination takes longer to load, the corridor remains in view until it is ready. Only interactive objects need collision shapes.

The wave surface and whitecaps use two reusable meshes, updated at most 30 times per second during the flood. The largest chamber builds 78 model entities and about 183,000 triangles, including hidden layers and excluding the machines, the residents, the passage effects and SwiftUI views. While you hold up the reading glass, the view outside draws a second time inside the lens. These counts describe scene complexity. Frame timing, memory pressure, thermal behavior and gaze targeting still need a session on first-generation hardware. For a device check, profile a Release build in Instruments while flooding the Confluence, reversing gravity and crossing to the next room.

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

The rules tests check the escape path, saved state, gravity and water interactions, and whether every reachable puzzle state can still lead to a solution. They also check passage timing, reduced motion and delayed loads. The playthrough tests finish every room on the game's own scenes with simulated hands, and never call the rules directly.

The UI suite uses isolated saves. It repeats those playthroughs inside the running app, from the first room to the farewell. Then it uses pinches from the test runner to lift the prism, pull a page from the book, toss it away, pause, restore after a relaunch and reset a room. Launch a Debug build with `-passage-test -room 2 -rehearse` to watch one room play itself. Rooms are numbered 0 through 4.

On a Mac with Metal and RealityRenderer support, `Scripts/render.sh` renders the chambers and the ending to `/tmp/last-index-*.png` and prints geometry counts. It verifies the lightmaps, delays the destination in all five crossings, and checks the handoff after each delay. It also replays a grab, a rejected placement, a resize and a successful drop on the game's RealityKit models, then verifies flood and fingertip contact events.

## Rebuilding the lighting

The baked assets are included. Run [Scripts/bake.sh](Scripts/bake.sh) on a Mac after changing static geometry, materials or lights. To rebuild only the Cistern, run `Scripts/bake.sh 1`. The four rooms and the table are numbered 0 through 4. Keep each `VaultN.png` together with the matching `VaultN.uvmap` file. Changing the order of faces also requires a fresh bake. Run [Scripts/render.sh](Scripts/render.sh) to inspect the results.

[Atmosphere.swift](Scripts/Atmosphere.swift) generates the window shafts, corridor texture and flares. [Crossing.py](Scripts/Crossing.py) synthesizes the latch, rushing air and arrival chord. Both run from the repository root.

## Project layout

- [Game/Engine](Game/Engine) contains the puzzle rules, saved state, hints, writing, hand math, residents and sights.
- [Game/World](Game/World) builds and animates the architecture, models, machines, residents and the views outside.
- [Game/Stage](Game/Stage) runs the rooms and turns pinches into play. It doesn't depend on SwiftUI or ARKit, so the tests can drive it.
- [Game/Audio](Game/Audio) plays the score, the spatial effects and the synthesized voices. [Game/Music](Game/Music) holds the recordings.
- [Game/Interface](Game/Interface) contains the title, the pages, hand tracking and VoiceOver.
- [Scripts](Scripts) contains the procedural icon, material and audio generators and the Mac renderer. The score and water sound generators use Python 3 and FFmpeg.
- [Art sources](Documentation/Art.md) documents the two original paintings and their generation prompts.
- [Quest](Quest) contains the WebXR port for Meta Quest 3.
- [project.yml](project.yml) is the XcodeGen specification. Run `xcodegen generate` if you change the project structure.
