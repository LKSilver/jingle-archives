/* The Jingle Archives — "Add photos & videos" tool.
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
  const MAX_EDGE = 2400;                // photos are resized to this many pixels on the long side

  let token = store.get('ja-gh-token');
  let repo = store.get('ja-gh-repo') || 'LKSilver/jingle-archives';
  let branch = store.get('ja-gh-branch') || 'main';
  let gClient = store.get('ja-g-client') || ((window.JINGLE || {}).googleClientId || '');
  let gHelper = store.get('ja-g-helper') || ((window.JINGLE || {}).googleHelperUrl || '');
  let gToken = null, gTokenExp = 0;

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
  // item: { kind: 'image'|'video', name, file?, google?, preview, caption, status }
  const items = [];
  const grid = $('#grid');
  function renderGrid() {
    grid.innerHTML = '';
    items.forEach((it, i) => {
      const d = document.createElement('div');
      d.className = 'thumb';
      d.innerHTML = `<div class="pic"></div>
        <button class="x" aria-label="Remove ${esc(it.name)}">×</button>
        <input type="text" placeholder="Caption (optional)" value="${esc(it.caption)}" aria-label="Caption for ${esc(it.name)}">
        <div class="st"></div>`;
      const pic = d.querySelector('.pic');
      if (it.preview) {
        if (it.kind === 'video' && !it.google) {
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
      d.querySelector('.x').addEventListener('click', () => {
        if (it.preview && !it.google) URL.revokeObjectURL(it.preview);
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
    Array.from(e.target.files || []).forEach(f => {
      const video = /^video\//.test(f.type) || isVideo(f.name);
      const image = /^image\//.test(f.type) || /\.(jpe?g|png|gif|webp|heic|heif)$/i.test(f.name);
      if (!video && !image) return;
      items.push({ kind: video ? 'video' : 'image', name: f.name, file: f, preview: URL.createObjectURL(f), caption: '' });
    });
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
  document.querySelectorAll('input[name=dest]').forEach(r => r.addEventListener('change', () => {
    ['gallery', 'presentation', 'home'].forEach(k => { $('#opt-' + k).hidden = dest() !== k; });
  }));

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
  async function prepare(it) {
    if (it.google) {
      const g = it.google;
      if (it.kind === 'video') {
        return { blob: await gdownload(g.baseUrl + '=dv'), ext: 'mp4' };
      }
      const blob = await gdownload(g.baseUrl + `=w${MAX_EDGE}-h${MAX_EDGE}`);
      return /gif/.test(blob.type) ? { blob, ext: 'gif' } : shrinkImage(blob);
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
    const list = where === 'home' ? items.slice(0, 1) : items.slice();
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

      const tree = [], when = stamp();
      let n = 0;
      for (const it of list) {
        n++;
        setStatus(it, 'Preparing…');
        setProgress(n - 1, total, `Uploading ${n} of ${list.length}…`);
        const { blob, ext } = await prepare(it);
        if (blob.size > MAX_VIDEO) throw new Error(`“${it.name}” is too big for GitHub (over 95 MB).`);
        const folder = where === 'home' ? 'images/home'
          : where === 'presentation' ? `images/presentation/${target.year}`
            : `images/gallery/${slug(target.section)}`;
        const path = where === 'home' ? `${folder}/main-${when}.${ext}` : `${folder}/${when}-${String(n).padStart(2, '0')}.${ext}`;
        setStatus(it, 'Uploading…');
        const blobRes = await gh(`/repos/${repo}/git/blobs`, { method: 'POST', body: JSON.stringify({ content: await b64(blob), encoding: 'base64' }) });
        tree.push({ path, mode: '100644', type: 'blob', sha: blobRes.sha });
        const entry = Object.assign({ page: where }, target, { src: path, type: it.kind });
        if (it.caption.trim()) entry.caption = it.caption.trim();
        if (where === 'presentation' && n === 1 && $('#cover').checked) entry.cover = true;
        added.push(entry);
        setStatus(it, '<span class="ok">✓ Uploaded</span>');
      }

      setProgress(list.length, total, 'Saving…');
      tree.push({ path: 'uploads.js', mode: '100644', type: 'blob', content: writeUploads(added) });
      const newTree = await gh(`/repos/${repo}/git/trees`, { method: 'POST', body: JSON.stringify({ base_tree: commit.tree.sha, tree }) });
      const label = where === 'home' ? 'main photo' : where === 'presentation' ? `${target.year} presentation` : `gallery: ${target.section}`;
      const newCommit = await gh(`/repos/${repo}/git/commits`, { method: 'POST', body: JSON.stringify({
        message: `Add ${list.length} ${list.length === 1 ? 'item' : 'items'} to ${label}`, tree: newTree.sha, parents: [head] }) });
      try {
        await gh(`/repos/${repo}/git/refs/heads/${branch}`, { method: 'PATCH', body: JSON.stringify({ sha: newCommit.sha }) });
      } catch (e) {
        if (e.status === 422) throw new Error('The website changed while uploading (maybe from another device). Tap “Add to the website” again.');
        throw e;
      }
      setProgress(total, total, '');
      window.JINGLE_ADDED = added;
      const page = where === 'home' ? 'home' : where === 'presentation' ? 'presentation' : 'gallery';
      showResult(`<b>Done!</b> ${list.length} ${list.length === 1 ? 'item was' : 'items were'} added to the ${esc(label)}. ` +
        `The website updates in about a minute: <a href="./#${page}">open the ${page === 'home' ? 'home page' : page}</a> (refresh if you don’t see them yet).`);
      items.splice(0, items.length);
      renderGrid();
      // keep the lists in step with what was just added
      if (window.jingleMerge) { window.jingleMerge(C, added.slice(-list.length)); fillLists(); }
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

  /* -------------------------------------------------------- Google Photos */
  // Uses Google's Photos Picker: you choose items in Google Photos itself,
  // then this page downloads the ones you picked.
  const GSCOPE = 'https://www.googleapis.com/auth/photospicker.mediaitems.readonly';
  let gisReady = null;
  function loadGis() {
    if (gisReady) return gisReady;
    gisReady = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
      s.onload = () => res(); s.onerror = () => { gisReady = null; rej(new Error('Couldn’t reach Google. Check your connection.')); };
      document.head.appendChild(s);
    });
    return gisReady;
  }
  const gHasToken = () => gToken && Date.now() < gTokenExp - 60000;
  function gfetch(url, opts = {}) {
    return fetch(url, Object.assign({}, opts, { headers: Object.assign({ Authorization: 'Bearer ' + gToken }, opts.headers || {}) }))
      .catch(() => { throw new Error('Couldn’t reach Google Photos. Check your connection and try again.'); })
      .then(r => { if (!r.ok) throw new Error(`Google Photos said: ${r.status}. Try picking again.`); return r; });
  }
  // Google lets this page pick photos, but its photo servers don't allow a
  // website to download them directly in the browser (no CORS headers). So
  // the actual download goes through Lara's own Google Apps Script helper.
  const NEED_HELPER = 'Google Photos doesn’t let websites download picked photos straight into the browser. ' +
    'Set up the free download helper (step 7 of “Google Photos setup” at the bottom of this page, about 3 minutes), then pick again.';
  async function gdownload(url) {
    if (!gHelper) {
      let r;
      try { r = await fetch(url, { headers: { Authorization: 'Bearer ' + gToken } }); }
      catch (e) { const err = new Error(NEED_HELPER); err.needHelper = true; throw err; }
      if (!r.ok) throw new Error(`Google Photos said: ${r.status}. Try picking again.`);
      return r.blob();
    }
    let j;
    try {
      const r = await fetch(gHelper + (gHelper.includes('?') ? '&' : '?') + 'url=' + encodeURIComponent(url) + '&token=' + encodeURIComponent(gToken));
      j = await r.json();
    } catch (e) {
      throw new Error('The download helper didn’t answer. Check its address (it should end in /exec) and that it’s deployed with access for “Anyone”.');
    }
    if (j.error) throw new Error('Download helper: ' + j.error);
    const bin = atob(j.data), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return new Blob([u8], { type: j.type || 'application/octet-stream' });
  }
  function updateGoogleBtn() {
    const label = $('#googleLabel'), hint = $('#googleHint');
    $('#originCode').textContent = location.origin;
    if (!gClient) {
      label.textContent = 'Pick from Google Photos';
      hint.innerHTML = 'Google Photos needs a one-time setup (see the bottom of this page). Until then: in the Google Photos app, select photos → Share → <b>Save to device</b> (or Download on a computer), then use “Choose from this device”.';
    } else if (!gHasToken()) {
      label.textContent = 'Connect Google Photos';
      hint.textContent = 'First tap connects your Google account; the next tap opens Google Photos so you can pick.';
    } else {
      label.textContent = 'Pick from Google Photos';
      hint.textContent = 'Google Photos opens in a new tab. Pick your photos and videos, tap Done, then come back to this tab.';
    }
  }
  $('#googleBtn').addEventListener('click', async () => {
    if (!gClient) { $('#gSetup').open = true; $('#gClient').focus(); $('#gSetup').scrollIntoView({ behavior: 'smooth' }); return; }
    if (!gHasToken()) {
      try {
        if (!window.google || !google.accounts) { await loadGis(); }
        google.accounts.oauth2.initTokenClient({
          client_id: gClient, scope: GSCOPE,
          callback: r => {
            if (r.error) { $('#googleHint').innerHTML = `<span class="err">Google said: ${esc(r.error)}</span>`; return; }
            gToken = r.access_token; gTokenExp = Date.now() + (+r.expires_in || 3600) * 1000; updateGoogleBtn();
          },
          error_callback: e => { $('#googleHint').innerHTML = `<span class="err">${esc(e.message || 'Google sign-in was closed.')}</span>`; }
        }).requestAccessToken();
      } catch (e) { $('#googleHint').innerHTML = `<span class="err">${esc(e.message)}</span>`; }
      return;
    }
    // open the tab now (inside the tap) so it isn't blocked, then point it at Google Photos
    const win = window.open('', '_blank');
    try {
      $('#googleHint').textContent = 'Opening Google Photos…';
      const r = await gfetch('https://photospicker.googleapis.com/v1/sessions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const session = await r.json();
      const uri = session.pickerUri + (/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? '' : '/autoclose');
      if (win) win.location = uri; else { $('#googleHint').innerHTML = `<a href="${esc(uri)}" target="_blank" rel="noopener">Tap here to open Google Photos</a>, pick, then come back.`; }
      $('#googleHint').textContent = 'Waiting for you to finish picking in Google Photos…';
      const items0 = await waitForPicks(session);
      addGoogleItems(items0);
    } catch (e) {
      if (win && !win.closed) try { win.close(); } catch (x) { /* ignore */ }
      $('#googleHint').innerHTML = `<span class="err">${esc(e.message)}</span>`;
    }
  });
  const dur = s => (parseFloat(s) || 3) * 1000;
  async function waitForPicks(session) {
    const interval = Math.max(2000, dur(session.pollingConfig && session.pollingConfig.pollInterval));
    const deadline = Date.now() + Math.max(60000, dur(session.pollingConfig && session.pollingConfig.timeoutIn) || 600000);
    while (Date.now() < deadline) {
      await new Promise(r => setTimeout(r, interval));
      const s = await (await gfetch(`https://photospicker.googleapis.com/v1/sessions/${session.id}`)).json();
      if (s.mediaItemsSet) {
        const out = []; let pageToken = '';
        do {
          const u = `https://photospicker.googleapis.com/v1/mediaItems?sessionId=${encodeURIComponent(session.id)}&pageSize=100${pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : ''}`;
          const page = await (await gfetch(u)).json();
          (page.mediaItems || []).forEach(m => out.push(m));
          pageToken = page.nextPageToken || '';
        } while (pageToken);
        return out;
      }
    }
    throw new Error('Google Photos timed out. Tap “Pick from Google Photos” to try again.');
  }
  async function addGoogleItems(list) {
    const added = [];
    for (const m of list) {
      const f = m.mediaFile || {};
      const video = m.type === 'VIDEO' || /^video\//.test(f.mimeType || '');
      if (video && f.mediaFileMetadata && f.mediaFileMetadata.videoMetadata && f.mediaFileMetadata.videoMetadata.processingStatus && f.mediaFileMetadata.videoMetadata.processingStatus !== 'READY') {
        $('#googleHint').innerHTML = `<span class="err">“${esc(f.filename || 'A video')}” is still being processed by Google Photos. Try it again in a few minutes.</span>`;
        continue;
      }
      const it = { kind: video ? 'video' : 'image', name: f.filename || (video ? 'Video' : 'Photo'), google: { baseUrl: f.baseUrl, mimeType: f.mimeType }, preview: '', caption: '' };
      items.push(it); added.push(it);
    }
    renderGrid();
    // thumbnails (a small download), which also checks that downloading works
    for (const it of added) {
      try {
        it.preview = URL.createObjectURL(await gdownload(it.google.baseUrl + '=w400-h400-c'));
      } catch (e) {
        $('#googleHint').innerHTML = `<span class="err">${esc(e.message)}</span>`;
        if (e.needHelper) { $('#gSetup').open = true; }
        renderGrid();
        return;
      }
    }
    renderGrid();
    if (added.length) $('#googleHint').innerHTML = `<span class="ok">✓ ${added.length} picked from Google Photos.</span>`;
  }
  $('#gClient').value = gClient;
  $('#gHelper').value = gHelper;
  $('#saveHelper').addEventListener('click', () => {
    const v = $('#gHelper').value.trim();
    if (v && !/^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec/.test(v)) {
      $('#helperMsg').innerHTML = '<span class="err">That doesn’t look like a web app address. It should start with https://script.google.com/macros/s/ and end with /exec.</span>';
      return;
    }
    gHelper = v; store.set('ja-g-helper', v);
    $('#helperMsg').innerHTML = v ? '<span class="ok">Saved. Pick from Google Photos again.</span>' : 'Cleared.';
  });
  $('#copyHelper').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('#helperCode').textContent); $('#copyHelper').textContent = 'Copied ✓'; }
    catch (e) { const r = document.createRange(); r.selectNodeContents($('#helperCode')); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); $('#copyHelper').textContent = 'Selected: copy it'; }
    setTimeout(() => { $('#copyHelper').textContent = 'Copy the code'; }, 2500);
  });
  $('#saveG').addEventListener('click', () => {
    gClient = $('#gClient').value.trim();
    store.set('ja-g-client', gClient);
    gToken = null;
    $('#gMsg').innerHTML = gClient ? '<span class="ok">Saved.</span>' : 'Cleared.';
    updateGoogleBtn();
    if (gClient) loadGis().catch(() => {});
  });
  if (gClient) loadGis().catch(() => {});

  /* ------------------------------------------------------------------ go */
  fillLists();
  showConnection();
  renderGrid();
  updateGoogleBtn();
})();
