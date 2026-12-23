"use client";

import { useGSAP } from "@gsap/react";
import { ChevronRight, Play, RotateCcw, Square } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import {
  startTransition,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
} from "react";

import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { gsap } from "@/motion/registry";
import { clip, duration, ease, storyReel } from "@/motion/tokens";
import type { StoryFrame } from "@/types/gallery";

import { holdGallery, tilePill } from "./galleryControls";

type Props = {
  cover: string;
  frames: readonly StoryFrame[];
  /** The cover's caption, as its alt text. */
  label: string;
  sizes: string;
  /** The loop's hidden copy: playable, but out of the tab order. */
  clone?: boolean;
};

/** rest: the cover · playing: frames wiping in · ended: holding the last. */
type State = "rest" | "playing" | "ended";
type Source = "hover" | "button";

const isReady = (img: HTMLImageElement) => img.complete && img.naturalWidth > 0;

/**
 * Settles true once the frame's photo has loaded and decoded, false if it
 * fails or isn't there within `wait` seconds: the reel passes over it rather
 * than wiping in a blank frame, or waiting on a request that never answers.
 *
 * The <img> may not exist yet: frames mount on arming, a render after the
 * press that started the reel. Waiting for the load before decode() matters
 * too: a pending decode() rejects when a lazy image's request starts or
 * changes in some engines, which would let a frame wipe in blank.
 */
const frameReady = (layer: HTMLElement, wait: number): Promise<boolean> =>
  new Promise<boolean>((resolve) => {
    let done = false;
    const finish = (ok: boolean) => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      observer.disconnect();
      resolve(ok);
    };
    const timer = window.setTimeout(() => finish(false), wait * 1000);
    const watch = (img: HTMLImageElement) => {
      const loaded = () =>
        img
          .decode()
          .catch(() => {})
          .then(() => finish(isReady(img)));
      if (img.complete) void loaded();
      else {
        img.addEventListener("load", () => void loaded(), { once: true });
        img.addEventListener("error", () => finish(false), { once: true });
      }
    };
    const observer = new MutationObserver(() => {
      const mounted = layer.querySelector("img");
      if (!mounted) return;
      observer.disconnect();
      watch(mounted);
    });
    const img = layer.querySelector("img");
    if (img) watch(img);
    else observer.observe(layer, { childList: true, subtree: true });
  });

/**
 * A gallery photo that opens into its story: the frames play over the cover
 * in order, each wiping up from its lower edge (the site's `clip` unveil)
 * and settling from a slight scale, with a progress mark per frame.
 *
 * - Mouse: plays while the pointer is over it and returns to the cover when
 *   it leaves. The strip holds still meanwhile, without the comic clip's
 *   nudge: sliding the tile under a resting pointer could pull it out from
 *   under it.
 * - Button (touch, keyboard, any pointer): play / stop / replay, holding the
 *   strip with the nudge until the story ends.
 * - The frames' images mount on the first hover, focus or press, so only
 *   visitors who ask for the story download it (a hidden <img> in the HTML
 *   is fetched anyway by browsers without loading="lazy"). A frame that
 *   hasn't loaded yet holds the one before it on screen; one that fails, or
 *   takes longer than `storyReel.frameWait`, is passed over.
 * - Screen readers get the cover and the story as a list, in the server
 *   HTML; the frames on screen stay hidden from them, so nothing changes
 *   under a reader mid-sentence.
 * - Off-screen it snaps back to the cover and lets the strip go.
 *
 * Reduced motion: nothing plays by itself; the button steps through the
 * photos instantly and wraps back to the cover. No JS: the cover alone.
 */
