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


  /** Klibi baştan sona belleğe indirir: oynarken veri beklemez, takılmaz. */
  function video(ad) {
    const src = hafif(ad);
    if (videolar[src]) return videolar[src];
    const v = document.createElement('video');
    Object.assign(v, { muted: true, playsInline: true, preload: 'auto' });
    v.setAttribute('muted', '');
    v.setAttribute('playsinline', '');
    v.disablePictureInPicture = true;
    el.videolar.appendChild(v);
    v.indi = fetch(src)
      .then((c) => { if (!c.ok) throw new Error(c.status); return c.blob(); })
      .then((b) => { v.src = URL.createObjectURL(b); })
      .catch(() => { v.src = src; });
    v.addEventListener('error', () => { if (videolar[src] === v) { delete videolar[src]; v.remove(); } });
    videolar[src] = v;
    return v;
  }

  /** Klip ekrana ilk karesini gerçekten çizdiğinde biter. */
  function oynat(v, sure = 8000) {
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

  /** Bulunulan yerden gidilebilecek geçişleri önceden indir. */
  function onYukle() {
    if (azHareket.matches) return;
    const diger = CFG.villalar[1 - D.i];
    if (diger) resim(hafif(diger[D.mod]));
    resim(hafif(villa()[D.mod === 'gunduz' ? 'gece' : 'gunduz']));
    [isikKlibi(), sokakKlibi(D.i + 1), sokakKlibi(D.i - 1)].filter(Boolean).forEach(video);
  }

  function isikKlibi() { return villa().isik && villa().isik[D.mod === 'gunduz' ? 'geceye' : 'gunduze']; }
  function sokakKlibi(hedef) {
    if (hedef < 0 || hedef >= CFG.villalar.length) return null;
    const k = CFG.sokak[D.mod];
    return k && k[hedef > D.i ? 'saga' : 'sola'];
  }

  /* ---- geçiş ---- */
  async function videoyla(src, hiz) {
    const v = video(src);
    v.pause();
    v.playbackRate = v.defaultPlaybackRate = hiz;
    try { await oynat(v); } catch (e) { v.pause(); throw e; }
    v.classList.add('is-on');
    await new Promise((r) => {
      const son = () => { clearTimeout(t); v.removeEventListener('ended', son); r(); };
      const t = setTimeout(son, (v.duration / hiz) * 1000 + 1500); // takılırsa bekletme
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
    yaz(i, mod, yon);

    let v = null;
    if (klip && !azHareket.matches) {
      try { v = await videoyla(klip, hiz); } catch (e) { v = null; }
    }
    if (v) await resim(hedefFoto); else await belirt(hedefFoto);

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
  function isik(mod) {
    if (mod === D.mod) return Promise.resolve(false);
    return gecis({ klip: isikKlibi(), hiz: villa().isik.hiz || CFG.isikHizi, mod });
  }

  /* ---- kamera: geniş kare <-> drone videosunun dar ilk karesi ---- */
  let yakinda = false;
  /** Vitrin fotoğrafı, drone videosundan geniş çekilmiştir. Yükselişten önce
      kadraj videonun ilk karesine kadar yaklaşır, dönüşte geri açılır. */
  let yer = null, yakinYer = 'drone';

  /** Videonun karesi fotoğrafın neresinde? Ekran oranı ne olursa olsun
      (geniş, yatay telefon, dik telefon) ikisi üst üste gelecek büyütme ve merkez. */
  function kadraj(k) {
    const en = el.katman.clientWidth, boy = el.katman.clientHeight;
    const F = ek() === '-d' ? CFG.dik : { x: 0, y: 0, w: 16, h: 9 };         // fotoğraf (yatay karenin birimiyle)
    const V = { w: 16 / k.olcek, h: 9 / k.olcek };                            // videonun karesi
    V.x = (k.x / 100) * (16 - V.w); V.y = (k.y / 100) * (9 - V.h);
    const oF = Math.max(en / F.w, boy / F.h), oV = Math.max(en / V.w, boy / V.h);
    const sabit = (orta, f, v) => orta + ((v * oV - f * oF) / (oV - oF) - f) * oF;
    return { olcek: oV / oF, x: sabit(en / 2, F.x + F.w / 2, V.x + V.w / 2), y: sabit(boy / 2, F.y + F.h / 2, V.y + V.h / 2) };
  }

  const kareCss = (y) => (y ? `translate(${(y.x * (1 - y.olcek)).toFixed(3)}px, ${(y.y * (1 - y.olcek)).toFixed(3)}px) scale(${y.olcek.toFixed(5)})` : 'translate(0px, 0px) scale(1)');
  let hareket = null;
  async function yaklas(ac, sure, nereye = 'drone') {
    const k = CFG.villalar[0].yakin;
    if (!k || (ac === yakinda && (!ac || nereye === yakinYer))) return;
    const once = getComputedStyle(el.katman).transform;   // hareket yarıdaysa oradan sürer
    if (ac) { yakinYer = nereye; yer = kadraj(k[nereye]); }
    yakinda = ac;
    const sonra = kareCss(ac ? yer : null);
    if (hareket) hareket.cancel();
    el.katman.style.transform = ac ? sonra : 'none';
    if (!sure || azHareket.matches) return;
    hareket = el.katman.animate([{ transform: once === 'none' ? kareCss(null) : once }, { transform: sonra }],
      { duration: sure, easing: 'cubic-bezier(0.5, 0, 0.2, 1)' });
    await hareket.finished.catch(() => {});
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
  let introSaat = 0, cekilSaat = 0, oncekiHal = '';
  root.addEventListener('ev:state', (e) => {
    const s = e.detail.state;
    clearTimeout(introSaat);
    clearTimeout(cekilSaat);
    if (s === 'HERO') {
      onYukle();
      // Filmden gelirken önce fotoğraf videonun yerini alır (aynı kare), kamera sonra geri çekilir
      cekilSaat = setTimeout(() => yaklas(false, 1900), oncekiHal === 'INTRO' && !azHareket.matches ? 1150 : 0);
    }
    oncekiHal = s;
    if (s === 'INTRO') introSaat = setTimeout(filmeHazirla, 950);
  });

  /** Sahne hep yataydır; dik telefonda fotoğraf katmanı sahnenin ortasında ekran genişliği kadar yer tutar. */
  function oturt() {
    el.katman.classList.toggle('is-dik', ek() === '-d');
    el.katman.style.setProperty('--dik-en', root.clientWidth + 'px');
  }

  /** Telefon çevrilince o yöne uygun kareye geç. */
  async function ekranDegisti() {
    oturt();
    while (D.mesgul) await bekle(120);
    const yeni = hafif(villa()[D.mod]);
    if (el.foto.getAttribute('src') === yeni) return;
    Object.keys(videolar).forEach((s) => { if (videolar[s].src) URL.revokeObjectURL(videolar[s].src); videolar[s].remove(); delete videolar[s]; });
    await resim(yeni);
    if (yeni === hafif(villa()[D.mod])) el.foto.src = yeni;
    if (herodaMi()) onYukle();
  }
  oturt();
  [kucukEkran, dikEkran].forEach((m) => m.addEventListener('change', ekranDegisti));
  window.addEventListener('resize', () => {   // yakın karede beklerken ekran değişirse yeniden oturt
    oturt();
    if (!yakinda) return;
    yer = kadraj(CFG.villalar[0].yakin[yakinYer]);
    el.katman.style.transform = kareCss(yer);
  });

  /** Fragman ilk villada, dar karede biter: arkada onu hazır tut. Süren bir geçiş varsa bitmesini bekle. */
  async function filmeHazirla() {
    while (D.mesgul) await bekle(60);
    if (root.dataset.uiState !== 'intro') return;
    sifirla();
    yaklas(true, 0, 'fragman');
  }

  function sifirla() {
    if (D.mesgul) return;
    D.i = 0;
    D.mod = 'gunduz';
    el.foto.src = hafif(villa().gunduz);
    yaz(0, 'gunduz', '');
    dugmeler();
  }

  /** Drone yükselişi gündüz karesinden başlar: önce oraya dön. */
  async function planaHazirla() {
    while (D.mesgul) await bekle(60);
    if (!herodaMi() || !villa().plan) return false;
    if (D.mod === 'gece') await isik('gunduz');
    if (!herodaMi()) return false;
    // Kamera yaklaşırken başka bir geçiş başlayamaz
    D.mesgul = true;
    try { await yaklas(true, 1300); } finally { D.mesgul = false; }
    return herodaMi();
  }

  sifirla();
  window.EVVitrin = { git, isik, planaHazirla, get durum() { return { ...D, id: villa().id }; } };
})();
