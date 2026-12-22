# Gallery Story Reel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hovering (or pressing the button on) the `yearEndPartyLuckyDraw` gallery photo plays seven lucky-draw frames in order with the site's bottom-up clip-path wipe, then returns to the cover.

**Architecture:** A new client leaf `StoryReel` replaces the plain `<Image>` for gallery items that carry a `story`. It stacks the cover, seven lazily loaded frames, progress marks and a pill button in the tile's existing fixed-ratio box, and drives one GSAP timeline per play. The strip holds through the existing `gallery:hold` event. The event's detail becomes `{ on, nudge }`, and the strip counts holders, so the comic clip and the reel can't release each other.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript strict, Tailwind v4, GSAP 3.15 + `@gsap/react` (`useGSAP`), next-intl, next/image. PIL (system Python) for the one-off frame export.

**Spec:** `docs/superpowers/specs/2026-12-22-gallery-story-reel-design.md`

## Global Constraints

- Frames: originals **1, 3, 5, 7, 9, 11, 15** from `C:\workplace\lucky-draw-originals\lucky_draw_300_dollar_from_Mr_CIO\`, in that order. Never sort by EXIF.
- Every frame is 4:3, **2560×1920**, JPEG ≈ q82, metadata stripped. Centre crop, except frame 9, which is shifted right.
- File names: `public/gallery/juliao-martins-2026-12-19-telemor-year-end-party-lucky-draw-0N-<beat>.jpg`, beats `name-on-screen, celebrating, walking-up, with-the-cio, on-stage, handshake, prize-photo`.
- Nothing downloads before first intent (hover, focus or button). Frames are in the server HTML, `display: none` + `loading="lazy"`.
- Motion: `useGSAP({ scope })`, handlers through `contextSafe`, gsap from `@/motion/registry`. Every duration, ease and offset comes from `motion/tokens.ts`. Animate only transform, opacity and clip-path. A reduced-motion branch via `gsap.matchMedia`.
- No new dependency. No `any`, no `console.log`. Buttons ≥44px with rest / hover / focus-visible / active states.
- Static strip (reduced motion / no JS) and the cover photo's first paint unchanged; no CLS.
- The repo is on npm (`package-lock.json`), so run `npm run build` / `npm run lint`, although CLAUDE.md says pnpm.
- Commits go directly on `main`, with **no Co-Authored-By / Claude attribution trailer**. No push until Julião asks.
- Tetum strings are drafted by Claude and listed for Julião's review in the final report.

## Review Focus

1. **Touch tap on the button:** a tap fires `pointerenter` (pointerType `touch`) before `click`. The reel must play and *stay* playing, not play-then-stop. → Task 3, check 3.6.
2. **Two holders at once:** comic clip playing with sound + hovering and leaving the reel. The strip must stay still until the clip's sound session ends. → Task 2, check 2.3.
3. **Leave before frame 1 has loaded:** a late `decode()` resolution must not restart a reel the visitor already left. → Task 3, check 3.7.
4. **The hidden copy:** hovering the copy of the tile must play its own reel. Its button must stay out of the tab order. → Task 3, check 3.5.
5. **A frame that fails to load** must not freeze the reel at `playing` forever. → Task 3, check 3.8.

## Browser check harness (used by Tasks 2–4)

Production server: `npm run build` then `npx next start -p 3100` (background). Drive it with the Playwright MCP tools at `http://localhost:3100/`. Tetum is the `locale=te` cookie. Helpers to paste into `browser_evaluate`:

```js
const trackX = () => new DOMMatrix(getComputedStyle(document.querySelector('[data-gallery-track]')).transform).m41;
const still = async (ms = 1000) => { const a = trackX(); await new Promise(r => setTimeout(r, ms)); return Math.abs(trackX() - a) < 0.5; };
const reels = () => [...document.querySelectorAll('[data-story-reel]')]; // [0] = original, [1] = hidden copy
```

Scroll `#gallery` into view first. Before a hover check, wait until the original reel's tile is fully inside the viewport, or nudge with `scrollIntoView`.

---

### Task 1: Export the seven frames