export default function StoryReel({
  cover,
  frames,
  label,
  sizes,
  clone = false,
}: Props) {
  const t = useTranslations("gallery.story");
  const rootRef = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();

  const [armed, setArmed] = useState(false);
  const [state, setState] = useState<State>("rest");
  const [current, setCurrent] = useState(0);
  const [stopReady, setStopReady] = useState(false);

  const stateRef = useRef<State>("rest");
  const currentRef = useRef(0);
  const sourceRef = useRef<Source | null>(null);
  /** Stopped from the button while hovered: don't restart until it leaves. */
  const suppressHoverRef = useRef(false);
  const holdingRef = useRef(false);
  /** Bumped on every play / stop, so a late load can tell it is stale. */
  const runRef = useRef(0);
  const timelineRef = useRef<gsap.core.Timeline | null>(null);
  /** The GSAP context the handlers record their animations in (useGSAP). */
  const sessionRef = useRef<gsap.Context | null>(null);
  const reducedRef = useRef(false);
  /**
   * Whether a press now means Stop. A hover play waits `storyReel.grace`
   * first: the pointer reaches the pill while hover starts the reel, and the
   * click it was aiming as "Play the story" must not land on a Stop.
   */
  const stopReadyRef = useRef(false);
  const armStop = (ready: boolean) => {
    stopReadyRef.current = ready;
    setStopReady(ready);
  };

  const go = (next: State) => {
    stateRef.current = next;
    setState(next);
  };
  const show = (n: number) => {
    currentRef.current = n;
    setCurrent(n);
  };
  // A transition: mounting seven images is the heaviest render here, and it
  // shouldn't sit inside the press or hover that asked for them. The reel
  // waits for each image as it comes (frameReady).
  const arm = () => startTransition(() => setArmed(true));

  /** Hold (or release) the strip, dispatching only on a change. */
  const setHold = (on: boolean, nudge = true) => {
    const root = rootRef.current;
    if (!root || holdingRef.current === on) return;
    holdingRef.current = on;
    holdGallery(root, on, { nudge });
  };

  /** Stops whatever the last play, stop or step started, and forgets it. */
  const endSession = () => {
    timelineRef.current?.kill();
    timelineRef.current = null;
    sessionRef.current?.kill();
  };

  const parts = () => {
    const root = rootRef.current;
    if (!root) return null;
    return {
      layers: gsap.utils.toArray<HTMLElement>("[data-story-frame]", root),
      images: gsap.utils.toArray<HTMLElement>("[data-story-image]", root),
      fills: gsap.utils.toArray<HTMLElement>("[data-story-mark]", root),
      marks: root.querySelector<HTMLElement>("[data-story-marks]"),
    };
  };
  type Parts = NonNullable<ReturnType<typeof parts>>;

  /** Every frame hidden and at rest; the cover on show. */
  const reset = (p: Parts) => {
    gsap.set(p.layers, { clipPath: clip.hidden });
    gsap.set(p.images, { scale: 1 });
    gsap.set(p.fills, { scaleX: 0 });
    if (p.marks) gsap.set(p.marks, { opacity: 0 });
    show(0);
  };

  /** Back to the cover: the top frame collapses down, or all at once. */
  const toCover = (animated: boolean) => {
    const p = parts();
    if (!p) return;
    const run = ++runRef.current;
    endSession();
    sourceRef.current = null;
    const top = currentRef.current;
    go("rest");
    if (!animated || top === 0) {
      reset(p);
      return;
    }
    // Hide everything under the top frame first, or collapsing it would
    // reveal the frame before it instead of the cover.
    p.layers.forEach((layer, i) => {
      if (i !== top - 1) gsap.set(layer, { clipPath: clip.hidden });
    });
    show(0);
    const back = gsap.timeline({
      onComplete: () => {
        if (run === runRef.current) reset(p);
      },
    });
    back.to(p.layers[top - 1], {
      clipPath: clip.hidden,
      duration: storyReel.back,
      ease: ease.in,
    });
    if (p.marks) {
      back.to(p.marks, { opacity: 0, duration: storyReel.back, ease: ease.in }, 0);
    }
    timelineRef.current = back;
  };

  const play = (source: Source) => {
    const p = parts();
    if (!p) return;
    arm();
    const run = ++runRef.current;
    endSession();
    // Hold first: the strip's nudge measures layout, which is cheap before
    // this handler has written any styles and a forced reflow after.
    setHold(true, source === "button");
    reset(p);
    sourceRef.current = source;
    suppressHoverRef.current = false;
    go("playing");
    armStop(source === "button");
    // Start states, set once here: the tweens below are plain `to`s, which
    // read them only when the playhead reaches each frame. Twenty-one
    // `fromTo`s would all render at creation, inside the hover handler.
    gsap.set(p.images, { scale: storyReel.scaleFrom });

    const tl = gsap.timeline({
      onComplete: () => {
        if (run !== runRef.current) return;
        go("ended");
        if (sourceRef.current === "button") setHold(false);
      },
    });
    if (p.marks) {
      tl.to(p.marks, { opacity: 1, duration: duration.md, ease: ease.out }, 0);
    }
    if (source === "hover") {
      tl.call(
        () => {
          if (run === runRef.current) armStop(true);
        },
        [],
        storyReel.grace
      );
    }
    p.layers.forEach((layer, i) => {
      const at = i * storyReel.step;
      tl.call(
        () => {
          const img = layer.querySelector("img");
          if (img && isReady(img)) {
            show(i + 1);
            return;
          }
          // Not mounted or not loaded yet: hold the frame before it until it
          // is. One that fails or takes too long never wipes in, and the
          // reel goes on (the frame before stays up for its turn).
          tl.pause();
          void frameReady(layer, storyReel.frameWait).then((ok) => {
            if (run !== runRef.current) return;
            if (ok) show(i + 1);
            else tl.getTweensOf(layer).forEach((tween) => tween.kill());
            tl.resume();
          });
        },
        [],
        at
      );
      tl.to(
        layer,
        { clipPath: clip.shown, duration: storyReel.wipe, ease: ease.out },
        at
      );
      if (p.images[i]) {
        tl.to(
          p.images[i],
          { scale: 1, duration: storyReel.step, ease: ease.out },
          at
        );
      }
      if (p.fills[i]) {
        tl.to(
          p.fills[i],
          { scaleX: 1, duration: storyReel.step, ease: ease.none },
          at
        );
      }
    });
    timelineRef.current = tl;
  };

  /**
   * Reduced motion: the next photo at once (once it has loaded), wrapping
   * back to the cover. A photo that fails or takes too long is passed over.
   */
  const step = () => {
    const p = parts();
    if (!p) return;
    endSession();
    const from = currentRef.current;
    const run = ++runRef.current;
    const after = (n: number) => (n === frames.length ? 0 : n + 1);
    const swap = (to: number) => {
      if (from > 0) gsap.set(p.layers[from - 1], { clipPath: clip.hidden });
      if (to > 0) gsap.set(p.layers[to - 1], { clipPath: clip.shown });
      show(to);
    };
    const advance = (to: number) => {
      const layer = to > 0 ? p.layers[to - 1] : null;
      const img = layer?.querySelector("img");
      if (!layer || (img && isReady(img))) {
        swap(to);
        return;
      }
      void frameReady(layer, storyReel.frameWait).then((ok) => {
        if (run !== runRef.current) return;
        if (ok) swap(to);
        else advance(after(to));
      });
    };
    advance(after(from));
  };

  /** Event handlers, built once the GSAP context exists. */
  const handlersRef = useRef<{
    enter: (event: PointerEvent) => void;
    leave: (event: PointerEvent) => void;
    button: () => void;
  } | null>(null);

  useGSAP(
    () => {
      const root = rootRef.current;
      if (!root) return;
      // Parse every transform once now, not inside the first hover.
      gsap.set(gsap.utils.toArray<HTMLElement>("[data-story-mark]", root), {
        scaleX: 0,
      });
      gsap.set(gsap.utils.toArray<HTMLElement>("[data-story-image]", root), {
        scale: 1,
      });

      const mm = gsap.matchMedia();
      mm.add(
        {
          full: "(prefers-reduced-motion: no-preference)",
          still: "(prefers-reduced-motion: reduce)",
        },
        (context) => {
          reducedRef.current = Boolean(context.conditions?.still);
          // Leaving this mode (or unmounting): drop whatever was playing.
          return () => {
            runRef.current++;
            endSession();
            sourceRef.current = null;
            const p = parts();
            if (p) reset(p);
            go("rest");
            setHold(false);
          };
        }
      );

      // The handlers run inside a child context of their own, which is
      // what contextSafe does with the hook's: unmounting still reverts
      // what is running. Every play, stop or step empties it first
      // (endSession), so it records one session at most; the hook's own
      // context would keep every tween of every hover until unmount.
      const session = gsap.context(() => {});
      sessionRef.current = session;
      const inSession = (body: () => void) => {
        session.add(() => {
          body();
        });
      };

      handlersRef.current = {
        enter: (event) =>
          inSession(() => {
            const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
            if (event.pointerType !== "mouse" || !fine || reducedRef.current) return;
            arm();
            if (stateRef.current === "rest" && !suppressHoverRef.current) play("hover");
          }),
        // A mouse leaving brings the cover back, whatever started the play.
        // Touch is skipped: a tap fires pointerleave before its click.
        leave: (event) =>
          inSession(() => {
            suppressHoverRef.current = false;
            if (event.pointerType !== "mouse" || reducedRef.current) return;
            if (stateRef.current === "rest" && currentRef.current === 0) return;
            toCover(true);
            setHold(false);
          }),
        button: () =>
          inSession(() => {
            arm();
            if (reducedRef.current) {
              step();
              return;
            }
            if (stateRef.current === "playing") {
              // Early in a hover play the pill still reads "Play the story":
              // the press is the play the visitor aimed at. It keeps going.
              if (!stopReadyRef.current) return;
              if (sourceRef.current === "hover") suppressHoverRef.current = true;
              toCover(true);
              setHold(false);
              return;
            }
            play("button");
          }),
      };

      // Off-screen: snap back to the cover and let the strip go.
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) return;
          inSession(() => {
            if (stateRef.current === "rest" && currentRef.current === 0) return;
            toCover(false);
            setHold(false);
          });
        },
        { threshold: 0 }
      );
      observer.observe(root);

      return () => {
        observer.disconnect();
        handlersRef.current = null;
        sessionRef.current = null;
        mm.revert();
      };
    },
    { scope: rootRef }
  );

  // The copy sits in an aria-hidden list: let the mouse use it without
  // moving focus into it.
  const keepFocus = clone
    ? (event: MouseEvent) => event.preventDefault()
    : undefined;

  // The images themselves never change: memoized, a state change (arming,
  // each new frame) re-renders only their wrappers, not eight next/image
  // srcset builds.
  const coverImage = useMemo(
    () => <Image src={cover} alt={label} fill sizes={sizes} className="object-cover" />,
    [cover, label, sizes]
  );
  const frameImages = useMemo(
    () =>
      frames.map((frame) => (
        <Image
          key={frame.id}
          src={frame.src}
          alt={t(`frames.${frame.id}`)}
          fill
          sizes={sizes}
          className="object-cover"
        />
      )),
    [frames, sizes, t]
  );

  const total = frames.length;
  const [text, Icon] = reduced
    ? current === 0
      ? [t("play"), Play]
      : current === total
        ? [t("restart", { current, total }), RotateCcw]
        : [t("next", { current, total }), ChevronRight]
    : state === "playing" && stopReady
      ? [t("stop"), Square]
      : state === "ended"
        ? [t("replay"), RotateCcw]
        : [t("play"), Play];

  return (
    <div
      ref={rootRef}
      data-story-reel=""
      data-state={state}
      data-current={current}
      onPointerEnter={(event) => handlersRef.current?.enter(event)}
      onPointerLeave={(event) => handlersRef.current?.leave(event)}
      className="absolute inset-0"
    >
      {coverImage}

      <div className="sr-only">
        <p>{t("list", { total })}</p>
        <ol>
          {frames.map((frame) => (
            <li key={frame.id}>{t(`frames.${frame.id}`)}</li>
          ))}
        </ol>
      </div>

      {/* Frames: always there to animate, their images only once armed.
          The scale is on the inner wrapper, which exists before them. */}
      {frames.map((frame, i) => (
        <div
          key={frame.id}
          data-story-frame=""
          aria-hidden="true"
          className="absolute inset-0 overflow-hidden"
          style={{ clipPath: clip.hidden }}
        >
          <div data-story-image="" className="absolute inset-0">
            {armed && frameImages[i]}
          </div>
        </div>
      ))}

      {/* Progress: one mark per frame. Its fill's scale belongs to GSAP —
          no scale-x utility, which Tailwind compiles to the separate CSS
          `scale` property and would multiply with GSAP's transform. */}
      {!reduced && (
        <div
          data-story-marks=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-3 top-3 flex gap-1 opacity-0"
        >
          {frames.map((frame) => (
            <span
              key={frame.id}
              className="h-0.5 flex-1 overflow-hidden rounded-full bg-white/40"
            >
              <span data-story-mark="" className="block h-full origin-left bg-white" />
            </span>
          ))}
        </div>
      )}

      {/* Needs JS: hidden without it (globals.css), so no dead button sits on
          the cover. */}
      <div
        data-story-controls=""
        className="pointer-events-none absolute inset-x-2 bottom-2 flex"
      >
        <button
          type="button"
          onClick={() => handlersRef.current?.button()}
          onFocus={arm}
          onMouseDown={keepFocus}
          tabIndex={clone ? -1 : undefined}
          // Icon only on a phone, where the photo is small; the label stays
          // for assistive tech.
          className={`${tilePill} w-11 justify-center md:w-auto md:pl-4 md:pr-5`}
        >
          <Icon aria-hidden className="size-4" />
          <span className="sr-only md:not-sr-only">{text}</span>
        </button>
      </div>
    </div>
  );
}
