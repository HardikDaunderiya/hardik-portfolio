# Hardik Daunderiya's portfolio

My personal site. A glowing 3D core sits beside the text, and as you scroll it opens, builds a new layer, and acts out how each part of my work behaves.

![The site, with the core fully built](public/preview.jpg)

## What the core shows

| Section     | What it acts out                                                          |
| ----------- | ------------------------------------------------------------------------- |
| Education   | A student applies, and a loan partner is found                            |
| Fintech     | A repeated payment is stopped, so nobody pays twice                       |
| AI          | Scattered documents are searched for one clear answer                     |
| Performance | A slow job goes from 36 seconds to 2 once the repeated work is removed    |
| Security    | Each request is checked, and both outcomes go on a record nobody can edit |
| Full stack  | A request travels from the screen to the database and back                |

You can also press **Suit up**, hold **Hold to overload**, or click any layer of the core to jump to its section.

## How it is built

- TypeScript and Vite, with no UI framework
- three.js for the core. Every shape is made in code, so there are no 3D model files to download
- GSAP and Lenis for scrolling and motion
- Web Audio for the sounds, which are off until you turn them on

The text is plain HTML and appears first. The 3D code loads after it, and the page still reads properly if WebGL is not available. If your device asks for reduced motion, you see still moments instead of animation.

## Run it

You need Node 22 or newer.

```sh
npm install
npm run dev
```

`npm run build` checks the types and writes the production site to `dist`.

## Where things are

| Path                 | What it holds                              |
| -------------------- | ------------------------------------------ |
| `index.html`         | All the words on the page                  |
| `src/core/layers.ts` | The six layers of the core                 |
| `src/core/acts.ts`   | The short scene each section plays         |
| `src/core/stage.ts`  | Renderer, light, glow and quality settings |
| `src/core/index.ts`  | Input and the frame loop                   |
| `src/ui`             | Scrolling and sound                        |
