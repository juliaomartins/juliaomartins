import { GalleryItem } from "@/types/gallery";

/**
 * The gallery strip, from public/gallery. Files are named by date so the
 * folder reads in order too; the strip itself sorts on `date`, newest first.
 *
 * Dates come from each file's camera metadata where it had one. The hills
 * photo carried none (November 2026), the year-end party photo carried none
 * either (its EXIF was stripped; dated from the filename), and the DRCCMD
 * photo is dated to the event (2–3 October 2026); only the month is shown,
 * so day-level precision there just keeps the order right.
 */
export const galleryItems: readonly GalleryItem[] = [
  {
    id: "yearEndPartyLuckyDraw",
    src: "/gallery/juliao-martins-2026-12-19-telemor-year-end-party-lucky-draw.jpg",
    date: "2026-12-19",
    width: 2560,
    height: 1920,
    // The win, in order: from the originals' file numbers 1, 3, 5, 7, 9, 11
    // and 15, never their EXIF times (the two cameras' clocks were ~70
    // minutes apart). Cropped to the cover's 4:3 at its size.
    story: {
      frames: [
        { id: "nameOnScreen", src: "/gallery/juliao-martins-2026-12-19-telemor-year-end-party-lucky-draw-01-name-on-screen.jpg" },
        { id: "celebrating", src: "/gallery/juliao-martins-2026-12-19-telemor-year-end-party-lucky-draw-02-celebrating.jpg" },
        { id: "walkingUp", src: "/gallery/juliao-martins-2026-12-19-telemor-year-end-party-lucky-draw-03-walking-up.jpg" },
        { id: "withTheCio", src: "/gallery/juliao-martins-2026-12-19-telemor-year-end-party-lucky-draw-04-with-the-cio.jpg" },
        { id: "onStage", src: "/gallery/juliao-martins-2026-12-19-telemor-year-end-party-lucky-draw-05-on-stage.jpg" },
        { id: "handshake", src: "/gallery/juliao-martins-2026-12-19-telemor-year-end-party-lucky-draw-06-handshake.jpg" },
        { id: "prizePhoto", src: "/gallery/juliao-martins-2026-12-19-telemor-year-end-party-lucky-draw-07-prize-photo.jpg" },
      ],
    },
  },
  { id: "hills", src: "/gallery/juliao-martins-2026-11-mount-rabilau-maubisse.jpg", date: "2026-11-01", width: 1536, height: 2048 },
  {
    id: "hacktoberfestCheer",
    src: "/gallery/juliao-martins-2026-10-25-dili-hacktoberfest.mp4",
    date: "2026-10-25T14:29",
    width: 1280,
    height: 720,
    video: { poster: "/gallery/juliao-martins-2026-10-25-dili-hacktoberfest-poster.webp", comic: true },
  },
  { id: "hacktoberfestFriends", src: "/gallery/juliao-martins-2026-10-24-dili-hacktoberfest-friends.jpg", date: "2026-10-24T21:27", width: 800, height: 450 },
  { id: "hacktoberfestGroup", src: "/gallery/juliao-martins-2026-10-24-dili-hacktoberfest-group.jpg", date: "2026-10-24T17:39", width: 800, height: 450 },
  { id: "drccmdInovtec", src: "/gallery/juliao-martins-2026-10-drccmd-inovtec.webp", date: "2026-10-03", width: 750, height: 500 },
  // Same day; listed in the order they were taken, later first (the sort is
  // stable, so equal dates keep this order).
  { id: "monographDefenseIob", src: "/gallery/juliao-martins-2026-09-24-monograph-defense-day-iob.jpg", date: "2026-09-24", width: 1536, height: 2048 },
  { id: "monographDefense", src: "/gallery/juliao-martins-2026-09-24-monograph-defense-day.jpg", date: "2026-09-24", width: 1536, height: 2048 },
  { id: "picnicTeam", src: "/gallery/juliao-martins-2026-07-18-telemor-island-picnic-team.jpg", date: "2026-07-18T16:26", width: 2048, height: 1365 },
];
