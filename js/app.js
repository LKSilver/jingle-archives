/* The Jingle Archives — site logic. Content lives in content.js. */
(() => {
  'use strict';

  const C = window.jingleMerge ? window.jingleMerge(window.JINGLE || {}, window.JINGLE_ADDED) : (window.JINGLE || {});
  const isVideo = window.jingleIsVideo || (s => /\.(mp4|webm|mov|m4v|ogv)(\?|#|$)/i.test(s || ''));
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const fmt = t => { if (!isFinite(t) || t < 0) return '0:00'; t = Math.floor(t); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const ICON = {
    chevL: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
    chevR: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.4-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4.2" height="16" rx="1.2"/><rect x="13.8" y="4" width="4.2" height="16" rx="1.2"/></svg>',
    prev: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="4" y="5" width="2.6" height="14" rx="1"/><path d="M19.5 5.6v12.8a1 1 0 0 1-1.55.83L8.6 12.83a1 1 0 0 1 0-1.66l9.35-6.4a1 1 0 0 1 1.55.83z"/></svg>',
    next: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="17.4" y="5" width="2.6" height="14" rx="1"/><path d="M4.5 5.6v12.8a1 1 0 0 0 1.55.83l9.35-6.4a1 1 0 0 0 0-1.66L6.05 4.77a1 1 0 0 0-1.55.83z"/></svg>',
    shuffle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>',
    inorder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h11M4 12h11M4 18h7M17 14l4 4-4 4" transform="translate(0,-2)"/></svg>',
    expand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
    camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8.5A2.5 2.5 0 0 1 5.5 6h1.8l1.5-2h6.4l1.5 2h1.8A2.5 2.5 0 0 1 21 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/><circle cx="12" cy="12.5" r="3.6"/></svg>',
    music: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19 3.2v11.3a3 3 0 1 1-2-2.83V7.4L10 8.9v7.6a3 3 0 1 1-2-2.83V6.6a1 1 0 0 1 .8-.98l9-1.9a1 1 0 0 1 1.2.98z"/></svg>'
  };

  /* ---------------------------------------------------------------- helpers */
  function placeholder(label, sub) {
    return el('div', 'ph', `<div class="ph-inner">${ICON.camera}<strong>${esc(label)}</strong>${sub ? `<span>${esc(sub)}</span>` : ''}</div>`);
  }
  // An <img> that turns into a placeholder if the file can't be found.
  // Videos: a still first frame (thumbnails) or a player with controls.
  function photo(src, alt, label, cls, controls) {
    if (!src) return placeholder(label || 'Photo goes here');
    if (isVideo(src)) {
      const v = document.createElement('video');
      if (cls) v.className = cls;
      v.muted = !controls; v.playsInline = true; v.preload = 'metadata';
      v.setAttribute('playsinline', '');
      if (controls) v.controls = true;
      v.addEventListener('error', () => v.replaceWith(placeholder(label || 'Video goes here', `Couldn’t play ${src}`)), { once: true });
      v.src = src + '#t=0.1';
      return v;
    }
    const img = new Image();
    if (cls) img.className = cls;
    img.alt = alt || '';
    img.decoding = 'async';
    img.addEventListener('error', () => img.replaceWith(placeholder(label || 'Photo goes here', `Couldn’t find ${src}`)), { once: true });
    img.src = src;
    return img;
  }
  function onSwipe(node, onLeft, onRight) {
    let x0 = null, y0 = null;
    node.addEventListener('touchstart', e => { const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; }, { passive: true });
    node.addEventListener('touchend', e => {
      if (x0 == null) return;
      const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
      x0 = null;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) { node._swiped = Date.now(); dx < 0 ? onLeft() : onRight(); }
    }, { passive: true });
  }
  const typing = e => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;


  /* ---------------------------------------------------------- ornaments */
  let ornId = 0;
  // Jewel tones picked from the lights in the main home photo
  const ORN_COLORS = {
    red: ['#ff6b74', '#e0233a', '#7a0a1a'], gold: ['#ffe9a3', '#f2b233', '#8f5a0c'],
    green: ['#9dffb8', '#22d36a', '#0a5a2a'], pink: ['#ffb3e6', '#ff3fb4', '#8a0f5e'],
    cyan: ['#c4fbff', '#27d3f0', '#0a5f7a'], purple: ['#e0c2ff', '#9a4dff', '#3d1180'],
    silver: ['#ffffff', '#cfd3d6', '#7d858c']
  };
  function bauble(color, size, style) {
    const [hi, mid, lo] = ORN_COLORS[color] || ORN_COLORS.red, id = 'og' + (++ornId);
    const w = size, h = Math.round(size * 1.3);
    const deco = style === 'stripe'
      ? '<path d="M3 30q17 7 34 0M2.5 36q17 7 35 0" stroke="rgba(255,255,255,.55)" stroke-width="2.2" fill="none"/>'
      : style === 'dots'
        ? '<g fill="rgba(255,255,255,.6)"><circle cx="12" cy="28" r="1.6"/><circle cx="20" cy="25" r="1.6"/><circle cx="28" cy="28" r="1.6"/><circle cx="9" cy="37" r="1.6"/><circle cx="20" cy="40" r="1.6"/><circle cx="31" cy="37" r="1.6"/></g>'
        : '<path d="M20 15l2 6 6 .3-4.8 3.8 1.7 5.9-4.9-3.4-4.9 3.4 1.7-5.9L12 21.3l6-.3z" fill="rgba(255,240,200,.65)" transform="translate(0,9)"/>';
    return `<svg viewBox="0 0 40 52" width="${w}" height="${h}" aria-hidden="true">
      <defs><radialGradient id="${id}" cx="35%" cy="38%" r="70%"><stop offset="0" stop-color="${hi}"/><stop offset=".55" stop-color="${mid}"/><stop offset="1" stop-color="${lo}"/></radialGradient></defs>
      <path d="M17 3.5a3 3 0 0 1 6 0" stroke="#c9a24a" stroke-width="1.6" fill="none"/>
      <rect x="14.5" y="4" width="11" height="7" rx="1.5" fill="#d9b25e"/><path d="M15 6.5h10M15 8.5h10" stroke="#9c7428" stroke-width=".8"/>
      <circle cx="20" cy="31" r="19" fill="url(#${id})"/>
      ${deco}
      <ellipse cx="13" cy="23" rx="4.5" ry="6.5" fill="rgba(255,255,255,.35)" transform="rotate(30 13 23)"/>
    </svg>`;
  }
  // items: [side ('left'|'right'), offset (css), string px, size px, color, style, extra class]
  // Each hanging ornament is a little physics simulation: a weight on an
  // elastic rope, swayed by a gentle "breeze". Clicking flings it up at an
  // angle; it falls, the rope snaps taut, bounces and swings back to rest.
  const HANGING = new Set();
  const PHYS = { g: 1900, k: 1400, ropeDamp: 7, airDamp: 0.85, breeze: 0.045 };
  function ornaments(items) {
    const wrap = el('div', 'ornaments');
    wrap.setAttribute('aria-hidden', 'true');
    items.forEach(([side, off, len, size, color, style, cls], k) => {
      const o = el('div', 'orn-hang' + (cls ? ' ' + cls : ''),
        `<svg class="rope" width="1" height="1"><path/></svg><div class="orn-ball" style="left:${-size / 2}px">${bauble(color, size, style)}</div>`);
      o.style[side] = off;
      const st = {
        node: o, path: o.querySelector('path'), ball: o.querySelector('.orn-ball'),
        L: len, side, x: 0, y: len, vx: 0, vy: 0, ang: 0,
        period: 4.6 + (k % 3) * .9, phase: k * 1.7
      };
      st.x = Math.sin(PHYS.breeze * Math.sin(st.phase)) * len;
      st.ball.addEventListener('click', () => fling(st));
      draw(st);
      HANGING.add(st);
      wrap.appendChild(o);
    });
    startPhysics();
    return wrap;
  }
  function fling(st) {
    const rise = Math.max(34, st.L * 0.85);
    const dir = st.side === 'right' ? -1 : 1;
    st.vy = -Math.sqrt(2 * PHYS.g * rise);
    const room = Math.min(1, Math.max(.45, innerWidth / 1100));
    st.vx = dir * room * (80 + Math.random() * 70) + st.vx * .3;
  }
  function draw(st) {
    const { x, y, L } = st, d = Math.hypot(x, y) || 1;
    // slack rope sags into a curve; a taut rope is straight
    const slack = Math.max(0, L - d), sag = Math.min(L * .6, Math.sqrt(slack * L) * .9);
    st.path.setAttribute('d', `M0 0 Q${(x / 2).toFixed(2)} ${(y / 2 + sag).toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)}`);
    // the ornament lines up with the rope, easing smoothly while it's slack
    const target = -Math.atan2(x, y) * 180 / Math.PI;
    st.ang += (target - st.ang) * (slack > 1 ? .12 : .5);
    st.ball.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${st.ang.toFixed(2)}deg)`;
  }
  let physOn = false, lastT = 0, simT = 0;
  function startPhysics() {
    if (physOn || reduceMotion) return;
    physOn = true; lastT = performance.now();
    requestAnimationFrame(tick);
  }
  function tick(now) {
    let dt = Math.min(.05, (now - lastT) / 1000); lastT = now;
    const H = 1 / 240;
    HANGING.forEach(st => { if (!st.node.isConnected) HANGING.delete(st); });
    if (!HANGING.size) { physOn = false; return; }
    while (dt > 1e-6) {
      const h = Math.min(H, dt); dt -= h; simT += h;
      HANGING.forEach(st => {
        const wind = PHYS.breeze * Math.sin(2 * Math.PI * simT / st.period + st.phase);
        let ax = PHYS.g * wind, ay = PHYS.g;
        const d = Math.hypot(st.x, st.y);
        if (d > st.L) {
          const nx = st.x / d, ny = st.y / d, vr = st.vx * nx + st.vy * ny;
          const f = -PHYS.k * (d - st.L) - PHYS.ropeDamp * vr;
          ax += f * nx; ay += f * ny;
        }
        st.vx += ax * h; st.vy += ay * h;
        const damp = 1 - PHYS.airDamp * h;
        st.vx *= damp; st.vy *= damp;
        st.x += st.vx * h; st.y += st.vy * h;
      });
    }
    HANGING.forEach(draw);
    requestAnimationFrame(tick);
  }

  // The tiny ornaments on the Presentation page just hop.
  document.addEventListener('click', e => {
    const svg = e.target.closest && e.target.closest('.orn-inline svg');
    if (!svg) return;
    svg.classList.remove('hop'); void svg.offsetWidth; svg.classList.add('hop');
  });
  document.addEventListener('animationend', e => { if (e.animationName === 'hop') e.target.classList.remove('hop'); });

  /* ------------------------------------------------------------ content */
  const normSlide = s => typeof s === 'string' ? { src: s } : (s || {});
  const thisYear = C.thisYear || {};
  const baseYear = thisYear.year || new Date().getFullYear();
  const phSlides = (n, first) => Array.from({ length: n }, (_, i) => ({ placeholder: true, label: i === 0 && first ? first : `Slide ${i + 1} goes here` }));

  const DECKS = [];
  DECKS.push({
    year: baseYear,
    title: thisYear.title || `Christmas ${baseYear}`,
    eyebrow: 'This year',
    cover: thisYear.cover,
    slides: (thisYear.slides || []).length ? thisYear.slides.map(normSlide) : phSlides(5, 'Your first slide goes here')
  });
  // Only this year's presentation is shown; past years appear only if added.
  const past = (C.pastYears || []).filter(p => +p.year !== +baseYear);
  past.forEach(p => DECKS.push({
    year: p.year,
    title: p.title || `Christmas ${p.year}`,
    eyebrow: 'From the archives',
    cover: p.cover,
    placeholder: p.placeholder,
    slides: (p.slides || []).length ? p.slides.map(normSlide) : phSlides(3)
  }));

  let GALLERY = C.gallery || [];
  if (GALLERY.length && (typeof GALLERY[0] === 'string' || GALLERY[0].src)) GALLERY = [{ title: '', photos: GALLERY }];
  GALLERY = GALLERY.map(sec => ({ title: sec.title || '', photos: (sec.photos || []).map(normSlide) })).filter(s => s.photos.length);
  const galleryIsPlaceholder = !GALLERY.length;
  if (galleryIsPlaceholder) {
    const ratios = [1.5, .75, 1, 1.33, 1.5, .8, 1.78, 1, .75, 1.5, 1.33, .67, 1.5, 1, 1.78, .75, 1.33, 1.5];
    GALLERY = [{ title: 'Your photos will appear here', photos: ratios.map((r, i) => ({ placeholder: true, ratio: r, label: i === 0 ? 'Add photos' : '' })) }];
  }

  const SONGS = (C.songs || []).filter(s => s && s.file).map(s => ({ title: s.title || s.file.split('/').pop(), file: s.file, note: s.note || '' }));

  /* ------------------------------------------------------------- player */
  const audio = $('#audio');
  const P = {
    i: -1, mode: (() => { try { return localStorage.getItem('ja-mode') === 'shuffle' ? 'shuffle' : 'next'; } catch (e) { return 'next'; } })(),
    history: [], blocked: false, subs: new Set(), timeSubs: new Set(),
    has() { return SONGS.some(s => !s.broken); },
    current() { return SONGS[this.i]; },
    on(fn) { this.subs.add(fn); fn(); return () => this.subs.delete(fn); },
    onTime(fn) { this.timeSubs.add(fn); fn(); return () => this.timeSubs.delete(fn); },
    emit() { this.subs.forEach(f => f()); },
    load(i) {
      this.i = i;
      audio.src = SONGS[i].file;
      if ('mediaSession' in navigator && window.MediaMetadata) {
        navigator.mediaSession.metadata = new MediaMetadata({ title: SONGS[i].title, artist: 'The Jingle Archives' });
      }
    },
    play(i) {
      if (!this.has()) return Promise.resolve(false);
      if (i != null && i !== this.i) { if (this.i >= 0) this.history.push(this.i); this.load(i); }
      else if (this.i < 0) this.load(this.first());
      return this._go();
    },
    _go() {
      const p = audio.play();
      this.emit();
      return Promise.resolve(p).then(() => { this.blocked = false; this.emit(); return true; })
        .catch(err => { if (err && err.name === 'NotAllowedError') this.blocked = true; this.emit(); return false; });
    },
    first() { return this.mode === 'shuffle' ? this.random(-1) : SONGS.findIndex(s => !s.broken); },
    random(except) {
      const ok = SONGS.map((s, j) => j).filter(j => !SONGS[j].broken && j !== except);
      return ok.length ? ok[Math.floor(Math.random() * ok.length)] : except;
    },
    pickNext() {
      if (this.mode === 'shuffle') return this.random(this.i);
      for (let k = 1; k <= SONGS.length; k++) { const j = (this.i + k) % SONGS.length; if (!SONGS[j].broken) return j; }
      return this.i;
    },
    toggle() { if (audio.paused) this.play(); else audio.pause(); },
    next() { if (this.has()) this.play(this.pickNext()); },
    prev() {
      if (!this.has()) return;
      if (audio.currentTime > 3) { audio.currentTime = 0; return; }
      if (this.mode === 'shuffle' && this.history.length) { this.load(this.history.pop()); this._go(); return; }
      for (let k = 1; k <= SONGS.length; k++) {
        const j = (this.i - k + SONGS.length * 2) % SONGS.length;
        if (!SONGS[j].broken) { this.play(j); return; }
      }
    },
    stop() { audio.pause(); this.emit(); },
    setMode(m) { this.mode = m; try { localStorage.setItem('ja-mode', m); } catch (e) { /* storage unavailable */ } this.emit(); },
    // Called when the Presentation page opens.
    startForPresentation() { if (this.has() && audio.paused) this.play(); }
  };
  audio.addEventListener('play', () => P.emit());
  audio.addEventListener('pause', () => P.emit());
  audio.addEventListener('ended', () => P.next());
  audio.addEventListener('timeupdate', () => P.timeSubs.forEach(f => f()));
  audio.addEventListener('loadedmetadata', () => P.timeSubs.forEach(f => f()));
  audio.addEventListener('error', () => {
    const s = P.current();
    if (!s || !audio.getAttribute('src')) return;
    s.broken = true;
    P.emit();
    if (P.has()) setTimeout(() => P.next(), 300);
  });
  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.setActionHandler('nexttrack', () => P.next());
      navigator.mediaSession.setActionHandler('previoustrack', () => P.prev());
    } catch (e) { /* not supported */ }
  }
  const durations = {};
  SONGS.forEach((s, i) => {
    const a = new Audio();
    a.preload = 'metadata';
    a.addEventListener('loadedmetadata', () => { durations[i] = a.duration; P.emit(); });
    a.addEventListener('error', () => { s.broken = true; P.emit(); });
    a.src = s.file;
  });

  /* ------------------------------------------------- page 1: home */
  function mountHome(root) {
    const h = C.home || {};
    root.innerHTML = `
      <section class="pg pg-home">
        <div class="home-bg" id="homeBg"></div>
        <div class="home-shade"></div>
        <div class="snow" aria-hidden="true"></div>
        <div class="home-text">
          ${h.kicker ? `<p class="home-kicker">${esc(h.kicker)}</p>` : ''}
          <h1>${esc(h.title || 'The Jingle Archives')}</h1>
          ${h.subtitle ? `<p class="home-sub">${esc(h.subtitle)}</p>` : ''}
        </div>
      </section>`;
    const bg = $('#homeBg', root);
    const showPh = () => {
      bg.classList.add('is-ph');
      root.querySelector('.pg-home').appendChild(el('div', 'home-ph-note',
        `${ICON.camera}<span>Main photo goes here: save it as <code>${esc(h.photo || 'images/home/main.jpg')}</code></span>`));
    };
    if (h.photo && isVideo(h.photo)) {
      const v = photo(h.photo, '', 'Main video', 'home-video');
      v.autoplay = true; v.loop = true; v.muted = true;
      v.style.objectPosition = h.photoPosition || 'center';
      v.addEventListener('loadeddata', () => { bg.classList.add('loaded'); v.play().catch(() => {}); }, { once: true });
      v.addEventListener('error', showPh, { once: true });
      bg.appendChild(v);
    } else if (h.photo) {
      const im = new Image();
      im.onload = () => { bg.style.backgroundImage = `url("${h.photo.replace(/"/g, '%22')}")`; requestAnimationFrame(() => bg.classList.add('loaded')); };
      im.onerror = showPh;
      im.src = h.photo;
    } else showPh();
    bg.style.backgroundPosition = h.photoPosition || 'center';
    $('.pg-home', root).appendChild(ornaments([
      ['left', '7%', 70, 46, 'pink', 'stripe'],
      ['left', '11%', 140, 34, 'gold', 'star', 'hide-sm'],
      ['left', '17%', 40, 28, 'green', 'dots', 'hide-sm'],
      ['right', '16%', 60, 30, 'purple', 'dots', 'hide-sm'],
      ['right', '10%', 150, 40, 'red', 'star', 'hide-sm'],
      ['right', '6%', 90, 48, 'cyan', 'stripe']
    ]));

    if (!reduceMotion) {
      const snow = $('.snow', root);
      for (let k = 0; k < 46; k++) {
        const f = document.createElement('i');
        const size = 2 + Math.random() * 4;
        f.style.cssText = `left:${Math.random() * 100}%;width:${size}px;height:${size}px;opacity:${.35 + Math.random() * .5};` +
          `animation-duration:${9 + Math.random() * 12}s;animation-delay:${-Math.random() * 20}s;--drift:${(Math.random() * 80 - 40).toFixed(0)}px`;
        snow.appendChild(f);
      }
    }
  }

  /* ------------------------------------------- page 2: presentation */
  function mountPresentation(root) {
    root.innerHTML = `
      <section class="pg pg-present">
        <div class="stage" id="stage">
          <div class="stage-head">
            <div><div class="eyebrow" id="deckEyebrow"></div><h2 id="deckTitle"></h2></div>
            <div class="stage-tools">
              <div class="np" id="np"></div>
              <span class="counter" id="counter"></span>
              <button class="icon-btn" id="fsBtn" title="Present full screen" aria-label="Present full screen">${ICON.expand}</button>
            </div>
          </div>
          <div class="slide-area">
            <button class="nav-btn prev" id="prevSlide" aria-label="Previous slide">${ICON.chevL}</button>
            <div class="slide-frame" id="slideFrame" title="Click or use the arrow keys to move on"></div>
            <button class="nav-btn next" id="nextSlide" aria-label="Next slide">${ICON.chevR}</button>
          </div>
          <div class="slide-foot-wrap">
            <div class="slide-foot"><div class="slide-caption" id="caption"></div></div>
            <div class="progress"><i id="progress"></i></div>
          </div>
        </div>
        <div class="archive"${DECKS.length > 1 ? '' : ' hidden'}>
          <div class="archive-head">
            <h3>Previous years’ presentations<span class="orn-inline">${bauble('red', 14, 'stripe')}${bauble('gold', 14, 'star')}${bauble('green', 14, 'dots')}</span></h3>
            <div class="btns">
              <button class="icon-btn" data-scroll="-1" aria-label="Scroll left">${ICON.chevL}</button>
              <button class="icon-btn" data-scroll="1" aria-label="Scroll right">${ICON.chevR}</button>
            </div>
          </div>
          <div class="archive-scroll" id="archive"></div>
        </div>
      </section>`;

    const frame = $('#slideFrame', root), counter = $('#counter', root), caption = $('#caption', root),
      progress = $('#progress', root), prevBtn = $('#prevSlide', root), nextBtn = $('#nextSlide', root),
      archive = $('#archive', root), stage = $('#stage', root);
    let deckIdx = 0, slideIdx = 0;

    function slideNode(s) {
      if (s.placeholder) return placeholder(s.label || 'Slide goes here', 'Add slides in content.js');
      if (!s.src && (s.text || s.title)) {
        return el('div', 'text-slide paper', `${s.title ? `<h3>${esc(s.title)}</h3>` : ''}${s.text ? `<p>${esc(s.text)}</p>` : ''}`);
      }
      return photo(s.src, s.caption, 'Slide photo missing', null, true);
    }
    function render(dir) {
      const deck = DECKS[deckIdx], s = deck.slides[slideIdx];
      const node = el('div', 'slide' + (dir ? ' in-' + dir : ''));
      node.appendChild(slideNode(s));
      $$('.slide', frame).forEach(o => {
        $$('video', o).forEach(v => v.pause());
        if (!dir || reduceMotion) return o.remove();
        o.className = 'slide out-' + dir;
        setTimeout(() => o.remove(), 500);
      });
      frame.appendChild(node);
      counter.textContent = `${slideIdx + 1} / ${deck.slides.length}`;
      caption.textContent = s.caption || '';
      progress.style.width = ((slideIdx + 1) / deck.slides.length * 100) + '%';
      prevBtn.disabled = slideIdx === 0;
      nextBtn.disabled = slideIdx === deck.slides.length - 1;
      // preload the next photo
      const nx = deck.slides[slideIdx + 1];
      if (nx && nx.src) new Image().src = nx.src;
    }
    function step(d) {
      const n = DECKS[deckIdx].slides.length, j = slideIdx + d;
      if (j < 0 || j >= n) return;
      slideIdx = j;
      render(d > 0 ? 'next' : 'prev');
    }
    function loadDeck(i) {
      deckIdx = i; slideIdx = 0;
      const d = DECKS[i];
      $('#deckTitle', root).textContent = d.title;
      $('#deckEyebrow', root).textContent = d.eyebrow;
      $$('.year-card', archive).forEach(c => c.classList.toggle('active', +c.dataset.i === i));
      render();
    }

    DECKS.forEach((d, i) => {
      const card = el('button', 'year-card');
      card.dataset.i = i;
      const thumb = el('div', 'year-thumb');
      const coverSrc = d.cover || (d.slides.find(s => s.src) || {}).src;
      thumb.appendChild(coverSrc ? photo(coverSrc, d.title, String(d.year)) : placeholder(i === 0 ? 'This year' : 'Preview photo'));
      card.appendChild(thumb);
      card.appendChild(el('div', 'year-label', `<b>${i === 0 ? 'This year' : esc(d.year)}</b><span>${d.placeholder ? 'add photos' : d.slides.length + (d.slides.length === 1 ? ' slide' : ' slides')}</span>`));
      card.addEventListener('click', () => loadDeck(i));
      archive.appendChild(card);
    });
    // turn a vertical mouse wheel into horizontal scrolling on the strip
    archive.addEventListener('wheel', e => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && archive.scrollWidth > archive.clientWidth) { archive.scrollLeft += e.deltaY; e.preventDefault(); }
    }, { passive: false });
    $$('[data-scroll]', root).forEach(b => b.addEventListener('click', () =>
      archive.scrollBy({ left: +b.dataset.scroll * archive.clientWidth * .8, behavior: 'smooth' })));

    prevBtn.addEventListener('click', () => step(-1));
    nextBtn.addEventListener('click', () => step(1));
    // A video slide pauses the music while it plays, then the music carries on.
    let ducked = false;
    frame.addEventListener('play', e => { if (e.target.tagName === 'VIDEO' && !audio.paused) { ducked = true; audio.pause(); } }, true);
    const unduck = e => { if (e.target.tagName === 'VIDEO' && ducked) { ducked = false; P.play(); } };
    frame.addEventListener('pause', unduck, true);
    frame.addEventListener('ended', unduck, true);
    frame.addEventListener('click', e => {
      if (e.target.tagName === 'VIDEO') return;
      if (frame._swiped && Date.now() - frame._swiped < 500) return;
      const r = frame.getBoundingClientRect();
      step(e.clientX < r.left + r.width * .3 ? -1 : 1);
    });
    onSwipe(frame, () => step(1), () => step(-1));
    const onKey = e => {
      if (typing(e) || document.body.classList.contains('book-open')) return;
      if (['ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); step(1); }
      else if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); step(-1); }
      else if (e.key === 'Home') { slideIdx = 0; render('prev'); }
      else if (e.key === 'f' || e.key === 'F') toggleFs();
    };
    document.addEventListener('keydown', onKey);

    const fsBtn = $('#fsBtn', root);
    const canFs = !!(stage.requestFullscreen || stage.webkitRequestFullscreen);
    function toggleFs() {
      if (!canFs) return;
      if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      else (stage.requestFullscreen || stage.webkitRequestFullscreen).call(stage);
    }
    if (canFs) fsBtn.addEventListener('click', toggleFs); else fsBtn.hidden = true;

    // music: now-playing pill
    const np = $('#np', root);
    np.addEventListener('click', e => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      if (b.dataset.act === 'toggle') P.toggle();
      if (b.dataset.act === 'next') P.next();
      if (b.dataset.act === 'start') P.play();
    });
    const drawNp = () => {
      np.classList.toggle('playing', !audio.paused);
      if (!P.has()) { np.innerHTML = `${ICON.music}<span class="np-empty">Songs from the Songbook will play here</span>`; return; }
      if (audio.paused && P.blocked) { np.innerHTML = `${ICON.music}<button class="np-start" data-act="start">Tap to start the music</button>`; return; }
      const s = P.current();
      np.innerHTML = `${ICON.music}<span class="np-title">${esc(s ? s.title : '')}</span>
        <button class="icon-btn" data-act="toggle" aria-label="${audio.paused ? 'Play' : 'Pause'}">${audio.paused ? ICON.play : ICON.pause}</button>
        <button class="icon-btn" data-act="next" aria-label="Next song">${ICON.next}</button>`;
    };
    const unsub = P.on(drawNp);

    loadDeck(0);
    P.startForPresentation();

    return () => {
      document.removeEventListener('keydown', onKey);
      unsub();
      P.stop(); // leaving the presentation stops the music
      if (document.fullscreenElement) document.exitFullscreen();
    };
  }

  /* ------------------------------------------------ page 3: gallery */
  function mountGallery(root) {
    const all = [];
    GALLERY.forEach(sec => sec.photos.forEach(p => all.push(Object.assign({ section: sec.title }, p))));
    root.innerHTML = `
      <section class="pg pg-gallery scroll">
        <div class="pg-inner">
          <header class="pg-title">
            <span class="eyebrow">Chapter III</span>
            <h1>The Gallery</h1>
            <p>${galleryIsPlaceholder ? 'No photos yet. Add them in content.js and they’ll fill this page.' : `${all.length} photo${all.length === 1 ? '' : 's'}`}</p>
          </header>
          <div id="gSections"></div>
        </div>
      </section>`;
    $('.pg-inner', root).appendChild(ornaments([
      ['right', '13%', 30, 30, 'gold', 'dots', 'hide-sm'],
      ['right', '7%', 70, 40, 'pink', 'star'],
      ['right', '2%', 20, 28, 'cyan', 'stripe']
    ]));
    const wrap = $('#gSections', root);
    let n = 0;
    GALLERY.forEach(sec => {
      const s = el('section', 'g-section');
      if (sec.title) s.appendChild(el('h2', null, esc(sec.title)));
      const grid = el('div', 'g-grid');
      sec.photos.forEach(p => {
        const idx = n++;
        const item = el('button', 'g-item');
        item.setAttribute('aria-label', p.caption || `Photo ${idx + 1}`);
        if (p.placeholder) {
          item.style.setProperty('--r', p.ratio);
          item.appendChild(placeholder(p.label || ''));
        } else {
          const img = photo(p.src, p.caption, 'Photo missing');
          if (img.tagName === 'VIDEO') {
            img.addEventListener('loadedmetadata', () => { if (img.videoWidth) item.style.setProperty('--r', (img.videoWidth / img.videoHeight).toFixed(3)); img.classList.add('ok'); }, { once: true });
            item.appendChild(el('span', 'vid-badge', ICON.play));
          }
          if (img.tagName === 'IMG') {
            img.loading = 'lazy';
            const setR = () => { if (img.naturalWidth) item.style.setProperty('--r', (img.naturalWidth / img.naturalHeight).toFixed(3)); img.classList.add('ok'); };
            if (img.complete && img.naturalWidth) setR(); else img.addEventListener('load', setR, { once: true });
          }
          item.appendChild(img);
        }
        item.addEventListener('click', () => { closeLb = openLightbox(all, idx); });
        grid.appendChild(item);
      });
      s.appendChild(grid);
      wrap.appendChild(s);
    });
    let closeLb = null;
    return () => { if (closeLb) closeLb(); };
  }

  function openLightbox(items, start) {
    let i = start;
    const lb = el('div', 'lightbox');
    lb.setAttribute('role', 'dialog');
    lb.setAttribute('aria-modal', 'true');
    lb.innerHTML = `
      <div class="lb-top"><span class="lb-count"></span><span class="lb-cap"></span><button class="lb-close" aria-label="Close">&times;</button></div>
      <div class="lb-body">
        <button class="lb-nav prev" aria-label="Previous photo">${ICON.chevL}</button>
        <div class="lb-stage"></div>
        <button class="lb-nav next" aria-label="Next photo">${ICON.chevR}</button>
      </div>`;
    document.body.appendChild(lb);
    requestAnimationFrame(() => lb.classList.add('show'));
    const stageEl = $('.lb-stage', lb), prev = $('.lb-nav.prev', lb), next = $('.lb-nav.next', lb);

    function show(dir) {
      const p = items[i];
      const node = el('div', 'lb-slide' + (dir ? ' slide in-' + dir : ''));
      node.classList.remove('slide');
      if (dir && !reduceMotion) node.style.animation = `${dir === 'next' ? 'inNext' : 'inPrev'} .35s ease both`;
      node.appendChild(p.placeholder ? placeholder('Your photo goes here', 'Add gallery photos in content.js') : photo(p.src, p.caption, 'Photo missing', null, true));
      $$('.lb-slide', stageEl).forEach(o => o.remove());
      stageEl.appendChild(node);
      $('.lb-count', lb).textContent = `${i + 1} / ${items.length}`;
      $('.lb-cap', lb).textContent = p.caption || p.section || '';
      prev.disabled = i === 0;
      next.disabled = i === items.length - 1;
      [items[i + 1], items[i - 1]].forEach(q => { if (q && q.src) new Image().src = q.src; });
    }
    const go = d => { const j = i + d; if (j < 0 || j >= items.length) return; i = j; show(d > 0 ? 'next' : 'prev'); };
    const onKey = e => {
      if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === 'Escape') close();
    };
    function close() {
      document.removeEventListener('keydown', onKey);
      lb.classList.remove('show');
      setTimeout(() => lb.remove(), 250);
    }
    prev.addEventListener('click', () => go(-1));
    next.addEventListener('click', () => go(1));
    $('.lb-close', lb).addEventListener('click', close);
    $('.lb-body', lb).addEventListener('click', e => { if (e.target.classList.contains('lb-body') || e.target.classList.contains('lb-slide')) close(); });
    onSwipe(lb, () => go(1), () => go(-1));
    document.addEventListener('keydown', onKey);
    show();
    return close;
  }

  /* ------------------------------------------------ page 4: songbook */
  function mountSongs(root) {
    const sb = C.songbook || {};
    root.innerHTML = `
      <section class="pg pg-songs">
        <div class="songs-scroll scroll">
          <div class="songs-inner">
            <header class="songs-hero">
              <div class="vinyl" id="vinyl" aria-hidden="true"></div>
              <div>
                <span class="eyebrow">Chapter IV</span>
                <h1>${esc(sb.title || 'The Songbook')}</h1>
                ${sb.subtitle ? `<p>${esc(sb.subtitle)}</p>` : ''}
                <div class="hero-actions">
                  <button class="btn primary" data-act="playall">${ICON.play} Play all</button>
                  <button class="btn" data-act="shuffleall">${ICON.shuffle} Shuffle</button>
                </div>
              </div>
            </header>
            <ol class="tracks" id="tracks"></ol>
          </div>
        </div>
        <div class="player" id="player">
          <div class="pl-now">
            <div class="pl-art">${ICON.music}</div>
            <div class="pl-meta"><div class="pl-title" id="plTitle"></div><div class="pl-note" id="plNote"></div></div>
          </div>
          <div class="pl-center">
            <div class="pl-controls">
              <button class="icon-btn" data-act="prev" aria-label="Previous song">${ICON.prev}</button>
              <button class="pl-play" data-act="toggle" id="plPlay" aria-label="Play">${ICON.play}</button>
              <button class="icon-btn" data-act="next" aria-label="Next song">${ICON.next}</button>
            </div>
            <div class="pl-seek">
              <span id="tCur">0:00</span>
              <input class="range" type="range" id="seek" min="0" max="1000" step="1" value="0" aria-label="Seek">
              <span id="tDur">0:00</span>
            </div>
          </div>
          <div class="pl-mode">
            <span>When a song ends</span>
            <div class="seg" role="group" aria-label="When a song ends">
              <button data-mode="next" title="Play the next song">${ICON.inorder}<span class="lbl"><span class="long">Next song</span><span class="short">Next</span></span></button>
              <button data-mode="shuffle" title="Play a random song">${ICON.shuffle}<span class="lbl"><span class="long">Random song</span><span class="short">Random</span></span></button>
            </div>
          </div>
        </div>
      </section>`;

    $('.songs-inner', root).appendChild(ornaments([
      ['right', '12%', 24, 28, 'green', 'stripe', 'hide-sm'],
      ['right', '6%', 60, 40, 'purple', 'star'],
      ['right', '0%', 30, 30, 'pink', 'dots']
    ]));
    const list = $('#tracks', root);
    const has = SONGS.length > 0;
    if (has) {
      SONGS.forEach((s, i) => {
        const li = el('li');
        li.innerHTML = `<button class="track" data-i="${i}">
          <span class="tr-num"><span class="n">${i + 1}</span><span class="play-ico">${ICON.play}</span><span class="eq"><i></i><i></i><i></i></span></span>
          <span class="tr-main"><span class="tr-title">${esc(s.title)}</span><span class="tr-note">${esc(s.note)}</span></span>
          <span class="tr-dur">–:––</span></button>`;
        list.appendChild(li);
      });
    } else {
      ['Your first song', 'Your second song', 'Your third song', 'Your fourth song'].forEach((t, i) => {
        list.appendChild(el('li', null, `<button class="track placeholder" disabled>
          <span class="tr-num"><span class="n">${i + 1}</span></span>
          <span class="tr-main"><span class="tr-title">${t}</span><span class="tr-note">Song title goes here</span></span>
          <span class="tr-dur">–:––</span></button>`));
      });
      $('.songs-inner', root).appendChild(el('div', 'songs-empty',
        `No songs yet. Add them with the <a href="add.html">Add tool</a> (choose <b>Songs</b>). They’ll show up here and play on the Presentation page too.`));
    }

    list.addEventListener('click', e => {
      const b = e.target.closest('.track');
      if (!b || b.disabled) return;
      const i = +b.dataset.i;
      if (i === P.i) P.toggle(); else P.play(i);
    });
    root.addEventListener('click', e => {
      const b = e.target.closest('[data-act], [data-mode]');
      if (!b || b.closest('.track')) return;
      const a = b.dataset.act;
      if (b.dataset.mode) P.setMode(b.dataset.mode);
      else if (a === 'toggle') P.toggle();
      else if (a === 'next') P.next();
      else if (a === 'prev') P.prev();
      else if (a === 'playall') { P.setMode('next'); P.history = []; P.play(SONGS.findIndex(s => !s.broken)); }
      else if (a === 'shuffleall') { P.setMode('shuffle'); P.history = []; P.play(P.random(P.i)); }
    });

    const seek = $('#seek', root), tCur = $('#tCur', root), tDur = $('#tDur', root);
    let dragging = false;
    const setFill = v => seek.style.setProperty('--p', (v / 10) + '%');
    seek.addEventListener('input', () => {
      dragging = true; setFill(seek.value);
      if (isFinite(audio.duration)) tCur.textContent = fmt(seek.value / 1000 * audio.duration);
    });
    seek.addEventListener('change', () => {
      if (isFinite(audio.duration)) audio.currentTime = seek.value / 1000 * audio.duration;
      dragging = false;
    });
    const drawTime = () => {
      const d = audio.duration;
      tDur.textContent = fmt(isFinite(d) ? d : durations[P.i]);
      if (dragging) return;
      tCur.textContent = fmt(audio.currentTime);
      const v = isFinite(d) && d > 0 ? audio.currentTime / d * 1000 : 0;
      seek.value = v; setFill(v);
    };

    const draw = () => {
      const s = P.current(), playing = !audio.paused;
      $('#plTitle', root).textContent = s ? s.title : (has ? 'Pick a song to play' : 'No songs yet');
      $('#plNote', root).textContent = s ? (s.note || 'The Jingle Archives') : '';
      const pb = $('#plPlay', root);
      pb.innerHTML = playing ? ICON.pause : ICON.play;
      pb.setAttribute('aria-label', playing ? 'Pause' : 'Play');
      $$('[data-act]', $('#player', root)).forEach(b => { b.disabled = !P.has(); });
      $$('.hero-actions .btn', root).forEach(b => { b.disabled = !P.has(); });
      seek.disabled = !s;
      $$('[data-mode]', root).forEach(b => b.classList.toggle('on', b.dataset.mode === P.mode));
      $('#vinyl', root).classList.toggle('spin', playing);
      $$('.track[data-i]', list).forEach(b => {
        const i = +b.dataset.i;
        b.classList.toggle('is-current', i === P.i);
        b.classList.toggle('is-playing', i === P.i && playing);
        if (durations[i]) $('.tr-dur', b).textContent = fmt(durations[i]);
        if (SONGS[i].broken) { const n = $('.tr-note', b); n.textContent = 'File not found: ' + SONGS[i].file; n.classList.add('err'); }
      });
    };

    const onKey = e => {
      if (typing(e) || document.body.classList.contains('book-open')) return;
      if (e.key === ' ' && !(e.target.closest && e.target.closest('button'))) { e.preventDefault(); P.toggle(); }
    };
    document.addEventListener('keydown', onKey);
    const u1 = P.on(draw), u2 = P.onTime(drawTime);
    return () => { u1(); u2(); document.removeEventListener('keydown', onKey); };
  }

  /* ------------------------------------------------------------ router */
  const ROUTES = {
    home: { mount: mountHome, num: 'Chapter I', title: 'Welcome' },
    presentation: { mount: mountPresentation, num: 'Chapter II', title: 'The Presentation' },
    gallery: { mount: mountGallery, num: 'Chapter III', title: 'The Gallery' },
    songs: { mount: mountSongs, num: 'Chapter IV', title: 'The Songbook' }
  };
  const view = $('#view');
  let current = null, cleanup = null;
  const routeFromHash = () => { const h = location.hash.replace(/^#\/?/, ''); return ROUTES[h] ? h : 'home'; };

  function pageTurn(r) {
    if (reduceMotion) return;
    $$('.turn-sheet').forEach(s => s.remove());
    const sheet = el('div', 'turn-sheet paper',
      `<div class="chapter"><span class="ch-num">${ROUTES[r].num}</span><h2>${esc(ROUTES[r].title)}</h2><div class="orn">✦</div></div>`);
    document.body.appendChild(sheet);
    sheet.addEventListener('animationend', e => { if (e.target === sheet) sheet.remove(); });
    setTimeout(() => sheet.remove(), 1600);
  }

  function render(animate) {
    const r = routeFromHash();
    if (r === current) return;
    if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; }
    current = r;
    view.innerHTML = '';
    view.dataset.route = r;
    cleanup = ROUTES[r].mount(view) || null;
    document.title = r === 'home' ? 'The Jingle Archives' : `${ROUTES[r].title} · The Jingle Archives`;
    $$('.toc-list a').forEach(a => a.classList.toggle('current', a.dataset.route === r));
    if (animate) pageTurn(r);
  }
  window.addEventListener('hashchange', () => render(true));

  /* ------------------------------------------------------ the red book */
  const overlay = $('#bookOverlay'), book = $('#book'), under = $('#pageUnder');
  let bookBusy = false, lastFocus = null;

  function openBook() {
    if (!overlay.hidden || bookBusy) return;
    lastFocus = document.activeElement;
    overlay.classList.remove('no-anim', 'leaving', 'show', 'open');
    book.classList.remove('turning');
    overlay.hidden = false;
    document.body.classList.add('book-open');
    void overlay.offsetWidth;
    overlay.classList.add('show');
    setTimeout(() => overlay.classList.add('open'), reduceMotion ? 0 : 120);
    setTimeout(() => { const a = $('.toc-list a', overlay); if (a) a.focus({ preventScroll: true }); }, 700);
  }
  function resetBook() {
    overlay.classList.add('no-anim');
    overlay.classList.remove('show', 'open', 'leaving');
    book.classList.remove('turning');
    overlay.hidden = true;
    document.body.classList.remove('book-open');
    void overlay.offsetWidth;
    overlay.classList.remove('no-anim');
    bookBusy = false;
  }
  function closeBook() {
    if (overlay.hidden || bookBusy) return;
    bookBusy = true;
    overlay.classList.remove('open');
    setTimeout(() => overlay.classList.remove('show'), reduceMotion ? 0 : 750);
    setTimeout(() => { resetBook(); if (lastFocus) lastFocus.focus({ preventScroll: true }); }, reduceMotion ? 50 : 1150);
  }
  function chooseChapter(r) {
    if (bookBusy) return;
    // Start the music right here, inside the click, so browsers allow it.
    if (r === 'presentation') P.startForPresentation();
    if (r === current) { closeBook(); return; }
    bookBusy = true;
    under.innerHTML = `<div class="chapter"><span class="ch-num">${ROUTES[r].num}</span><h2>${esc(ROUTES[r].title)}</h2><div class="orn">✦</div></div>`;
    book.classList.add('turning');
    setTimeout(() => {
      overlay.classList.add('leaving');
      location.hash = r; // triggers render + page-turn reveal
      setTimeout(resetBook, 480);
    }, reduceMotion ? 0 : 780);
  }

  $('#bookBtn').addEventListener('click', () => (overlay.hidden ? openBook() : closeBook()));
  $('#bookClose').addEventListener('click', closeBook);
  overlay.addEventListener('click', e => { if (e.target === overlay) closeBook(); });
  $$('.toc-list a').forEach(a => a.addEventListener('click', e => { e.preventDefault(); chooseChapter(a.dataset.route); }));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !overlay.hidden) closeBook(); });
  $('.logo').addEventListener('click', () => { if (!overlay.hidden) resetBook(); });

  render(false);
})();
