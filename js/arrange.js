/* The Jingle Archives — "Arrange photos" tool.
   Reorders the photos and videos listed in uploads.js (presentation slides for a
   year, or one gallery section) and saves the new order to GitHub. It uses the
   GitHub key saved by add.html on this device, so nobody else can save. */
(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = { get: k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } } };
  const isVideo = s => /\.(mp4|webm|mov|m4v|ogv)(\?|#|$)/i.test(s || '');

  const token = store.get('ja-gh-token');
  const repo = store.get('ja-gh-repo') || 'LKSilver/jingle-archives';
  const branch = store.get('ja-gh-branch') || 'main';
  const THIS_YEAR = +(((window.JINGLE || {}).thisYear || {}).year) || new Date().getFullYear();

  if (!token) { $('#locked').hidden = false; return; }
  $('#app').hidden = false;

  /* ------------------------------------------------------------- GitHub */
  async function gh(path, opts = {}) {
    const headers = { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + token, 'X-GitHub-Api-Version': '2022-11-28' };
    if (opts.body) headers['Content-Type'] = 'application/json';
    const r = await fetch('https://api.github.com' + path, Object.assign({ cache: 'no-store' }, opts, { headers }));
    if (!r.ok) {
      let m = ''; try { m = (await r.json()).message || ''; } catch (e) { /* no body */ }
      const err = new Error(r.status === 401 ? 'GitHub didn’t accept the key. It may have expired; set a new one on the Add photos page.'
        : r.status === 409 ? 'The website changed while you were arranging (maybe from another device). Reload this page and try again.'
          : r.status === 403 || r.status === 404 ? `GitHub refused (${m || r.status}). Check the key can read and write Contents on ${repo}.`
            : `GitHub said: ${r.status} ${m}`);
      err.status = r.status;
      throw err;
    }
    return r.status === 204 ? null : r.json();
  }
  const fromB64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), ch => ch.charCodeAt(0)));
  const toB64 = s => { const b = new TextEncoder().encode(s); let out = ''; for (let i = 0; i < b.length; i += 0x8000) out += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(out); };
  function parseUploads(text) {
    const i = text.indexOf('['), j = text.lastIndexOf(']');
    if (i < 0 || j < i) return [];
    return JSON.parse(text.slice(i, j + 1));
  }
  function writeUploads(list) {
    return '/* Photos and videos added with the Add tool (add.html).\n' +
      '   Safe to edit: each line is one item. Delete a line to take it off the site\n' +
      '   (the file itself stays in the images folder). */\n' +
      'window.JINGLE_ADDED = [\n' + list.map(o => '  ' + JSON.stringify(o)).join(',\n') + '\n];\n';
  }
  async function loadRemote() {
    const f = await gh(`/repos/${repo}/contents/uploads.js?ref=${encodeURIComponent(branch)}`);
    let list;
    try { list = parseUploads(fromB64(f.content || '')); }
    catch (e) { throw new Error('uploads.js has a typo in it, so it can’t be arranged. Fix that file (or ask Claude to), then try again.'); }
    return { sha: f.sha, list };
  }

  /* -------------------------------------------------------------- groups */
  // A group is every entry for one presentation year, or one gallery section.
  const groupKey = a => !a || !a.src ? null
    : a.page === 'presentation' ? 'p:' + (+a.year || THIS_YEAR)
      : a.page === 'gallery' ? 'g:' + (a.section || '')
        : null;

  let all = [], page = 'presentation', key = '', order = [], saved = [];

  function groups(kind) {
    const seen = [];
    all.forEach(a => { const k = groupKey(a); if (k && k[0] === kind[0] && !seen.includes(k)) seen.push(k); });
    if (kind === 'presentation') seen.sort((a, b) => +b.slice(2) - +a.slice(2));
    return seen;
  }
  function fillPick() {
    const ks = groups(page);
    $('#pickLabel').textContent = page === 'presentation' ? 'Which year?' : 'Which gallery section?';
    $('#pick').innerHTML = ks.map(k => `<option value="${esc(k)}">${esc(page === 'presentation' ? k.slice(2) + (+k.slice(2) === THIS_YEAR ? ' (this year)' : '') : k.slice(2) || 'Photos')}</option>`).join('');
    $('#pick').disabled = !ks.length;
    key = ks.includes(key) ? key : (ks[0] || '');
    $('#pick').value = key;
    loadGroup();
  }
  function loadGroup() {
    order = all.filter(a => groupKey(a) === key);
    saved = order.slice();
    render();
  }
  const changed = () => order.some((a, i) => a !== saved[i]);

  /* -------------------------------------------------------------- render */
  const grid = $('#agrid');
  function mediaFor(src) {
    const fallback = `https://raw.githubusercontent.com/${repo}/${branch}/${src.split('/').map(encodeURIComponent).join('/')}`;
    let m;
    if (isVideo(src)) {
      m = document.createElement('video');
      m.muted = true; m.playsInline = true; m.preload = 'metadata';
      m.src = src + '#t=0.1';
    } else {
      m = new Image(); m.alt = ''; m.loading = 'lazy'; m.decoding = 'async';
      m.src = src;
    }
    m.addEventListener('error', () => { if (!m.dataset.fb) { m.dataset.fb = '1'; m.src = fallback + (isVideo(src) ? '#t=0.1' : ''); } }, { once: false });
    return m;
  }
  const tiles = new Map();   // entry -> tile element (kept so images don't reload)
  function tileFor(a) {
    if (tiles.has(a)) return tiles.get(a);
    const t = document.createElement('div');
    t.className = 'tile';
    t.innerHTML = `<div class="pic"><span class="num"></span>${isVideo(a.src) ? '<span class="tag">Video</span>' : ''}</div>
      <div class="cap">${esc(a.caption || '')}</div>
      <div class="arrows"><button class="l" aria-label="Move earlier">◀</button><button class="r" aria-label="Move later">▶</button></div>`;
    t.querySelector('.pic').prepend(mediaFor(a.src));
    t.querySelector('.l').addEventListener('click', () => move(a, -1));
    t.querySelector('.r').addEventListener('click', () => move(a, 1));
    t.entry = a;
    tiles.set(a, t);
    return t;
  }
  function render() {
    $('#loading').hidden = true;
    grid.replaceChildren(...order.map(tileFor));
    renumber();
    $('#none').hidden = order.length > 0;
    $('#hint').hidden = order.length < 2;
  }
  function renumber() {
    order.forEach((a, i) => {
      const t = tiles.get(a);
      t.querySelector('.num').textContent = i + 1;
      t.querySelector('.l').disabled = i === 0;
      t.querySelector('.r').disabled = i === order.length - 1;
    });
    $('#savebar').hidden = !changed();
  }
  function move(a, d) {
    const i = order.indexOf(a), j = i + d;
    if (j < 0 || j >= order.length) return;
    order.splice(i, 1); order.splice(j, 0, a);
    render();
    tiles.get(a).querySelector(d < 0 ? '.l' : '.r').focus();
  }

  /* ---------------------------------------------------------------- drag */
  // Mouse: drag straight away. Touch: press and hold briefly, so the page can still scroll.
  let drag = null;
  grid.addEventListener('pointerdown', e => {
    const t = e.target.closest('.tile');
    if (!t || e.target.closest('button') || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const start = { x: e.clientX, y: e.clientY };
    const pending = { t, id: e.pointerId, start, last: start, timer: 0 };
    if (e.pointerType === 'mouse') { e.preventDefault(); pending.mouse = true; }
    else {
      t.classList.add('pressing');
      pending.timer = setTimeout(() => begin(pending), 280);
    }
    drag = pending;
  });
  function begin(p) {
    if (drag !== p) return;
    const t = p.t, r = t.getBoundingClientRect();
    t.classList.remove('pressing');
    p.active = true;
    p.dx = p.start.x - r.left; p.dy = p.start.y - r.top;
    const lift = t.cloneNode(true);
    lift.classList.add('lift');
    lift.style.width = r.width + 'px'; lift.style.height = r.height + 'px';
    document.body.appendChild(lift);
    p.lift = lift;
    t.classList.add('ghost');
    if (navigator.vibrate) try { navigator.vibrate(15); } catch (e) { /* ignore */ }
    place(p.last);
  }
  function place(pt) {
    const p = drag;
    p.lift.style.left = (pt.x - p.dx) + 'px';
    p.lift.style.top = (pt.y - p.dy) + 'px';
    // find the tile under the finger and move the dragged one there
    const under = document.elementFromPoint(pt.x, pt.y);
    const over = under && under.closest('.agrid .tile');
    if (over && over !== p.t) {
      const a = p.t.entry, b = over.entry;
      const i = order.indexOf(a), j = order.indexOf(b);
      order.splice(i, 1); order.splice(j, 0, a);
      // FLIP animation so the others slide into place
      const before = new Map(order.map(x => [x, tiles.get(x).getBoundingClientRect()]));
      grid.replaceChildren(...order.map(x => tiles.get(x)));
      order.forEach(x => {
        const el = tiles.get(x), o = before.get(x), n = el.getBoundingClientRect();
        if (el === p.t || !o) return;
        const dx = o.left - n.left, dy = o.top - n.top;
        if (!dx && !dy) return;
        el.style.transition = 'none'; el.style.transform = `translate(${dx}px,${dy}px)`;
        requestAnimationFrame(() => { el.style.transition = ''; el.style.transform = ''; });
      });
      renumber();
    }
  }
  let scrollRaf = 0;
  function autoScroll() {
    cancelAnimationFrame(scrollRaf);
    if (!drag || !drag.active) return;
    const y = drag.last.y, edge = 70;
    const v = y < edge + 60 ? -(edge + 60 - y) / 4 : y > innerHeight - edge ? (y - (innerHeight - edge)) / 4 : 0;
    if (v) { scrollBy(0, v); place(drag.last); scrollRaf = requestAnimationFrame(autoScroll); }
  }
  addEventListener('pointermove', e => {
    const p = drag;
    if (!p || e.pointerId !== p.id) return;
    p.last = { x: e.clientX, y: e.clientY };
    const moved = Math.hypot(p.last.x - p.start.x, p.last.y - p.start.y);
    if (!p.active) {
      if (p.mouse && moved > 5) begin(p);
      else if (!p.mouse && moved > 10) { clearTimeout(p.timer); p.t.classList.remove('pressing'); drag = null; }   // it was a scroll
      return;
    }
    e.preventDefault();
    place(p.last);
    autoScroll();
  }, { passive: false });
  // While a touch drag is active, stop the page from scrolling under the finger.
  // (Some phones stop sending pointer moves once a touch starts, so follow the touch too.)
  addEventListener('touchmove', e => {
    if (!drag || !drag.active) return;
    e.preventDefault();
    const t = e.touches[0];
    if (t) { drag.last = { x: t.clientX, y: t.clientY }; place(drag.last); autoScroll(); }
  }, { passive: false });
  function end() {
    const p = drag;
    if (!p) return;
    clearTimeout(p.timer);
    cancelAnimationFrame(scrollRaf);
    p.t.classList.remove('pressing', 'ghost');
    if (p.lift) p.lift.remove();
    drag = null;
  }
  addEventListener('pointerup', end);
  addEventListener('pointercancel', e => { if (drag && !drag.active) end(); else if (drag && e.pointerType !== 'touch') end(); });
  addEventListener('touchend', end);
  addEventListener('touchcancel', end);
  grid.addEventListener('contextmenu', e => { if (e.target.closest('.tile')) e.preventDefault(); });
  grid.addEventListener('dragstart', e => e.preventDefault());

  /* ---------------------------------------------------------------- save */
  $('#undo').addEventListener('click', () => { order = saved.slice(); render(); });
  $('#save').addEventListener('click', async () => {
    const btn = $('#save');
    btn.disabled = true; btn.textContent = 'Saving…'; $('#result').hidden = true;
    try {
      const remote = await loadRemote();
      const srcs = x => x.map(a => a.src).sort().join('\n');
      const remoteGroup = remote.list.filter(a => groupKey(a) === key);
      if (srcs(remoteGroup) !== srcs(order)) throw new Error('These photos changed on another device since this page opened. Reload the page and arrange them again.');
      // Put the group back into the same slots, in the new order.
      const bySrc = new Map(remoteGroup.map(a => [a.src, a]));
      let k = 0;
      const next = remote.list.map(a => groupKey(a) === key ? bySrc.get(order[k++].src) : a);
      const label = key[0] === 'p' ? `${key.slice(2)} presentation` : `gallery: ${key.slice(2) || 'Photos'}`;
      await gh(`/repos/${repo}/contents/uploads.js`, { method: 'PUT', body: JSON.stringify({
        message: `Rearrange ${label}`, content: toB64(writeUploads(next)), sha: remote.sha, branch }) });
      all = next;
      loadGroup();
      const target = key[0] === 'p' ? 'presentation' : 'gallery';
      showResult(`<b>Saved!</b> The new order shows on the website in about a minute: <a href="./#${target}">open the ${target}</a> (refresh if it hasn’t changed yet).`);
    } catch (e) {
      showResult(esc(e.message || String(e)), true);
    } finally {
      btn.disabled = false; btn.textContent = 'Save order';
    }
  });
  function showResult(html, bad) {
    const r = $('#result');
    r.hidden = false; r.className = 'result' + (bad ? ' bad' : ''); r.innerHTML = html;
    r.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  /* ---------------------------------------------------------- page / pick */
  document.querySelectorAll('.tabs .btn').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.page === page) return;
    if (changed() && !confirmLeave()) return;
    page = b.dataset.page;
    document.querySelectorAll('.tabs .btn').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    key = ''; fillPick();
  }));
  $('#pick').addEventListener('change', e => {
    if (changed() && !confirmLeave()) { e.target.value = key; return; }
    key = e.target.value; loadGroup();
  });
  // An inline note instead of a browser pop-up: the first switch warns, the second goes ahead.
  let warned = false;
  function confirmLeave() {
    if (warned) { warned = false; return true; }
    warned = true;
    showResult('You have an unsaved order. Tap <b>Save order</b> first, or switch again to drop it.', true);
    return false;
  }
  addEventListener('beforeunload', e => { if (changed()) { e.preventDefault(); e.returnValue = ''; } });

  (async () => {
    try {
      all = (await loadRemote()).list;
      // Start on whichever page has photos, presentation first.
      if (!groups('presentation').length && groups('gallery').length) {
        page = 'gallery';
        document.querySelectorAll('.tabs .btn').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.page === page)));
      }
      fillPick();
    } catch (e) {
      $('#loading').hidden = true;
      showResult(esc(e.message || String(e)), true);
    }
  })();
})();