**Files:**
- Create: `public/gallery/juliao-martins-2026-12-19-telemor-year-end-party-lucky-draw-0{1..7}-<beat>.jpg`
- Script (not committed): `C:\Users\User\AppData\Local\Temp\claude\s\287141157332\scratchpad\export_frames.py`

**Interfaces:**
- Produces: the seven public URLs above, each 2560×1920, used by Task 3's data.

- [ ] **Step 1: Write the export script.** Use PIL, in frame order with its source and horizontal centring:
  `01 name-on-screen ← 1.JPG (0.5)`, `02 celebrating ← 3.JPG (0.5)`, `03 walking-up ← 5.JPG (0.5)`, `04 with-the-cio ← 7.JPG (0.5)`, `05 on-stage ← 9.JPG (0.62)`, `06 handshake ← 11.JPG (0.5)`, `07 prize-photo ← 15.JPG (0.5)`.
  For each one: `ImageOps.exif_transpose`, then `ImageOps.fit(im, (2560, 1920), Image.LANCZOS, centering=(cx, 0.5))`, then `save(quality=82, optimize=True, progressive=True)` with no `exif=`. Pass the originals folder and `public/gallery` as arguments.
- [ ] **Step 2: Run it**, then contact-sheet the outputs and look at them. Expected: every face is whole and frame 05 shows the CIO's face fully. Python check: every file is `(2560, 1920)`, `getexif()` is empty, and each file is ≤ 1.2 MB.
- [ ] **Step 3: Commit**
```bash
git add public/gallery/juliao-martins-2026-12-19-telemor-year-end-party-lucky-draw-0*.jpg
git commit -m "feat(gallery): lucky draw story frames"
```

---

### Task 2: Shared tile controls and a strip that counts holders

The comic clip keeps working exactly as before. The strip can now be held by several tiles, with or without the nudge.

