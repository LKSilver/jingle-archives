/* Merges photos, videos and songs added with the Add tool (uploads.js) into the
   content from content.js. Used by the site and by add.html. */
(function () {
  'use strict';
  window.jingleIsVideo = function (src) { return /\.(mp4|webm|mov|m4v|ogv)(\?|#|$)/i.test(src || ''); };

  window.jingleMerge = function (C, added) {
    C = C || {};
    (added || []).forEach(function (a) {
      try {
        if (!a || !a.src) return;
        var item = { src: a.src, caption: a.caption || '' };
        if (a.page === 'home') {
          C.home = C.home || {};
          C.home.photo = a.src;
        } else if (a.page === 'presentation') {
          C.thisYear = C.thisYear || {};
          var ty = +C.thisYear.year || new Date().getFullYear();
          var y = +a.year || ty, deck;
          if (y === ty) deck = C.thisYear;
          else {
            C.pastYears = C.pastYears || [];
            deck = C.pastYears.find(function (p) { return +p.year === y; });
            if (!deck) { deck = { year: y, slides: [] }; C.pastYears.push(deck); }
          }
          deck.slides = deck.slides || [];
          deck.slides.push(item);
          if (a.cover) deck.cover = a.src;
        } else if (a.page === 'songs') {
          C.songs = C.songs || [];
          C.songs.push({ title: a.title || a.caption || '', file: a.src, note: a.note || '' });
        } else if (a.page === 'gallery') {
          C.gallery = C.gallery || [];
          if (C.gallery.length && (typeof C.gallery[0] === 'string' || C.gallery[0].src)) C.gallery = [{ title: '', photos: C.gallery }];
          var t = a.section || '';
          var sec = C.gallery.find(function (s) { return (s.title || '') === t; });
          if (!sec) { sec = { title: t, photos: [] }; C.gallery.unshift(sec); }
          sec.photos = sec.photos || [];
          sec.photos.push(item);
        }
      } catch (e) { if (window.console) console.error(e); }
    });
    if (C.pastYears) C.pastYears.sort(function (a, b) { return b.year - a.year; });
    return C;
  };
})();
