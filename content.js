/* ==========================================================================
   THE JINGLE ARCHIVES — your content lives here
   --------------------------------------------------------------------------
   This is the only file you need to edit to add photos, songs and text.
   Paths are relative to this folder, e.g. "images/gallery/2025/tree.jpg".
   Anything left empty shows a placeholder on the site until you fill it in.
   See README.md for step-by-step instructions.
   ========================================================================== */

window.JINGLE = {

  /* ---------- PAGE 1: HOME ---------------------------------------------- */
  home: {
    photo: "images/home/main.jpg",        // <- save your main photo with this name
    photoPosition: "center",              // e.g. "center top" if faces get cropped
    kicker: "A family Christmas tradition",
    title: "The Jingle Archives",
    subtitle: "Every song, every photo, every Christmas — kept in one place."
  },

  /* ---------- PAGE 2: THE PRESENTATION ---------------------------------- */
  // This year's presentation. Each slide can be a photo, a photo with a
  // caption, or a text-only slide.
  thisYear: {
    year: 2026,
    title: "Christmas 2026",
    slides: [
      // "images/presentation/2026/01.jpg",
      // { src: "images/presentation/2026/02.jpg", caption: "Tree day!" },
      // { title: "Thank you", text: "Merry Christmas, everyone." },
    ]
  },

  // Previous years. These appear in the scrolling strip under the slides.
  // "cover" is the preview photo; if left out, the first slide is used.
  pastYears: [
    // {
    //   year: 2025,
    //   title: "Christmas 2025",
    //   cover: "images/past-years/2025/cover.jpg",
    //   slides: [
    //     "images/past-years/2025/01.jpg",
    //     { src: "images/past-years/2025/02.jpg", caption: "Snow at last" },
    //   ]
    // },
  ],

  /* ---------- PAGE 3: THE GALLERY --------------------------------------- */
  // Group photos into sections (newest first looks nice), or just list them.
  gallery: [
    // {
    //   title: "Christmas 2025",
    //   photos: [
    //     "images/gallery/2025/IMG_0001.jpg",
    //     { src: "images/gallery/2025/IMG_0002.jpg", caption: "Cookie disaster" },
    //   ]
    // },
  ],

  /* ---------- PAGE 4: THE SONGBOOK -------------------------------------- */
  songbook: {
    title: "The Songbook",
    subtitle: "Original songs, written and recorded for our Christmases."
  },

  // These also play automatically on the Presentation page.
  songs: [
    // { title: "My First Song", file: "music/my-first-song.mp3", note: "Christmas 2023" },
    // { title: "Another Song",  file: "music/another-song.mp3" },
  ]
};
