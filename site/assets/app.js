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
