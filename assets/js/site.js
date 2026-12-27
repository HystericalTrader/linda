/* LINDA: menu, carousel, colour themes and reveals. No libraries. */
(() => {
  'use strict';

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const page = document.documentElement;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

  /* ---------- Colour themes ---------- */
  const radios = $$('.picker input[name="theme"]');
  const images = $$('img[data-image]');
  const canStore = fn => { try { return fn(); } catch { return null; } };

  const sourcesFor = (img, theme) => {
    const base = `assets/themes/${theme}/${img.dataset.image}`;
    const widths = img.dataset.widths.split(' ').filter(Boolean);
    return widths.length
      ? { src: `${base}-${widths.at(-1)}.webp`, srcset: widths.map(w => `${base}-${w}.webp ${w}w`).join(', ') }
      : { src: `${base}.webp`, srcset: '' };
  };
  const assign = (img, { src, srcset }) => {
    if (srcset) img.srcset = srcset; else img.removeAttribute('srcset');
    img.src = src;
  };
  const isNear = img => {
    const r = img.getBoundingClientRect();
    return r.bottom > -200 && r.top < innerHeight + 200 && r.right > -innerWidth && r.left < innerWidth * 2;
  };
  const colourBrowserBar = () => $('meta[name="theme-color"]').setAttribute('content', getComputedStyle(page).getPropertyValue('--wall').trim());

  let theme = page.dataset.theme;
  let asked = theme;
  const applyTheme = async name => {
    asked = name;
    // Fetch only what is on screen, and hold the old colours until it's ready, so nothing flashes or goes blank.
    // Pictures further down fetch themselves when they are scrolled to.
    const ready = images.filter(isNear).map(img => {
      const next = new Image();
      next.sizes = img.sizes;
      assign(next, sourcesFor(img, name));
      return next.decode();
    });
    const slow = new Promise(done => setTimeout(done, 6000));
    const results = await Promise.race([Promise.allSettled(ready), slow]);
    if (asked !== name) return;                                  // a newer choice came in meanwhile
    if (results && results.length && results.every(r => r.status === 'rejected')) {   // offline: stay as we are
      asked = theme;
      radios.forEach(r => { r.checked = r.value === theme; });
      return;
    }
    theme = name;
    page.dataset.theme = name;
    images.forEach(img => assign(img, sourcesFor(img, name)));
    colourBrowserBar();
    canStore(() => localStorage.setItem('linda-theme', name));
    document.dispatchEvent(new CustomEvent('themechange', { detail: name }));
  };

  images.forEach(img => assign(img, sourcesFor(img, theme)));
  colourBrowserBar();
  radios.forEach(r => {
    r.checked = r.value === theme;
    r.addEventListener('change', () => applyTheme(r.value));
  });
  addEventListener('storage', e => {                              // changed in another tab
    const r = e.key === 'linda-theme' && radios.find(x => x.value === e.newValue);
    if (r) { r.checked = true; applyTheme(r.value); }
  });

  /* Picker panel */
  const picker = $('#picker'), pickerToggle = $('#picker-toggle'), pickerPanel = $('#picker-panel');
  const showPicker = on => {
    pickerPanel.hidden = !on;
    pickerToggle.setAttribute('aria-expanded', on);
    if (on) radios.find(r => r.checked)?.focus({ preventScroll: true });
  };
  pickerToggle.addEventListener('click', () => showPicker(pickerPanel.hidden));
  document.addEventListener('pointerdown', e => { if (!pickerPanel.hidden && !picker.contains(e.target)) showPicker(false); });
  picker.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !pickerPanel.hidden) { e.stopPropagation(); showPicker(false); pickerToggle.focus(); }
  });
  picker.addEventListener('focusout', e => { if (e.relatedTarget && !picker.contains(e.relatedTarget)) showPicker(false); });

  /* ---------- Menu ---------- */
  const button = $('#menu-button'), menu = $('#menu'), pane = $('.menu__pane'), logo = $('.logo');
  const bars = $$('i', button), names = $$('.menu__links span');
  const behind = [$('#main'), $('.site-footer'), logo, $('.skip')];
  const DURATION = 780;
  let open = false, progress = 0, frame = 0, before = 0, box = null;

  // The button's resting place, measured once per opening instead of on every frame
  const measure = () => {
    button.style.transform = '';
    const r = button.getBoundingClientRect(), width = page.clientWidth, gap = width - r.right;
    box = { width, bar: r.width - 20, travel: r.left - Math.max(gap, parseFloat(getComputedStyle(pane).paddingLeft) - 10) };
  };
  // How far something that moves between moments a and b has got: quick off the mark, soft to land
  const ease = (p, a, b) => { const t = 1 - (1 - clamp((p - a) / (b - a), 0, 1)) ** 1.8; return t * t * (3 - 2 * t); };
  // length, height, starts, ends, how long the right end hangs back, final angle
  const BARS = [[.56, -11, 0, .66, .07, 45], [1, 0, .13, .82, .1, 0], [.7, 11, .035, .7, .07, -45]];

  // One clock draws every part. The two short lines set off, they drag the long one, and that drags the menu.
  const paint = () => {
    const p = progress, { width, bar, travel } = box;
    const lag = Math.min(1, 520 / travel), shift = -travel * ease(p, 0, .7), cross = ease(p, .6, 1);
    button.style.transform = `translate3d(${shift}px,0,0)`;
    button.classList.toggle('is-pulling', p > 0 && cross < .05);   // outline the lines while they cross a photo, not once they form the X
    BARS.forEach(([size, y, from, to, hang, turn], i) => {
      const left = bar * (1 - size) * (1 - ease(p, from, to)) - travel * ease(p, from, to);
      const right = bar - travel * ease(p, from + hang * lag, to + hang * lag);
      const middle = (left + right) / 2 - shift - bar / 2, thin = i === 1 ? 1 - ease(p, .66, .84) : 1;
      bars[i].style.transform = `translate3d(${middle}px,${y * (1 - cross)}px,0) rotate(${turn * cross}deg) scaleX(${Math.max(right - left, 1) / bar * thin})`;
    });
    pane.style.transform = `translate3d(${width * (1 - ease(p, .18, .86))}px,0,0)`;
    logo.style.opacity = 1 - ease(p, 0, .3);
    names.forEach((n, i) => { n.style.transform = `translate3d(${width * .16 * (1 - ease(p, .36 + i * .03, .88 + i * .03))}px,0,0)`; });
  };
  const settle = () => {
    [button, pane, ...bars, ...names].forEach(el => { el.style.transform = ''; });
    logo.style.opacity = '';
    button.classList.remove('is-pulling');
    page.classList.remove('menu-on');
  };
  const step = now => {
    const d = Math.min(now - before, 34) / DURATION;
    before = now;
    progress = open ? Math.min(1, progress + d) : Math.max(0, progress - d * 1.2);
    frame = 0;
    if (!open && progress === 0) return settle();
    paint();
    if (!open || progress < 1) frame = requestAnimationFrame(step);
  };
  const setMenu = on => {
    if (on === open) return;
    open = on;
    button.setAttribute('aria-expanded', on);
    behind.forEach(el => { el.inert = on; });
    if (on) {
      showPicker(false);
      if (!progress) measure();
      page.classList.add('menu-on');
    }
    if (calm.matches) progress = on ? 1 : 0;
    cancelAnimationFrame(frame);
    before = performance.now();
    frame = requestAnimationFrame(step);
  };
  addEventListener('resize', () => { if (open || progress) { measure(); paint(); } });

  // Answer the finger lifting, not the later "click", which phones can hold back on a first tap. That click is then ignored.
  let tapped = -Infinity;
  button.addEventListener('pointerup', e => {
    if (e.pointerType === 'mouse' || !e.isPrimary) return;
    const r = button.getBoundingClientRect();
    if (e.clientX < r.left - 8 || e.clientX > r.right + 8 || e.clientY < r.top - 8 || e.clientY > r.bottom + 8) return;
    tapped = performance.now();
    setMenu(!open);
  });
  document.addEventListener('click', e => {
    const since = performance.now() - tapped;
    if (since > 600 || (since > 250 && e.target.closest('.menu a'))) return;
    tapped = -Infinity;
    e.preventDefault();
    e.stopPropagation();
  }, true);
  button.addEventListener('click', () => setMenu(!open));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && open) { setMenu(false); button.focus(); } });

  /* Light lines over dark sections: watch which one is passing behind the middle of the button */
  let behindButton = null;
  const watchTone = () => {
    behindButton?.disconnect();
    const y = Math.round(button.offsetTop + button.offsetHeight / 2), over = new Set();
    behindButton = new IntersectionObserver(list => {
      list.forEach(({ target, isIntersecting }) => over[isIntersecting ? 'add' : 'delete'](target));
      button.classList.toggle('is-on-dark', over.size > 0);
    }, { rootMargin: `${-y}px 0px ${y + 1 - innerHeight}px 0px` });
    $$('[data-dark]').forEach(el => behindButton.observe(el));
  };
  watchTone();
  addEventListener('resize', watchTone);

  /* Going to a section: jump there behind the menu, add it to the browser's history, and move the keyboard with it */
  const goTo = (hash, behavior) => {
    const section = $(hash);
    if (!section) return;
    behind.forEach(el => { el.inert = false; });
    if (location.hash !== hash) history.pushState(null, '', hash);
    section.scrollIntoView({ behavior: calm.matches ? 'instant' : behavior, block: 'start' });
    section.setAttribute('tabindex', '-1');
    section.focus({ preventScroll: true });
  };
  document.addEventListener('click', e => {
    const link = e.target.closest('a[href^="#"]');
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
    if (link) { e.preventDefault(); goTo(link.hash, link.closest('.menu') ? 'instant' : 'smooth'); }
    if (e.target.closest('.menu a')) setMenu(false);
  });
  addEventListener('popstate', () => setMenu(false));

  /* ---------- Carousel ---------- */
  const carousel = $('#carousel'), track = $('.carousel__track'), slides = $$('.slide', track), dots = $$('.dot'), status = $('#carousel-status');
  let current = 0;
  // The strip always rests on a whole song: every way a swipe can end calls show()
  const show = (i, speak = true) => {
    const next = (i + slides.length) % slides.length, changed = next !== current;
    current = next;
    track.classList.remove('is-held');
    track.style.transform = `translate3d(${-current * 100}%,0,0)`;
    carousel.scrollLeft = 0;
    dots.forEach((d, j) => d.setAttribute('aria-current', j === current));
    slides.forEach((s, j) => { s.inert = j !== current; });
    if (speak && changed) status.textContent = slides[current].getAttribute('aria-label');
  };
  $$('[data-step]').forEach(b => b.addEventListener('click', () => show(current + Number(b.dataset.step))));
  dots.forEach(d => d.addEventListener('click', () => show(Number(d.dataset.slide))));
  carousel.addEventListener('keydown', e => {
    const to = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: slides.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    show(to);
  });

  let drag = null, swiped = false;
  const release = () => {
    if (!drag) return;
    const { active, dx, speed } = drag, width = carousel.clientWidth;
    drag = null;
    if (!active) return;
    const by = Math.abs(speed) > .35 ? -Math.sign(speed) : Math.abs(dx) > width * .22 ? -Math.sign(dx) : 0;
    show(clamp(current + by, 0, slides.length - 1));
  };
  carousel.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button) return;
    release();
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, last: e.clientX, time: e.timeStamp, from: 0, dx: 0, speed: 0, active: false };
    swiped = false;
  });
  carousel.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.active) {
      const across = Math.abs(e.clientX - drag.x);
      if (across < 8 || across < Math.abs(e.clientY - drag.y)) return;
      drag.from = new DOMMatrix(getComputedStyle(track).transform).m41;   // pick it up wherever it is, even mid-slide
      drag.active = swiped = true;
      drag.x = drag.last = e.clientX;
      track.classList.add('is-held');
      carousel.setPointerCapture(drag.id);
    }
    drag.dx = e.clientX - drag.x;
    const dt = e.timeStamp - drag.time;
    if (dt > 0) { drag.speed = drag.speed * .5 + (e.clientX - drag.last) / dt * .5; drag.last = e.clientX; drag.time = e.timeStamp; }
    const end = -(slides.length - 1) * carousel.clientWidth;
    let x = drag.from + drag.dx;
    if (x > 0) x *= .3;
    if (x < end) x = end + (x - end) * .3;
    track.style.transform = `translate3d(${x}px,0,0)`;
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    carousel.addEventListener(type, e => {
      if (!drag || e.pointerId !== drag.id || (type === 'lostpointercapture' && e.target !== carousel)) return;
      if (e.timeStamp - drag.time > 90) drag.speed = 0;
      release();
    });
  }
  carousel.addEventListener('click', e => { if (swiped) { e.preventDefault(); e.stopPropagation(); swiped = false; } }, true);
  carousel.addEventListener('dragstart', e => e.preventDefault());
  addEventListener('blur', release);
  addEventListener('resize', release);
  document.addEventListener('visibilitychange', release);
  show(0, false);

  /* ---------- Reveals: only run while on screen ---------- */
  const watch = new IntersectionObserver(list => list.forEach(({ target, isIntersecting }) => target.classList.toggle('is-waiting', !isIntersecting)), { threshold: .4 });
  $$('[data-reveal]').forEach(el => { el.classList.add('is-waiting'); watch.observe(el); });
  const eyes = $('.eyes');
  eyes.addEventListener('click', () => { eyes.classList.add('is-waiting'); setTimeout(() => eyes.classList.remove('is-waiting'), 200); });

  /* ---------- Glass heart: fetched once the opening has finished; the still picture stays if anything goes wrong ---------- */
  addEventListener('load', () => setTimeout(() => {
    const start = () => import('./heart.js?v=64f48096').then(m => m.mount($('#heart'), theme)).catch(() => {});
    if ('requestIdleCallback' in window) requestIdleCallback(start); else start();
  }, 1200));
})();
