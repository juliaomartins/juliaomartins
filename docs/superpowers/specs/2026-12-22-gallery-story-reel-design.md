# Gallery story reel: Telemor Year End Party lucky draw (design spec)

Date: 2026-12-22 · Status: approved by Julião (2026-12-22)

## Intent

The gallery photo `yearEndPartyLuckyDraw` (Telemor Year End Party 2026, where
Julião won the $300 Special Lucky Draw from his CIO) tells the moment
in sequence when someone engages with it. Seven photos play in order: the name on the
screen, the reaction, the walk up, meeting the CIO, celebrating, the handshake,
the prize photo. The cover photo stays as it is. The reel is an enhancement on
top of it.

**Goals**
- Hovering the photo (desktop) plays the seven frames in order, then holds on
  the last. Leaving brings the cover back.
- Phones and keyboard get the same story through a real button.
- It reads as part of the gallery's existing language: the site's bottom-up
  clip-path unveil (`clip` token) and the strip's existing hold.

**Non-goals**
- No general "every gallery item can have a story" system beyond what this one
  item needs. The data shape allows a second one later, but nothing else is built for it.
- No lightbox, no full-screen viewer, no swipe gestures inside the tile.
- No change to structured data / image SEO in this change.

**Anti-goals (a failure even if it works)**
- Frames downloading with the page (≈7 photos of weight for every visitor).
- The tile drifting out from under the pointer mid-story.
- Any layout shift, or the static (reduced-motion / no-JS) strip changing.
- A "demo reel" feel: no spin, no 3D, no blur.

## Approaches considered

| Approach | Trade-off | Outcome |
|---|---|---|
| **Story reel**: frames wipe up one after another, progress marks | Shows every photo; reuses the site's wipe; ~8s to watch | **Picked by Julião** |
| Slot spin: frames whip past like a reel, land on the prize | Most on-theme, short, but only the last photo is really seen; heavy motion | Dropped |
| Pointer scrub: pointer position picks the frame | Visitor sets the pace, but undiscoverable and doesn't work on touch | Dropped |

## Decided in conversation

- Story reel, 7 frames, in this order: originals **1, 3, 5, 7, 9, 11, 15**
  from `lucky_draw_300_dollar_from_Mr_CIO/`.
- Order is by filename number, never by EXIF: the two cameras' clocks are
  ~70 minutes apart (the 16:9 frames read 21:33–21:35, the 3:2 ones
  22:43–22:45), so sorting by capture time would scramble the story.

## Design

### Files (my call)
- Each frame is cropped to **4:3 and resized to 2560×1920**, the cover's exact
  size, so every layer shares one box and one `sizes`. Centre crop, except
  frame 9 (originally `9.JPG`), shifted right so the CIO isn't cut at the edge.
  JPEG ≈ q82.
- Named like the rest of `public/gallery/`:
  `juliao-martins-2026-12-19-telemor-year-end-party-lucky-draw-01-name-on-screen.jpg`
  … `-07-prize-photo.jpg` (beats: name-on-screen, celebrating, walking-up,
  with-the-cio, on-stage, handshake, prize-photo).
