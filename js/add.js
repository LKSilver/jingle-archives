/* The Jingle Archives — "Add photos, videos & songs" tool.
   Saves chosen files into the GitHub repository that hosts the site, and
   lists them in uploads.js so the site shows them on the chosen page. */
(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get: k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } },
    set: (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) { /* private mode */ } }
  };
  const isVideo = window.jingleIsVideo || (s => /\.(mp4|webm|mov|m4v)$/i.test(s || ''));
  const MAX_VIDEO = 95 * 1024 * 1024;   // GitHub's limit is 100 MB a file
  // GitHub's upload API refuses big requests ("input too large") well below its 100 MB file limit,
  // so songs bigger than this are made smaller (never shorter) before uploading.
  const MAX_SONG = 35 * 1024 * 1024;
  const isAudio = (type, name) => /^audio\//.test(type || '') || /\.(mp3|m4a|aac|wav|wave|aif|aiff|ogg|oga|opus|flac|caf)$/i.test(name || '');
  // "HowGreatIsOurGod(Live)-Acoustic.mp3" -> "How Great Is Our God (Live) - Acoustic"
  const songTitle = name => (name || '').replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')        // wordWord -> word Word
    .replace(/([A-Z])([A-Z][a-z])/g, '$1 $2')      // OHoly -> O Holy
    .replace(/([^\s(])\(/g, '$1 (').replace(/\)([^\s)])/g, ') $1')
    .replace(/\s+-\s*|\s*-\s+|(?<=[a-z0-9)])-(?=[A-Z(])/g, ' - ')
    .replace(/\s+/g, ' ').trim();
  const MUSIC_SVG = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19 3.2v11.3a3 3 0 1 1-2-2.83V7.4L10 8.9v7.6a3 3 0 1 1-2-2.83V6.6a1 1 0 0 1 .8-.98l9-1.9a1 1 0 0 1 1.2.98z"/></svg>';
  const MAX_EDGE = 2400;                // photos are resized to this many pixels on the long side

  let token = store.get('ja-gh-token');
  let repo = store.get('ja-gh-repo') || 'LKSilver/jingle-archives';
  let branch = store.get('ja-gh-branch') || 'main';
  // Google Photos was removed; forget any settings it saved in this browser.
  store.set('ja-g-client', ''); store.set('ja-g-helper', '');

  // Current content (so the year and section lists match the site)
  const C = window.jingleMerge ? window.jingleMerge(JSON.parse(JSON.stringify(window.JINGLE || {})), window.JINGLE_ADDED || []) : (window.JINGLE || {});

  /* ------------------------------------------------------------- GitHub */
  async function gh(path, opts = {}) {
    const headers = { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + token, 'X-GitHub-Api-Version': '2022-11-28' };
    if (opts.body) headers['Content-Type'] = 'application/json';
    const r = await fetch('https://api.github.com' + path, Object.assign({}, opts, { headers }));
    if (!r.ok) {
      let m = ''; try { m = (await r.json()).message || ''; } catch (e) { /* no body */ }
      const err = new Error(r.status === 401 ? 'GitHub didn’t accept the key. It may have expired; tap Change and paste a new one.'
        : r.status === 403 || r.status === 404 ? `GitHub refused (${m || r.status}). Check the key can read and write Contents on ${repo}.`
          : `GitHub said: ${r.status} ${m}`);
      err.status = r.status;
      throw err;
    }
    return r.status === 204 ? null : r.json();
  }
  const b64 = blob => new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result).split(',')[1] || '');
    fr.onerror = () => rej(fr.error || new Error('Could not read the file'));
    fr.readAsDataURL(blob);
  });
  const utf8FromB64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), ch => ch.charCodeAt(0)));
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

  function showConnection() {
    $('#connected').hidden = !token;
    $('#connect').hidden = !!token;
    $('#repoLabel').textContent = repo;
    $('#repo').value = repo;
    updateGo();
  }
  $('#saveToken').addEventListener('click', async () => {
    const t = $('#token').value.trim(), rp = ($('#repo').value.trim() || repo).replace(/^https?:\/\/github\.com\//, '').replace(/\/$/, '');
    if (!t) { $('#connectMsg').textContent = 'Paste the key first.'; return; }
    $('#connectMsg').textContent = 'Checking…';
    const old = token; token = t;
    try {
      const info = await gh(`/repos/${rp}`);
      repo = info.full_name; branch = info.default_branch || 'main';
      store.set('ja-gh-token', t); store.set('ja-gh-repo', repo); store.set('ja-gh-branch', branch);
      $('#token').value = ''; $('#connectMsg').textContent = '';
      showConnection();
    } catch (e) { token = old; $('#connectMsg').innerHTML = `<span class="err">${esc(e.message)}</span>`; }
  });
  $('#disconnect').addEventListener('click', () => { token = ''; store.set('ja-gh-token', ''); showConnection(); $('#token').focus(); });

  /* -------------------------------------------------------- chosen items */
  // item: { kind: 'image'|'video'|'audio', name, file, preview, caption, status }
  // For a song, caption holds the song's title.
  const items = [];
  const grid = $('#grid');
  function renderGrid() {
    grid.innerHTML = '';
    items.forEach((it, i) => {
      const d = document.createElement('div');
      d.className = 'thumb';
      d.innerHTML = `<div class="pic"></div>
        <button class="x" aria-label="Remove ${esc(it.name)}">×</button>
        <input type="text" placeholder="${it.kind === 'audio' ? 'Song title' : 'Caption (optional)'}" value="${esc(it.caption)}" aria-label="${it.kind === 'audio' ? 'Song title' : 'Caption'} for ${esc(it.name)}">
        <div class="st"></div>`;
      const pic = d.querySelector('.pic');
      if (it.kind === 'audio') {
        pic.innerHTML = `<div class="song">${MUSIC_SVG}<span>${esc(it.name)}</span><span class="dur"></span></div>`;
        const a = new Audio(); a.preload = 'metadata';
        a.onloadedmetadata = () => { if (isFinite(a.duration)) { const m = Math.floor(a.duration / 60), sec = Math.round(a.duration % 60); pic.querySelector('.dur').textContent = `${m}:${String(sec).padStart(2, '0')}`; } a.removeAttribute('src'); };
        a.src = it.preview;
      } else if (it.preview) {
        if (it.kind === 'video') {
          const v = document.createElement('video');
          v.muted = true; v.playsInline = true; v.preload = 'metadata'; v.src = it.preview + '#t=0.1';
          v.onerror = () => { pic.innerHTML = `<div class="noprev">${esc(it.name)}</div>`; };
          pic.appendChild(v);
        } else {
          const im = new Image(); im.alt = ''; im.src = it.preview;
          im.onerror = () => { pic.innerHTML = `<div class="noprev">${esc(it.name)}<br>(no preview)</div>`; };
          pic.appendChild(im);
        }
      } else pic.innerHTML = `<div class="noprev">${esc(it.name)}</div>`;
      if (it.kind === 'video') pic.insertAdjacentHTML('beforeend', '<span class="tag">Video</span>');
      if (it.kind === 'audio') pic.insertAdjacentHTML('beforeend', '<span class="tag">Song</span>');
      d.querySelector('.x').addEventListener('click', () => {
        if (it.preview) URL.revokeObjectURL(it.preview);
        items.splice(i, 1); renderGrid();
      });
      d.querySelector('input').addEventListener('input', e => { it.caption = e.target.value; });
      it.statusEl = d.querySelector('.st');
      if (it.status) it.statusEl.innerHTML = it.status;
      grid.appendChild(d);
    });
    $('#emptyNote').hidden = items.length > 0;
    updateGo();
  }
  $('#files').addEventListener('change', e => {
    let songs = 0, others = 0;
    Array.from(e.target.files || []).forEach(f => {
      // On the Songs page, anything that isn't a photo counts as a song.
      const looksImage = /^image\//.test(f.type) || /\.(jpe?g|png|gif|webp|heic|heif)$/i.test(f.name);
      if (isAudio(f.type, f.name) || (dest() === 'songs' && !looksImage)) {
        items.push({ kind: 'audio', name: f.name, file: f, preview: URL.createObjectURL(f), caption: songTitle(f.name) });
        songs++; return;
      }
      const video = /^video\//.test(f.type) || isVideo(f.name);
      const image = /^image\//.test(f.type) || /\.(jpe?g|png|gif|webp|heic|heif)$/i.test(f.name);
      if (!video && !image) return;
      items.push({ kind: video ? 'video' : 'image', name: f.name, file: f, preview: URL.createObjectURL(f), caption: '' });
      others++;
    });
    // Picking only songs switches the destination to Songs (and back for photos).
    if (songs && !others && dest() !== 'songs') setDest('songs');
    else if (others && !songs && dest() === 'songs') setDest('gallery');
    e.target.value = '';
    renderGrid();
  });

  /* ------------------------------------------------------- destination */
  const dest = () => (document.querySelector('input[name=dest]:checked') || {}).value;
  function fillLists() {
    const sec = $('#section');
    const titles = (C.gallery || []).filter(s => s && typeof s === 'object' && !s.src).map(s => s.title || '').filter(Boolean);
    sec.innerHTML = titles.map(t => `<option>${esc(t)}</option>`).join('') + '<option value="__new">New section…</option>';
    if (!titles.length) $('#newSectionWrap').hidden = false;

    const ty = +((C.thisYear || {}).year) || new Date().getFullYear();
    const years = [ty].concat((C.pastYears || []).map(p => +p.year).filter(y => y && y !== ty)).sort((a, b) => b - a);
    $('#year').innerHTML = years.map(y => `<option value="${y}">${y}${y === ty ? ' (this year)' : ''}</option>`).join('') + '<option value="__new">Another year…</option>';
    $('#year').value = String(ty);
  }
  $('#section').addEventListener('change', e => { $('#newSectionWrap').hidden = e.target.value !== '__new'; if (e.target.value === '__new') $('#newSection').focus(); });
  $('#year').addEventListener('change', e => { $('#newYearWrap').hidden = e.target.value !== '__new'; if (e.target.value === '__new') $('#newYear').focus(); });
  function showDest() {
    const d = dest();
    ['gallery', 'presentation', 'home', 'songs'].forEach(k => { $('#opt-' + k).hidden = d !== k; });
    $('#pickLabel').textContent = d === 'songs' ? 'Choose songs' : 'Choose photos & videos';
    $('#pickNote').textContent = d === 'songs'
      ? 'Any length is fine. MP3 works best; M4A (iPhone voice memos), WAV and others work too. On a phone this opens your Files.'
      : 'On a phone this opens your photo library. Photos are resized for the web; videos up to about 95 MB (MP4 plays everywhere).';
    // No filter for songs: some computers grey out song files they don't recognise.
    if (d === 'songs') $('#files').removeAttribute('accept'); else $('#files').accept = 'image/*,video/*,audio/*';
  }
  function setDest(v) { const r = document.querySelector(`input[name=dest][value=${v}]`); if (r) { r.checked = true; showDest(); } }
  document.querySelectorAll('input[name=dest]').forEach(r => r.addEventListener('change', showDest));

  function updateGo() { $('#go').disabled = !items.length || !token || busy; }

  /* ----------------------------------------------------- preparing files */
  async function shrinkImage(blob) {
    if (/gif$/i.test(blob.type)) return { blob, ext: 'gif' };
    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise((res, rej) => {
        const i = new Image();
        i.onload = () => res(i);
        i.onerror = () => rej(new Error('This browser can’t open this photo format. Try saving it as JPG first, or use Safari on iPhone.'));
        i.src = url;
      });
      const sc = Math.min(1, MAX_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.round(img.naturalWidth * sc), h = Math.round(img.naturalHeight * sc);
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      cv.getContext('2d').drawImage(img, 0, 0, w, h);
      const out = await new Promise(res => cv.toBlob(res, 'image/jpeg', 0.86));
      if (!out) throw new Error('Could not convert this photo.');
      return { blob: out, ext: 'jpg' };
    } finally { URL.revokeObjectURL(url); }
  }
  const videoExt = (type, name) => {
    const m = /\.(mp4|webm|mov|m4v)$/i.exec(name || '');
    if (m) return m[1].toLowerCase();
    return /webm/.test(type) ? 'webm' : /quicktime/.test(type) ? 'mov' : 'mp4';
  };
  const songExt = (type, name) => {
    const m = /\.([a-z0-9]+)$/i.exec(name || '');
    if (m) { const e = m[1].toLowerCase(); return e === 'wave' ? 'wav' : e === 'aif' ? 'aiff' : e; }
    return /mpeg|mp3/.test(type) ? 'mp3' : /mp4|m4a|aac/.test(type) ? 'm4a' : /wav/.test(type) ? 'wav' : /ogg/.test(type) ? 'ogg' : /flac/.test(type) ? 'flac' : '';
  };
  let lameLoading = null;
  const loadLame = () => lameLoading || (lameLoading = new Promise((res, rej) => {
    if (window.lamejs) return res();
    const sc = document.createElement('script');
    sc.src = 'js/vendor/lame.min.js';
    sc.onload = () => res(); sc.onerror = () => { lameLoading = null; rej(new Error('Could not load the song converter. Check the internet connection and try again.')); };
    document.head.appendChild(sc);
  }));
  // Re-encodes a song as an MP3 under maxBytes. The whole song is kept: only the
  // quality is lowered, as far as it needs to be.
  async function shrinkSong(file, onStep, maxBytes = MAX_SONG) {
    await loadLame();
    onStep('Getting the song ready (this can take a minute)…');
    let buf = await file.arrayBuffer();
    const RATE = 44100;
    let decoded;
    try { decoded = await new OfflineAudioContext(1, RATE, RATE).decodeAudioData(buf); }
    catch (e) { throw new Error(`This browser can’t open “${file.name}”. Try saving it as an MP3 first.`); }
    buf = null;
    const secs = decoded.duration;
    const fits = Math.floor(maxBytes * 0.95 * 8 / secs / 1000);   // kbps that still fits
    const kbps = [192, 160, 128, 112, 96, 80, 64, 56, 48, 40, 32, 24, 16, 8].find(k => k <= fits);
    if (!kbps) throw new Error(`“${file.name}” is more than ${Math.floor(secs / 3600)} hours long, which is too long to fit on GitHub even made small. Split it into parts first.`);
    const stereo = decoded.numberOfChannels > 1 && kbps >= 96;
    const L = decoded.getChannelData(0), R = decoded.numberOfChannels > 1 ? decoded.getChannelData(1) : L;
    const enc = new window.lamejs.Mp3Encoder(stereo ? 2 : 1, RATE, kbps);
    const BLOCK = 1152 * 64, parts = [];
    const toI16 = (src, from, n, other) => {
      const out = new Int16Array(n);
      for (let k = 0; k < n; k++) {
        let v = other ? (src[from + k] + other[from + k]) / 2 : src[from + k];
        v = v < -1 ? -1 : v > 1 ? 1 : v;
        out[k] = v < 0 ? v * 32768 : v * 32767;
      }
      return out;
    };
    for (let i = 0; i < L.length; i += BLOCK) {
      const n = Math.min(BLOCK, L.length - i);
      const mp3 = stereo ? enc.encodeBuffer(toI16(L, i, n), toI16(R, i, n))
        : enc.encodeBuffer(toI16(L, i, n, R !== L ? R : null));
      if (mp3.length) parts.push(new Uint8Array(mp3));
      if ((i / BLOCK) % 8 === 0) {
        onStep(`Making the song smaller: ${Math.round(i / L.length * 100)}%`);
        await new Promise(r => setTimeout(r, 0));
      }
    }
    const end = enc.flush();
    if (end.length) parts.push(new Uint8Array(end));
    return { blob: new Blob(parts, { type: 'audio/mpeg' }), ext: 'mp3' };
  }
  async function prepare(it) {
    if (it.kind === 'audio') {
      const ext = songExt(it.file.type, it.name);
      // Formats every browser plays are kept as they are; anything else (AIFF, CAF,
      // WMA, …) is turned into an MP3 so it plays everywhere.
      if (it.file.size <= MAX_SONG && /^(mp3|m4a|aac|wav|ogg|oga|opus|flac|mp4|webm)$/.test(ext)) return { blob: it.file, ext };
      try { return await shrinkSong(it.file, t => setStatus(it, esc(t))); }
      catch (e) {
        // This browser can't convert it: upload it as it is if it fits (it may only play in some browsers).
        if (it.file.size <= MAX_SONG) return { blob: it.file, ext: ext || 'mp3' };
        throw e;
      }
    }
    if (it.kind === 'video') return { blob: it.file, ext: videoExt(it.file.type, it.name) };
    return shrinkImage(it.file);
  }

  /* -------------------------------------------------------------- upload */
  let busy = false;
  const slug = s => (s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'photos';
  function stamp() {
    const d = new Date(), p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
  }
  const setProgress = (done, total, text) => {
    $('#bar').hidden = false;
    $('#bar i').style.width = (total ? done / total * 100 : 0) + '%';
    $('#progress').textContent = text || '';
  };
  const setStatus = (it, html) => { it.status = html; if (it.statusEl) it.statusEl.innerHTML = html; };

  $('#go').addEventListener('click', async () => {
    if (busy || !items.length) return;
    const where = dest();
    let target = {};
    if (where === 'gallery') {
      const v = $('#section').value;
      const title = v === '__new' ? $('#newSection').value.trim() : v;
      if (!title) { $('#newSection').focus(); return showResult('Give the new gallery section a name first.', true); }
      target = { section: title };
    } else if (where === 'presentation') {
      const v = $('#year').value;
      const y = v === '__new' ? parseInt($('#newYear').value, 10) : parseInt(v, 10);
      if (!y || y < 1900 || y > 2200) { $('#newYear').focus(); return showResult('Type the year for this presentation first.', true); }
      target = { year: y };
    }
    const fits = it => where === 'songs' ? it.kind === 'audio' : it.kind !== 'audio';
    if (!items.some(fits)) return showResult(where === 'songs'
      ? 'Choose some songs first (the things chosen above are photos or videos).'
      : 'Songs can only go in the Songbook. Choose <b>Songs</b> under step 2, or choose some photos or videos.', true);
    const skipped = items.filter(it => !fits(it)).length;
    const list = where === 'home' ? items.filter(fits).slice(0, 1) : items.filter(fits);
    for (const it of list) {
      if (it.kind === 'video' && it.file && it.file.size > MAX_VIDEO) return showResult(`“${it.name}” is ${(it.file.size / 1048576).toFixed(0)} MB. GitHub allows up to about 95 MB per video, so trim it first.`, true);
    }

    busy = true; updateGo(); $('#result').hidden = true;
    const total = list.length + 2;
    try {
      setProgress(0, total, 'Getting the website ready…');
      const ref = await gh(`/repos/${repo}/git/ref/heads/${branch}`);
      const head = ref.object.sha;
      const commit = await gh(`/repos/${repo}/git/commits/${head}`);
      let added = [];
      try {
        const f = await gh(`/repos/${repo}/contents/uploads.js?ref=${encodeURIComponent(branch)}`);
        try { added = parseUploads(utf8FromB64(f.content || '')); }
        catch (e) { throw new Error('uploads.js has a typo in it, so nothing was changed. Fix that file (or ask Claude to), then try again.'); }
      } catch (e) { if (e.status !== 404) throw e; }

      const tree = [], when = stamp(), done = [], failed = [];
      const fail = (it, e) => { const msg = (e && e.message) || String(e); failed.push({ it, msg }); setStatus(it, `<span class="err">${esc(msg)}</span>`); };
      let n = 0;
      for (const it of list) {
        n++;
        setStatus(it, 'Preparing…');
        setProgress(n - 1, total, `Uploading ${n} of ${list.length}…`);
        let prepared;
        try {
          prepared = await prepare(it);
          if (prepared.blob.size > MAX_VIDEO) throw new Error(`Too big for GitHub (over 95 MB).`);
        } catch (e) { fail(it, e); continue; }
        let { blob, ext } = prepared;
        const folder = where === 'songs' ? 'music' : where === 'home' ? 'images/home'
          : where === 'presentation' ? `images/presentation/${target.year}`
            : `images/gallery/${slug(target.section)}`;
        const title = where === 'songs' ? (it.caption.trim() || songTitle(it.name) || 'Song') : '';
        const path = where === 'home' ? `${folder}/main-${when}.${ext}`
          : where === 'songs' ? `${folder}/${when}-${String(n).padStart(2, '0')}-${slug(title)}.${ext}`
            : `${folder}/${when}-${String(n).padStart(2, '0')}.${ext}`;
        setStatus(it, 'Uploading…');
        let blobRes = null;
        // If GitHub says a song is too large to take in one go, make it smaller and try again.
        for (let tries = 0, limit = Math.min(blob.size, MAX_SONG); !blobRes; tries++) {
          try {
            blobRes = await gh(`/repos/${repo}/git/blobs`, { method: 'POST', body: JSON.stringify({ content: await b64(blob), encoding: 'base64' }) });
          } catch (e) {
            if (e.status !== 422 && e.status !== 413) throw e;
            if (it.kind !== 'audio' || tries >= 3) { fail(it, new Error(it.kind === 'video' ? 'Too big for GitHub to take. Trim the video or save it smaller, then try again.' : 'Too big for GitHub to take.')); break; }
            limit = Math.floor(limit / 2);
            try { ({ blob, ext } = await shrinkSong(it.file, t => setStatus(it, esc(t)), limit)); }
            catch (e2) { fail(it, e2); break; }
            setStatus(it, 'Uploading again…');
          }
        }
        if (!blobRes) continue;
        // the path was worked out before any re-encoding: keep its extension right
        const finalPath = path.replace(/\.[^./]+$/, '.' + ext);
        tree.push({ path: finalPath, mode: '100644', type: 'blob', sha: blobRes.sha });
        const entry = Object.assign({ page: where }, target, { src: finalPath, type: it.kind });
        if (where === 'songs') entry.title = title;
        else if (it.caption.trim()) entry.caption = it.caption.trim();
        if (where === 'presentation' && n === 1 && $('#cover').checked) entry.cover = true;
        added.push(entry);
        done.push(it);
        setStatus(it, '<span class="ok">✓ Uploaded</span>');
      }
      if (!done.length) throw new Error(failed.length === 1 ? `“${failed[0].it.name}” couldn’t be added: ${failed[0].msg}` : 'None of them could be added. The reason is under each one above.');

      setProgress(list.length, total, 'Saving…');
      tree.push({ path: 'uploads.js', mode: '100644', type: 'blob', content: writeUploads(added) });
      const newTree = await gh(`/repos/${repo}/git/trees`, { method: 'POST', body: JSON.stringify({ base_tree: commit.tree.sha, tree }) });
      const label = where === 'songs' ? 'Songbook' : where === 'home' ? 'main photo' : where === 'presentation' ? `${target.year} presentation` : `gallery: ${target.section}`;
      const newCommit = await gh(`/repos/${repo}/git/commits`, { method: 'POST', body: JSON.stringify({
        message: `Add ${done.length} ${where === 'songs' ? (done.length === 1 ? 'song' : 'songs') : (done.length === 1 ? 'item' : 'items')} to ${label}`, tree: newTree.sha, parents: [head] }) });
      try {
        await gh(`/repos/${repo}/git/refs/heads/${branch}`, { method: 'PATCH', body: JSON.stringify({ sha: newCommit.sha }) });
      } catch (e) {
        if (e.status === 422) throw new Error('The website changed while uploading (maybe from another device). Tap “Add to the website” again.');
        throw e;
      }
      setProgress(total, total, '');
      window.JINGLE_ADDED = added;
      const page = where === 'home' ? 'home' : where === 'presentation' ? 'presentation' : where === 'songs' ? 'songs' : 'gallery';
      const what = where === 'songs' ? (done.length === 1 ? 'song was' : 'songs were') : (done.length === 1 ? 'item was' : 'items were');
      showResult(`<b>Done!</b> ${done.length} ${what} added to the ${esc(label)}. ` +
        `The website updates in about a minute: <a href="./#${page}">open the ${page === 'home' ? 'home page' : page === 'songs' ? 'Songbook' : page}</a> (refresh if you don’t see them yet).` +
        (failed.length ? ` <b>${failed.length} couldn’t be added</b> and ${failed.length === 1 ? 'is' : 'are'} still above with the reason.` : '') +
        (skipped ? ` ${skipped} ${skipped === 1 ? 'thing' : 'things'} that didn’t belong on that page ${skipped === 1 ? 'is' : 'are'} still waiting above.` : ''));
      done.forEach(it => { const i = items.indexOf(it); if (i >= 0) { if (it.preview) URL.revokeObjectURL(it.preview); items.splice(i, 1); } });
      renderGrid();
      // keep the lists in step with what was just added
      if (window.jingleMerge) { window.jingleMerge(C, added.slice(-done.length)); fillLists(); }
    } catch (e) {
      showResult(esc(e.message || String(e)), true);
    } finally {
      busy = false; updateGo();
    }
  });
  function showResult(html, bad) {
    const r = $('#result');
    r.hidden = false; r.className = 'result' + (bad ? ' bad' : ''); r.innerHTML = html;
    if (bad) $('#bar').hidden = true;
    r.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  /* ------------------------------------------------------------------ go */
  fillLists();
  showConnection();
  renderGrid();
})();
