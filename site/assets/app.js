// Gallery lightbox and click-to-load YouTube. Works without JS (images and links still show).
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
    f.addEventListener('load', () => setTimeout(() => hv.classList.add('on'), 1500));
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
})();