- The 15 originals (135 MB) and the 137 MB zip leave `public/` before
  anything is committed. Anything in `public/` is deployed and downloadable.
  Moved (approved) to `C:\workplace\lucky-draw-originals\`, outside the repo;
  frames are generated from there.

### Data
- `GalleryItem` gains an optional `story?: { frames: readonly StoryFrame[] }`.
  `StoryFrame = { id: string; src: string }`. Size is the item's own (all
  frames are 2560×1920 by construction).
- Alt text per frame: `gallery.story.frames.<id>` in `en.json` and `te.json`.
  Button labels: `gallery.story.play | stop | replay | next`.
- Tetum strings are drafted by Claude and flagged for Julião's review.

### Component: `components/sections/StoryReel.tsx` (client leaf)
Rendered by `PhotoSet` in place of the plain `<Image>` for items with `story`.

- **Layers** (all inside the existing fixed-ratio box, so no CLS):
  the cover `<Image>` (unchanged, still the first paint and the no-JS content),
  then the 7 frames stacked above it, then the progress marks and the button.
- **Loading**: frames are in the server HTML with their alt text, but
  `display: none` and `loading="lazy"` until the reel is *armed* (first hover,
  focus or button press), so nothing downloads with the page. If the browser
  check shows hidden lazy images being fetched anyway, mount the frames on
  first intent instead. Each frame waits on `img.decode()` before its wipe. A
  slow frame holds the current one longer rather than wiping in a blank.
- **Screen readers**: only the photo on show is exposed. The rest are
  `aria-hidden`.

### Motion (full motion only, `gsap.matchMedia`)
New `storyReel` group in `motion/tokens.ts`. No inline numbers.

| Beat | What moves | Proposed value |
|---|---|---|
| Frame in | `clip-path` `clip.hidden → clip.shown` (bottom-up unveil) | 0.6s, `ease.out` |
| Frame settle | image `scale` 1.04 → 1, across the frame's whole time on show | 1.1s, `ease.out` |
| Frame on show | wipe + hold before the next one starts | ≈1.1s each → ≈7.7s total |
| Progress | 7 marks, each fill `scaleX` 0 → 1 over its frame's time | linear |
| Back to cover | top frame collapses back down (reverse wipe), then all reset | `duration.lg`, `ease.in` |

Transform, opacity and clip-path only.

### Behaviour
States: **rest** (cover) → **playing** → **ended** (holding frame 7).

| Trigger | Effect |
|---|---|
| Pointer enters the tile (`hover: hover` + `pointer: fine`) | arm, play, strip holds (`gallery:hold`), **without** the comic clip's nudge: nudging moves the tile under the pointer and could trip `pointerleave` |
| Pointer leaves | back to cover, release hold |
| Button "Play the story" (any input) | arm, play, hold **with** the nudge (like the comic clip) |
| Button while playing: "Stop" | back to cover, release hold |
| Reel ends | holds on frame 7. Hover path keeps the hold until leave. Button path releases it and the button becomes "Replay" |
| Tile leaves the screen | instant reset to cover, release hold |

- **Button**: same pill as the comic clip's (bottom-left of the tile, icon
  only on phones with an sr-only label, a full label from `md`), ≥44px. Rest /
  hover / focus-visible / active states come from the shared pill classes.
- **The strip's hidden copy**: `<li inert>` blocks pointer events, so a visitor
  hovering the copy would get nothing. This item is exempt from `inert` the way
  the comic clip is, with the copy's button at `tabIndex={-1}` and mouse-down
  focus kept out.

### Reduced motion (designed static state)
No hover autoplay, no wipe, no scale. The button reads "Next photo · 2 / 7" and
swaps frames instantly, wrapping from frame 7 back to the cover. The strip is already a
static scroller here, so there's nothing to hold.

### No JS
The cover photo and caption, exactly as today. The frames stay hidden.

## Constraints
- CLAUDE.md motion rules: `useGSAP` with scope, `contextSafe` for handlers,
  imports from `@/motion/registry`, tokens only, reduced-motion branch.
- Signature interactions: this is a per-item treatment, like the comic clip,
  inside the gallery's existing language (its wipe and hold), not a new
  site-wide interaction.
- Budget: no new dependency. The frames cost nothing until the first intent.

## Left to the builder
- Exact pill extraction (shared constant vs. copy) between ComicClip and
  StoryReel.
- How `gallery:hold` carries "no nudge" (event detail shape), keeping
  ComicClip working unchanged.
- Final English alt wording, within the beats above.

## Verification
`pnpm build` + lint clean. Browser checks on a production build: hover play /
leave / end, button play / stop / replay, keyboard only, the hidden copy,
reduced-motion emulation, JS disabled, network shows no frame requests before
first intent, no CLS, 360 / 768 / 1024 / 1440 / 1920 and 200% zoom, Lighthouse
mobile.
