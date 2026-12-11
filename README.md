# The Jingle Archives

Open **index.html** in your browser (double-click it) to see the site.

Everything you add goes through one file: **content.js**. Open it in any text
editor (TextEdit in plain-text mode, VS Code, etc.). Anything left empty shows a
dashed placeholder until you fill it in.

## Add the main photo (home page)
Save it as `images/home/main.jpg`. That's it. To change the white text on top
of it, edit `kicker`, `title` and `subtitle` under `home` in content.js.
If faces are cropped, set `photoPosition` to e.g. `"center top"`.

## Add this year's presentation (page 2)
1. Put the photos in `images/presentation/2026/`.
2. List them under `thisYear.slides`, in order:
   ```js
   slides: [
     "images/presentation/2026/01.jpg",
     { src: "images/presentation/2026/02.jpg", caption: "Tree day!" },
     { title: "Thank you", text: "Merry Christmas, everyone." },  // a text-only slide
   ]
   ```
Presenting: click the slide, use the arrow keys / space bar, or swipe on a
phone. Press **F** or the corner button for full screen.

## Add previous years (the scrolling strip on page 2)
Put each year in its own folder, e.g. `images/past-years/2025/`, then add:
```js
pastYears: [
  { year: 2025, cover: "images/past-years/2025/cover.jpg",
    slides: ["images/past-years/2025/01.jpg", "images/past-years/2025/02.jpg"] },
]
```

## Add gallery photos (page 3)
```js
gallery: [
  { title: "Christmas 2025", photos: ["images/gallery/2025/IMG_0001.jpg", "images/gallery/2025/IMG_0002.jpg"] },
]
```

## Add songs (page 4, and the music on page 2)
Put the files in `music/` (.mp3 works best), then:
```js
songs: [
  { title: "My First Song", file: "music/my-first-song.mp3", note: "Christmas 2023" },
]
```

## Good to know
- File names must match exactly, including capital letters and the extension
  (`.jpg` vs `.JPG`). If a file can't be found, the site shows a placeholder
  that names the missing file.
- The presentation page starts the music when you open it from the red book.
  If you land on it directly (e.g. refreshing the page), browsers block sound
  until you tap something, so a "Tap to start the music" button appears.
- Leaving the presentation page stops the music. On the Songbook page you can
  choose whether the next song plays in order or at random when one ends.

## The Add tool (add.html)
Once the site is on GitHub Pages, open `https://lksilver.github.io/jingle-archives/add.html`
(bookmark it on your phone). Pick photos or videos, from Google Photos or from your
device, choose Gallery, Presentation (any year) or the Home page, and tap
**Add to the website**. The files are saved to GitHub and listed in `uploads.js`;
the site updates about a minute later.

- First time on each device it asks for a GitHub key (instructions are on the page).
- "Pick from Google Photos" needs a one-time Google setup (also on the page).
  Without it, save photos from Google Photos to your device and use
  "Choose from this device".
- Photos are resized to 2400 px. Videos up to about 95 MB; MP4 plays everywhere,
  iPhone .mov files may not play in Chrome.
- To remove something you added, delete its line in `uploads.js`.
- Files added this way live on GitHub, not in this folder.
