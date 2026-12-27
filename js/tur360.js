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
     gece     : true ise ayrıca
                <pano>-gece.jpg / -gece-m.jpg : lambalar yanıyor
                <pano>-los.jpg   : akşam çökmüş, lambalar henüz kapalı
                <pano>-ig.jpg    : gündüz, bütün lambalar kapalı (doğrusal ışık)
                <pano>-i0.jpg …  : her anahtarın tek başına verdiği ışık; -ik.jpg: mum, ateş, televizyon; -ia.jpg: gece göğü
     isik     : bu dosyaların sabitleri (oda3d/isle.py yazar)
     lamba    : anahtarlar, ışık dosyalarının sırasıyla [{ ad, yer: [[doğu, kuzey, yükseklik], ...] }]
                yer: odaya göre değil, sahneye göre metre; orada "ışığı kapat" işareti durur
     bas      : açılış bakış yönü, derece
     kuzey    : panoramanın 0°'si ile plandaki "yukarı" arasındaki açı
     yer      : mini haritada bakış noktası, planın yüzdesi { x, y }
     sahne    : aynı sahnedeki odalar arasında yürünebilir
     konum    : odanın sahne içindeki kamera yeri [doğu, kuzey, yükseklik], metre
     git      : yerdeki yürüme işaretleri [{ oda, nokta: [doğu, kuzey, zemin] }]
                bak: varınca bakılan yön, kavis: yolun sola kıvrımı (metre)
                (yürüyüş için <pano>-mesafe.png gerekir)
     tv       : televizyon ekranının köşeleri, kameraya göre metre
                [sol üst, sağ üst, sol alt]; ekranda oynayan film: CFG.tv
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
    git: $('#evTurGit'), lambalar: $('#evTurLamba'), isikKutu: $('#evKutu'), kutuFoto: $('#evKutuFoto'), kutuSayi: $('#evKutuSayi'),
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
  // Panodan okuma: yön (x: doğu, y: kuzey, z: yukarı) -> görüntü yeri
  const ORTAK = `#version 300 es
  precision highp float;
  in vec2 v; out vec4 renk;
  uniform vec2 olcek;      // tan(görüş/2): yatay, dikey
  uniform float yon, egim;
  const float PI = 3.14159265359;
  vec2 yer(vec3 d){ return vec2(atan(d.x, d.y) / (2. * PI) + .5, .5 - atan(d.z, length(d.xy)) / PI); }
  vec3 bakis(){
    vec3 r = vec3(v * olcek, 1.);
    float ce = cos(egim), se = sin(egim), cy = cos(yon), sy = sin(yon);
    r = vec3(r.x, r.y * ce + r.z * se, r.z * ce - r.y * se);
    return vec3(r.x * cy + r.z * sy, r.z * cy - r.x * sy, r.y);
  }`;
  const FS = ORTAK + `
  uniform sampler2D a, b, c, n, yayin;
  uniform mediump sampler2DArray isik;   // her anahtarın ışığı ayrı katman; 6: mum, ateş, televizyon; 7: gece göğü
  uniform mediump sampler3D ton;         // film eğrisi: ilk yarı gündüz, ikinci yarı gece
  uniform float aksam, isikK, tvVar, tvGuc;
  uniform float s[7];      // katmanların gücü: 0 kapalı, 1 açık
  uniform int katman;      // kaç anahtar var; -1: ışık dosyaları henüz inmedi
  uniform float tamam, yanan, goz;
  uniform vec3 tvO, tvU, tvV;
  uniform vec3 lg;             // gündüz lamba payı
  uniform vec2 ay;             // gece göğünün ışığı: şimdiki, bütün lambalar açıkken
  vec3 dogru(vec3 x){ x = pow(x, vec3(2.2)); return .5 * x / max(1. - x, vec3(.008)); }
  vec3 film(vec3 x, float gece){
    vec3 t = clamp((log2(x + 1. / 1024.) + 10.) / 16., 0., 1.) * 47. + .5;
    return texture(ton, vec3(t.r / 48., t.g / 48., (t.b + gece * 48.) / 96.)).rgb;
  }
  // Lambaların ışığı gerçekte olduğu gibi toplanır: sönen lamba yalnız kendi ışığını götürür
  vec3 topla(vec2 uv, vec3 asil, float asilVar, float gece){
    vec3 S = vec3(0.), T = vec3(0.), g = gece > .5 ? dogru(texture(isik, vec3(uv, 7.)).rgb) : dogru(texture(n, uv).rgb), y, z, k = dogru(texture(isik, vec3(uv, 6.)).rgb);
    for (int i = 0; i < 6; i++) { if (i >= katman) break; vec3 l = dogru(texture(isik, vec3(uv, float(i))).rgb); S += l * s[i]; T += l; }
    if (gece > .5) { y = film((g * ay.x + k * s[6] + S) * goz, 1.); z = film(g * ay.y + k + T, 1.); }
    else { y = film(g + lg * (k + S), 0.); z = film(g + lg * (k + T), 0.); }
    if (asilVar < .5) return y;
    return y + (asil - z) * clamp(y / max(z, vec3(.02)), 0., 1.);      // ince ayrıntı büyük görüntüden gelir
  }
  void main(){
    vec3 d = bakis();
    vec2 uv = yer(d);
    vec3 k = vec3(0.);
    if (aksam < .999) {
      k = texture(a, uv).rgb;
      if (katman >= 0 && tamam < .5) k = topla(uv, k, 1., 0.);
    }
    if (aksam > .001) {
      vec3 g;
      if (katman < 0) g = mix(texture(c, uv).rgb, texture(b, uv).rgb, yanan);
      else if (tamam > .5 && yanan > .999) g = texture(b, uv).rgb;
      else g = topla(uv, texture(b, uv).rgb, step(.001, yanan), 1.);
      k = aksam < .999 ? mix(k, g, aksam) : g;
    }
    k *= isikK;
    if (tvVar > 0.) {      // ekran düzlemine ışın: film, perspektife kendiliğinden oturur
      vec3 n = cross(tvU, tvV);
      float t = dot(tvO, n) / dot(d, n);
      vec3 q = d * t - tvO;
      vec2 e = vec2(dot(q, tvU) / dot(tvU, tvU), dot(q, tvV) / dot(tvV, tvV));
      vec3 y = texture(yayin, e).rgb * tvGuc + vec3(.012, .012, .014);
      vec2 f = max(fwidth(e), 1e-5), g = smoothstep(vec2(0.), f, e) * smoothstep(vec2(0.), f, 1. - e);
      vec2 dis = max(-e, e - 1.) * vec2(length(tvU), length(tvV));   // ince siyah çerçeve: durağan ekranın kenarı görünmesin
      float cer = max(dis.x, dis.y), yum = max(fwidth(cer), 1e-5);
      if (t > 0. && cer < .06) { k = mix(k, min(k, vec3(.03, .03, .033)), 1. - smoothstep(.009, .009 + yum, cer)); k = mix(k, y, g.x * g.y); }
    }
    // Karanlıkta renk basamakları görünmesin
    renk = vec4(k + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255., 1.);
  }`;
  // Merdiven: evin modelinden çekilmiş kare film (90°). Başta ve sonda aynı yerdeki 360 görüntüye karışır
  const FSF = ORTAK + `
  uniform sampler2D a, yayin;
  uniform float k;
  void main(){
    vec2 e = v * olcek * .5 + .5;
    vec3 f = texture(yayin, vec2(e.x, 1. - e.y)).rgb;
    renk = vec4(k > .001 ? mix(f, texture(a, yer(bakis())).rgb, k) : f, 1.);
  }`;

  let gl = null, P = null, PF = null, U = {}, UF = {};
  const YUVA = { a: 0, b: 1, c: 2, yayin: 4, n: 5, x: 6, isik: 8, ton: 9 };
  const doku = {};         // ad -> WebGL dokusu

  function program(fs, adlar, dokular) {
    const s = (t, k) => { const o = gl.createShader(t); gl.shaderSource(o, k); gl.compileShader(o); return o; };
    const pr = gl.createProgram();
    gl.attachShader(pr, s(gl.VERTEX_SHADER, VS));
    gl.attachShader(pr, s(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(pr, 0, 'p');
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(pr)); return null; }
    gl.useProgram(pr);
    const u = {};
    adlar.forEach((k) => { u[k] = gl.getUniformLocation(pr, k); });
    Object.entries(dokular).forEach(([k, y]) => gl.uniform1i(gl.getUniformLocation(pr, k), y));
    return [pr, u];
  }

  function glKur() {
    if (gl) return true;
    gl = el.tuval.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) return false;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const ana = program(FS, ['olcek', 'yon', 'egim', 'aksam', 'isikK', 's', 'katman', 'tamam', 'yanan', 'goz', 'lg', 'ay', 'tvVar', 'tvGuc', 'tvO', 'tvU', 'tvV'], { a: 0, b: 1, c: 2, yayin: 4, n: 5, isik: 8, ton: 9 });
    if (!ana) { gl = null; return false; }
    [P, U] = ana;
    if (!kurulu) {
      kurulu = true;
      el.tuval.addEventListener('webglcontextlost', (e) => { e.preventDefault(); gl = null; PF = null; TV.doku = null; ISIK.doku = ISIK.ton = ISIK.oda = null; Object.keys(doku).forEach((k) => delete doku[k]); kapat(); });
    }
    return true;
  }
  let kurulu = false;
  function filmKur() {
    if (PF) return true;
    const y = program(FSF, ['olcek', 'yon', 'egim', 'k'], { a: 0, yayin: 4 });
    if (!y) return false;
    [PF, UF] = y;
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

  function dokuSil(ad) { if (doku[ad]) { gl.deleteTexture(doku[ad]); delete doku[ad]; } }
  function bagla(yuva, t) { gl.activeTexture(gl.TEXTURE0 + YUVA[yuva]); gl.bindTexture(gl.TEXTURE_2D, t || null); }

  // Çözülmüş görüntüyü ekran kartına verir. mip: uzaktan bakılan küçük yüzey (televizyon) için
  function dokuYap(im, mip) {
    const enFazla = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    let kaynak = im;
    if ((im.naturalWidth || im.width) > enFazla) {
      kaynak = document.createElement('canvas');
      kaynak.width = enFazla;
      kaynak.height = Math.round((im.naturalHeight || im.height) * enFazla / (im.naturalWidth || im.width));
      kaynak.getContext('2d').drawImage(im, 0, 0, kaynak.width, kaynak.height);
    }
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + YUVA.x);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, kaynak);
    if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, mip ? gl.CLAMP_TO_EDGE : gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    t.en = kaynak.width;
    if (im.close) im.close(); // bellek hemen geri verilsin
    return t;
  }
  function dokuTak(ad, t) {
    dokuSil(ad);
    doku[ad] = t;
    if (ad === 'a') B.enSon = t.en;
    B.doku++;
  }
  const dokuYukle = (ad, im) => dokuTak(ad, dokuYap(im));

  // Şerit yükleme bu tarayıcıda doğru satırı veriyor mu? Bir kez, iki piksellik resimle denenir
  let seritOlur = null;
  function seritDene() {
    if (!seritOlur) seritOlur = (async () => {
      try {
        const c = document.createElement('canvas');
        c.width = 1; c.height = 2;
        const x = c.getContext('2d');
        x.fillStyle = '#f00'; x.fillRect(0, 0, 1, 1);
        x.fillStyle = '#0f0'; x.fillRect(0, 1, 1, 1);
        const im = await createImageBitmap(c), t = gl.createTexture(), f = gl.createFramebuffer(), o = new Uint8Array(4);
        gl.activeTexture(gl.TEXTURE0 + YUVA.x);
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 1, 1);
        gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 1);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, im);
        gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, o);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.deleteFramebuffer(f);
        gl.deleteTexture(t);
        im.close();
        return o[1] > 200 && o[0] < 50;
      } catch (e) { return false; }
    })();
    return seritOlur;
  }
  const yeniKare = () => new Promise((r) => { const s = setTimeout(r, 120); requestAnimationFrame(() => { clearTimeout(s); r(); }); });

  // Büyük görüntüyü ince şeritler hâlinde birkaç kareye yayarak verir: o sırada dönen görüntü takılmaz. sur() yanlış olursa bırakılır
  async function dokuParca(im, sur) {
    const g = gl, olur = () => gl === g && g && sur();
    const serit = window.ImageBitmap && im instanceof ImageBitmap && im.width <= g.getParameter(g.MAX_TEXTURE_SIZE) && await seritDene();
    if (!olur()) { resmiBirak(im); return null; }
    if (!serit) return dokuYap(im);
    const t = g.createTexture(), en = im.width, boy = im.height, N = 32;
    const sec = () => { g.activeTexture(g.TEXTURE0 + YUVA.x); g.bindTexture(g.TEXTURE_2D, t); };
    sec();
    g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA8, en, boy);
    [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.REPEAT], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]].forEach(([a, b]) => g.texParameteri(g.TEXTURE_2D, a, b));
    for (let i = 0; i < N; i++) {
      const y = Math.round(i * boy / N), h = Math.round((i + 1) * boy / N) - y;
      sec();
      g.pixelStorei(g.UNPACK_SKIP_ROWS, y);
      g.texSubImage2D(g.TEXTURE_2D, 0, 0, y, en, h, g.RGBA, g.UNSIGNED_BYTE, im);
      g.pixelStorei(g.UNPACK_SKIP_ROWS, 0);
      await yeniKare();
      if (!olur()) { g.deleteTexture(t); resmiBirak(im); return null; }
    }
    t.en = en;
    im.close();
    return t;
  }

  /* =================================================================
     2. BAKIŞ
     ================================================================= */
  const B = {
    acik: false, yon: 0, egim: 0, gorus: 0, hedefGorus: 0,
    hizYon: 0, hizEgim: 0, surukle: null, dokundu: false,
    mod: 'gunduz', aksam: 0, lambaSaat: 0, isikK: 0, doku: 0, yuruyus: null, eslik: null, sonAn: 0, raf: 0,
    anahtar: [1, 1, 1, 1, 1, 1], kapali: new Set(),   // anahtarların anlık gücü; ziyaretçinin söndürdükleri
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
  // Kapıdan film ile girilince ilk kare filmin son karesiyle aynı genişlikte başlar
  function basGorus(sec) {
    if (azHareket.matches) return B.hedefGorus;
    if (!sec.filmden) return B.hedefGorus * (sec.yumusak ? 1.14 : 0.72);
    const o = el.tuval.clientWidth / Math.max(1, el.tuval.clientHeight), dik = o < 1;
    return 2 * Math.atan(Math.tan(sec.filmden[dik ? 'dik' : 'yatay'] / 2 * RAD) / Math.max(o, dik ? 9 / 16 : 16 / 9));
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

    // Filmden girildiyse görüntü karışana kadar filmin son karesinde bekler, sonra yavaşça genişler
    let ac = 1;
    if (B.eslik !== null) {
      if (B.acik) B.eslik += dt;
      ac = yumusak((B.eslik - 0.7) / 1.6);
      if (ac >= 1 || B.dokundu) { B.eslik = null; ac = 1; } else if (ac > 0) B.egim += (-0.05 - B.egim) * Math.min(1, dt * 3 * ac);
    }
    if (ac > 0 && !B.surukle) {
      const tx = (B.tus.ArrowRight ? 1 : 0) - (B.tus.ArrowLeft ? 1 : 0);
      const ty = (B.tus.ArrowUp ? 1 : 0) - (B.tus.ArrowDown ? 1 : 0);
      if (tx) B.hizYon += (tx * 0.9 - B.hizYon) * Math.min(1, dt * 7);
      if (ty) B.hizEgim += (ty * 0.5 - B.hizEgim) * Math.min(1, dt * 7);
      // İlk dokunuşa kadar oda çok yavaş döner: 360 olduğunu gösterir. Televizyon varsa ona dönüp durur
      const serbest = !B.dokundu || B.tvyeDon;
      if (serbest && !azHareket.matches) {
        const f = tvFarki(), hiz = f === null ? 0.055 : sinir(f * 0.6, -0.26, 0.26);
        if (f !== null) B.hedefGorus = Math.max(varsayilanGorus(), tvGorus()); // dar ekranda televizyon bütün görünsün
        B.hizYon += (hiz - B.hizYon) * Math.min(1, dt * 1.6);
      }
      B.yon += B.hizYon * dt;
      B.egim += B.hizEgim * dt;
      if (!serbest) {
        const s = Math.exp(-dt * 3.4);
        if (!tx) B.hizYon *= s;
        if (!ty) B.hizEgim *= s;
      }
    }
    B.gorus += (B.hedefGorus - B.gorus) * Math.min(1, dt * (B.eslik === null ? 6 : 3 * ac));
    isikYurut(dt);
    B.isikK += (1 - B.isikK) * Math.min(1, dt * 4);
    egimSinirla();

    boyut();
    const w = el.tuval.width, h = el.tuval.height;
    const t = Math.tan(B.gorus / 2);
    if (B.yuruyus && B.yuruyus.film) filmDon(dt);
    if (B.yuruyus && !B.yuruyus.don) { filmCiz(dt, w, h, t); B.raf = requestAnimationFrame(ciz); return; }
    const tv = tvYurut(dt, t, w / h);
    // Görüntü durduysa yeniden çizme: pil ve ısı
    lambaYurut(dt);
    const iz = [B.yon, B.egim, B.gorus, B.aksam, B.lambaSaat, B.isikK, tv.guc, ...B.anahtar].map((v) => v.toFixed(5)).join() + tv.kare + 'k' + w + 'x' + h + B.doku;
    if (iz === B.cizildi) { B.raf = requestAnimationFrame(ciz); return; }
    B.cizildi = iz;
    gl.useProgram(P);
    gl.viewport(0, 0, w, h);
    ['a', 'b', 'c', 'n'].forEach((k) => bagla(k, doku[k]));
    isikBagla();
    gl.uniform2f(U.olcek, t * w / h, t);
    gl.uniform1f(U.yon, B.yon);
    gl.uniform1f(U.egim, B.egim);
    gl.uniform1f(U.aksam, yumusak(B.aksam));
    // Gece lambalar sırayla yanar; her biri ayrıca kendi anahtarına bağlıdır
    const I = B.oda.tur.isik, var_ = isikHazir() && doku.n, n = I ? I.w.length : 0, gece = B.aksam > 0.5;
    const sira = (i) => (gece ? yumusak((B.lambaSaat - 0.75 * i / Math.max(1, n)) / 0.6) : 1);
    const S = B.anahtar.map((g, i) => g * g * (3 - 2 * g) * sira(i));
    S.push(gece ? yumusak(B.lambaSaat / 0.5) * tv.isima : 1);
    gl.uniform1i(U.katman, var_ ? n : -1);
    gl.uniform1f(U.tamam, S.slice(0, n).every((x) => x > 0.9995) ? 1 : 0);
    gl.uniform1f(U.yanan, doku.b ? yumusak(B.lambaSaat / 0.9) : 0);
    if (var_) {
      // Işık azaldıkça göz karanlığa alışır: pencereden giren gece aydınlığı seçilir
      const top = I.w.reduce((a, b) => a + b, I.wk), pay = Math.sqrt(sinir((I.w.reduce((a, w, i) => a + w * S[i], 0) + I.wk * S[6]) / top, 0, 1)), ay = 6 + (0.12 - 6) * pay;
      gl.uniform1fv(U.s, S);
      gl.uniform1f(U.goz, 1 + 0.3 * (1 - pay));
      gl.uniform3fv(U.lg, I.lk);
      gl.uniform2f(U.ay, ay / 4, 0.12 / 4);
    }
    // Lambalar yanarken göz bir an kamaşır
    const kamasma = 1 + 0.13 * Math.sin(Math.PI * sinir(B.lambaSaat / LAMBA_SURE, 0, 1));
    gl.uniform1f(U.isikK, (azHareket.matches ? 1 : B.isikK) * kamasma);
    gl.uniform1f(U.tvVar, tv.var ? 1 : 0);
    if (tv.var) {
      const [o, u, v] = B.oda.tur.tv;
      gl.uniform3f(U.tvO, o[0], o[1], o[2]);
      gl.uniform3f(U.tvU, u[0] - o[0], u[1] - o[1], u[2] - o[2]);
      gl.uniform3f(U.tvV, v[0] - o[0], v[1] - o[1], v[2] - o[2]);
      gl.uniform1f(U.tvGuc, tv.guc);
      bagla('yayin', TV.doku);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    el.koni.style.transform = `rotate(${(B.yon / RAD + (B.oda.tur.kuzey || 0)).toFixed(2)}deg)`;
    isaretYerlestir(t, w / h);
    lambaYerlestir(t, w / h);
    B.raf = requestAnimationFrame(ciz);
  }

  const yumusak = (x) => { x = sinir(x, 0, 1); return x * x * (3 - 2 * x); };

  /* ---- gündüz / gece: önce akşam çöker, sonra lambalar sırayla yanar ---- */
  const LAMBA_SURE = 1.5;
  function isikYurut(dt) {
    const gece = B.mod === 'gece' && doku.c;
    if (azHareket.matches) {
      B.aksam = gece ? 1 : 0;
      B.lambaSaat = gece && doku.b ? LAMBA_SURE : 0;
      return;
    }
    if (gece) {
      B.aksam = Math.min(1, B.aksam + dt / 1.3);
      if (B.aksam > 0.8 && doku.b) B.lambaSaat = Math.min(LAMBA_SURE, B.lambaSaat + dt);
    } else {
      B.lambaSaat = Math.max(0, B.lambaSaat - dt * 2.4);
      if (B.lambaSaat < 0.4) B.aksam = Math.max(0, B.aksam - dt / 1.2);
    }
  }

  /* ---- televizyon: gerçekten oynayan bir ekran ----
     Bir çizgi evi çizer, çizim eve dönüşür, pencereler yanar, ER GROUP yazar.
     Geceye geçilince ekran kararır, bütün lambalardan sonra açılır ve film baştan başlar. */
  const TV = { video: null, doku: null, guc: 1, kare: 0, yeni: false, bekliyor: false };
  // Filmin parlaklığı [saniye, 0-1]: gece odaya vuran ışık da filmle birlikte değişir
  const TV_ISIMA = [[0, 0.1], [1, 0.25], [3.2, 0.5], [4.6, 1], [5.2, 1], [6.2, 0.25], [7.4, 0.5], [9.4, 0.6], [14.6, 0.6], [15.3, 0.1]];
  function isima(t) {
    for (let i = 1; i < TV_ISIMA.length; i++) {
      const [t1, v1] = TV_ISIMA[i], [t0, v0] = TV_ISIMA[i - 1];
      if (t <= t1) return v0 + (v1 - v0) * (t - t0) / (t1 - t0);
    }
    return 0.1;
  }
  // Bakış ile televizyonun ortası arasındaki açı (yoksa null)
  function tvFarki() {
    const k = B.oda && B.oda.tur.tv;
    if (!k) return null;
    const h = Math.atan2(k[1][0] + k[2][0], k[1][1] + k[2][1]) - B.yon;
    return Math.atan2(Math.sin(h), Math.cos(h));
  }
  function tvGorus() {
    const [a, b, c] = B.oda.tur.tv, r = el.tuval.clientWidth / Math.max(1, el.tuval.clientHeight);
    const yari = Math.atan(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2 / Math.hypot((b[0] + c[0]) / 2, (b[1] + c[1]) / 2)) * 1.12;
    return Math.min(86 * RAD, 2 * Math.atan(Math.tan(yari) / r));
  }
  function tvYurut(dt, t, oran) {
    const d = { var: false, guc: 0, kare: 0, isima: 1 };
    if (!B.oda.tur.tv || !TV.doku) return d;
    const v = TV.video, oynar = v && !v.error && TV.basladi;
    // Akşam çökerken ekran da kapanır; en son o açılır
    const kapali = B.mod === 'gece' && doku.c && B.lambaSaat < LAMBA_SURE - 0.05;
    if (kapali && !TV.bekliyor && TV.guc < 0.02) {
      TV.bekliyor = true;
      if (oynar) { v.pause(); v.currentTime = 0; }
    } else if (!kapali && TV.bekliyor) {
      TV.bekliyor = false;
      if (oynar) v.play().catch(() => {});
      // Ekran açılırken ziyaretçi o yana bakıyorsa göz ona kayar; ilk dokunuşta bırakır
      if (!B.surukle && !Object.values(B.tus).some(Boolean) && Math.abs(tvFarki()) < 1.3) B.tvyeDon = true;
    }
    TV.guc = sinir(TV.guc + (kapali ? -dt / 0.5 : dt / (oynar ? 0.12 : 0.9)), 0, 1);
    // Yalnız ekrana bakılırken yeni kare yüklenir
    const [a, b, c] = B.oda.tur.tv, ce = Math.cos(B.egim);
    const o = [0, 1, 2].map((i) => (b[i] + c[i]) / 2), n = Math.hypot(o[0], o[1], o[2]), g = Math.hypot(b[0] - a[0], b[1] - a[1]) / 2;
    const aci = Math.acos(sinir((o[0] * Math.sin(B.yon) * ce + o[1] * Math.cos(B.yon) * ce + o[2] * Math.sin(B.egim)) / n, -1, 1));
    d.var = aci < Math.atan(t * Math.hypot(1, oran)) + Math.atan(g / n) + 0.1;
    if (d.var && TV.yeni && v.readyState >= 2) {
      TV.yeni = false;
      gl.activeTexture(gl.TEXTURE0 + YUVA.x);
      gl.bindTexture(gl.TEXTURE_2D, TV.doku);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, v);
      gl.generateMipmap(gl.TEXTURE_2D);
      TV.kare++;
    }
    d.guc = yumusak(TV.guc);
    d.kare = d.var ? TV.kare : 0;
    // Odaya vuran ışık saniyede birkaç basamak değişir; her karede yeniden çizdirmez
    d.isima = B.mod === 'gece' && oynar ? 0.8 + 0.2 * isima(v.currentTime) : 1;
    return d;
  }
  async function tvHazirla() {
    if (!CFG.tv || !B.oda.tur.tv) { if (TV.video) TV.video.pause(); return; }
    if (!TV.doku) {
      const im = await resim(CFG.tv.kare).catch(() => null);
      if (!im || !gl || TV.doku) { resmiBirak(im); return; }
      TV.doku = dokuYap(im, true); // film gelene kadar (ya da hiç gelmezse) son karesi durur
      TV.guc = B.mod === 'gece' ? 0 : 1;
    }
    if (azHareket.matches) return;
    if (!TV.video) {
      const v = document.createElement('video');
      v.muted = v.loop = v.playsInline = true;
      v.setAttribute('muted', '');
      v.setAttribute('playsinline', '');
      v.preload = 'auto';
      v.src = CFG.tv.film;
      TV.video = v;
      v.addEventListener('playing', () => { TV.basladi = true; });
      const say = () => { TV.yeni = true; if (TV.video === v) v.requestVideoFrameCallback(say); };
      if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(say);
      else v.addEventListener('timeupdate', () => { TV.yeni = true; });
      // Gündüz ekranda önce yazı durur, film oradan sürer
      v.addEventListener('loadedmetadata', () => { if (!TV.bekliyor && B.mod !== 'gece') v.currentTime = CFG.tv.dur || 0; }, { once: true });
    }
    if (!TV.bekliyor) TV.video.play().catch(() => {}); // tarayıcı izin vermezse durağan kare kalır
  }
  function tvBirak() {
    if (TV.video) { TV.video.pause(); TV.video.removeAttribute('src'); TV.video.load(); }
    if (TV.doku && gl) gl.deleteTexture(TV.doku);
    TV.video = TV.doku = null;
    TV.basladi = TV.bekliyor = TV.yeni = false;
    TV.guc = 1;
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
    return kucuk || gl.getParameter(gl.MAX_TEXTURE_SIZE) < 8192 ? '-m.jpg' : '.jpg';
  }

  let istek = 0;
  let odakDonus = null;
  let ipucuSaat = 0;
  const bosta = (is, ms) => setTimeout(() => (window.requestIdleCallback || ((f) => f()))(is, { timeout: 2000 }), ms);
  const azVeri = () => { const c = navigator.connection; return Boolean(c && (c.saveData || /2g|3g/.test(c.effectiveType || ''))); };

  // Oda açılmadan önce dosyalarını tarayıcının önbelleğine alır
  function hazirla(oda) {
    if (!glKur()) return;
    ['-k.jpg', (B.mod === 'gece' && oda.tur.gece ? '-gece' : '') + boySec()].forEach((e) => fetch(oda.tur.pano + e).then((c) => c.blob()).catch(() => {}));
  }

  // sec: { yumusak: çember yerine karışarak açıl, bak: ilk bakış yönü, mod: gunduz | gece }
  async function ac(kat, oda, nokta, sec = {}) {
    if (!oda.tur || !oda.tur.pano) return;
    const no = ++istek;
    const zatenAcik = B.acik;
    if (sec.mod) B.mod = sec.mod;
    const gece = B.mod === 'gece' && Boolean(oda.tur.gece);
    root.classList.add('tur-yukleniyor');
    let im, los = null;
    try {
      if (!glKur()) throw new Error('webgl2');
      // Gece gezerken yeni odaya karanlıkta girilir, lambalar içeride yanar
      [im, los] = await Promise.all([
        resim(oda.tur.pano + '-k.jpg'),
        gece ? resim(oda.tur.pano + '-los.jpg').catch(() => null) : null
      ]);
    } catch (e) {
      root.classList.remove('tur-yukleniyor');
      if (no === istek && oda.tur.kareler && oda.tur.kareler.length) { B.oda = oda; kutuAc(0); }
      return;
    }
    const hepsi = [im, los];
    if (no !== istek) { hepsi.forEach(resmiBirak); return; }
    // Büyük dosya arkadan iner; hızlı bağlantıda önizleme hiç görünmez
    const buyuk = resim(oda.tur.pano + (gece ? '-gece' : '') + boySec()).catch(() => null);
    const hazir = await Promise.race([buyuk, new Promise((ok) => setTimeout(ok, zatenAcik ? 700 : 450))]);
    const vazgec = () => { hepsi.forEach(resmiBirak); buyuk.then(resmiBirak); };
    if (no !== istek) { vazgec(); return; }
    if (zatenAcik) { // odadan odaya: kısa kararma
      el.tur.classList.add('is-gecis');
      await new Promise((r) => setTimeout(r, azHareket.matches ? 0 : 320));
      if (no !== istek || !gl) { vazgec(); return; }
    }
    root.classList.remove('tur-yukleniyor');

    dokuBosalt();
    dokuYukle('a', im);
    B.gunduzTam = false;
    if (los) dokuYukle('c', los);
    const yerlestir = (b) => { dokuYukle(gece ? 'b' : 'a', b); if (!gece) B.gunduzTam = true; };
    if (hazir) yerlestir(hazir);
    else buyuk.then(async (b) => {
      const t = b && gecerli(no) ? await dokuParca(b, () => gecerli(no)) : resmiBirak(b);
      if (t) { dokuTak(gece ? 'b' : 'a', t); if (!gece) B.gunduzTam = true; }
    });

    B.yon = (sec.bak === undefined ? oda.tur.bas || 0 : sec.bak) * RAD;
    B.eslik = sec.filmden && !azHareket.matches ? 0 : null;
    B.egim = B.eslik === null ? -0.05 : 0;
    B.hizYon = B.hizEgim = 0;
    B.tvyeDon = false;
    B.aksam = gece && doku.c ? 1 : 0;
    B.lambaSaat = 0;
    B.sonAn = 0;
    B.isikK = zatenAcik ? 0 : sec.filmden ? 1 : 0.35;
    odaKur(kat, oda, no);

    if (!zatenAcik) {
      odakDonus = document.activeElement;
      root.classList.toggle('tur-yumusak', Boolean(sec.yumusak));
      el.kapat.querySelector('span').textContent = root.dataset.uiState === 'hero' ? 'Dışarı çık' : 'Kat planına dön';
      const r = root.getBoundingClientRect();
      el.tur.style.setProperty('--tx', (nokta ? nokta.x - r.left : r.width / 2) + 'px');
      el.tur.style.setProperty('--ty', (nokta ? nokta.y - r.top : r.height / 2) + 'px');
      el.tur.hidden = false;
      // Ekran önce görünmeden çizilir, açılış hareketi ondan sonra başlar: takılmaz
      B.hazirlik = true;
      el.tur.classList.add('is-hazirlik');
      B.hedefGorus = varsayilanGorus();
      B.gorus = basGorus(sec);
      if (!B.raf) B.raf = requestAnimationFrame(ciz);
      for (let i = 0; i < 4; i++) await new Promise((r) => { const t = setTimeout(r, 120); requestAnimationFrame(() => { clearTimeout(t); r(); }); });
      if (no !== istek) return; // yeni istek kendi hazırlığını sürdürür
      B.hazirlik = false;
      el.tur.classList.remove('is-hazirlik');
      if (!gl) { el.tur.hidden = true; return; }
      B.sonAn = 0;
      B.isikK = sec.filmden ? 1 : 0.35;
      B.lambaSaat = 0;
      void el.tur.offsetWidth;
      root.classList.add('tur-acik');
      B.acik = true;
      clearTimeout(ipucuSaat);
      ipucuSaat = setTimeout(() => el.tur.classList.add('is-dokundu'), 5500); // ipucu kendiliğinden kaybolur
      el.kapat.focus({ preventScroll: true });
    }
    B.hedefGorus = varsayilanGorus();
    B.gorus = basGorus(sec);
    el.tur.classList.remove('is-gecis');
    if (!B.raf) B.raf = requestAnimationFrame(ciz);
  }

  function dokuBosalt() { if (!gl) return; ['a', 'b', 'c', 'n'].forEach(dokuSil); ISIK.oda = null; }

  // Odaya varınca: yazılar, işaretler, televizyon ve gece dosyalarının sessizce hazırlanması
  function odaKur(kat, oda, no) {
    B.kat = kat;
    B.oda = oda;
    B.cizildi = '';
    el.isik.hidden = !oda.tur.gece;
    isikYaz(oda.tur.gece ? B.mod : 'gunduz');
    yaz();
    isaretKur();
    lambaKur();
    tvHazirla();
    bosta(() => { if (no === istek && B.acik) isikYukle(oda, no); }, 500);
    if (!oda.tur.gece) return;
    if (B.mod === 'gece') { isikSec('gece'); return; }
    bosta(async () => {
      if (no !== istek || !B.acik) return;
      await geceKucuk(oda, no);
      if (!azVeri() && no === istek) fetch(oda.tur.pano + '-gece' + boySec(), { priority: 'low' }).then((c) => c.blob()).catch(() => {}); // yalnız önbelleğe
    }, 900);
  }

  function isikYaz(m) {
    el.gunduz.setAttribute('aria-pressed', String(m === 'gunduz'));
    el.gece.setAttribute('aria-pressed', String(m === 'gece'));
  }
  const gecerli = (no) => no === istek && gl && (B.acik || B.hazirlik);

  // Akşam görüntüsü ve lamba haritası küçüktür; geceye basıldığı anda hazır olur
  async function geceKucuk(oda, no) {
    if (doku.c) return true;
    const c = await resim(oda.tur.pano + '-los.jpg').catch(() => null);
    if (!c || !gecerli(no) || doku.c) { resmiBirak(c); return Boolean(doku.c); }
    dokuYukle('c', c);
    return true;
  }

  async function isikSec(m) {
    const no = istek, oda = B.oda;
    B.mod = m;
    isikYaz(m);
    if (!B.hazirlik && m === 'gece') el.tur.classList.add('is-dokundu'); // ipucu televizyonun önünden çekilsin
    if (m === 'gunduz') {
      if (!B.gunduzTam) { // gece açılan odanın gündüzü ilk istendiğinde iner
        const im = await resim(oda.tur.pano + boySec()).catch(() => null);
        const uygun = () => gecerli(no) && !B.gunduzTam, t = im && uygun() ? await dokuParca(im, uygun) : resmiBirak(im);
        if (t) { dokuTak('a', t); B.gunduzTam = true; }
      }
      return;
    }
    const kucuk = await geceKucuk(oda, no);
    if (!gecerli(no)) return;
    if (!kucuk) { el.isik.hidden = true; B.mod = 'gunduz'; isikYaz('gunduz'); return; }
    if (doku.b) return;
    el.isik.classList.add('is-bekle');
    const im = await resim(oda.tur.pano + '-gece' + boySec()).catch(() => null);
    el.isik.classList.remove('is-bekle');
    const uygun = () => gecerli(no) && !doku.b, t = im && uygun() ? await dokuParca(im, uygun) : resmiBirak(im);
    if (t) dokuTak('b', t);
  }

  /* =================================================================
     IŞIK ANAHTARLARI: lambanın üstündeki noktaya dokununca o ışık söner ya da yanar
     ================================================================= */
  let dugmeler = [];
  const anahtarlar = () => (B.oda && B.oda.tur.lamba) || [];
  function lambaYurut(dt) {
    for (let i = 0; i < 6; i++) {
      const h = B.kapali.has(i) ? 0 : 1, g = B.anahtar[i];
      if (g !== h) B.anahtar[i] = azHareket.matches ? h : sinir(g + (h > g ? dt / 0.75 : -dt / 0.55), 0, 1);
    }
  }
  function lambaKur() {
    el.lambalar.textContent = '';
    dugmeler = [];
    B.kapali.clear();
    B.anahtar.fill(1);
    const t = B.oda.tur;
    if (t.konum) anahtarlar().forEach((l, i) => (l.yer || []).forEach((yer) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ev-lamba';
      b.innerHTML = '<i aria-hidden="true"></i><span></span>';
      b.tabIndex = -1;
      b.addEventListener('click', () => lambaBas(i));
      el.lambalar.appendChild(b);
      dugmeler.push({ b, i, d: yer.map((n, j) => n - t.konum[j]), gorunur: null, orta: null });
    }));
    lambaYaz();
    el.ipucu.innerHTML = 'Etrafa bakmak için sürükleyin' + (dugmeler.length ? '<br>Işığı açıp kapatmak için lambaya dokunun' : '');
  }
  function lambaYaz() {
    dugmeler.forEach((s) => {
      const acik = !B.kapali.has(s.i);
      s.b.setAttribute('aria-pressed', String(acik));
      s.b.setAttribute('aria-label', `${anahtarlar()[s.i].ad}: ışığı ${acik ? 'kapat' : 'aç'}`);
      s.b.lastChild.textContent = acik ? 'Işığı kapat' : 'Işığı aç';
    });
  }
  async function lambaBas(i) {
    if (B.yuruyus || !B.acik) return;
    dokunuldu();
    if (B.kapali.has(i)) B.kapali.delete(i); else B.kapali.add(i);
    lambaYaz();
  }
  /* Işık dosyaları oda açıldıktan sonra sessizce iner: <pano>-ig (lambasız gündüz), -i0… (her anahtar), -ik (anahtarsız ışık).
     Hepsi tek dokunun katmanlarıdır; işaretler ancak hepsi hazır olunca görünür. */
  const ISIK = { doku: null, en: 0, oda: null, ton: null };
  const isikHazir = () => Boolean(ISIK.oda && ISIK.oda === B.oda && ISIK.ton);
  function isikBagla() {
    gl.activeTexture(gl.TEXTURE0 + YUVA.isik); gl.bindTexture(gl.TEXTURE_2D_ARRAY, ISIK.doku);
    gl.activeTexture(gl.TEXTURE0 + YUVA.ton); gl.bindTexture(gl.TEXTURE_3D, ISIK.ton);
  }
  function isikDoku(tur, yer) {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + yer);
    gl.bindTexture(tur, t);
    [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach((k) => gl.texParameteri(tur, k, gl.LINEAR));
    gl.texParameteri(tur, gl.TEXTURE_WRAP_S, tur === gl.TEXTURE_3D ? gl.CLAMP_TO_EDGE : gl.REPEAT);
    gl.texParameteri(tur, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (tur === gl.TEXTURE_3D) gl.texParameteri(tur, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);
    return t;
  }
  async function tonYukle() {
    if (ISIK.ton) return;
    const im = await resim(CFG.duraklar.film + 'ton.png'), N = im.width / im.height * 2, c = document.createElement('canvas');
    c.width = im.width; c.height = im.height;
    const x = c.getContext('2d', { willReadFrequently: true }), n = Math.round(Math.sqrt(im.width));
    x.drawImage(im, 0, 0);
    resmiBirak(im);
    if (!gl || ISIK.ton || N !== n) return;
    ISIK.ton = isikDoku(gl.TEXTURE_3D, YUVA.ton);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, n, n, 2 * n, 0, gl.RGBA, gl.UNSIGNED_BYTE, x.getImageData(0, 0, c.width, c.height).data);
  }
  async function isikYukle(oda, no) {
    const I = oda.tur.isik;
    if (!I || ISIK.oda === oda) return;
    const ek = boySec() === '.jpg' ? '.jpg' : '-m.jpg', kare = () => new Promise((r) => requestAnimationFrame(r));
    const L = [...I.w.map((_, i) => ['i' + i, i]), ['ik', 6], ['ia', 7]];
    const [im, g] = await Promise.all([Promise.all(L.map(([ad]) => resim(`${oda.tur.pano}-${ad}${ek}`).catch(() => null))), resim(`${oda.tur.pano}-ig${ek}`).catch(() => null), tonYukle().catch(() => null)]);
    const birak = () => { im.forEach(resmiBirak); resmiBirak(g); };
    if (!g || im.some((x) => !x) || !gecerli(no) || B.oda !== oda || !ISIK.ton) { birak(); return; }
    ISIK.oda = null;
    if (!ISIK.doku || ISIK.en !== im[0].width) {
      if (ISIK.doku) gl.deleteTexture(ISIK.doku);
      ISIK.en = im[0].width;
      ISIK.doku = isikDoku(gl.TEXTURE_2D_ARRAY, YUVA.isik);
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGB8, im[0].width, im[0].height, 8);
    }
    for (let i = 0; i < L.length; i++) { // tek tek, kare aralarında: ekran takılmasın
      gl.activeTexture(gl.TEXTURE0 + YUVA.isik);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, ISIK.doku);
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, L[i][1], im[i].width, im[i].height, 1, gl.RGB, gl.UNSIGNED_BYTE, im[i]);
      await kare();
      if (!gecerli(no) || B.oda !== oda) { birak(); return; }
    }
    dokuYukle('n', g);
    im.forEach(resmiBirak);
    ISIK.oda = oda;
    B.cizildi = '';
  }
  function isikBirak() { if (gl) { if (ISIK.doku) gl.deleteTexture(ISIK.doku); if (ISIK.ton) gl.deleteTexture(ISIK.ton); } ISIK.doku = ISIK.ton = ISIK.oda = null; ISIK.en = 0; }
  // Yürümeden önce bütün ışıklar geri yanar: yürüyüş, ışıklar açıkken çekildi
  function lambaHepsi() { B.kapali.clear(); lambaYaz(); }
  function lambaYerlestir(t, oran) {
    if (!dugmeler.length) return;
    const cy = Math.cos(B.yon), sy = Math.sin(B.yon), ce = Math.cos(B.egim), se = Math.sin(B.egim);
    const W = el.tuval.clientWidth, H = el.tuval.clientHeight, dar = oran < 1;
    const hazir = isikHazir() && doku.n && (B.mod !== 'gece' || B.lambaSaat >= LAMBA_SURE);
    let yakin = null, enYakin = 0.34;
    dugmeler.forEach((s) => {
      const [x, y, z] = s.d, sag = x * cy - y * sy, on0 = x * sy + y * cy, on = on0 * ce + z * se, ust = z * ce - on0 * se;
      s.px = sag / on / (t * oran); s.py = ust / on / t;
      let g = hazir && on > 0.2 && Math.abs(s.px) < 0.94 && s.py < (dar ? 0.72 : 0.8) && s.py > (dar ? -0.4 : Math.abs(s.px) < 0.5 ? -0.7 : -0.56);
      g = g && !isaretler.some((q) => q.gorunur && Math.abs(q.sx - (s.px + 1) / 2 * W) < 70 && Math.abs(q.sy - (1 - s.py) / 2 * H) < 56);      // yürüme işaretinin üstüne binmesin
      if (g !== s.gorunur) { s.gorunur = g; s.b.classList.toggle('is-gorunur', g); s.b.tabIndex = g ? 0 : -1; }
      if (!g) return;
      s.b.style.transform = `translate(${((s.px + 1) / 2 * W).toFixed(1)}px, ${((1 - s.py) / 2 * H).toFixed(1)}px)`;
      const u = Math.hypot(s.px * Math.min(1, oran), s.py);
      if (u < enYakin) { enYakin = u; yakin = s; }
    });
    // Yazı yalnız bakılan lambada durur; ekran yazıyla dolmasın
    dugmeler.forEach((s) => { const o = s === yakin; if (o !== s.orta) { s.orta = o; s.b.classList.toggle('is-orta', o); } });
  }

  /* =================================================================
     YÜRÜYÜŞ: yerdeki işarete dokununca yan odaya gidilir
     ================================================================= */
  let isaretler = [];
  function isaretKur() {
    el.git.textContent = '';
    isaretler = [];
    const t = B.oda.tur;
    if (!t.konum) return;
    (t.git || []).forEach((g) => {
      const h = turlu().find((x) => x.oda.id === g.oda);
      if (!h) return;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ev-git';
      b.innerHTML = '<i aria-hidden="true"></i><span></span>';
      b.lastChild.textContent = g.ad || h.oda.name;
      b.setAttribute('aria-label', `${h.oda.name}: yürü`);
      b.addEventListener('click', () => yuru(h, g));
      el.git.appendChild(b);
      isaretler.push({ b, d: g.nokta.map((n, i) => n - t.konum[i]), gorunur: null });
      // İmleç yaklaşınca dosyalar inmeye başlar
      b.addEventListener('pointerenter', () => { if (!azVeri()) onYukle(h.oda, g); }, { once: true });
    });
    // Oda açıldıktan biraz sonra yandaki odanın filmi sessizce iner: dokununca beklemeden yürünür
    clearTimeout(isaretKur.saat);
    const buOda = B.oda;
    isaretKur.saat = setTimeout(() => {
      if (!B.acik || B.oda !== buOda || B.yuruyus || azVeri()) return;
      (t.git || []).forEach((g) => { const h = turlu().find((x) => x.oda.id === g.oda); if (h && g.film) onYukle(h.oda, g); });
    }, 2500);
  }
  const onYuklu = new Set();
  function onYukle(oda, g) {
    const ek = B.mod === 'gece' ? '-gece' : '', ad = oda.id + g.ad + ek;
    if (onYuklu.has(ad)) return;
    onYuklu.add(ad);
    [g.film && filmYolu(g, Boolean(ek)), oda.tur.pano + ek + boySec()].filter(Boolean)
      .forEach((e) => fetch(e).then((c) => c.blob()).catch(() => {}));
  }
  function isaretYerlestir(t, oran) {
    if (!isaretler.length) return;
    const cy = Math.cos(B.yon), sy = Math.sin(B.yon), ce = Math.cos(B.egim), se = Math.sin(B.egim);
    const W = el.tuval.clientWidth, H = el.tuval.clientHeight;
    isaretler.forEach((s) => {
      const [x, y, z] = s.d;
      const sag = x * cy - y * sy, on0 = x * sy + y * cy;
      const on = on0 * ce + z * se, ust = z * ce - on0 * se;
      const px = sag / on / (t * oran), alt = oran < 1 ? -0.42 : Math.abs(px) < 0.5 ? -0.6 : -0.56;
      let py = ust / on / t;
      const g = on > 0.2 && Math.abs(px) < 1.05 && py < 0.9 && py > alt - 0.2;
      py = Math.max(py, alt);      // alttaki düğmelerin üstüne binmesin
      if (g !== s.gorunur) { s.gorunur = g; s.b.classList.toggle('is-gorunur', g); s.b.tabIndex = g ? 0 : -1; }
      s.sx = (px + 1) / 2 * W; s.sy = (1 - py) / 2 * H;
      if (g) s.b.style.transform = `translate(${s.sx.toFixed(1)}px, ${s.sy.toFixed(1)}px)`;
    });
  }

  async function yuru(hedef, g) {
    const { kat, oda } = hedef, eski = B.oda;
    if (B.yuruyus) return;
    lambaHepsi();
    // Kapıdan geçilen odalar: görüntü yerinde yumuşakça değişir, gündüz/gece aynı kalır
    if (eski.tur.sahne !== oda.tur.sahne || !g.film) { ac(kat, oda, null, { yumusak: true, bak: g.bak, mod: B.mod }); return; }
    if (azHareket.matches || !filmKur()) { ac(kat, oda, null, { yumusak: true, bak: g.bak, mod: B.mod }); return; }
    filmYuru(kat, oda, g);
  }

  // Yürüyüş bitti: yeni odanın görüntüsü asıl görüntü olur
  function varildi(kat, oda, no, gece, { varis, kucuk, los }) {
    dokuBosalt();
    dokuYukle('a', kucuk);
    if (gece) { dokuYukle('c', los); doku.b = varis; B.gunduzTam = false; B.aksam = 1; B.lambaSaat = LAMBA_SURE; }
    else { dokuSil('a'); doku.a = varis; B.enSon = varis.en; B.gunduzTam = true; B.aksam = 0; B.lambaSaat = 0; }
    B.doku++;
    el.tur.classList.remove('is-yuruyor');
    odaKur(kat, oda, no);
  }

  /* ---- merdiven: baş merdivene döner, film oynar, varılan yerin 360 görüntüsüne karışır ---- */
  const filmYolu = (g, gece) => CFG.duraklar.film + g.film + (gece ? '-gece' : '') + (boySec() === '.jpg' ? '' : '-m') + '.mp4';
  async function filmYuru(kat, oda, g) {
    const no = ++istek, gece = B.mod === 'gece' && Boolean(oda.tur.gece), ek = gece ? '-gece' : '';
    const yol = CFG.duraklar.filmYon[g.film], v = document.createElement('video');
    v.muted = v.playsInline = true;
    v.setAttribute('muted', '');
    v.setAttribute('playsinline', '');
    v.preload = 'auto';
    v.src = filmYolu(g, gece);
    v.load();
    const bas = yol[0] * RAD, fark = aciFark(B.yon, bas);
    const Y = B.yuruyus = {
      film: v, no, don: true, s: 0, yon0: B.yon, fark, egim0: B.egim, gorus0: B.gorus, donSure: sinir(0.45 + Math.abs(fark) * 0.45, 0.5, 1.5),
      yol, varis: null, ozel: [], t: 0, son: 0, durgun: 0, hazir: false, yeni: false
    };
    el.tur.classList.add('is-yuruyor');
    dokunuldu();
    B.hizYon = B.hizEgim = 0;
    B.tvyeDon = false;
    // Film 90° çekildi: ekran daha genişini gösteremez
    const oran = Math.max(1, el.tuval.clientWidth / Math.max(1, el.tuval.clientHeight));
    B.hedefGorus = Math.min(varsayilanGorus(), 2 * Math.atan(0.985 / oran));
    const say = () => { Y.yeni = true; if (B.yuruyus === Y) v.requestVideoFrameCallback(say); };
    if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(say);
    const filmHazir = new Promise((r, h) => {
      v.addEventListener('canplaythrough', r, { once: true });
      v.addEventListener('error', h, { once: true });
      setTimeout(() => (v.readyState >= 3 ? r() : h()), 12000);
    });
    const bekle = setTimeout(() => { if (B.yuruyus === Y && Y.don) root.classList.add('tur-yukleniyor'); }, Y.donSure * 1000 + 500);
    const al = (p) => Promise.resolve(p).catch(() => null);
    const [film, buyuk, kucuk, los] = await Promise.all([filmHazir.then(() => true, () => false),
      ...[resim(oda.tur.pano + ek + boySec()), resim(oda.tur.pano + '-k.jpg'), gece ? resim(oda.tur.pano + '-los.jpg') : null].map(al)]);
    clearTimeout(bekle);
    root.classList.remove('tur-yukleniyor');
    const olmaz = !film || !buyuk || !kucuk || (gece && !los);
    if (B.yuruyus === Y && gl && !olmaz) Y.varis = await dokuParca(buyuk, () => B.yuruyus === Y); else resmiBirak(buyuk);
    if (!Y.varis) {
      [kucuk, los].forEach(resmiBirak);
      filmBirak(v);
      if (B.yuruyus === Y) { B.yuruyus = null; el.tur.classList.remove('is-yuruyor'); if (olmaz && gecerli(no)) ac(kat, oda, null, { yumusak: true, bak: g.bak, mod: B.mod }); }
      return;
    }
    Y.kare = gl.createTexture();
    Y.ozel.push(Y.kare);
    gl.activeTexture(gl.TEXTURE0 + YUVA.yayin);
    gl.bindTexture(gl.TEXTURE_2D, Y.kare);
    [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([a, b]) => gl.texParameteri(gl.TEXTURE_2D, a, b));
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, v);
    Y.bitti = () => { filmBirak(v); gl.deleteTexture(Y.kare); varildi(kat, oda, no, gece, { varis: Y.varis, kucuk, los }); };
    Y.hazir = true;
  }
  function filmBirak(v) { v.pause(); v.removeAttribute('src'); v.load(); }
  // Yürüyüşten önce baş, filmin ilk karesine döner
  function filmDon(dt) {
    const y = B.yuruyus;
    if (!y.don) return;
    y.s = Math.min(1, y.s + Math.min(dt, 0.05) / y.donSure);
    const k = yumusak(y.s);
    B.yon = y.yon0 + y.fark * k;
    B.egim = y.egim0 + (-0.05 - y.egim0) * k;
    B.gorus = y.gorus0 + (B.hedefGorus - y.gorus0) * k;
    if (y.s >= 1 && y.hazir) {
      y.don = false;
    }
  }
  function filmCiz(dt, w, h, t) {
    const y = B.yuruyus, v = y.film, sure = v.duration || 6.6, an = v.ended ? sure : v.currentTime;
    y.t += dt;
    // Karışma yalnız kamera dururken olur (filmin ilk ve son karesi 360 görüntüsüyle aynı yerden): hareket ederken karışsa her şey çift görünür
    if (!y.oynadi && y.t >= 0.18) { y.oynadi = true; v.play().catch(() => { y.durgun = 9; }); }
    y.durgun = an > y.son || v.ended || !y.oynadi ? 0 : y.durgun + dt;
    if ((y.yeni || (!v.requestVideoFrameCallback && an !== y.son)) && v.readyState >= 2) {
      y.yeni = false;
      gl.activeTexture(gl.TEXTURE0 + YUVA.yayin);
      gl.bindTexture(gl.TEXTURE_2D, y.kare);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, v);
    }
    y.son = an;
    // Film oynayamazsa (güç tasarrufu, takılma) varılan yere yumuşakça geçilir
    if (!y.sonda && (v.ended || an > sure - 0.03 || y.durgun > 1.5)) { y.sonda = true; y.g = 0; }
    const basta = 1 - yumusak(y.t / 0.18);
    if (y.sonda) y.g = Math.min(1, y.g + dt / 0.28);
    const k = y.sonda ? yumusak(y.g) : basta, L = y.yol, q = sinir(an / sure, 0, 1) * (L.length - 1), i = Math.min(L.length - 2, Math.floor(q));
    B.yon = (y.sonda ? L[L.length - 1] : L[i] + (L[i + 1] - L[i]) * (q - i)) * RAD;
    const pano = y.sonda ? L[L.length - 1] : L[0], sig = Math.min(1, 0.995 / Math.max(t, t * w / h));
    gl.useProgram(PF);
    gl.viewport(0, 0, w, h);
    // Kaynak her karede yeniden seçilir: oda görüntüsü o sırada büyüğüyle değişirse eskisi silinmiş olur
    bagla('a', y.sonda ? y.varis : B.lambaSaat > 0.7 && doku.b ? doku.b : (B.aksam > 0.5 && doku.c ? doku.c : doku.a));
    bagla('yayin', y.kare);
    gl.uniform2f(UF.olcek, t * w / h * sig, t * sig);
    gl.uniform1f(UF.yon, pano * RAD);
    gl.uniform1f(UF.egim, -0.05);
    gl.uniform1f(UF.k, k);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    el.koni.style.transform = `rotate(${(B.yon / RAD + (B.oda.tur.kuzey || 0)).toFixed(2)}deg)`;
    if (y.sonda && y.g >= 1) { B.yon = pano * RAD; B.egim = -0.05; B.yuruyus = null; y.bitti(); B.hedefGorus = varsayilanGorus(); }
  }

  const aciFark = (p, q) => Math.atan2(Math.sin(q - p), Math.cos(q - p));
  function kapat() {
    if (!B.acik) return;
    istek++;
    kutuKapat();
    root.classList.remove('tur-acik', 'tur-yukleniyor');
    el.tur.classList.remove('is-yuruyor');
    if (B.yuruyus && B.yuruyus.film) filmBirak(B.yuruyus.film);
    if (B.yuruyus && gl) { [B.yuruyus.varis, ...B.yuruyus.ozel].forEach((t) => t && gl.deleteTexture(t)); }
    B.yuruyus = null;
    B.acik = false;
    B.tus = {};
    cancelAnimationFrame(B.raf);
    B.raf = 0;
    B.cizildi = '';
    setTimeout(() => {
      if (B.acik || B.hazirlik) return;
      el.tur.hidden = true;
      if (gl) { dokuBosalt(); isikBirak(); tvBirak(); } // ekran kartı belleğini bırak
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
    B.tvyeDon = false;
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
    ac: (id, sec) => { const x = turlu().find((o) => o.oda.id === id); return x ? ac(x.kat, x.oda, null, sec) : Promise.resolve(); },
    hazirla: (id) => { const x = turlu().find((o) => o.oda.id === id); if (x) hazirla(x.oda); },
    kapat,
    kutu: (ad, liste) => kutuAc(0, ad, liste),
    yuru: (id) => { const g = (B.oda.tur.git || []).find((x) => x.oda === id), h = turlu().find((x) => x.oda.id === id); if (g && h) yuru(h, g); },
    lamba: (i) => lambaBas(i),
    bak: (derece) => { B.yon = derece * RAD; B.hizYon = 0; dokunuldu(); },
    get durum() { return { acik: B.acik, oda: B.oda && B.oda.id, yon: B.yon / RAD, egim: B.egim / RAD, gorus: B.gorus / RAD, isik: B.mod, aksam: B.aksam, lamba: B.lambaSaat, yuruyor: Boolean(B.yuruyus), tv: { hazir: Boolean(TV.doku), oynuyor: Boolean(TV.video && !TV.video.paused), saat: TV.video ? TV.video.currentTime : 0, guc: TV.guc, kare: TV.kare }, hazir: { ...Object.fromEntries(['a', 'b', 'c', 'n'].map((k) => [k, Boolean(doku[k])])), isik: isikHazir() }, olcek: B.olcek, genislik: B.enSon, anahtar: B.anahtar.slice() }; }
  };
})();
