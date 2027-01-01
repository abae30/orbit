# Orbit

**Play it: [orbitmaze.pages.dev](https://orbitmaze.pages.dev/)**, best on a phone.

A realistic marble-maze ball that you play in the browser. Tilt your phone, and the clear ball turns in your hands while a steel marble rolls along the tracks inside it.

![Three of the ten balls: The original, The clockwork and The nest](docs/balls.jpg)

There is one ball on a plain white page, and nothing else to distract from it: no timer, no score, no sound. Reach the end and you get some gentle confetti.

## Run it yourself

Only needed for working on the code.

You need [Node.js](https://nodejs.org) 22.12 or newer.

```sh
npm install
npm run dev
```

Then open the address it prints.

### On a phone

This tries out changes on a phone before they go online. The phone must be on the same Wi-Fi as the computer, which must be a Mac, since the script uses a Mac command to find its own address.

```sh
npm run phone
```

Open the `https://…:4443` address it prints. The phone will warn that the connection is not trusted. That is expected: phones only share their motion sensors over HTTPS, so the script makes its own certificate. Continue past the warning, tap to start, and allow motion if asked.

## How to play

| To do this | On a phone | On a computer |
| --- | --- | --- |
| Turn the ball | Tilt the phone, or drag | Drag |
| Turn it like a steering wheel | Twist two fingers | Drag around the edge of the ball |
| Zoom | Pinch | Scroll or pinch |
| Free a stuck marble | Shake the phone | Drag quickly back and forth |
| Put the marble back at the last safe spot | Tap the arrow, bottom right | The same, or press <kbd>R</kbd> |
| Go back to the very start | Hold the arrow | The same, or <kbd>Shift</kbd> + <kbd>R</kbd> |

If the marble falls off, nothing is lost: roll it back to the start of the track by turning the ball, or use the arrow.

Whenever the track hides the marble, the part in the way turns see-through. The cog at the bottom left picks how that looks, and adjusts how the tilting feels.

### The ten balls

1. The original
2. The tower
3. Crossed plates
4. The machine
5. The roller coaster
6. The clockwork
7. The gauntlet
8. The nest
9. Cliffs
10. The fairground

## How it works

It is written in TypeScript and built with [Vite](https://vite.dev). [Three.js](https://threejs.org) draws it, and [Rapier](https://rapier.rs) does the physics. The marble is never steered or helped along: it only rolls, bumps and falls.

| Where | What |
| --- | --- |
| `src/main.ts` | Starts everything and ties it together |
| `src/track/` | The shapes tracks are made of: ribbons, bowls, rods and obstacles |
| `src/track/balls/` | The ten balls, one file each, and their order |
| `src/simulation/` | The physics of the ball and the marble |
| `src/input/` | Tilting, dragging, shaking and zooming |
| `src/rendering/` | Plastic, glass, light, shadows, confetti and the see-through styles |
| `src/settings.ts` | The settings and their defaults |

### Good to know

- **Putting changes online:** every push to `main` goes live by itself, through Cloudflare Pages. It runs `npm run build` and serves the `dist` folder.
- **Handy addresses:** add `#7` to open ball 7, `?confetti` to see the confetti, `?debug` for live figures, or `?quality=0` for the best picture.
- **Adding a ball:** copy one of the files in `src/track/balls/`, change it, and add it to the list in `index.ts` there.
- **Saved points:** the git tag `five-balls-saved` is the game with only its first five balls, and `five-see-through-styles` has two see-through styles that were later dropped.
