/**
 * Controls shared by the gallery tiles that do more than show a photo (the
 * comic clip, the story reel).
 */

/** The round pill a tile's controls sit in, over the photo or clip. */
export const tilePill =
  "press pointer-events-auto inline-flex min-h-11 items-center gap-2 rounded-full bg-black/70 text-sm font-medium text-white hover:bg-black/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white active:scale-97";

/**
 * `on`: this tile wants the strip still (or no longer does). `nudge`: also
 * slide the tile fully into the window while held. The strip stays still
 * while any tile holds it, and slides back only when the last one lets go.
 */
export type GalleryHoldDetail = { on: boolean; nudge: boolean };

/** Ask the gallery strip to stop drifting (or let it go again). */
export function holdGallery(
  from: Element,
  on: boolean,
  options?: { nudge?: boolean }
): void {
  from.dispatchEvent(
    new CustomEvent<GalleryHoldDetail>("gallery:hold", {
      bubbles: true,
      detail: { on, nudge: options?.nudge ?? true },
    })
  );
}
