/** One photo of a story reel: shown in order over the cover (StoryReel). */
export type StoryFrame = {
  /** Stable id; also the alt key in messages (gallery.story.frames.<id>). */
  id: string;
  src: string;
};

export type GalleryItem = {
  /** Stable id; also the caption key in messages (gallery.captions.<id>). */
  id: string;
  src: string;
  /**
   * When it was taken, as an ISO date (YYYY-MM-DD, or YYYY-MM-DDTHH:mm to
   * order shots from the same day). The strip shows newest first, sorted on
   * this, and labels each piece with its month and year.
   */
  date: string;
  /** Intrinsic size: the strip renders every photo at one height, so the
   * width (and the reserved box, so no CLS) comes from this ratio. */
  width: number;
  height: number;
  /**
   * Present when this slide is a looping clip rather than a still. `comic`
   * adds the comic overlay and the play-with-sound control (ComicClip); its
   * choreography is cut to that one clip's audio, so it is not a generic flag.
   */
  video?: { poster: string; comic?: boolean };
  /**
   * Present when the photo opens into a short story: these frames play over
   * it in order on hover or from its button (StoryReel). Every frame is
   * exported at the item's own width and height, so they share its box.
   */
  story?: { frames: readonly StoryFrame[] };
};
