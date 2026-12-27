/* =====================================================================
   EKİM VİLLA — APP
   ---------------------------------------------------------------------
   States:  LOADING → INTRO → HERO → ASCENDING → AERIAL_EXPLORE
                         ↑______________|______________________|
   Sections:
     1. Setup & helpers
     2. Stage layout (cover box + "fit" framing on narrow screens)
     3. Preloading
     4. State machine
     5. Floors
     6. X-Ray lens
     7. Hotspots & room drawer
     8. Debug / coordinate helper (H)
     9. Events & boot
   ===================================================================== */
(function () {
  'use strict';

  /* =================================================================
     1. SETUP & HELPERS
     ================================================================= */
  const CFG = window.EV_CONFIG;
  const ROOMS = window.ROOMS_DATA;

  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  const root = $('#ekim-villa');
  const el = {
    viewport: $('.ev-viewport', root),
    stage: $('#evStage'),
    inner: $('#evStageInner'),
    intro: $('#evIntro'),
    drone: $('#evDrone'),
    inis: $('#evInis'),
    ascendLabel: $('#evAscendLabel'),
    plans: {
      roof: $('.ev-plan[data-plan="roof"]', root),
      floor1: $('.ev-plan[data-plan="floor1"]', root),
      ground: $('.ev-plan[data-plan="ground"]', root)
    },
    lens: $('#evLens'),
    lensImg: $('#evLensImg'),
    lensRing: $('#evLensRing'),
    lensTarget: $('#evLensTarget'),
    hotspots: $('#evHotspots'),
    loaderBar: $('#evLoaderBar'),
    start: $('#evStart'),
    skip: $('#evSkip'),
    introProgress: $('#evIntroProgress'),
    explore: $('#evExplore'),
    replay: $('#evReplay'),
    ascendProgress: $('#evAscendProgress'),
    floorBtns: $$('.ev-floors__pill [data-floor]', root),
    floorThumb: $('#evFloorThumb'),
    back: $('#evBack'),
    hint: $('#evHint'),
    drawer: $('#evDrawer'),
    drawerClose: $('#evDrawerClose'),
    drawerMeta: $('#evDrawerMeta'),
    drawerTitle: $('#evDrawerTitle'),
    drawerText: $('#evDrawerText'),
    drawerSpecs: $('#evDrawerSpecs'),
    drawerTour: $('#evDrawerTour'),
    drawerTourLabel: $('#evDrawerTourLabel'),
    debug: $('#evDebug'),
    debugPos: $('#evDebugPos'),
    toast: $('#evToast')
  };

  const PLAN_Z = { ground: 1, floor1: 2, roof: 3 };
  const FLOOR_NAMES = { roof: 'Çatı', floor1: '1. Kat', ground: 'Zemin Kat' };

  const S = {
    state: 'LOADING',
    floor: 'roof',
    lensTarget: CFG.lens.defaultTarget,
    debug: false,
    selectedRoom: null,
    canHover: window.matchMedia('(hover: hover) and (pointer: fine)').matches,
    // layout
    W: 0, H: 0, sw: 0, sh: 0, sx: 0, sy: 0,
    fit: { s: 1, x: 0, y: 0 },
    fitActive: false,
    // pointer / lens
    ptr: { x: -9999, y: -9999, inside: false, over: false },
    lensPos: { x: -9999, y: -9999 },
    lensK: 0,
    rafId: 0,
    transitionToken: 0
  };

  root.classList.toggle('has-hover', S.canHover);

  let toastTimer = 0;
  function toast(msg, ms = 1800) {
    el.toast.textContent = msg;
    el.toast.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('is-on'), ms);
  }

  function setVideoDur(video, ms) { video.style.setProperty('--ev-dur', ms + 'ms'); }
  function showVideo(video, ms) { setVideoDur(video, ms); video.classList.add('is-visible'); }
  function hideVideo(video, ms) { setVideoDur(video, ms); video.classList.remove('is-visible'); }

  /** Promise that resolves once a <video> has painted the requested time. */
  function seekTo(video, t) {
    return new Promise((resolve) => {
      if (Math.abs(video.currentTime - t) < 0.01 && video.readyState >= 2) return resolve();
      const done = () => { video.removeEventListener('seeked', done); resolve(); };
      video.addEventListener('seeked', done);
      try { video.currentTime = t; } catch (e) { resolve(); }
      setTimeout(done, 1500); // never hang
    });
  }

  function safePlay(video) {
    const p = video.play();
    return p && p.catch ? p : Promise.resolve();
  }

  /* =================================================================
     2. STAGE LAYOUT
     -----------------------------------------------------------------
     The stage is a 16:9 box that covers the container (object-fit:
     cover maths done once for every layer). In AERIAL on narrow /
     portrait screens the inner stage is scaled so the whole villa
     stays visible — layers + hotspots scale together, so alignment
     is never broken.
     ================================================================= */
  function layout() {
    const r = root.getBoundingClientRect();
    S.W = r.width;
    S.H = r.height;
    if (S.W / S.H > 16 / 9) { S.sw = S.W; S.sh = S.W * 9 / 16; }
    else { S.sh = S.H; S.sw = S.H * 16 / 9; }
    S.sx = (S.W - S.sw) / 2;
    S.sy = (S.H - S.sh) / 2;
    el.stage.style.width = S.sw + 'px';
    el.stage.style.height = S.sh + 'px';
    computeFit();
    applyFit(S.state === 'AERIAL_EXPLORE' && S.fitActive);
    positionFloorThumb(true);
  }

  const dikEkran = window.matchMedia('(max-aspect-ratio: 8/10)');
  const azHareket = window.matchMedia('(prefers-reduced-motion: reduce)');
  const dikMi = () => Boolean(CFG.dikPlan && dikEkran.matches);

  function computeFit() {
    if (dikMi()) { // plan, drone filminin son karesiyle birebir çakışır
      const k = CFG.dikPlan, s = Math.max(S.W, S.H * 9 / 16) / k.en / S.sw;
      S.fit = { s, x: S.W / 2 - S.sx - s * k.x * S.sw, y: S.H / 2 - S.sy - s * k.y * S.sh };
      return;
    }
    const b = CFG.houseBounds;
    const pad = 4; // % breathing room around the footprint
    const x0 = (b.x0 - pad) / 100 * S.sw, x1 = (b.x1 + pad) / 100 * S.sw;
    const y0 = (b.y0 - pad) / 100 * S.sh, y1 = (b.y1 + pad) / 100 * S.sh;
    const uiTop = S.W < 640 ? 70 : 96;
    const uiBottom = S.W < 640 ? 70 : 90;
    const availW = S.W * 0.96;
    const availH = Math.max(120, S.H - uiTop - uiBottom);
    const s = Math.min(1, availW / (x1 - x0), availH / (y1 - y0));

    if (s < 0.995) {
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      S.fit = {
        s,
        x: S.W / 2 - S.sx - s * cx,
        y: (uiTop + (S.H - uiBottom)) / 2 - S.sy - s * cy
      };
    } else {
      S.fit = { s: 1, x: 0, y: 0 };
    }
  }

  function applyFit(on, { aninda = false } = {}) {
    if (aninda) el.inner.style.transition = 'none';
    const f = on ? S.fit : { s: 1, x: 0, y: 0 };
    S.fitActive = on;
    el.inner.style.setProperty('--ev-fit-s', f.s);
    el.inner.style.setProperty('--ev-fit-x', f.x + 'px');
    el.inner.style.setProperty('--ev-fit-y', f.y + 'px');
    root.style.setProperty('--ev-inv', (1 / f.s).toFixed(4));
    root.classList.toggle('is-fit', on && f.s < 1);
    if (aninda) { el.inner.offsetWidth; el.inner.style.transition = ''; }
  }

  /** Screen (client) coords → stage percentage (0–100), honouring the fit transform. */
  function clientToStagePct(cx, cy) {
    const r = el.inner.getBoundingClientRect();
    return { x: (cx - r.left) / r.width * 100, y: (cy - r.top) / r.height * 100 };
  }

  function inHouse(p) {
    const b = CFG.houseBounds;
    return p.x >= b.x0 && p.x <= b.x1 && p.y >= b.y0 && p.y <= b.y1;
  }

  /* =================================================================
     3. PRELOADING
     -----------------------------------------------------------------
     Intro must be playable to start. The drone clip + plan images keep
     loading in the background during the 15 s trailer.
     ================================================================= */
  /** Yavaş bağlantıda kat planı filmlerinin 720p sürümü iner. İndirme başlamadan çağrılır. */
  function kaynakSec(video) {
    if (video.preload === 'auto' || !window.EVVitrin || !EVVitrin.yavasAg || !EVVitrin.yavasAg()) return;
    video.querySelectorAll('source').forEach((k) => {
      k.src = k.getAttribute('src').replace(/-d\.mp4$/, '-dh.mp4').replace(/(ascend|descend)\.mp4$/, '$1-m.mp4');
    });
  }

  function whenVideo(video, evt) {
    return new Promise((resolve) => {
      const ok = { loadeddata: 2, canplay: 3, canplaythrough: 4 }[evt] || 2;
      if (video.readyState >= ok) return resolve(true);
      const on = () => { cleanup(); resolve(true); };
      const err = () => { cleanup(); resolve(false); };
      const cleanup = () => { video.removeEventListener(evt, on); video.removeEventListener('error', err); };
      video.addEventListener(evt, on);
      video.addEventListener('error', err);
    });
  }

  function whenImage(img) {
    if (img.decode) return img.decode().then(() => true, () => img.complete);
    return new Promise((r) => (img.complete ? r(true) : (img.onload = () => r(true), img.onerror = () => r(false))));
  }

  // Açılış imzası atılıp ekran bordoya boyanmadan film başlamaz. Ekrana dokunan beklemez.
  function imzaBitti() {
    const yukleme = $('#evLoader'), bordo = $('.ev-loader__kat--bordo'), imza = $('.ev-imza');
    if (!bordo || azHareket.matches) return wait(900);
    // Bordo tam imzanın noktasından yayılır
    const yer = () => {
      const r = imza.getBoundingClientRect(), k = yukleme.getBoundingClientRect(), [x, y] = yukleme.dataset.nokta.split(' ').map(Number);
      yukleme.style.setProperty('--nx', `${r.left - k.left + r.width * x}px`);
      yukleme.style.setProperty('--ny', `${r.top - k.top + r.height * y}px`);
    };
    yer();
    if (document.fonts) document.fonts.ready.then(yer);
    window.addEventListener('resize', yer);
    return Promise.race([
      new Promise((r) => bordo.addEventListener('animationend', r, { once: true })).then(() => wait(550)),
      new Promise((r) => yukleme.addEventListener('pointerdown', r, { once: true })),
      wait(7000)
    ]).then(() => window.removeEventListener('resize', yer));
  }

  function preload() {
    el.intro.preload = 'auto';
    el.intro.load();
    // Drone filmi açılış filminin hattını bölmez: o rahatça oynayacak kadar inince başlar
    let droneIstendi = false;
    const droneIndir = () => {
      if (droneIstendi) return;
      droneIstendi = true;
      kaynakSec(el.drone);
      el.drone.preload = 'auto';
      el.drone.load();
    };
    whenVideo(el.intro, 'canplaythrough').then(droneIndir);
    root.addEventListener('ev:drone', droneIndir); // vitrin, sıra drone filmine gelince ister

    // Optional facade still → used as drone poster while its data arrives
    if (CFG.media.heroFacade) {
      const probe = new Image();
      probe.onload = () => { el.drone.poster = CFG.media.heroFacade; };
      probe.src = CFG.media.heroFacade;
    }

    const tasks = [
      whenVideo(el.intro, 'canplay'),
      ...Object.values(el.plans).map((p) => whenImage($('img', p))),
      document.fonts ? document.fonts.ready.then(() => true) : Promise.resolve(true)
    ];
    let done = 0;
    tasks.forEach((t) => t.then(() => {
      done++;
      el.loaderBar.style.setProperty('--p', done / tasks.length);
    }));

    // Start when the intro is playable, or after 7 s regardless.
    return Promise.race([
      tasks[0],
      wait(7000)
    ]);
  }

  /* =================================================================
     4. STATE MACHINE
     ================================================================= */
  const UI_STATE = { LOADING: 'loading', INTRO: 'intro', HERO: 'hero', ASCENDING: 'ascending', DESCENDING: 'ascending', AERIAL_EXPLORE: 'aerial' };

  function setState(next) {
    S.state = next;
    root.dataset.state = next;
    root.dataset.uiState = UI_STATE[next];
    root.dispatchEvent(new CustomEvent('ev:state', { detail: { state: next } }));
    if (next === 'AERIAL_EXPLORE') startLoop();
  }

  /* ---- INTRO ---- */
  let ilkFilm = false;
  async function playIntro({ fromHero = false } = {}) {
    const token = ++S.transitionToken;
    closeDrawer();
    if (el.intro.preload === 'none') { // film yarıda bırakılmıştı: yeniden indir
      el.intro.preload = 'auto';
      el.intro.load();
      await Promise.race([whenVideo(el.intro, 'canplay'), wait(7000)]);
      if (token !== S.transitionToken) return;
    }
    await seekTo(el.intro, 0);
    if (token !== S.transitionToken) return;
    setState('INTRO');
    showVideo(el.intro, fromHero ? 900 : 10);
    if (!ilkFilm) {   // sayfanın ilk çizimi bitsin: film siyah ilk karesinde bekler, takılarak başlamaz
      ilkFilm = true;
      await wait(750);
      if (token !== S.transitionToken) return;
    }
    try {
      await safePlay(el.intro);
    } catch (e) {
      // Autoplay refused: ask for a gesture
      el.start.hidden = false;
      root.dataset.state = 'LOADING';
      return;
    }
    trackIntro();
  }

  function trackIntro() {
    const tick = () => {
      if (S.state !== 'INTRO') return;
      const d = el.intro.duration || 1;
      el.introProgress.style.transform = `scaleX(${clamp(el.intro.currentTime / d, 0, 1)})`;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /* ---- HERO ---- */
  async function goHero({ from = S.state } = {}) {
    if (S.state === 'HERO') return;
    const token = ++S.transitionToken;
    closeDrawer();

    if (from === 'INTRO') {
      // Filmin son karesi ön cephe fotoğrafının ta kendisidir (js/vitrin.js altta hazır tutar)
      hideVideo(el.intro, CFG.timing.introToHero);
      setState('HERO');
      await wait(CFG.timing.introToHero);
      if (token !== S.transitionToken) return;
      el.intro.pause();
      // Yarıda geçilen filmin kalanı boşuna inmesin
      const b = el.intro.buffered;
      if (!b.length || b.end(b.length - 1) < (el.intro.duration || 1e9) - 0.5) { el.intro.preload = 'none'; el.intro.load(); }
      setTimeout(isit, 500);
      return;
    }

    if (from === 'AERIAL_EXPLORE') {
      if (!azHareket.matches && el.inis.readyState >= 3) return descend(token);
      // Film inmediyse ya da az hareket isteniyorsa: yumuşak geçiş
      setState('HERO');
      if (!dikMi()) applyFit(false);
      await wait(CFG.timing.backToHero);
      if (token !== S.transitionToken) return;
      applyFit(false, { aninda: true });
      setFloor('roof', { instant: true });
    }
  }

  function ilerleme(video, durum, token) {
    const tick = () => {
      if (S.state !== durum || token !== S.transitionToken) { root.classList.remove('is-ucus'); return; }
      const d = video.duration || 6;
      el.ascendProgress.style.transform = `scaleX(${clamp(video.currentTime / d, 0, 1)})`;
      // Film tek başına oynasın; bitmesine az kala altındaki sahne yeniden hazır
      root.classList.toggle('is-ucus', video.currentTime > 0.9 && video.currentTime < d - 0.6);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /** Film bitince (ya da takılırsa süresi dolunca) bir kez haber verir. */
  function bitince(video, token, is) {
    let oldu = false;
    const son = () => {
      if (oldu) return;
      oldu = true;
      clearInterval(saat);
      video.removeEventListener('ended', son);
      if (token === S.transitionToken) is();
    };
    let yer = -1, duran = 0;
    const saat = setInterval(() => {   // 4 saniye hiç ilerlemeyen film bekletmesin
      duran = document.hidden || video.currentTime !== yer ? 0 : duran + 1;
      yer = video.currentTime;
      if (duran >= 8) son();
    }, 500);
    video.addEventListener('ended', son);
  }

  /* ---- DESCENDING: aynı film tersten, plandan ön cepheye ---- */
  async function descend(token) {
    await seekTo(el.inis, 0);
    if (token !== S.transitionToken) return;
    el.ascendLabel.textContent = 'Alçalıyor';
    setState('DESCENDING');
    if (!dikMi()) applyFit(false);
    showVideo(el.inis, S.floor === 'roof' ? 350 : 700);
    el.inis.playbackRate = 1.2;
    const vardi = async () => {
      setState('HERO');            // son kare ön cephe fotoğrafıyla aynı
      applyFit(false, { aninda: true });
      setFloor('roof', { instant: true });
      await wait(1150);            // fotoğraf altta tam belirsin
      if (token === S.transitionToken || S.state !== 'DESCENDING') hideVideo(el.inis, 200);
    };
    try { await safePlay(el.inis); } catch (e) { vardi(); return; }
    ilerleme(el.inis, 'DESCENDING', token);
    bitince(el.inis, token, vardi);
  }

  /** Planların ve merceğin ilk çizimi ağırdır: ön cephede dururken, göze görünmeden bir kez çizdirilir. */
  let isindi = false;
  async function isit() {
    if (isindi || S.state !== 'HERO') return;
    isindi = true;
    await Promise.all([...Object.values(el.plans), el.lensImg].map((r) => (r.decode ? r.decode().catch(() => {}) : null)));
    if (S.state !== 'HERO') { isindi = false; return; }
    root.classList.add('is-isin');
    setTimeout(() => root.classList.remove('is-isin'), 400);
  }

  /** Film, yolda durmayacak kadar inene dek ön cephede bekler; ince çizgi ne kadar indiğini gösterir. */
  let bekleyen = 0;
  async function filmHazir(video, token) {
    if (video.readyState === 4) return true;
    root.dispatchEvent(new CustomEvent('ev:drone-bekle'));   // hat bu filme kalsın
    root.classList.add('is-bekliyor');
    bekleyen = token;
    const inen = () => (video.buffered.length ? video.buffered.end(video.buffered.length - 1) / (video.duration || 1) : 0);
    if (video.preload !== 'auto') { kaynakSec(video); video.preload = 'auto'; video.load(); }
    // iPhone, oynatılmayan filmi indirmez: görünmeden başlatıp hemen durdur
    try { await Promise.race([safePlay(video), wait(3000)]); } catch (e) { /* aşağıda sonuca bakılır */ }
    video.pause();
    const son = performance.now() + 9000;
    while (token === S.transitionToken && performance.now() < son && video.readyState < 4 && inen() < 0.98) {
      root.style.setProperty('--inen', Math.max(0.04, inen()).toFixed(3));
      await wait(100);
    }
    if (bekleyen === token) root.classList.remove('is-bekliyor');   // yeni tıklama çizgiyi devralmış olabilir
    if (token !== S.transitionToken) return false;
    return video.readyState === 4 || inen() > 0.6;
  }

  /* ---- ASCENDING ---- */
  async function ascend() {
    if (S.state !== 'HERO') return;
    const token = ++S.transitionToken;
    root.classList.remove('is-isin');

    // Filmin ilk karesi fotoğrafla aynı: önce o kare fotoğrafın üstüne gelir, sonra hareket başlar
    const hazir = await filmHazir(el.drone, token);
    if (token !== S.transitionToken || S.state !== 'HERO' || root.classList.contains('is-geciyor')) return;
    await seekTo(el.drone, 0);
    if (token !== S.transitionToken || S.state !== 'HERO') return;
    hideVideo(el.inis, 10);
    setFloor('roof', { instant: true });
    el.ascendLabel.textContent = 'Yükseliyor';
    if (!hazir) {   // hat çok yavaş: takıla takıla film yerine plana yumuşak geçiş
      setState('ASCENDING');
      return landAerial(token);
    }
    showVideo(el.drone, 10);
    setState('ASCENDING');
    if (dikMi()) {   // plan son yerini, film karesi henüz dururken alır; inişte çizim beklenmez
      applyFit(true, { aninda: true });
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      if (token !== S.transitionToken) return;
    }
    try { await safePlay(el.drone); }
    catch (e) { return landAerial(token); }
    ilerleme(el.drone, 'ASCENDING', token);
    bitince(el.drone, token, () => landAerial(token));
  }

  /* ---- AERIAL_EXPLORE ---- */
  async function landAerial(token) {
    if (token !== S.transitionToken) return;
    // Last drone frame == plan-roof.jpg → fading the video reveals an identical image
    setState('AERIAL_EXPLORE');
    setFloor('roof', { instant: true });
    if (dikMi()) applyFit(true, { aninda: true });   // plan, filmin son karesinin tam altında
    if (!azHareket.matches && el.inis.preload !== 'auto') { kaynakSec(el.inis); el.inis.preload = 'auto'; el.inis.load(); }
    hideVideo(el.drone, CFG.timing.droneToPlan);
    await wait(CFG.timing.droneToPlan);
    if (token !== S.transitionToken) return;
    if (S.fit.s < 1 && !S.fitActive) applyFit(true);
    positionFloorThumb(true);
  }

  /* =================================================================
     5. FLOORS
     ================================================================= */
  function setFloor(floor, { instant = false } = {}) {
    if (!el.plans[floor]) return;
    const prev = S.floor;
    S.floor = floor;
    root.dataset.floor = floor;
    closeDrawer();

    const dur = CFG.timing.floorSwap;
    root.style.setProperty('--ev-floor-dur', dur + 'ms');

    Object.entries(el.plans).forEach(([key, node]) => {
      node.style.zIndex = PLAN_Z[key];
      node.classList.remove('is-leaving');
      node.style.transition = '';

      if (instant) {
        node.style.transition = 'none';
        node.classList.toggle('is-active', key === floor);
        node.offsetWidth; // flush
        node.style.transition = '';
        return;
      }

      if (key === floor) {
        if (PLAN_Z[floor] < PLAN_Z[prev]) {
          // Target sits *below*: make it opaque at once (hidden by the layer above),
          // keep the gentle 1.015 → 1 settle, and let the upper floor lift away.
          node.style.transition = `opacity 0s, transform ${dur * 1.25}ms var(--ev-ease)`;
        }
        node.classList.add('is-active');
      } else if (key === prev) {
        if (PLAN_Z[floor] < PLAN_Z[prev]) {
          node.classList.remove('is-active');
          node.classList.add('is-leaving');
        } else {
          // Target fades in on top; drop the old one once covered.
          setTimeout(() => { if (S.floor !== key) node.classList.remove('is-active'); }, dur);
        }
      } else {
        // In-between layers (roof ↔ ground skip floor1) stay hidden
        node.style.transition = 'none';
        node.classList.remove('is-active');
      }
    });

    // Hotspots
    $$('.ev-hotspot-group', el.hotspots).forEach((g) => g.classList.toggle('is-active', g.dataset.floor === floor));

    // UI
    el.floorBtns.forEach((b) => b.setAttribute('aria-selected', String(b.dataset.floor === floor)));
    positionFloorThumb();
    const hint = CFG.floors[floor] && CFG.floors[floor].hint;
    el.hint.textContent = floor === 'roof' && !S.canHover ? 'Katları açmak için üstteki seçiciyi kullanın veya villaya dokunun' : (hint || '');
  }

  function positionFloorThumb(instant) {
    const btn = el.floorBtns.find((b) => b.dataset.floor === S.floor);
    if (!btn || !btn.offsetWidth) return;
    if (instant) el.floorThumb.style.transition = 'none';
    el.floorThumb.style.width = btn.offsetWidth + 'px';
    el.floorThumb.style.transform = `translateX(${btn.offsetLeft}px)`;
    if (instant) { el.floorThumb.offsetWidth; el.floorThumb.style.transition = ''; }
  }

  function setLensTarget(floor) {
    S.lensTarget = floor;
    el.lensImg.src = CFG.media.plans[floor];
    $$('[data-lens]', el.lensTarget).forEach((b) => b.classList.toggle('is-active', b.dataset.lens === floor));
  }

  /* =================================================================
     6. X-RAY LENS (roof mode, hover devices)
     -----------------------------------------------------------------
     A copy of the target floor sits above the roof and is revealed by a
     radial mask that follows the pointer with lerp smoothing. Only CSS
     custom properties change per frame → compositor-friendly.
     ================================================================= */
  let lastLensCss = '';

  function startLoop() {
    if (S.rafId) return;
    const loop = () => {
      S.rafId = 0;
      if (S.state !== 'AERIAL_EXPLORE') { setLensStrength(0, true); return; }
      updateLens();
      S.rafId = requestAnimationFrame(loop);
    };
    S.rafId = requestAnimationFrame(loop);
  }

  function updateLens() {
    if (!S.canHover) return;
    const want = S.floor === 'roof' && S.ptr.over && S.ptr.inside && !S.debug && !el.drawer.classList.contains('is-open') ? 1 : 0;
    const t = CFG.lens.lerp;

    // Jump to the pointer when the lens is (almost) closed, glide otherwise
    if (S.lensK < 0.02) { S.lensPos.x = S.ptr.x; S.lensPos.y = S.ptr.y; }
    else {
      S.lensPos.x = lerp(S.lensPos.x, S.ptr.x, t);
      S.lensPos.y = lerp(S.lensPos.y, S.ptr.y, t);
    }
    S.lensK = lerp(S.lensK, want, want ? 0.12 : 0.18);
    if (Math.abs(S.lensK - want) < 0.002) S.lensK = want;

    setLensStrength(S.lensK);
  }

  function setLensStrength(k, force) {
    const r = CFG.lens.radius;
    const rootRect = root.getBoundingClientRect();
    const p = clientToStagePct(S.lensPos.x, S.lensPos.y);
    const s = S.fitActive ? S.fit.s : 1;
    const ease = 1 - Math.pow(1 - k, 3);
    const lr = (r * ease) / s;

    const css = `${p.x.toFixed(2)}|${p.y.toFixed(2)}|${lr.toFixed(1)}`;
    if (css !== lastLensCss || force) {
      lastLensCss = css;
      el.lens.style.setProperty('--lx', p.x + '%');
      el.lens.style.setProperty('--ly', p.y + '%');
      el.lens.style.setProperty('--lr', lr + 'px');
      el.lens.style.setProperty('--lf', String(1 - CFG.lens.feather));
      el.lensRing.style.setProperty('--x', (S.lensPos.x - rootRect.left) + 'px');
      el.lensRing.style.setProperty('--y', (S.lensPos.y - rootRect.top) + 'px');
      el.lensRing.style.setProperty('--r', r + 'px');
      el.lensRing.style.setProperty('--k', ease.toFixed(3));
    }
    root.classList.toggle('lens-on', k > 0.5);
  }

  /* =================================================================
     7. HOTSPOTS & ROOM DRAWER
     ================================================================= */
  function renderHotspots() {
    el.hotspots.innerHTML = '';
    Object.entries(ROOMS).forEach(([floor, rooms]) => {
      const group = document.createElement('div');
      group.className = 'ev-hotspot-group';
      group.dataset.floor = floor;

      rooms.forEach((room, i) => {
        const hs = document.createElement('div');
        hs.className = 'ev-hotspot' + (room.x > 58 ? ' is-flip' : '');
        hs.dataset.room = room.id;
        hs.style.left = room.x + '%';
        hs.style.top = room.y + '%';
        hs.style.setProperty('--i', i);
        hs.innerHTML = `
          <button class="ev-hotspot__btn" type="button" aria-label="${room.no} · ${room.name}">
            <span class="ev-hotspot__core"></span>
            <span class="ev-hotspot__num">${room.no}</span>
            <span class="ev-hotspot__label"><b>${room.no}</b>${room.name}</span>
          </button>`;
        const btn = $('.ev-hotspot__btn', hs);
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (S.debug) return;
          openRoom(floor, room, hs);
        });
        btn.addEventListener('pointerdown', (e) => { if (S.debug) startDrag(e, room, hs); });
        group.appendChild(hs);
      });
      el.hotspots.appendChild(group);
    });
  }

  function openRoom(floor, room, hsNode) {
    S.selectedRoom = { floor, room };
    $$('.ev-hotspot.is-selected', el.hotspots).forEach((n) => n.classList.remove('is-selected'));
    hsNode && hsNode.classList.add('is-selected');

    el.drawerMeta.textContent = `${FLOOR_NAMES[floor]} · ${room.no}`;
    el.drawerTitle.textContent = room.name;
    el.drawerText.textContent = room.summary || '';
    el.drawerSpecs.innerHTML = (room.specs || []).map((s) => `<li>${s}</li>`).join('');

    // 360° panorama varsa tur, yoksa yalnızca mimari görseller
    const tur = room.tur || {};
    const kareVar = Boolean(tur.kareler && tur.kareler.length);
    el.drawerTour.hidden = !tur.pano && !kareVar;
    el.drawerTour.disabled = false;
    el.drawerTourLabel.textContent = tur.pano ? 'Odayı 360° gez' : `Mimari görseller (${kareVar ? tur.kareler.length : 0})`;

    el.drawer.classList.add('is-open');
    el.drawer.setAttribute('aria-hidden', 'false');
  }

  function closeDrawer() {
    if (!el.drawer.classList.contains('is-open')) return;
    el.drawer.classList.remove('is-open');
    el.drawer.setAttribute('aria-hidden', 'true');
    $$('.ev-hotspot.is-selected', el.hotspots).forEach((n) => n.classList.remove('is-selected'));
    S.selectedRoom = null;
  }

  /** Phase 3 entry point — wire your room "dive-in" player here. */
  function openRoomTour() {
    if (!S.selectedRoom || !S.selectedRoom.room.tur) return;
    // Tur, odanın plandaki işaretçisinden açılır
    const isaret = $('.ev-hotspot.is-selected', el.hotspots);
    const r = isaret && isaret.getBoundingClientRect();
    root.dispatchEvent(new CustomEvent('ev:room-dive', {
      detail: { ...S.selectedRoom, nokta: r ? { x: r.left, y: r.top } : null }
    }));
  }

  /* =================================================================
     8. DEBUG / COORDINATE HELPER (press H)
     ================================================================= */
  let drag = null;

  function toggleDebug(force) {
    S.debug = typeof force === 'boolean' ? force : !S.debug;
    root.classList.toggle('is-debug', S.debug);
    if (!S.debug) $$('.ev-debug__pin', el.debug).forEach((n) => n.remove());
    toast(S.debug ? 'Koordinat modu açık — H ile kapat' : 'Koordinat modu kapalı');
    if (S.debug && S.state === 'AERIAL_EXPLORE' && S.floor === 'roof') {
      console.info('[Ekim Villa] Tip: hotspots live on floor plans — switch to 1. Kat / Zemin to drag them.');
    }
  }

  function fmt(n) { return Math.round(n * 10) / 10; }

  function copy(text) {
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).catch(() => {});
    console.log('[Ekim Villa]', text);
  }

  function debugMove(e) {
    const p = clientToStagePct(e.clientX, e.clientY);
    el.debug.style.setProperty('--dx', p.x + '%');
    el.debug.style.setProperty('--dy', p.y + '%');
    el.debugPos.textContent = `x: ${fmt(p.x)}% · y: ${fmt(p.y)}%  (${S.floor})`;
  }

  function debugClick(e) {
    const p = clientToStagePct(e.clientX, e.clientY);
    const pin = document.createElement('div');
    pin.className = 'ev-debug__pin';
    pin.style.left = p.x + '%';
    pin.style.top = p.y + '%';
    pin.innerHTML = `<span>x: ${fmt(p.x)}, y: ${fmt(p.y)}</span>`;
    el.debug.appendChild(pin);
    const text = `x: ${fmt(p.x)}, y: ${fmt(p.y)}`;
    copy(text);
    toast(`Kopyalandı → ${text}`);
  }

  function startDrag(e, room, hs) {
    e.preventDefault();
    e.stopPropagation();
    drag = { room, hs, id: e.pointerId };
    e.target.setPointerCapture && e.target.setPointerCapture(e.pointerId);
  }

  function moveDrag(e) {
    if (!drag) return;
    const p = clientToStagePct(e.clientX, e.clientY);
    drag.room.x = fmt(clamp(p.x, 0, 100));
    drag.room.y = fmt(clamp(p.y, 0, 100));
    drag.hs.style.left = drag.room.x + '%';
    drag.hs.style.top = drag.room.y + '%';
    drag.hs.classList.toggle('is-flip', drag.room.x > 58);
  }

  function endDrag() {
    if (!drag) return;
    const { room } = drag;
    copy(`${room.id}: x: ${room.x}, y: ${room.y}`);
    toast(`${room.no} · ${room.name} → x: ${room.x}, y: ${room.y}`);
    drag = null;
  }

  function exportRooms() {
    const out = {};
    Object.entries(ROOMS).forEach(([f, list]) => { out[f] = list.map(({ id, x, y }) => ({ id, x, y })); });
    copy(JSON.stringify(out, null, 2));
    toast('Hotspot koordinatları konsola yazıldı / kopyalandı');
  }

  /* =================================================================
     9. EVENTS & BOOT
     ================================================================= */
  function bindEvents() {
    // Intro
    el.intro.addEventListener('ended', () => { if (S.state === 'INTRO') goHero({ from: 'INTRO' }); });
    el.skip.addEventListener('click', () => goHero({ from: 'INTRO' }));
    el.start.addEventListener('click', () => { el.start.hidden = true; playIntro(); });

    // Hero
    el.explore.addEventListener('click', async () => {
      // Gece açıksa önce gündüze dön: drone videosu gündüz karesiyle başlar
      if (window.EVVitrin && !(await window.EVVitrin.planaHazirla())) return;
      ascend();
    });
    el.replay.addEventListener('click', () => playIntro({ fromHero: true }));

    // Aerial
    el.floorBtns.forEach((b) => b.addEventListener('click', () => {
      if (S.state === 'AERIAL_EXPLORE' && b.dataset.floor !== S.floor) setFloor(b.dataset.floor);
    }));
    $$('[data-lens]', el.lensTarget).forEach((b) => b.addEventListener('click', () => setLensTarget(b.dataset.lens)));
    el.back.addEventListener('click', () => goHero({ from: 'AERIAL_EXPLORE' }));

    // Drawer
    el.drawerClose.addEventListener('click', closeDrawer);
    el.drawerTour.addEventListener('click', openRoomTour);

    // Pointer on the scene
    el.viewport.addEventListener('pointermove', (e) => {
      S.ptr.x = e.clientX;
      S.ptr.y = e.clientY;
      S.ptr.over = true;
      S.ptr.inside = inHouse(clientToStagePct(e.clientX, e.clientY));
      if (S.debug) debugMove(e);
    }, { passive: true });
    el.viewport.addEventListener('pointerleave', () => { S.ptr.over = false; });
    window.addEventListener('pointermove', moveDrag, { passive: true });
    window.addEventListener('pointerup', endDrag);

    el.viewport.addEventListener('click', (e) => {
      if (S.debug) { debugClick(e); return; }
      if (S.state !== 'AERIAL_EXPLORE') return;
      const p = clientToStagePct(e.clientX, e.clientY);
      if (S.floor === 'roof') {
        if (inHouse(p)) setFloor(S.canHover ? S.lensTarget : 'floor1');
      } else {
        closeDrawer();
      }
    });

    // Keyboard
    window.addEventListener('keydown', (e) => {
      if (e.target && /input|textarea/i.test(e.target.tagName)) return;
      const k = e.key.toLowerCase();
      if (k === 'h') toggleDebug();
      else if (k === 'e' && S.debug) exportRooms();
      else if (k === 'escape') {
        if (el.drawer.classList.contains('is-open')) closeDrawer();
        else if (S.debug) toggleDebug(false);
      } else if (S.state === 'AERIAL_EXPLORE' && ['1', '2', '3'].includes(k)) {
        setFloor({ 1: 'roof', 2: 'floor1', 3: 'ground' }[k]);
      } else if (S.state === 'INTRO' && (k === ' ' || k === 'enter')) {
        e.preventDefault();
        goHero({ from: 'INTRO' });
      }
    });

    // Layout
    if ('ResizeObserver' in window) new ResizeObserver(layout).observe(root);
    else window.addEventListener('resize', layout);
    window.matchMedia('(hover: hover) and (pointer: fine)').addEventListener?.('change', (m) => {
      S.canHover = m.matches;
      root.classList.toggle('has-hover', S.canHover);
    });

    // Telefon çevrilince o yöne uygun filmler
    dikEkran.addEventListener('change', () => {
      [el.drone, el.inis].forEach((v) => { if (v.preload === 'auto' && !v.classList.contains('is-visible')) v.load(); });
    });

    // Pause heavy media when the tab is hidden
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { if (S.state === 'INTRO') el.intro.pause(); }
      else if (S.state === 'INTRO') safePlay(el.intro);
    });
  }

  async function boot() {
    layout();
    renderHotspots();
    setLensTarget(S.lensTarget);
    setFloor('roof', { instant: true });
    bindEvents();
    await Promise.all([preload(), imzaBitti()]);
    playIntro();
  }

  // Small public API for embedding / phase 3
  window.EkimVilla = {
    get state() { return S.state; },
    goHero: () => goHero({ from: S.state }),
    explore: () => (S.state === 'HERO' ? ascend() : null),
    setFloor: (f) => (S.state === 'AERIAL_EXPLORE' ? setFloor(f) : null),
    toggleDebug,
    rooms: ROOMS,
    root
  };

  boot();
})();