**Files:**
- Create: `components/sections/galleryControls.ts`
- Modify: `components/sections/ComicClip.tsx` (the `pill` const, `hold()`, the observer's release dispatch)
- Modify: `components/sections/Gallery.tsx` (`held` + `onHold`, ~lines 151–230)

**Interfaces:**
- Produces (in `galleryControls.ts`, a plain module):
  - `export const tilePill: string`: ComicClip's `pill` class string, moved verbatim.
  - `export type GalleryHoldDetail = { on: boolean; nudge: boolean }`
  - `export function holdGallery(from: Element, on: boolean, options?: { nudge?: boolean }): void` dispatches `new CustomEvent<GalleryHoldDetail>("gallery:hold", { bubbles: true, detail: { on, nudge: options?.nudge ?? true } })`.

- [ ] **Step 1: Write check 2.1–2.3 (they fail against the current build).**
  - 2.1: dispatch `{on:true,nudge:true}` from `[data-comic-clip]` (the original copy) → `await still()` is `true`. Then dispatch `{on:false,nudge:true}` → `await still()` is `false`.
  - 2.2: ComicClip regression: click "Play with sound". The strip is still and the clip's box sits inside the viewport's padding box. "Mute" → the strip moves again.
  - 2.3: start the comic sound session (2.2). Then dispatch `{on:true,nudge:false}` followed by `{on:false,nudge:false}` from `document.querySelector('[data-gallery-item] img')` (any other tile) → `await still()` is still `true` until the comic session ends.
- [ ] **Step 2: Build, start, and run 2.1 and 2.3.** Expected: FAIL. The current handler reads `detail` as a boolean, so an object is always truthy, and 2.1's release never releases.
- [ ] **Step 3: Implement.** Create `galleryControls.ts`. In ComicClip, import `tilePill` and `holdGallery`, then delete the local `pill` and route both dispatches through `holdGallery(root, on)`. In Gallery, replace `let held = false` with `const holders = new Set<EventTarget>()`, and make `target()` test `holders.size > 0`. `onHold` follows this order:
```ts
const { on, nudge } = (event as CustomEvent<GalleryHoldDetail>).detail;
if (on) holders.add(event.target!); else holders.delete(event.target!);
glide();
const shift = Number(gsap.getProperty(shifter, "x"));
let by: number;
if (on && nudge) { /* existing clip-into-view measurement → by */ }
else if (!on && holders.size === 0) by = -shift;   // back to rest only when nobody holds
else return;                                        // hold without nudge, or a release while others still hold
gsap.to(shifter, { x: shift + by, duration: galleryLoop.settle, ease: ease.inOut, overwrite: "auto" });
```
  Update the docblock bullet that says a clip "holds the strip still" so it mentions holders.
- [ ] **Step 4: `npm run lint` and `npm run build`** → zero errors. Restart the server and run 2.1–2.3 → all PASS.
- [ ] **Step 5: Commit**
```bash
git add components/sections/galleryControls.ts components/sections/ComicClip.tsx components/sections/Gallery.tsx
git commit -m "refactor(gallery): hold detail with nudge, and count holders"
```

---

### Task 3: StoryReel

**Files:**
- Create: `components/sections/StoryReel.tsx`
- Modify: `types/gallery.ts`, `data/gallery.ts`, `motion/tokens.ts`, `messages/en.json`, `messages/te.json`, `components/sections/Gallery.tsx` (`PhotoSet`)

**Interfaces:**
- Consumes: `tilePill`, `holdGallery` (Task 2). Frame URLs (Task 1). `usePrefersReducedMotion`, `useMediaQuery` from `@/hooks`. `clip`, `ease`, `duration` from tokens.
- Produces:
  - `types/gallery.ts`: `export type StoryFrame = { id: string; src: string }`, and on `GalleryItem`: `story?: { frames: readonly StoryFrame[] }` (frames share the item's width/height).
  - `motion/tokens.ts`: `export const storyReel = { wipe: 0.6, step: 1.1, scaleFrom: 1.04, back: duration.lg } as const`, with a docblock: a frame wipes in over `wipe`, is on show for `step` (the next starts at `i * step`), and settles from `scaleFrom`; `back` is the collapse to the cover.
  - `StoryReel` default export, props `{ cover: string; frames: readonly StoryFrame[]; label: string; sizes: string; clone?: boolean }`.
  - DOM hooks for checks: root `[data-story-reel]` with `data-state="rest|playing|ended"` and `data-current="0..7"`, plus `[data-story-frame]`, `[data-story-marks]` and `[data-story-mark]`.

**Data and copy (exact):** frame ids in order are `nameOnScreen, celebrating, walkingUp, withTheCio, onStage, handshake, prizePhoto`, and each src is Task 1's file. Add `gallery.story` to both message files:

| key | en | te (draft) |
|---|---|---|
| play | Play the story | Haree istória |
| stop | Stop | Para |
| replay | Replay | Haree fali |
| next | Next photo · {current} / {total} | Foto tuir mai · {current} / {total} |
| frames.nameOnScreen | Julião de Jesus Martins's name comes up on the Special Lucky Draw screen | Naran Julião de Jesus Martins mosu iha ekran Sorteiu Espesiál |
| frames.celebrating | Julião celebrating with his arms wide among the tables | Julião selebra ho liman luan entre meza sira |
| frames.walkingUp | Walking up to the stage to collect the prize | La'o sa'e ba palku atu simu prémiu |
| frames.withTheCio | On stage with the CIO | Iha palku ho CIO |
| frames.onStage | Celebrating on stage with the CIO | Selebra iha palku ho CIO |
| frames.handshake | Shaking hands with the CIO | Kaer liman ho CIO |
| frames.prizePhoto | With the CIO after winning the $300 prize | Ho CIO hafoin manán prémiu $300 |

**Markup** (inside the tile's existing `relative overflow-hidden` box, root `absolute inset-0`, in DOM order):
1. The cover `<Image fill sizes object-cover alt={label}>`, `aria-hidden` while `current > 0`.
2. Per frame, a wrapper `[data-story-frame]` (`absolute inset-0 overflow-hidden`, `hidden` until armed, `style={{ clipPath: clip.hidden }}`, `aria-hidden` unless it is the current frame) holding `<Image fill sizes object-cover alt={t(`frames.${id}`)}>`. Next/image's default lazy loading stays on.
3. Full motion only: `[data-story-marks]` (`aria-hidden`, `pointer-events-none absolute inset-x-3 top-3 flex gap-1 opacity-0`), seven tracks `h-0.5 flex-1 rounded-full bg-white/40`, each with a fill `[data-story-mark]` (`block h-full origin-left scale-x-0 bg-white`). *Top edge, not bottom (changed from the spec): the pill sits bottom-left.*
4. A pill button in `pointer-events-none absolute inset-x-2 bottom-2 flex`, with class `${tilePill} w-11 justify-center md:w-auto md:pl-4 md:pr-5`, label `sr-only md:not-sr-only`, `tabIndex={clone ? -1 : undefined}`, `onMouseDown` preventDefault when `clone`, `onFocus` → arm.
   - Full motion: rest → `play` + `Play` icon; playing → `stop` + `Square`; ended → `replay` + `RotateCcw`.
   - Reduced: `current === 0` → `play` + `Play`; otherwise `next` with `{current, total}` + `ChevronRight`.

**Behaviour:** state lives in refs, mirrored into React state for labels and aria. `arm()` sets `armed` once. `setHold(on, nudge)` dispatches only when it changes. `sourceRef: "hover" | "button" | null`.

| Event | Effect |
|---|---|
| `pointerenter` with `pointerType === "mouse"`, `(hover: hover) and (pointer: fine)`, full motion | arm. If rest and not `suppressHover` → `play("hover")` with `setHold(true, false)` |
| `pointerleave` | clear `suppressHover`. If source is hover → `toCover(true)`, `setHold(false)` |
| button, full motion | rest → `play("button")` with `setHold(true, true)`. Playing → `toCover(true)`, `setHold(false)`, and if the source was hover, set `suppressHover`. Ended → `play("button")` |
| timeline complete | state ended. If source is button → `setHold(false)` |
| button, reduced | step `current` → `current + 1`, and from 7 back to 0, with `gsap.set` (hide the old, show the new after it decodes), no tween |
| root leaves the viewport (IntersectionObserver, threshold 0) | `toCover(false)`, `setHold(false)` |
| unmount / matchMedia revert | kill the timeline. If holding → `setHold(false)` |

`play()` increments `runRef`, resets instantly, and builds one timeline. Frame gating is the only part the tests don't pin down:
```ts
tl.to(marks, { opacity: 1, duration: duration.md }, 0);
frames.forEach((frame, i) => {
  const at = i * storyReel.step;
  tl.call(() => {
    const show = () => setCurrent(i + 1);
    if (isReady(imgs[i])) return show();            // complete && naturalWidth > 0
    tl.pause();
    imgs[i].decode().catch(() => {}).finally(() => {  // a failed frame resumes too
      if (run !== runRef.current) return;              // left or restarted meanwhile
      show(); tl.resume();
    });
  }, [], at);
  tl.fromTo(frame, { clipPath: clip.hidden }, { clipPath: clip.shown, duration: storyReel.wipe, ease: ease.out }, at);
  tl.fromTo(imgs[i], { scale: storyReel.scaleFrom }, { scale: 1, duration: storyReel.step, ease: ease.out }, at);
  tl.fromTo(fills[i], { scaleX: 0 }, { scaleX: 1, duration: storyReel.step, ease: ease.none }, at);
});
```
`toCover(animated)` increments `runRef` and kills the timeline. When animated and `current > 0`, it first `gsap.set`s every frame *below* the top one to `clip.hidden`. Otherwise collapsing the top one would reveal frame k-1 instead of the cover. Then it tweens the top frame to `clip.hidden` and the marks to opacity 0 (`storyReel.back`, `ease.in`) and resets on complete. The reset sets every frame back to `clip.hidden`, scale 1, fills `scaleX: 0`, `current` 0, state rest.

**Gallery wiring:** in `PhotoSet`, items with `story` render `<StoryReel cover={item.src} frames={item.story.frames} label={caption} sizes={sizesFor(item)} clone={clone} />`. The `li` becomes `inert={clone && !item.video?.comic && !item.story}`, and the comment says why.

- [ ] **Step 1: Write checks 3.1–3.8** against `http://localhost:3100/`:
  - 3.1 Server HTML: `curl -s localhost:3100/ | grep -c 'lucky-draw-0'` ≥ 14. Page loaded and scrolled to `#gallery` with no hover: `browser_network_requests` lists **no** `lucky-draw-0` URL.
  - 3.2 Hover play: hover the original reel → within 1s `await still()` is `true` and the reel's `data-state` is `playing`. After 9s `data-state` is `ended`, `data-current` is `7`, and the strip is still. Throughout, exactly one `img` in the reel has no `[aria-hidden="true"]` ancestor-or-self.
  - 3.3 Leave: move the mouse to the page header → within 0.6s `data-state` is `rest`, every `[data-story-frame]` computes `clip-path: inset(100% 0% 0% 0%)`, and `await still()` is `false`.
  - 3.4 Keyboard: Tab to the reel button. Its accessible name is "Play the story". Enter → `playing`, strip still. Enter → `rest`. The button never leaves the tab order, and the copy's button has `tabindex="-1"`.
  - 3.5 Hidden copy: scroll the strip so `reels()[1]` is on screen, then hover it → `reels()[1].dataset.state` is `playing`.
  - 3.6 Touch tap: on the original reel's button, dispatch `new PointerEvent('pointerover', { pointerType: 'touch', bubbles: true })` (React builds `onPointerEnter` from `pointerover`), then `.click()` → `playing`. After 1.5s it is still `playing`.
  - 3.7 Late decode: throttle the network (`browser_run_code_unsafe`: CDP `Network.emulateNetworkConditions`, 50 KB/s) with the cache cleared. Hover, leave after 100ms, wait 5s → `rest`, `data-current` is `0`, and no frame is shown.
  - 3.8 Broken frame: `browser_run_code_unsafe` routes `**/*lucky-draw-03*` to abort. Click play → it reaches `ended` within 12s.
  - 3.9 Reduced motion: `browser_emulate_media({ reducedMotion: 'reduce' })` and reload. Hover for 2s → `rest`. The button reads "Play the story" → frame 1 is shown instantly (its clip is `inset(0%…)` on the next frame) and the label reads "Next photo · 1 / 7". After 7 more presses → `current` is 0 and the label reads "Play the story". No `[data-story-marks]` in the DOM.
  - 3.10 Tetum: with the `locale=te` cookie, the button reads "Haree istória".
- [ ] **Step 2: Run 3.1–3.10 against the Task 2 build.** Expected: FAIL (no `[data-story-reel]`).
- [ ] **Step 3: Implement** the types, data, tokens, both message files, `StoryReel.tsx` and the `PhotoSet` wiring as specified above.
- [ ] **Step 4: `npm run lint` and `npm run build`** → zero errors. Restart the server and run 3.1–3.10 → all PASS. If 3.1 shows frame requests before intent (hidden lazy images fetched anyway), switch the frames to mount on `armed`. Note it in the report, then re-run 3.1.
- [ ] **Step 5: Commit**
```bash
git add types/gallery.ts data/gallery.ts motion/tokens.ts messages/en.json messages/te.json components/sections/StoryReel.tsx components/sections/Gallery.tsx
git commit -m "feat(gallery): lucky draw story reel on hover and button"
```

---

### Task 4: Definition-of-done pass

**Files:** fixes only, wherever the checks point.

- [ ] **Step 1: JS disabled** (Playwright context `javaScriptEnabled: false`): the cover and caption show, the strip is a horizontal scroller, and no frame or button is visible.
- [ ] **Step 2: Layout:** at 360 / 768 / 1024 / 1440 / 1920 and at 200% zoom, screenshot the tile at rest and mid-reel. Expected: no horizontal page overflow (`document.documentElement.scrollWidth === innerWidth`), the button sits fully inside the tile, and it is icon-only below `md`.
- [ ] **Step 3: CLS:** a `PerformanceObserver('layout-shift')` sum over load, then a hover play and a leave, stays ≤ 0.02.
- [ ] **Step 4: Frames:** record a Performance trace during a hover play at 4× CPU. Expected: no long task > 50ms attributable to the reel.
- [ ] **Step 5: Lighthouse mobile** on `/` meets 95 / 100 / 100 / 95. Note the before/after home-route JS.
- [ ] **Step 6: Rule sweep:** `git diff <this plan's commit>..HEAD -- components motion types data | grep -nE "console\.log|: any|duration: [0-9]|ease: \""` returns nothing. No `tailwind.config.js`.
- [ ] **Step 7: Commit any fixes** (`fix(gallery): …`). Report what was tested, what wasn't, and the Tetum strings for review.
