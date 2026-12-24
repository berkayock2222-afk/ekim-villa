/* =====================================================================
   360° ODA TURU
   ---------------------------------------------------------------------
   Kat planındaki bir işaretçiden açılır. Panorama 2:1 oranında, tam
   küreyi kaplayan bir görüntüdür; küçük bir WebGL2 gölgelendiricisi onu
   odanın içinden bakıyormuş gibi çizer. Dış kütüphane yoktur.

   Oda verisi: js/config.js → ROOMS_DATA[kat][oda].tur
     pano     : panoramanın uzantısız yolu. Klasörde şu dosyalar bulunur:
                <pano>.jpg (6144 px), <pano>-m.jpg (telefon, 4096 px),
                <pano>-k.jpg (hemen açılan küçük önizleme)
     gece     : true ise aynı adların "-gece" sürümleri de vardır
     bas      : açılış bakış yönü, derece
     kuzey    : panoramanın 0°'si ile plandaki "yukarı" arasındaki açı
     yer      : mini haritada bakış noktası, planın yüzdesi { x, y }
     kareler  : mimari ofisin bu odaya ait görselleri
   ===================================================================== */
(function () {
  'use strict';

  const root = document.getElementById('ekim-villa');
  const ODALAR = window.ROOMS_DATA;
  const CFG = window.EV_CONFIG;
  if (!root || !ODALAR) return;

  const $ = (s) => root.querySelector(s);
  const el = {
    tur: $('#evTur'), tuval: $('#evTurTuval'), kapat: $('#evTurKapat'),
    kat: $('#evTurKat'), ad: $('#evTurAd'), onceki: $('#evTurOnceki'), sonraki: $('#evTurSonraki'),
    ipucu: $('#evTurIpucu'), harita: $('#evTurHarita'), haritaIc: $('#evTurHaritaIc'),
    haritaFoto: $('#evTurHaritaFoto'), koni: $('#evTurKoni'),
    isik: $('#evTurIsik'), gunduz: $('#evTurGunduz'), gece: $('#evTurGece'),
    kareler: $('#evTurKareler'), kareDugme: $('#evTurKareDugme'), kareSayi: $('#evTurKareSayi'),
    isikKutu: $('#evKutu'), kutuFoto: $('#evKutuFoto'), kutuSayi: $('#evKutuSayi'),
    kutuSol: $('#evKutuSol'), kutuSag: $('#evKutuSag'), kutuKapat: $('#evKutuKapat')
  };
  const KAT_ADI = { ground: 'Zemin kat', floor1: '1. kat' };
  const azHareket = window.matchMedia('(prefers-reduced-motion: reduce)');
  const RAD = Math.PI / 180;
  const sinir = (v, a, b) => Math.min(b, Math.max(a, v));

  /* =================================================================
     1. ÇİZİCİ
     ================================================================= */
  const VS = `#version 300 es
  in vec2 p; out vec2 v; void main(){ v = p; gl_Position = vec4(p, 0., 1.); }`;
  const FS = `#version 300 es
  precision highp float;
  in vec2 v; out vec4 renk;
  uniform sampler2D a, b;
  uniform vec2 olcek;      // tan(görüş/2): yatay, dikey
  uniform float yon, egim, karisim, isikK;
  const float PI = 3.14159265359;
  void main(){
    vec3 r = vec3(v * olcek, 1.);
    float ce = cos(egim), se = sin(egim);
    r = vec3(r.x, r.y * ce + r.z * se, r.z * ce - r.y * se);
    float u = (atan(r.x, r.z) + yon) / (2. * PI) + .5;
    vec2 uv = vec2(u, .5 - atan(r.y, length(r.xz)) / PI);
    vec3 c = karisim < .001 ? texture(a, uv).rgb : mix(texture(a, uv).rgb, texture(b, uv).rgb, karisim);
    renk = vec4(c * isikK, 1.);
  }`;

  let gl = null, U = {}, doku = [null, null];

  function glKur() {
    if (gl) return true;
    gl = el.tuval.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) return false;
    const s = (t, k) => { const o = gl.createShader(t); gl.shaderSource(o, k); gl.compileShader(o); return o; };
    const pr = gl.createProgram();
    gl.attachShader(pr, s(gl.VERTEX_SHADER, VS));
    gl.attachShader(pr, s(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(pr)); gl = null; return false; }
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(gl.getAttribLocation(pr, 'p'), 2, gl.FLOAT, false, 0, 0);
    ['a', 'b', 'olcek', 'yon', 'egim', 'karisim', 'isikK'].forEach((k) => { U[k] = gl.getUniformLocation(pr, k); });
    gl.uniform1i(U.a, 0);
    gl.uniform1i(U.b, 1);
    el.tuval.addEventListener('webglcontextlost', (e) => { e.preventDefault(); gl = null; doku = [null, null]; kapat(); });
    return true;
  }

  // Köşedeki küçük plan için ayrı, hafif dosya (renkleri hazır)
  const kucukPlan = (kat) => CFG.media.plans[kat].replace(/\.jpg$/, '-k.jpg');

  // Kat planı açılırken ekran kartı hazırlanır; ilk odaya girişte duraklama olmaz
  const isin = (e) => {
    const s = e.detail && e.detail.state;
    if (gl || !s || s === 'INTRO' || s === 'HERO') return;
    (window.requestIdleCallback || ((f) => setTimeout(f, 200)))(() => {
      Object.keys(KAT_ADI).filter((k) => CFG.media.plans[k]).forEach((k) => { new Image().src = kucukPlan(k); });
      if (gl || !glKur()) return;
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0]));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.deleteTexture(t);
    }, { timeout: 1500 });
  };
  root.addEventListener('ev:state', isin);

  function dokuYukle(yuva, im) {
    if (doku[yuva]) gl.deleteTexture(doku[yuva]);
    const enFazla = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    let kaynak = im;
    if ((im.naturalWidth || im.width) > enFazla) {
      kaynak = document.createElement('canvas');
      kaynak.width = enFazla;
      kaynak.height = Math.round((im.naturalHeight || im.height) * enFazla / (im.naturalWidth || im.width));
      kaynak.getContext('2d').drawImage(im, 0, 0, kaynak.width, kaynak.height);
    }
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + yuva);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, kaynak);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    doku[yuva] = t;
    if (!yuva) B.enSon = kaynak.width;
    if (im.close) im.close(); // bellek hemen geri verilsin
  }

  /* =================================================================
     2. BAKIŞ
     ================================================================= */
  const B = {
    acik: false, yon: 0, egim: 0, gorus: 0, hedefGorus: 0,
    hizYon: 0, hizEgim: 0, surukle: null, dokundu: false,
    karisim: 0, hedefKarisim: 0, isikK: 0, sonAn: 0, raf: 0,
    kat: null, oda: null, tus: {}, olcek: 1, yavas: 0, hizli: 0, cizildi: ''
  };
  const parmak = new Map();
  let tutamAralik = 0;

  const EGIM_SINIR = 78 * RAD, GORUS_AZ = 28 * RAD, GORUS_COK = 88 * RAD;
  // Yatayda en az 58° görünsün: dik tutulan telefonda da oda okunur
  function varsayilanGorus() {
    const o = el.tuval.clientWidth / Math.max(1, el.tuval.clientHeight);
    return sinir(2 * Math.atan(Math.tan(29 * RAD) / o), 58 * RAD, 80 * RAD);
  }
  function egimSinirla() { B.egim = sinir(B.egim, -EGIM_SINIR, EGIM_SINIR); }

  function boyut() {
    const d = Math.min(window.devicePixelRatio || 1, 2) * B.olcek;
    const w = Math.round(el.tuval.clientWidth * d), h = Math.round(el.tuval.clientHeight * d);
    if (el.tuval.width !== w || el.tuval.height !== h) { el.tuval.width = w; el.tuval.height = h; }
  }

  function ciz(an) {
    B.raf = 0;
    if (!(B.acik || B.hazirlik) || !gl) return;
    const ham = an - (B.sonAn || an);
    const dt = Math.min(50, ham) / 1000;
    B.sonAn = an;
    // Cihaz yetişemiyorsa çözünürlük kademeli düşer; görüntü takılmaz
    if (ham > 26 && ham < 200) B.yavas++; else if (B.yavas > 0) B.yavas -= 0.25;
    if (B.yavas > 14 && B.olcek > 0.55) { B.olcek *= 0.82; B.yavas = 0; }

    if (!B.surukle) {
      const tx = (B.tus.ArrowRight ? 1 : 0) - (B.tus.ArrowLeft ? 1 : 0);
      const ty = (B.tus.ArrowUp ? 1 : 0) - (B.tus.ArrowDown ? 1 : 0);
      if (tx) B.hizYon += (tx * 0.9 - B.hizYon) * Math.min(1, dt * 7);
      if (ty) B.hizEgim += (ty * 0.5 - B.hizEgim) * Math.min(1, dt * 7);
      // İlk dokunuşa kadar oda çok yavaş döner: 360 olduğunu gösterir
      if (!B.dokundu && !azHareket.matches) B.hizYon += (0.055 - B.hizYon) * Math.min(1, dt * 1.2);
      B.yon += B.hizYon * dt;
      B.egim += B.hizEgim * dt;
      if (B.dokundu) {
        const s = Math.exp(-dt * 3.4);
        if (!tx) B.hizYon *= s;
        if (!ty) B.hizEgim *= s;
      }
    }
    B.gorus += (B.hedefGorus - B.gorus) * Math.min(1, dt * 6);
    B.karisim += (B.hedefKarisim - B.karisim) * Math.min(1, dt * 3.2);
    B.isikK += (1 - B.isikK) * Math.min(1, dt * 4);
    egimSinirla();

    boyut();
    // Görüntü durduysa yeniden çizme: pil ve ısı
    const iz = [B.yon, B.egim, B.gorus, B.karisim, B.isikK].map((v) => v.toFixed(5)).join() + el.tuval.width + 'x' + el.tuval.height + B.doku;
    if (iz === B.cizildi) { B.raf = requestAnimationFrame(ciz); return; }
    B.cizildi = iz;
    const w = el.tuval.width, h = el.tuval.height;
    const t = Math.tan(B.gorus / 2);
    gl.viewport(0, 0, w, h);
    gl.uniform2f(U.olcek, t * w / h, t);
    gl.uniform1f(U.yon, B.yon);
    gl.uniform1f(U.egim, B.egim);
    gl.uniform1f(U.karisim, B.karisim);
    gl.uniform1f(U.isikK, azHareket.matches ? 1 : B.isikK);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    el.koni.style.transform = `rotate(${(B.yon / RAD + (B.oda.tur.kuzey || 0)).toFixed(2)}deg)`;
    B.raf = requestAnimationFrame(ciz);
  }

  /* =================================================================
     3. AÇ / KAPAT
     ================================================================= */
  const turlu = () => Object.entries(ODALAR).flatMap(([kat, l]) => l.filter((o) => o.tur && o.tur.pano).map((oda) => ({ kat, oda })));

  // Çözme işi arka planda yapılır (createImageBitmap); ekran o sırada takılmaz
  async function resim(src) {
    if (window.createImageBitmap) {
      const c = await fetch(src);
      if (!c.ok) throw new Error(`${c.status} ${src}`);
      const veri = await c.blob();
      try { return await createImageBitmap(veri, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); }
      catch (e) { /* bu tarayıcı desteklemiyor: aşağıdaki olağan yol */ }
    }
    const im = new Image();
    im.src = src;
    await im.decode();
    return im;
  }

  const resmiBirak = (im) => { if (im && im.close) im.close(); };

  // Telefonda ve küçük bellekli cihazda 4096'lık sürüm; masaüstünde 6144'lük
  function boySec() {
    const kucuk = (window.matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820) || (navigator.deviceMemory && navigator.deviceMemory <= 4);
    return kucuk || gl.getParameter(gl.MAX_TEXTURE_SIZE) < 6144 ? '-m.jpg' : '.jpg';
  }

  let istek = 0;
  let odakDonus = null;
  let ipucuSaat = 0;

  async function ac(kat, oda, nokta) {
    if (!oda.tur || !oda.tur.pano) return;
    const no = ++istek;
    const zatenAcik = B.acik;
    root.classList.add('tur-yukleniyor');
    let im;
    try {
      if (!glKur()) throw new Error('webgl2');
      im = await resim(oda.tur.pano + '-k.jpg');
    } catch (e) {
      root.classList.remove('tur-yukleniyor');
      if (no === istek && oda.tur.kareler && oda.tur.kareler.length) { B.oda = oda; kutuAc(0); }
      return;
    }
    if (no !== istek) { resmiBirak(im); return; }
    // Büyük dosya arkadan iner; hızlı bağlantıda önizleme hiç görünmez
    const buyuk = resim(oda.tur.pano + boySec()).catch(() => null);
    const hazir = await Promise.race([buyuk, new Promise((ok) => setTimeout(ok, zatenAcik ? 700 : 450))]);
    const vazgec = () => { resmiBirak(im); buyuk.then(resmiBirak); };
    if (no !== istek) { vazgec(); return; }
    if (zatenAcik) { // odadan odaya: kısa kararma
      el.tur.classList.add('is-gecis');
      await new Promise((r) => setTimeout(r, azHareket.matches ? 0 : 320));
      if (no !== istek || !gl) { vazgec(); return; }
    }
    root.classList.remove('tur-yukleniyor');

    B.doku = (B.doku || 0) + 1;
    dokuYukle(0, hazir || im);
    if (hazir) resmiBirak(im);
    else buyuk.then((b) => { if (b && gl && no === istek && (B.acik || B.hazirlik)) { dokuYukle(0, b); B.doku++; } else resmiBirak(b); });
    if (doku[1]) { gl.deleteTexture(doku[1]); doku[1] = null; }
    const gece = B.karisimMod === 'gece' && Boolean(oda.tur.gece);
    B.kat = kat;
    B.oda = oda;
    B.yon = (oda.tur.bas || 0) * RAD;
    B.egim = -0.05;
    B.hizYon = B.hizEgim = 0;
    B.karisim = B.hedefKarisim = 0;
    B.sonAn = 0;
    B.isikK = zatenAcik ? 0 : 0.35;
    geceKur(oda, gece);
    yaz();

    if (!zatenAcik) {
      odakDonus = document.activeElement;
      const r = root.getBoundingClientRect();
      el.tur.style.setProperty('--tx', (nokta ? nokta.x - r.left : r.width / 2) + 'px');
      el.tur.style.setProperty('--ty', (nokta ? nokta.y - r.top : r.height / 2) + 'px');
      el.tur.hidden = false;
      // Ekran önce görünmeden çizilir, açılış hareketi ondan sonra başlar: takılmaz
      B.hazirlik = true;
      el.tur.classList.add('is-hazirlik');
      B.hedefGorus = varsayilanGorus();
      B.gorus = B.hedefGorus * (azHareket.matches ? 1 : 0.72);
      if (!B.raf) B.raf = requestAnimationFrame(ciz);
      for (let i = 0; i < 4; i++) await new Promise((r) => { const t = setTimeout(r, 120); requestAnimationFrame(() => { clearTimeout(t); r(); }); });
      if (no !== istek) return; // yeni istek kendi hazırlığını sürdürür
      B.hazirlik = false;
      el.tur.classList.remove('is-hazirlik');
      if (!gl) { el.tur.hidden = true; return; }
      B.sonAn = 0;
      B.isikK = 0.35;
      void el.tur.offsetWidth;
      root.classList.add('tur-acik');
      B.acik = true;
      clearTimeout(ipucuSaat);
      ipucuSaat = setTimeout(() => el.tur.classList.add('is-dokundu'), 5500); // ipucu kendiliğinden kaybolur
      el.kapat.focus({ preventScroll: true });
    }
    B.hedefGorus = varsayilanGorus();
    B.gorus = B.hedefGorus * (azHareket.matches ? 1 : 0.72);
    el.tur.classList.remove('is-gecis');
    if (!B.raf) B.raf = requestAnimationFrame(ciz);
  }

  function geceKur(oda, acikGece) {
    el.isik.hidden = !oda.tur.gece;
    isikYaz('gunduz');
    if (acikGece) isikSec('gece'); else B.karisimMod = 'gunduz';
  }
  function isikYaz(m) {
    el.gunduz.setAttribute('aria-pressed', String(m === 'gunduz'));
    el.gece.setAttribute('aria-pressed', String(m === 'gece'));
  }
  // Gece görüntüsü ilk istendiğinde iner: boşuna veri ve bellek harcanmaz
  async function isikSec(m) {
    const no = istek, oda = B.oda;
    B.karisimMod = m;
    isikYaz(m);
    if (m === 'gunduz') { B.hedefKarisim = 0; return; }
    if (!doku[1]) {
      el.isik.classList.add('is-bekle');
      const im = await resim(oda.tur.pano + '-gece' + boySec()).catch(() => null);
      el.isik.classList.remove('is-bekle');
      if (no !== istek || !gl || !(B.acik || B.hazirlik)) { resmiBirak(im); return; }
      if (!im) { el.isik.hidden = true; B.karisimMod = 'gunduz'; isikYaz('gunduz'); return; }
      if (!doku[1]) { dokuYukle(1, im); B.doku++; } else resmiBirak(im);
    }
    if (B.karisimMod === 'gece') B.hedefKarisim = 1;
  }

  function kapat() {
    if (!B.acik) return;
    istek++;
    kutuKapat();
    root.classList.remove('tur-acik', 'tur-yukleniyor');
    B.acik = false;
    B.tus = {};
    cancelAnimationFrame(B.raf);
    B.raf = 0;
    B.cizildi = '';
    setTimeout(() => {
      if (B.acik || B.hazirlik) return;
      el.tur.hidden = true;
      if (gl) doku.forEach((t, i) => { if (t) { gl.deleteTexture(t); doku[i] = null; } }); // ekran kartı belleğini bırak
    }, 700);
    if (odakDonus && odakDonus.focus) odakDonus.focus({ preventScroll: true });
  }

  /* =================================================================
     4. ARAYÜZ
     ================================================================= */
  function yaz() {
    const { kat, oda } = B;
    el.kat.textContent = `${KAT_ADI[kat] || ''} · Proje görselleştirmesi`;
    el.ad.textContent = oda.name;
    el.tuval.setAttribute('aria-label', `${oda.name}, 360 derece görünüm. Ok tuşlarıyla etrafa bakabilirsiniz.`);

    const l = turlu();
    const k = l.findIndex((x) => x.oda === oda);
    const komsu = (f) => l[(k + f + l.length) % l.length];
    [[el.onceki, komsu(-1)], [el.sonraki, komsu(1)]].forEach(([b, h]) => {
      b.hidden = l.length < 2;
      b.querySelector('span').textContent = h.oda.name;
      b.onclick = () => ac(h.kat, h.oda);
    });

    // Planın yalnızca ev kısmı, oda ortada olacak şekilde
    const e = CFG.houseBounds, pay = 3;
    const w = e.x1 - e.x0 + pay * 2, h = e.y1 - e.y0 + pay * 2;
    el.haritaFoto.src = kucukPlan(kat);
    el.harita.style.aspectRatio = `${w * 16} / ${h * 9}`;
    Object.assign(el.haritaFoto.style, {
      width: 10000 / w + '%', left: -(e.x0 - pay) / w * 100 + '%', top: -(e.y0 - pay) / h * 100 + '%'
    });
    const yer = oda.tur.yer || oda;
    el.haritaIc.style.left = (yer.x - e.x0 + pay) / w * 100 + '%';
    el.haritaIc.style.top = (yer.y - e.y0 + pay) / h * 100 + '%';

    const kr = oda.tur.kareler || [];
    el.kareler.hidden = !kr.length;
    if (kr.length) {
      el.kareSayi.textContent = kr.length;
      el.kareDugme.style.setProperty('--kare', `url("${new URL(kr[0], location.href).href}")`);
    }
  }

  function dokunuldu() {
    if (B.dokundu) return;
    B.dokundu = true;
    el.tur.classList.add('is-dokundu');
  }

  el.tuval.addEventListener('pointerdown', (e) => {
    parmak.set(e.pointerId, { x: e.clientX, y: e.clientY });
    el.tuval.setPointerCapture(e.pointerId);
    dokunuldu();
    B.hizYon = B.hizEgim = 0;
    if (parmak.size === 1) B.surukle = { x: e.clientX, y: e.clientY, t: performance.now() };
    else if (parmak.size === 2) tutamAralik = aralik();
    el.tur.classList.add('is-surukle');
  });
  const aralik = () => { const [a, b] = [...parmak.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };

  el.tuval.addEventListener('pointermove', (e) => {
    if (!parmak.has(e.pointerId)) return;
    parmak.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (parmak.size === 2) {
      const a = aralik();
      yakinlas(tutamAralik / Math.max(1, a));
      tutamAralik = a;
      return;
    }
    const s = B.surukle;
    if (!s) return;
    const k = 2 * Math.tan(B.gorus / 2) / el.tuval.clientHeight; // tutulan nokta imlecin altında kalır
    const an = performance.now(), dt = Math.max(8, an - s.t) / 1000;
    const dy = -(e.clientX - s.x) * k, de = (e.clientY - s.y) * k;
    B.yon += dy;
    B.egim += de;
    egimSinirla();
    B.hizYon = B.hizYon * 0.6 + (dy / dt) * 0.4;
    B.hizEgim = B.hizEgim * 0.6 + (de / dt) * 0.4;
    Object.assign(s, { x: e.clientX, y: e.clientY, t: an });
  });
  function birak(e) {
    parmak.delete(e.pointerId);
    if (parmak.size === 1) { const p = [...parmak.values()][0]; B.surukle = { x: p.x, y: p.y, t: performance.now() }; return; }
    if (B.surukle && performance.now() - B.surukle.t > 90) B.hizYon = B.hizEgim = 0; // durup bıraktıysa kaymasın
    if (azHareket.matches) B.hizYon = B.hizEgim = 0;
    B.surukle = null;
    el.tur.classList.remove('is-surukle');
  }
  el.tuval.addEventListener('pointerup', birak);
  el.tuval.addEventListener('pointercancel', birak);

  function yakinlas(k) { B.hedefGorus = sinir(B.hedefGorus * k, GORUS_AZ, GORUS_COK); }
  el.tuval.addEventListener('wheel', (e) => {
    e.preventDefault();
    dokunuldu();
    yakinlas(Math.exp(sinir(e.deltaY, -120, 120) * 0.0012));
  }, { passive: false });

  el.kapat.addEventListener('click', kapat);
  el.gunduz.addEventListener('click', () => isikSec('gunduz'));
  el.gece.addEventListener('click', () => isikSec('gece'));

  // Yakalama aşaması: tur açıkken ana ekranın kısayolları çalışmasın
  window.addEventListener('keydown', (e) => {
    if (!B.acik && el.isikKutu.hidden) return;
    if (e.key !== 'Tab' && e.key !== 'Enter' && e.key !== ' ') e.stopImmediatePropagation();
    if (!el.isikKutu.hidden) {
      if (e.key === 'Escape') kutuKapat();
      else if (e.key === 'ArrowRight') kutuGit(1);
      else if (e.key === 'ArrowLeft') kutuGit(-1);
      return;
    }
    if (e.key === 'Escape') { kapat(); return; }
    if (e.key.startsWith('Arrow')) { e.preventDefault(); dokunuldu(); B.tus[e.key] = true; }
    else if (e.key === '+') yakinlas(0.88);
    else if (e.key === '-') yakinlas(1.14);
  }, true);
  window.addEventListener('keyup', (e) => { delete B.tus[e.key]; }, true);
  window.addEventListener('blur', () => { B.tus = {}; });
  window.addEventListener('resize', () => { if (B.acik) B.hedefGorus = varsayilanGorus(); });

  /* ---- mimari görseller ---- */
  let kutuI = 0, kutuListe = [], kutuAd = '', kutuDonus = null;
  function kutuAc(i, ad = B.oda.name, liste = B.oda.tur.kareler) {
    kutuI = i;
    kutuAd = ad;
    kutuListe = liste;
    kutuDonus = document.activeElement;
    el.isikKutu.hidden = false;
    kutuYaz();
    el.kutuKapat.focus({ preventScroll: true });
  }
  function kutuYaz() {
    const l = kutuListe;
    el.kutuFoto.src = l[kutuI];
    el.kutuFoto.alt = `${kutuAd}, görsel ${kutuI + 1}`;
    el.kutuSayi.textContent = `${kutuAd}  ${kutuI + 1} / ${l.length}`;
    el.kutuSol.hidden = el.kutuSag.hidden = l.length < 2;
    [1, -1].forEach((f) => { new Image().src = l[(kutuI + f + l.length) % l.length]; }); // komşular hazır beklesin
  }
  function kutuGit(f) { const n = kutuListe.length; kutuI = (kutuI + f + n) % n; kutuYaz(); }
  function kutuKapat() { if (!el.isikKutu.hidden) { el.isikKutu.hidden = true; if (kutuDonus && kutuDonus.focus) kutuDonus.focus({ preventScroll: true }); } }

  // Parmakla (ya da fareyle) yana kaydırınca sonraki görsel, boşluğa dokununca kapanır
  let kutuBas = null;
  el.isikKutu.addEventListener('pointerdown', (e) => { kutuBas = e.target.closest('button') ? null : { x: e.clientX, y: e.clientY }; });
  window.addEventListener('pointerup', (e) => {
    if (!kutuBas) return;
    const dx = e.clientX - kutuBas.x, dy = e.clientY - kutuBas.y;
    kutuBas = null;
    if (el.isikKutu.hidden) return;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4) { if (kutuListe.length > 1) kutuGit(dx < 0 ? 1 : -1); }
    else if (e.target === el.isikKutu && Math.hypot(dx, dy) < 8) kutuKapat();
  });
  window.addEventListener('pointercancel', () => { kutuBas = null; });
  el.kareDugme.addEventListener('click', () => kutuAc(0));
  el.kutuSol.addEventListener('click', () => kutuGit(-1));
  el.kutuSag.addEventListener('click', () => kutuGit(1));
  el.kutuKapat.addEventListener('click', kutuKapat);
  el.isikKutu.addEventListener('click', (e) => { if (e.target === el.isikKutu) kutuKapat(); });

  root.addEventListener('ev:room-dive', (e) => ac(e.detail.floor, e.detail.room, e.detail.nokta));

  window.EVTur = {
    ac: (id) => { const x = turlu().find((o) => o.oda.id === id); if (x) ac(x.kat, x.oda); },
    kapat,
    kutu: (ad, liste) => kutuAc(0, ad, liste),
    bak: (derece) => { B.yon = derece * RAD; B.hizYon = 0; dokunuldu(); },
    get durum() { return { acik: B.acik, oda: B.oda && B.oda.id, yon: B.yon / RAD, egim: B.egim / RAD, gorus: B.gorus / RAD, isik: B.karisimMod, karisim: B.karisim, olcek: B.olcek, genislik: B.enSon }; }
  };
})();
