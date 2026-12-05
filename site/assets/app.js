// Gallery lightbox, click-to-load YouTube, home finder and listing filters.
// Works without JS: every listing and category is a plain link.
(() => {
  const data = document.getElementById('gallery-data');
  const box = document.querySelector('.lightbox');
  if (data && box && typeof box.showModal === 'function') {
    const imgs = JSON.parse(data.textContent);
    const img = box.querySelector('img');
    const cap = box.querySelector('figcaption');
    let i = 0;
    const show = (n) => {
      i = (n + imgs.length) % imgs.length;
      img.src = imgs[i].src;
      img.alt = imgs[i].alt;
      cap.textContent = `${imgs[i].alt} (${i + 1} of ${imgs.length})`;
    };
    document.querySelectorAll('.tile').forEach((t) =>
      t.addEventListener('click', () => { show(Number(t.dataset.index)); box.showModal(); }),
    );
    box.querySelector('.lb-prev').addEventListener('click', () => show(i - 1));
    box.querySelector('.lb-next').addEventListener('click', () => show(i + 1));
    box.querySelector('.lb-close').addEventListener('click', () => box.close());
    box.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') show(i - 1);
      if (e.key === 'ArrowRight') show(i + 1);
    });
    box.addEventListener('click', (e) => { if (e.target === box || e.target.tagName === 'FIGURE') box.close(); });
  }
  // Room filter chips.
  const grid = document.querySelector('.grid');
  document.querySelectorAll('.chip').forEach((chip) =>
    chip.addEventListener('click', () => {
      const room = chip.dataset.room;
      document.querySelectorAll('.chip').forEach((c) => { c.classList.toggle('on', c === chip); c.setAttribute('aria-pressed', String(c === chip)); });
      document.querySelectorAll('.tile').forEach((t) => { t.hidden = room !== 'all' && t.dataset.room !== room; });
      if (grid) grid.classList.toggle('filtered', room !== 'all');
    }),
  );
  // Hero background video: muted, looping, no controls. Skipped when the user prefers reduced motion.
  const hv = document.querySelector('.hero-video');
  if (hv && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const id = hv.dataset.id;
    const f = document.createElement('iframe');
    f.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&mute=1&loop=1&playlist=${id}&controls=0&playsinline=1&rel=0&disablekb=1&iv_load_policy=3&modestbranding=1`;
    f.allow = 'autoplay; encrypted-media';
    f.tabIndex = -1;
    f.title = 'Society video';
    f.addEventListener('load', () => setTimeout(() => hv.classList.add('on'), 800));
    hv.appendChild(f);
    const btn = document.querySelector('.hero-pause');
    if (btn) {
      btn.hidden = false;
      btn.addEventListener('click', () => { hv.remove(); btn.remove(); });
    }
  }
  document.querySelectorAll('.yt').forEach((el) => {
    el.querySelector('.yt-play').addEventListener('click', () => {
      const f = document.createElement('iframe');
      f.src = `https://www.youtube-nocookie.com/embed/${el.dataset.id}?autoplay=1&rel=0`;
      f.title = el.dataset.title;
      f.allow = 'accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen';
      f.allowFullscreen = true;
      el.appendChild(f);
      el.classList.add('playing');
    });
  });

  // Home finder: remember the last city picked.
  const cityKey = 'eml-city';
  document.querySelectorAll('.finder input[name=city]').forEach((r) => {
    try { if (localStorage.getItem(cityKey) === r.value) r.checked = true; } catch {}
    r.addEventListener('change', () => { try { localStorage.setItem(cityKey, r.value); } catch {} });
  });

  // Listing filters (city/category pages). State lives in the URL so results can be shared.
  const form = document.querySelector('.toolbar');
  const list = document.querySelector('[data-filter]');
  if (form && list) {
    const cards = [...list.children];
    const count = document.querySelector('.rcount');
    const none = document.querySelector('.no-match');
    const badge = form.querySelector('.fcount');
    const fields = ['q', 'bhk', 'furn', 'max', 'sort', 'avail', 'pets'];
    const defaults = { avail: true, sort: 'new' };
    const get = () => {
      const fd = new FormData(form);
      return { q: (fd.get('q') || '').trim().toLowerCase(), bhk: fd.get('bhk') || '', furn: fd.get('furn') || '', max: Number(fd.get('max')) || 0, sort: fd.get('sort') || 'new', avail: fd.has('avail'), pets: fd.has('pets') };
    };
    const apply = () => {
      const s = get();
      const words = s.q.split(/\s+/).filter(Boolean);
      let shown = 0;
      for (const c of cards) {
        const d = c.dataset;
        const ok =
          words.every((w) => d.q.includes(w)) &&
          (!s.bhk || (s.bhk === '4' ? Number(d.bhk) >= 4 : d.bhk === s.bhk)) &&
          (!s.furn || d.furn === s.furn) &&
          (!s.max || (d.rent && Number(d.rent) <= s.max)) &&
          (!s.avail || d.avail === '1') &&
          (!s.pets || d.pets === '1');
        c.hidden = !ok;
        if (ok) shown++;
      }
      const rent = (c) => (c.dataset.rent ? Number(c.dataset.rent) : Infinity);
      const sorted = [...cards].sort((a, b) =>
        s.sort === 'low' ? rent(a) - rent(b) : s.sort === 'high' ? rent(b) - rent(a) : b.dataset.avail - a.dataset.avail || b.dataset.date.localeCompare(a.dataset.date));
      sorted.forEach((c) => list.appendChild(c));
      if (count) count.innerHTML = `<b>${shown}</b> of ${cards.length} shown`;
      if (none) none.hidden = shown > 0;
      const active = (s.q ? 1 : 0) + (s.bhk ? 1 : 0) + (s.furn ? 1 : 0) + (s.max ? 1 : 0) + (s.pets ? 1 : 0) + (s.avail ? 0 : 1);
      if (badge) { badge.hidden = !active; badge.textContent = active; }
      const u = new URL(location.href);
      for (const f of fields) u.searchParams.delete(f);
      if (s.q) u.searchParams.set('q', s.q);
      if (s.bhk) u.searchParams.set('bhk', s.bhk);
      if (s.furn) u.searchParams.set('furn', s.furn);
      if (s.max) u.searchParams.set('max', s.max);
      if (s.sort !== defaults.sort) u.searchParams.set('sort', s.sort);
      if (!s.avail) u.searchParams.set('avail', '0');
      if (s.pets) u.searchParams.set('pets', '1');
      history.replaceState(null, '', u);
    };
    // Restore from the URL.
    const params = new URLSearchParams(location.search);
    for (const [k, v] of params) {
      const el = form.elements[k];
      if (!el) continue;
      if (el instanceof RadioNodeList) { for (const r of el) r.checked = r.value === v; }
      else if (el.type === 'checkbox') el.checked = v !== '0';
      else el.value = v;
    }
    // Filters panel: folded on phones (with a toggle), always open on wider screens.
    const filters = form.querySelector('.filters');
    const narrow = matchMedia('(max-width: 760px)');
    const syncFilters = () => { if (narrow.matches) filters?.removeAttribute('open'); else filters?.setAttribute('open', ''); };
    syncFilters();
    narrow.addEventListener('change', syncFilters);
    form.addEventListener('input', apply);
    form.addEventListener('change', apply);
    form.addEventListener('reset', () => setTimeout(apply));
    document.querySelector('[data-clear]')?.addEventListener('click', () => { form.reset(); });
    apply();
  }

  // Home search: City + Type -> /<city>/<type>/ (or /<city>/ when that city has no such type).
  const sb = document.querySelector('.search-bar');
  if (sb) {
    const map = JSON.parse(sb.dataset.cityTypes || '{}');
    const citySel = sb.elements.city;
    const typeSel = sb.elements.type;
    const sync = () => {
      const allowed = map[citySel.value];
      for (const o of typeSel.options) o.disabled = !!allowed && !allowed.includes(o.value);
      if (typeSel.selectedOptions[0]?.disabled) typeSel.value = allowed[0];
    };
    try { const last = localStorage.getItem('eml-city'); if (last && map[last]) citySel.value = last; } catch {}
    sync();
    citySel.addEventListener('change', () => { sync(); try { localStorage.setItem('eml-city', citySel.value); } catch {} });
    sb.addEventListener('submit', (e) => {
      e.preventDefault();
      const city = citySel.value;
      if (!city) { citySel.focus(); return; }
      const ok = (map[city] || []).includes(typeSel.value);
      location.href = new URL(`${city}/${ok ? typeSel.value + '/' : ''}`, sb.action).href;
    });
  }
})();
