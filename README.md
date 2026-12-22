# Cztery Suwy

Landing page for a fictional car workshop in Łódź. Instead of stock photos it has a working four-stroke engine, and the page is structured around how that engine runs. The site itself is in Polish ("cztery suwy" means "four strokes").

**Live:** https://byterpp.github.io/cztery-suwy/

![Revving the engine, scrolling through the four strokes and taking the engine apart](docs/demo.gif)

## What it does

- **A procedural inline-four DOHC engine.** Every part is generated in code, with no imported models or textures. Pistons, rods, cams, valves and the timing belt follow the real geometry and a 1-3-4-2 firing order.
- **Throttle pedal** with a tachometer, a rev limiter and exhaust pops on release. Drag the engine to rotate it: the exhaust glows after revving.
- **Scroll turns the crank** from 0° to 720°. The engine is cut open, so you see the mixture, the spark and the exhaust gas. Headline letter width follows cylinder volume, the background follows gas temperature, and a p-V diagram is drawn as you go. Scrolling up rewinds everything.
- **Price list as an exploded view.** Each service brings its own parts to the front.
- **Fault sounds** on an oscilloscope: five synthesised recordings with likely causes.
- **Mileage slider** with a rolling wheel, a mechanical odometer and four parts that wear out.
- **Booking confirmed with a torque wrench.** Available days skip Sundays and Polish public holidays, including the movable ones.

## How it works

| Problem | Approach |
| --- | --- |
| Clipped meshes look hollow | Clipping plane plus stencil buffer caps, so cut walls are solid and painted like a cutaway training engine |
| Gas has to run backwards when the user scrolls up | Every particle is a pure function of the crank angle, nothing is simulated step by step |
| Cams and valves must agree | Valve lift is computed from the cam lobe outline, so the lobe always touches the bucket |
| No audio files | Engine loop and fault sounds are synthesised sample by sample and played through Web Audio |
| Slow devices | The page lowers the scene resolution first and drops shadows second |

It also works with a keyboard, respects reduced motion and stays readable without WebGL.

## Run it

```
npm install
npm run dev      # development server
npm test         # engine kinematics and calendar tests
npm run build    # one self-contained file: dist/index.html
```

The built `dist/index.html` opens with a double click, no server needed.

## Structure

```
src/engine/kinematics.js   crank geometry, valve lift, cylinder pressure
src/engine/geometry.js     part shapes
src/engine/engine.js       assembly, motion, exploded view, cutaway
src/engine/gas.js          mixture, flame and exhaust gas
src/engine/stage.js        camera, light, renderer
src/sections/              sounds, mileage, booking, footer
src/audio.js               sound synthesis
src/main.js                scroll logic, tachometer, frame loop
tests/                     node:test suites
```

Built with three.js, plain JavaScript, CSS and Vite. No UI framework and no animation library.

## Notes

The workshop, address, prices and dates are made up, and the booking form sends nothing. Typefaces: Anybody and Instrument Sans, both under the SIL Open Font License. Code: MIT.
