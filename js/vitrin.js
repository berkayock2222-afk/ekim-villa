/* =====================================================================
   SOKAK VİTRİNİ — villalar arası geçiş + gündüz / gece
   ---------------------------------------------------------------------
   HERO ekranında çalışır. Her villa için aynı kadrajda iki fotoğraf
   (gündüz, gece) vardır; aralarındaki geçişler kısa videolardır.
   Videonun ilk ve son karesi fotoğraflarla aynıdır, bu yüzden
   fotoğraf → video → fotoğraf değişimi görünmez.

   Video yüklenemezse ya da kullanıcı hareketi azaltmışsa geçiş,
   iki fotoğraf arasında yumuşak bir belirmeye döner.

   Ayarlar: js/config.js → EV_CONFIG.vitrin
   ===================================================================== */
(function () {
  'use strict';

  const CFG = window.EV_CONFIG && window.EV_CONFIG.vitrin;
  const root = document.getElementById('ekim-villa');
  if (!CFG || !root) return;

  const $ = (s) => root.querySelector(s);
  const el = {
    katman: $('#evVitrin'),
    foto: $('#evVitrinFoto'),
    ust: $('#evVitrinUst'),
    videolar: $('#evVitrinVideo'),
    sol: $('#evSol'),
    sag: $('#evSag'),
    gunduz: $('#evGunduz'),
    gece: $('#evGece'),
    isik: $('#evIsik'),
    ad: $('#evVillaAd'),
    alt: $('#evVillaAlt'),
    sira: $('#evSira'),
    kesfet: $('#evExplore'),
    cephe: $('#evCephe'),
    iceri: $('#evIceri'),
    kutu: $('#evKutu'),
    duyuru: $('#evDuyuru'),
    viewport: $('.ev-viewport')
  };

  const azHareket = window.matchMedia('(prefers-reduced-motion: reduce)');
  const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
  const D = { i: 0, mod: 'gunduz', mesgul: false };
  const videolar = {};
  const villa = () => CFG.villalar[D.i];

  /* ---- medya ---- */
  // Ekrana göre üç sürüm: <ad>, telefonda hafif <ad>-m, dik tutulan telefon ve tablette 9:16 <ad>-d
  const kucukEkran = window.matchMedia('(max-width: 820px), (max-height: 500px)');
  const dikEkran = window.matchMedia('(max-aspect-ratio: 8/10)');
  const ek = () => (CFG.dik && dikEkran.matches ? '-d' : kucukEkran.matches ? '-m' : '');
  const hafif = (yol) => yol.replace(/\.(jpg|mp4)$/, `${ek()}.$1`);

  function resim(src) {
    const im = new Image();
    im.src = src;
    return im.decode ? im.decode().catch(() => {}) : new Promise((r) => { im.onload = im.onerror = r; });
  }


  /* Bağlantı hızı (Mbit/sn): inen dosyalardan ölçülür */
  let olculen = 0;
  function mbit() {
    if (olculen) return olculen;
    const l = performance.getEntriesByType('resource')
      .filter((e) => e.transferSize > 150000 && /\.jpg/.test(e.name) && e.responseEnd > e.responseStart)
      .map((e) => e.transferSize * 8 / 1000 / (e.responseEnd - e.responseStart));
    const ag = navigator.connection;
    return l.length ? Math.max(...l) : (ag && ag.downlink) || 100;
  }
  const yavasAg = () => Boolean(navigator.connection && navigator.connection.saveData) || mbit() < 20;

  /** Klibin inecek sürümü: yavaş bağlantıda 720p olanı (iyisi zaten indiyse o kalır). */
  function klipYolu(ad) {
    const iyi = hafif(ad);
    if ((videolar[iyi] && videolar[iyi].tamam) || !yavasAg()) return iyi;
    return iyi.replace(/(-[dm])?\.mp4$/, (_, k) => (k === '-d' ? '-dh.mp4' : '-m.mp4'));
  }

  async function govde(c, v) {
    if (!c.body || !c.body.getReader) return c.blob();
    const toplam = Number(c.headers.get('content-length')) || 0;
    const oku = c.body.getReader(), parca = [];
    let inen = 0;
    const bas = performance.now();
    for (;;) {
      const { done, value } = await oku.read();
      if (done) break;
      parca.push(value);
      inen += value.length;
      v.oran = toplam ? Math.min(1, inen / toplam) : 0;
    }
    const sure = performance.now() - bas;
    if (inen > 400000 && sure > 40) olculen = inen * 8 / 1000 / sure;
    return new Blob(parca, { type: 'video/mp4' });
  }

  /** Klibi baştan sona belleğe indirir: oynarken veri beklemez, takılmaz. */
  function video(src) {
    if (videolar[src]) return videolar[src];
    const v = document.createElement('video');
    Object.assign(v, { muted: true, playsInline: true, preload: 'auto' });
    v.setAttribute('muted', '');
    v.setAttribute('playsinline', '');
    v.disablePictureInPicture = true;
    el.videolar.appendChild(v);
    const at = () => { if (videolar[src] === v) delete videolar[src]; v.remove(); };
    v.oran = 0;
    v.tamam = false;
    v.kes = window.AbortController ? new AbortController() : null;
    v.indi = fetch(src, v.kes ? { signal: v.kes.signal } : {})
      .then((c) => { if (!c.ok) throw new Error(c.status); return govde(c, v); })
      .then((b) => { v.src = URL.createObjectURL(b); v.tamam = true; })
      .catch((e) => {
        if (v.kes && v.kes.signal.aborted) { at(); throw e; }
        v.src = src;
      });
    v.indi.catch(() => {});
    v.addEventListener('error', at);
    videolar[src] = v;
    return v;
  }

  /* Ön indirme tek tek yapılır; ziyaretçi bir geçiş istediğinde hattı ona bırakır */
  let sira = [], sirada = false;
  async function sirayla(liste) {
    sira = liste;
    if (sirada) return;
    sirada = true;
    while (sira.length) await Promise.resolve(sira.shift()()).catch(() => {});
    sirada = false;
  }
  function hattiBosalt(kalsin) {
    sira = [];
    Object.entries(videolar).forEach(([s, v]) => { if (s !== kalsin && !v.tamam && v.oran < 1 && v.kes && !v.src) v.kes.abort(); });
  }

  /** Klip ekrana ilk karesini gerçekten çizdiğinde biter. */
  function oynat(v, sure = 12000) {
    return new Promise((ok, hata) => {
      const t = setTimeout(() => hata(new Error('zaman')), sure);
      v.indi.then(() => {
        if (v.readyState > 0) v.currentTime = 0;
        const ilk = () => { clearTimeout(t); ok(); };
        if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(ilk);
        // Sekme arka plandaysa kare bildirimi gelmez: oynamaya başlaması yeter
        return v.play().then(() => setTimeout(ilk, v.requestVideoFrameCallback ? 220 : 60));
      }).catch((e) => { clearTimeout(t); hata(e); });
    });
  }

  const droneIste = () => { root.dispatchEvent(new CustomEvent('ev:drone')); };

  /** Bulunulan yerden gidilebilecek geçişleri önceden indir. */
  function onYukle() {
    if (azHareket.matches) { droneIste(); return; }
    const diger = CFG.villalar[1 - D.i];
    const klip = (ad) => () => video(klipYolu(ad)).indi;
    const foto = (yol) => () => resim(hafif(yol));
    sirayla([
      ...[sokakKlibi(D.i + 1), sokakKlibi(D.i - 1), isikKlibi()].filter(Boolean).map(klip),
      droneIste,
      ...(villa().iceri && villa().iceri.film && D.mod === 'gunduz' ? [klip(villa().iceri.film)] : []),
      ...(diger ? [foto(diger[D.mod])] : []),
      foto(villa()[D.mod === 'gunduz' ? 'gece' : 'gunduz'])
    ]);
  }

  function isikKlibi() { return villa().isik && villa().isik[D.mod === 'gunduz' ? 'geceye' : 'gunduze']; }
  function sokakKlibi(hedef) {
    if (hedef < 0 || hedef >= CFG.villalar.length) return null;
    const k = CFG.sokak[D.mod];
    return k && k[hedef > D.i ? 'saga' : 'sola'];
  }

  /* ---- geçiş ---- */
  async function videoyla(ad, hiz, basladi, erken = 0) {
    const src = klipYolu(ad);
    hattiBosalt(src);
    const v = video(src);
    v.pause();
    v.playbackRate = v.defaultPlaybackRate = hiz;
    // Klip henüz inmediyse ince çizgi ne kadar kaldığını gösterir
    const cizgi = setInterval(() => {
      root.classList.toggle('is-bekliyor', !v.tamam);
      root.style.setProperty('--inen', Math.max(0.04, v.oran).toFixed(3));
    }, 120);
    try { await oynat(v); } catch (e) { v.pause(); throw e; }
    finally { clearInterval(cizgi); root.classList.remove('is-bekliyor'); }
    basladi();
    v.classList.add('is-on');
    await new Promise((r) => {
      const son = () => { clearTimeout(t); v.removeEventListener('ended', son); r(); };
      const t = setTimeout(son, Math.max(0, v.duration / hiz - erken) * 1000 + (erken ? 0 : 1500)); // takılırsa bekletme
      v.addEventListener('ended', son);
    });
    return v;
  }

  async function belirt(src) {
    await resim(src);
    el.ust.src = src;
    el.ust.classList.add('is-on');
    await bekle(azHareket.matches ? 40 : 620);
  }

  async function gecis({ klip, hiz, i = D.i, mod = D.mod }) {
    if (D.mesgul) return false;
    D.mesgul = true;
    root.classList.add('is-geciyor');
    const hedefFoto = hafif(CFG.villalar[i][mod]);
    const yon = i === D.i ? '' : i > D.i ? 'sag' : 'sol';
    let v = null;
    if (klip && !azHareket.matches) {
      // Ad ve düğmeler görüntüyle birlikte değişir
      try { v = await videoyla(klip, hiz, () => { yaz(i, mod, yon); resim(hedefFoto); }); } catch (e) { v = null; }
    }
    if (v) await resim(hedefFoto);
    else { yaz(i, mod, yon); await belirt(hedefFoto); }

    el.foto.src = hedefFoto;
    if (el.foto.decode) await el.foto.decode().catch(() => {});
    if (v) { v.classList.remove('is-on'); setTimeout(() => v.pause(), 400); }
    el.ust.classList.remove('is-on');

    D.i = i;
    D.mod = mod;
    D.mesgul = false;
    root.classList.remove('is-geciyor');
    dugmeler();
    onYukle();
    return true;
  }

  function git(fark) {
    const i = D.i + fark;
    if (i < 0 || i >= CFG.villalar.length) return Promise.resolve(false);
    return gecis({ klip: sokakKlibi(i), hiz: CFG.sokakHizi, i });
  }
  /* İçeri gir: sokaktan kapıya, kapıdan 360 derece giriş holüne */
  async function iceri() {
    const g = villa().iceri;
    if (!g || D.mesgul) return;
    D.mesgul = true;
    root.classList.add('is-geciyor', 'is-iceri');
    const tur = window.EVTur;
    let v = null;
    if (g.film && D.mod === 'gunduz' && !azHareket.matches) {
      // Film oynarken holün görüntüsü iner; kapı eşiğinde görüntü 360'a karışır
      try { v = await videoyla(g.film, 1, () => tur.hazirla(g.oda), 0.3); } catch (e) { v = null; }
    }
    await tur.ac(g.oda, { yumusak: true, bak: g.bak, mod: D.mod, filmden: v && g.genislik });
    await bekle(750);
    if (v) { v.classList.remove('is-on'); setTimeout(() => v.pause(), 400); }
    root.classList.remove('is-geciyor', 'is-iceri');
    D.mesgul = false;
  }
  function isik(mod) {
    if (mod === D.mod) return Promise.resolve(false);
    return gecis({ klip: isikKlibi(), hiz: villa().isik.hiz || CFG.isikHizi, mod });
  }

  /* ---- arayüz ---- */
  let yaziZaman = 0;
  function yaz(i, mod, yon) {
    const v = CFG.villalar[i];
    root.dataset.villa = v.id;
    root.dataset.isik = mod;
    el.gunduz.setAttribute('aria-pressed', String(mod === 'gunduz'));
    el.gece.setAttribute('aria-pressed', String(mod === 'gece'));
    el.duyuru.textContent = `${v.ad}, ${mod === 'gece' ? 'gece' : 'gündüz'}`;
    if (!yon) { metin(v, i); return; }
    // Ad, sokakta gidilen yönün tersine kayarak değişir
    el.ad.parentElement.dataset.yon = yon;
    el.ad.parentElement.classList.add('is-degisiyor');
    clearTimeout(yaziZaman);
    yaziZaman = setTimeout(() => {
      metin(v, i);
      el.ad.parentElement.classList.remove('is-degisiyor');
    }, 420);
  }
  function metin(v, i) {
    el.ad.textContent = v.ad;
    el.alt.textContent = v.alt;
    el.sira.textContent = `${i + 1} / ${CFG.villalar.length}`;
    el.kesfet.hidden = !v.plan;
    el.iceri.hidden = !v.iceri;
    el.cephe.hidden = !(v.cepheler && v.cepheler.length);
  }
  function dugmeler() {
    const onceki = CFG.villalar[D.i - 1];
    const sonraki = CFG.villalar[D.i + 1];
    [[el.sol, onceki], [el.sag, sonraki]].forEach(([b, v]) => {
      b.disabled = !v;
      b.setAttribute('aria-label', v ? `${v.ad}, komşu ev` : 'Sokağın sonu');
      b.querySelector('span').textContent = v ? v.ad : '';
    });
  }

  const herodaMi = () => root.dataset.uiState === 'hero' && !root.classList.contains('tur-acik') && el.kutu.hidden;

  el.sol.addEventListener('click', () => { if (herodaMi()) git(-1); });
  el.sag.addEventListener('click', () => { if (herodaMi()) git(1); });
  el.iceri.addEventListener('click', () => { if (herodaMi()) iceri(); });
  el.cephe.addEventListener('click', () => { if (!D.mesgul && villa().cepheler) window.EVTur.kutu(villa().ad, villa().cepheler); });
  el.gunduz.addEventListener('click', () => { if (herodaMi()) isik('gunduz'); });
  el.gece.addEventListener('click', () => { if (herodaMi()) isik('gece'); });

  window.addEventListener('keydown', (e) => {
    if (!herodaMi() || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); git(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); git(-1); }
    else if (e.key.toLowerCase() === 'g') isik(D.mod === 'gunduz' ? 'gece' : 'gunduz');
  });

  // Dokunmatikte parmakla kaydırma, farede sürükleme
  let bas = null;
  root.addEventListener('pointerdown', (e) => { bas = e.isPrimary && herodaMi() ? { x: e.clientX, y: e.clientY } : null; });
  window.addEventListener('pointerup', (e) => {
    if (!bas) return;
    const dx = e.clientX - bas.x;
    const dy = e.clientY - bas.y;
    bas = null;
    if (herodaMi() && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) git(dx < 0 ? 1 : -1);
  });
  window.addEventListener('pointercancel', () => { bas = null; });

  // Ana akışın durumunu izle: vitrin yalnızca ön cephede görünür
  let introSaat = 0;
  root.addEventListener('ev:drone-bekle', () => hattiBosalt());
  root.addEventListener('ev:state', (e) => {
    const s = e.detail.state;
    clearTimeout(introSaat);
    if (s === 'ASCENDING') hattiBosalt(); // drone filmi ve odalar beklemesin
    if (s === 'HERO') onYukle();
    if (s === 'INTRO') introSaat = setTimeout(filmeHazirla, 950);
  });

  /** Sahne hep yataydır; dik telefonda fotoğraf ve filmler sahnenin ortasında ekran genişliği kadar yer tutar. */
  function oturt() {
    root.classList.toggle('is-dik', ek() === '-d');
    root.style.setProperty('--dik-en', root.clientWidth + 'px');
  }

  /** Telefon çevrilince o yöne uygun kareye geç. */
  async function ekranDegisti() {
    oturt();
    while (D.mesgul) await bekle(120);
    const yeni = hafif(villa()[D.mod]);
    if (el.foto.getAttribute('src') === yeni) return;
    hattiBosalt();
    Object.keys(videolar).forEach((s) => {
      const v = videolar[s], adres = v.src;
      delete videolar[s];
      if (v.kes) v.kes.abort();
      v.removeAttribute('src');
      v.load(); // önce bırak, sonra belleği boşalt
      v.remove();
      if (adres) URL.revokeObjectURL(adres);
    });
    await resim(yeni);
    if (yeni === hafif(villa()[D.mod])) el.foto.src = yeni;
    if (herodaMi()) onYukle();
  }
  oturt();
  [kucukEkran, dikEkran].forEach((m) => m.addEventListener('change', ekranDegisti));
  window.addEventListener('resize', oturt);

  /** Fragman ilk villanın gündüz karesinde biter: arkada onu hazır tut. Süren bir geçiş varsa bitmesini bekle. */
  async function filmeHazirla() {
    while (D.mesgul) await bekle(60);
    if (root.dataset.uiState !== 'intro') return;
    sifirla();
  }

  function sifirla() {
    if (D.mesgul) return;
    D.i = 0;
    D.mod = 'gunduz';
    el.foto.src = hafif(villa().gunduz);
    yaz(0, 'gunduz', '');
    dugmeler();
  }

  /** Yavaş bağlantıda drone filmi oynayacak kadar inene dek ince çizgiyle bekle (en çok 12 sn). */
  async function droneHazir() {
    const v = document.getElementById('evDrone');
    const son = performance.now() + 12000;
    droneIste();
    while (v && v.readyState < 3 && !v.error && performance.now() < son) {
      const inen = v.buffered.length && v.duration ? v.buffered.end(v.buffered.length - 1) / v.duration : 0;
      root.style.setProperty('--inen', Math.max(0.04, Math.min(1, inen * 4)).toFixed(3));
      root.classList.add('is-bekliyor');
      await bekle(100);
    }
    root.classList.remove('is-bekliyor');
  }

  /** Drone yükselişi gündüz karesinden başlar: önce oraya dön. */
  async function planaHazirla() {
    while (D.mesgul) await bekle(60);
    if (!herodaMi() || !villa().plan) return false;
    if (D.mod === 'gece') await isik('gunduz');
    if (!herodaMi()) return false;
    // Film hazırlanırken başka bir geçiş başlayamaz
    D.mesgul = true;
    try {
      hattiBosalt();
      await droneHazir();
    } finally { D.mesgul = false; }
    return herodaMi();
  }

  sifirla();
  window.EVVitrin = { yavasAg, git, isik, planaHazirla, get durum() { return { ...D, id: villa().id }; } };
})();
