/* =====================================================================
   EKİM VİLLA — CONFIG & DATA
   ---------------------------------------------------------------------
   Everything editable lives here: media paths, timings and ROOMS_DATA.
   Hotspot coordinates are percentages of the 16:9 plan image
   (x: 0 = left edge, 100 = right edge · y: 0 = top, 100 = bottom).
   Press "H" in the AERIAL view to read / drag coordinates live.
   ===================================================================== */

window.EV_CONFIG = {
  media: {
    intro: 'assets/intro-trailer.mp4',
    drone: 'assets/drone-ascend.mp4',
    // Optional: set to 'assets/hero-facade.jpg' if a separate still is added.
    // By default the HERO is the drone clip paused on frame 0, so the
    // facade → ascend hand-off is guaranteed to be pixel-identical.
    heroFacade: null,
    plans: {
      roof: 'assets/plan-roof.jpg',
      floor1: 'assets/plan-floor1.jpg',
      ground: 'assets/plan-ground.jpg'
    }
  },

  // Oda turundaki televizyonlarda oynayan film. kare: film gelene kadar duran son kare,
  // dur: gündüz odaya girildiğinde filmin başladığı saniye (yazının durduğu yer)
  // Odadan odaya yürürken geçilen ara noktalar (oda3d/ara.py ile çekilir): <klasor><ad>.jpg, -gece, -m, -mesafe.png
  duraklar: { klasor: 'assets/oda/ara/', yer: {
    s1: [-2.75, 1.72, 1.55], s2: [-1.85, 1.9, 1.55], s3: [-0.85, 1.55, 1.55], g4: [0.35, 1.6, 1.6], g5: [1.4, 1.7, 1.72],
    m4: [-0.55, 0.35, 1.55], m5: [0.05, -0.95, 1.55], m6: [0.95, -2.0, 1.55],
    e1: [3.0, 2.93, 1.5], e2: [4.15, 2.9, 1.5], b1: [5.2, 3.05, 1.5], b2: [5.27, 3.62, 1.5] }, // Merdiven filmi (oda3d/merdiven_film.py) ve film boyunca bakılan yön, derece
    film: 'assets/oda/', filmYon: { 'yuru/banyo-giyinme': [184.6, 184.6], 'yuru/giyinme-ebeveyn': [-77.1, -77.1], 'yuru/giyinme-banyo': [4.6, 4.6], 'yuru/ebeveyn-giyinme': [102.9, 102.9], 'yuru/salon-giris': [79.6, 79.6], 'yuru/mutfak-salon': [-53.5, -53.5], 'yuru/giris-salon': [-100.4, -100.4], 'yuru/salon-mutfak': [126.5, 126.5], 'merdiven-cik': [96.0, 96.13, 96.93, 98.65, 100.59, 100.74, 98.31, 95.08, 93.27, 94.46, 99.11, 107.0, 117.78, 131.02, 146.17, 162.64, 179.81, 197.04, 213.69, 229.11, 242.64, 253.66, 261.72, 266.83, 269.82, 272.05, 274.39, 276.98, 279.37, 280.76, 280.62, 279.18, 277.12, 275.08, 273.51, 272.58, 272.2, 272.06, 272.01, 272.0], 'merdiven-in': [93.0, 93.06, 93.4, 94.22, 95.74, 97.95, 100.16, 101.41, 101.07, 99.25, 96.67, 94.06, 91.75, 89.48, 86.25, 80.72, 72.16, 60.66, 46.72, 30.99, 14.14, -3.18, -20.32, -36.64, -51.51, -64.36, -74.66, -82.03, -86.23, -87.27, -85.8, -83.32, -81.81, -82.78, -85.77, -88.89, -90.75, -91.61, -91.94, -92.0] } },
  tv: { film: 'assets/tv/er-group.mp4', kare: 'assets/tv/er-group.jpg', dur: 14 },

  // Ön cephedeki sokak vitrini (js/vitrin.js). Bir villa eklemek için
  // iki fotoğraf (gündüz, gece) ve ışık geçiş videoları yeterlidir.
  vitrin: {
    // Telefon için dikey (9:16) fotoğraf ve videolar: '-d' dosyaları. Değerler yatay fotoğrafın 16x9 ölçüsünde.
    dik: { x: 2.21, y: -4.375, w: 11.5, h: 20.4438 },
    villalar: [
      {
        id: 'ekim', ad: 'Ekim Villa', alt: 'Beyaz çerçeve, siyah lameller, ahşap ve taş. İki kat, düz çatı.',
        gunduz: 'assets/vitrin/ekim-gunduz.jpg', gece: 'assets/vitrin/ekim-gece.jpg',
        isik: { geceye: 'assets/vitrin/ekim-geceye.mp4', gunduze: 'assets/vitrin/ekim-gunduze.mp4', hiz: 1 },
        plan: true,  // drone yükselişi ve kat planları bu villaya ait
        // 'İçeri gir': sokaktan kapıya yürüyen film, ardından bu odanın 360 turu (bak: ilk bakış yönü)
        iceri: { oda: 'giris-holu', bak: 270 }
      },
      {
        id: 'eda', ad: 'Eda Villa', alt: 'Girişin iki yanında öne eğimli iki kolon. Üst katta çapraz derzli sıva, altta krem cephe.',
        gunduz: 'assets/vitrin/eda-gunduz.jpg', gece: 'assets/vitrin/eda-gece.jpg',
        isik: { geceye: 'assets/vitrin/eda-geceye.mp4', gunduze: 'assets/vitrin/eda-gunduze.mp4', hiz: 1 },
        plan: false,
        cepheler: ['assets/vitrin/eda-sag.jpg', 'assets/vitrin/eda-sol.jpg', 'assets/vitrin/eda-bahce.jpg', 'assets/vitrin/eda-ust.jpg']
      }
    ],
    // Sokak boyunca kayan geçişler: gündüz ve gece ayrı çekilir
    sokak: {
      gunduz: { saga: 'assets/vitrin/sokak-saga.mp4', sola: 'assets/vitrin/sokak-sola.mp4' },
      gece:   { saga: 'assets/vitrin/sokak-gece-saga.mp4', sola: 'assets/vitrin/sokak-gece-sola.mp4' }
    },
    sokakHizi: 1,   // 1 = videonun kendi hızı (8 sn)
    isikHizi: 2.4
  },

  timing: {
    introToHero: 1100,   // ms crossfade when the trailer ends / is skipped
    uiFade: 700,         // ms UI fade-out before the drone starts
    droneToPlan: 650,    // ms fade of the drone's last frame into plan-roof
    floorSwap: 900,      // ms floor transition (opacity + scale 1.015 → 1)
    backToHero: 1200     // ms crossfade from plans back to facade
  },

  lens: {
    radius: 200,         // px (screen space) — X-ray lens radius
    feather: 0.38,       // 0–1: share of the radius used for the soft edge
    lerp: 0.16,          // pointer follow smoothing (0 = frozen, 1 = instant)
    defaultTarget: 'floor1'
  },

  // Dik telefonda çatı planı, drone filminin son karesiyle aynı yerde durur:
  // film karesinin genişliği planın %65'i, ortası planın %50.27'si (assets/plan-cati-d.jpg de aynı ölçüde)
  dikPlan: { en: 0.65, x: 0.5027, y: 0.5 },

  // Building footprint in % of the plan — used to (a) activate the lens only
  // over the villa and (b) frame the plan on narrow / portrait screens.
  houseBounds: { x0: 29, x1: 73, y0: 20, y1: 71 },

  floors: {
    roof:   { label: 'Çatı Görünümü',  hint: 'İmleci villanın üzerinde gezdirerek iç mekânı önizleyin · Tıklayarak katı açın' },
    floor1: { label: '1. Kat Planı',   hint: 'Odaları keşfetmek için işaretçilere dokunun' },
    ground: { label: 'Zemin Kat Planı', hint: 'Odaları keşfetmek için işaretçilere dokunun' }
  }
};

/* =====================================================================
   ROOMS_DATA
   ---------------------------------------------------------------------
   One array per floor. Each room is self-contained so phase 3 only needs
   to fill `diveInVideo`, e.g.  diveInVideo: 'assets/room-salon.mp4'
   When diveInVideo is set, the drawer button becomes active automatically
   and fires the `ev:room-dive` event (see app.js → openRoomTour()).
   ===================================================================== */

window.ROOMS_DATA = {
  ground: [
    {
      id: 'salon-galeri',
      no: '01',
      name: 'Salon & Galeri',
      x: 50, y: 35,
      summary: 'Çift yükseklikli galeri boşluğuyla 1. kata açılan ana yaşam alanı. Şömine aksı, bahçeye bakan cam cephe ve gömme ışık bandıyla gün boyu dengeli doğal ışık alır.',
      specs: ['Çift yükseklik galeri', 'Şömine aksı', 'Bahçeye açılan cam cephe'],
      tur: { pano: 'assets/oda/salon', gece: true, bas: -52, kuzey: 90, yer: { x: 53.6, y: 37.6 },
        tv: [[-1.942, 1.637, 0.614], [-0.458, 1.637, 0.614], [-1.942, 1.637, -0.214]],
        sahne: 'zemin', konum: [-2.85, 0.8, 1.55],
        lamba: [{ ad: 'Gizli ışık', yer: [[-4.95, 2.5, 1.9]] }, { ad: 'Spotlar', yer: [[-5.45, 2.3, 2.72]] }, { ad: 'Raf ışıkları', yer: [[-2.13, 2.5, 2.2]] }, { ad: 'Avize', yer: [[-3.9, -0.36, 2.6]] }],
        isik: { w: [0.05404, 0.01529, 0.01353, 0.11083], wk: 0.0247, lk: [0.30969, 0.29129, 0.23451] },
        git: [{ oda: 'ada-mutfak', ad: 'Mutfak', nokta: [1.0, -2.05, 0], bak: 126, film: 'yuru/salon-mutfak' }, { oda: 'giris-holu', ad: 'Giriş holü', nokta: [1.5, 1.6, 0.17], bak: 80, film: 'yuru/salon-giris' }],
        kareler: ['assets/kare/S10.jpg', 'assets/kare/S11.jpg', 'assets/kare/S12.jpg', 'assets/kare/S13.jpg', 'assets/kare/S14.jpg', 'assets/kare/S15.jpg'] }
    },
    {
      id: 'ada-mutfak',
      no: '02',
      name: 'Ada Mutfak & Yemek',
      x: 36, y: 55,
      summary: 'Mermer tezgâhlı mutfak adası ve sekiz kişilik yemek masası tek bir akışta birleşir. Yemek alanı geniş cam kapıyla terasa açılır.',
      specs: ['Mermer ada tezgâh', '8 kişilik yemek alanı', 'Teras bağlantısı'],
      tur: { pano: 'assets/oda/mutfak', gece: true, bas: 120, kuzey: 90, yer: { x: 39.1, y: 49.3 },
        sahne: 'zemin', konum: [1.95, -2.75, 1.55],
        lamba: [{ ad: 'Tavan ışığı', yer: [[3.3, -3.2, 3.17]] }, { ad: 'Spotlar', yer: [[4.51, -4.9, 3.05]] }, { ad: 'Dolap ışıkları', yer: [[3.04, -1.5, 1.9], [3.59, -5.9, 2.0]] }, { ad: 'Sarkıt', yer: [[0.24, -4.19, 2.1]] }],
        isik: { w: [0.0556, 0.04322, 0.08253, 0.0512], wk: 0.01888, lk: [0.29299, 0.27558, 0.22186] },
        git: [{ oda: 'salon-galeri', ad: 'Salon', nokta: [-1.0, -0.57, 0], bak: -54, film: 'yuru/mutfak-salon' }],
        kareler: ['assets/kare/S18.jpg', 'assets/kare/S17.jpg', 'assets/kare/S19.jpg', 'assets/kare/S21.jpg', 'assets/kare/S22.jpg'] }
    },
    {
      id: 'giris-holu',
      no: '03',
      name: 'Giriş Holü & Merdiven',
      x: 54, y: 60,
      summary: 'Işıklı basamaklarla karşılayan giriş, kavisli mermer zemin ve heykelsi merdivenle iki katı birbirine bağlar. Evin dolaşım omurgası.',
      specs: ['Kavisli mermer zemin', 'Gizli LED basamaklar', 'Ahşap kaplama merdiven çekirdeği'],
      tur: { pano: 'assets/oda/giris', gece: true, bas: 75, kuzey: 90, yer: { x: 56.5, y: 56.3 },
        sahne: 'zemin', konum: [2.35, 1.75, 1.72],
        lamba: [{ ad: 'Basamak ışıkları', yer: [[3.95, 0.45, 0.8]] }, { ad: 'Spotlar', yer: [[4.5, 2.1, 3.1]] }, { ad: 'Avize', yer: [[-3.9, -0.36, 2.6]] }, { ad: 'Hol lambaları', yer: [[4.6, 0.42, 3.6], [6.67, 3.17, 1.9]] }],
        isik: { w: [0.05585, 0.05944, 0.01907, 0.02158], wk: 0.00534, lk: [0.30332, 0.2853, 0.22969] },
        git: [{ oda: 'salon-galeri', ad: 'Salon', nokta: [-1.45, 1.05, 0], bak: -100, film: 'yuru/giris-salon' }, { oda: 'galeri-boslugu', ad: 'Üst kata çık', nokta: [3.55, 0.45, 0.36], bak: -88, film: 'merdiven-cik' }],
        kareler: ['assets/kare/S07.jpg', 'assets/kare/S04.jpg', 'assets/kare/S05.jpg', 'assets/kare/S06.jpg', 'assets/kare/S08.jpg'] }
    },
    {
      id: 'misafir-suiti',
      no: '04',
      name: 'Misafir Süiti',
      x: 66, y: 34,
      summary: 'Bahçe cephesine yönlenen, kendi banyosu ve gömme dolabıyla bağımsız çalışan misafir süiti. Bordo yatak, ahşap başlık duvarı ve yeşil çinili banyo.',
      specs: ['Özel banyo', 'Gömme dolap', 'Bahçe manzarası'],
      tur: { pano: 'assets/oda/misafir', gece: true, bas: -35, kuzey: 90, yer: { x: 65.4, y: 39.9 },
        tv: [[-0.358, -1.597, 0.47], [-2.042, -1.597, 0.47], [-0.358, -1.597, -0.47]],
        lamba: [{ ad: 'Tavan ışıkları', yer: [[4.15, 1.75, 2.76]] }, { ad: 'Baş ucu lambası', yer: [[2.68, 3.4, 1.2]] }, { ad: 'Ayna ışığı', yer: [[0.76, 3.6, 1.9]] }],
        isik: { w: [0.17522, 0.00474, 0.01537], wk: 0.00943, lk: [0.30332, 0.2853, 0.22969] },
        kareler: ['assets/kare/S31.jpg', 'assets/kare/S30.jpg', 'assets/kare/S32.jpg', 'assets/kare/S34.jpg'] }
    },
    {
      id: 'wc-vestiyer',
      no: '05',
      name: 'Genel WC & Vestiyer',
      x: 66, y: 55,
      summary: 'Giriş aksında konumlanan misafir WC’si ve vestiyer; koyu taş yüzeyler ve aynalı nişlerle kompakt ama rafine bir servis çekirdeği.',
      specs: ['Misafir WC', 'Vestiyer & depolama', 'Doğal taş yüzeyler'],
      tur: {
        kareler: ['assets/kare/S24_1.jpg', 'assets/kare/S24_2.jpg', 'assets/kare/S25_2.jpg', 'assets/kare/S27_1.jpg', 'assets/kare/S27_2.jpg', 'assets/kare/S28_1.jpg'] }
    }
  ],

  floor1: [
    {
      id: 'ebeveyn-suiti',
      no: '01',
      name: 'Ebeveyn Süiti & Giyinme',
      x: 35, y: 50,
      summary: 'Batı kanadını boydan boya kaplayan ebeveyn süiti; çift lavabolu banyosu, ayrı giyinme odası ve cam cephesiyle evin en mahrem bölümü.',
      specs: ['Çift lavabolu banyo', 'Giyinme odası', 'Bahçe cephesi'],
      tur: { pano: 'assets/oda/ebeveyn', gece: true, bas: -172, kuzey: 90, yer: { x: 38.5, y: 40.6 },
        sahne: 'ebeveyn', konum: [1.95, 3.05, 1.5],
        lamba: [{ ad: 'Tavan ışıkları', yer: [[4.16, 0.95, 2.73]] }, { ad: 'Baş ucu lambası', yer: [[0.17, 0.12, 1.76]] }],
        isik: { w: [0.17972, 0.00772], wk: 0.00277, lk: [0.2696, 0.25358, 0.20416] },
        git: [{ oda: 'giyinme', ad: 'Giyinme odası', nokta: [4.25, 2.75, 0], bak: 103, film: 'yuru/ebeveyn-giyinme' }, { oda: 'galeri-boslugu', ad: 'Üst hol', nokta: [2.6, 4.25, 0], bak: -75 }],
        kareler: ['assets/kare/S49.jpg', 'assets/kare/S50.jpg', 'assets/kare/S51.jpg', 'assets/kare/S52.jpg'] }
    },
    {
      id: 'ebeveyn-banyo',
      no: '07',
      name: 'Ebeveyn Banyosu',
      x: 36, y: 28,
      summary: 'Ebeveyn süitinin banyosu. Çift lavabo, oturma sekili duş, duvar boyunca ışıklı niş ve ayrı klozet odası.',
      specs: ['Çift lavabo', 'Oturmalı duş', 'Ayrı klozet odası'],
      tur: { pano: 'assets/oda/banyo', gece: true, bas: -12, kuzey: -90, yer: { x: 36.5, y: 28.5 },
        sahne: 'ebeveyn', konum: [5.15, 4.2, 1.5],
        lamba: [{ ad: 'Spotlar', yer: [[5.6, 4.6, 2.74]] }, { ad: 'Ayna ışıkları', yer: [[5.37, 5.4, 1.6], [7.36, 4.03, 1.6]] }],
        isik: { w: [0.14547, 0.03066], wk: 0.00013, lk: [1.09306, 1.02811, 0.82772] },
        git: [{ oda: 'giyinme', ad: 'Giyinme odası', nokta: [5.3, 3.2, 0], bak: -175, film: 'yuru/banyo-giyinme' }],
        kareler: ['assets/kare/S57.jpg', 'assets/kare/S58.jpg'] }
    },
    {
      id: 'giyinme',
      no: '06',
      name: 'Giyinme Odası',
      x: 35, y: 61,
      summary: 'Ebeveyn süitine bağlı giyinme odası. İki yanda boydan dolaplar, ortada puf, yanda ışıklı makyaj masası.',
      specs: ['Boydan dolaplar', 'Işıklı vitrin rafı', 'Makyaj masası'],
      tur: { pano: 'assets/oda/giyinme', gece: true, bas: 140, kuzey: 90, yer: { x: 34.0, y: 56.7 },
        sahne: 'ebeveyn', konum: [5.0, 2.35, 1.5],
        lamba: [{ ad: 'Gizli ışık', yer: [[4.2, 1.9, 2.73]] }, { ad: 'Spotlar', yer: [[5.65, 1.05, 2.85]] }, { ad: 'Raf ışıkları', yer: [[6.86, 1.57, 1.9]] }, { ad: 'Ayna ışığı', yer: [[4.96, 0.05, 2.36]] }],
        isik: { w: [0.13485, 0.05119, 0.04246, 0.01888], wk: 0.00045, lk: [0.91123, 0.85708, 0.69002] },
        git: [{ oda: 'ebeveyn-suiti', ad: 'Yatak odası', nokta: [2.8, 3.05, 0], bak: -77, film: 'yuru/giyinme-ebeveyn' }, { oda: 'ebeveyn-banyo', ad: 'Banyo', nokta: [5.25, 3.75, 0], bak: 5, film: 'yuru/giyinme-banyo' }],
        kareler: ['assets/kare/S55.jpg', 'assets/kare/S53.jpg', 'assets/kare/S56.jpg'] }
    },
    {
      id: 'galeri-boslugu',
      no: '02',
      name: 'Galeri Boşluğu',
      x: 50, y: 36,
      summary: 'Zemin kat salonuna açılan galeri; iki katı görsel olarak birleştirir, avize aksı ve şömine bacasıyla mekânın dikey odağını oluşturur.',
      specs: ['Çift yükseklik', 'Avize aksı', 'Cam korkuluk'],
      tur: { pano: 'assets/oda/galeri', gece: true, bas: -88, kuzey: 90, yer: { x: 50, y: 41 },
        tv: [[-4.492, 2.337, -2.956], [-3.008, 2.337, -2.956], [-4.492, 2.337, -3.784]],
        sahne: 'zemin', konum: [-0.3, 0.1, 5.12],
        lamba: [{ ad: 'Gizli ışık', yer: [[-5.4, -1.2, 6.15]] }, { ad: 'Spotlar', yer: [[4.3, -0.75, 6.25]] }, { ad: 'Avize', yer: [[-3.72, 0.0, 4.2]] }, { ad: 'Hol lambaları', yer: [[4.95, 0.3, 4.7]] }],
        isik: { w: [0.0316, 0.05999, 0.0894, 0.00722], wk: 0.01643, lk: [0.36071, 0.33928, 0.27315] },
        git: [{ oda: 'giris-holu', ad: 'Aşağı in', nokta: [3.7, -0.55, 3.75], bak: -92, film: 'merdiven-in' }, { oda: 'ebeveyn-suiti', ad: 'Ebeveyn süiti', nokta: [0.65, -2.5, 4.3], bak: 200 }, { oda: 'ege-yatak', ad: 'Ege yatak odası', nokta: [-0.15, 2.55, 4.3], bak: -30 }, { oda: 'efe-yatak', ad: 'Efe yatak odası', nokta: [2.85, 2.55, 4.1], bak: 20 }],
        kareler: ['assets/kare/S12.jpg', 'assets/kare/S13.jpg', 'assets/kare/S14.jpg'] }
    },
    {
      id: 'ege-yatak',
      no: '03',
      name: 'Ege Yatak Odası',
      x: 66, y: 34,
      summary: 'Kuzeydoğu köşesinde, okuma köşesi ve gömme dolaplarıyla sakin bir çocuk odası. Sabah ışığını alan bahçe cephesi.',
      specs: ['Okuma köşesi', 'Gömme dolap', 'Paylaşımlı banyo'],
      tur: { pano: 'assets/oda/ege', gece: true, bas: -20, kuzey: 90, yer: { x: 65.1, y: 34.0 },
        tv: [[0.087, -1.197, 0.287], [-0.947, -1.197, 0.287], [0.087, -1.197, -0.287]],
        sahne: 'ege', konum: [2.75, 1.55, 1.5],
        lamba: [{ ad: 'Tavan ışıkları', yer: [[2.47, 3.72, 2.8]] }, { ad: 'Raf ışıkları', yer: [[5.06, 4.06, 1.68]] }, { ad: 'Televizyon arkası', yer: [[2.32, 0.32, 2.1]] }],
        isik: { w: [0.14781, 0.00225, 0.00657], wk: 0.00409, lk: [0.32509, 0.30577, 0.24617] },
        git: [{ oda: 'galeri-boslugu', ad: 'Üst hol', nokta: [5.05, 0.35, 0], bak: -105 }],
        kareler: ['assets/kare/S37.jpg', 'assets/kare/S38.jpg', 'assets/kare/S39.jpg', 'assets/kare/S40.jpg', 'assets/kare/S41.jpg'] }
    },
    {
      id: 'efe-yatak',
      no: '04',
      name: 'Efe Yatak Odası',
      x: 66, y: 62,
      summary: 'Sokak cephesine bakan, çalışma masası ve ahşap panel duvarıyla kompakt ve sıcak bir çocuk odası.',
      specs: ['Çalışma alanı', 'Ahşap panel duvar', 'Paylaşımlı banyo'],
      tur: { pano: 'assets/oda/efe', gece: true, bas: -35, kuzey: 0, yer: { x: 69.4, y: 66.6 },
        tv: [[-0.608, -1.697, 0.407], [-1.892, -1.697, 0.407], [-0.608, -1.697, -0.307]],
        sahne: 'efe', konum: [3.45, 1.95, 1.5],
        lamba: [{ ad: 'Tavan ışıkları', yer: [[1.4, 1.6, 3.1]] }, { ad: 'Raf ışıkları', yer: [[3.35, 3.84, 1.9]] }, { ad: 'Baş ucu lambaları', yer: [[0.97, 3.78, 1.6]] }, { ad: 'Ayna ışığı', yer: [[4.97, 0.03, 1.9]] }],
        isik: { w: [0.15844, 0.00411, 0.00048, 0.00962], wk: 0.00386, lk: [0.3866, 0.36363, 0.29275] },
        git: [{ oda: 'galeri-boslugu', ad: 'Üst hol', nokta: [0.7, 0.35, 0], bak: -105 }],
        kareler: ['assets/kare/S43.jpg', 'assets/kare/S44.jpg', 'assets/kare/S45.jpg', 'assets/kare/S46.jpg', 'assets/kare/S47.jpg'] }
    },
    {
      id: 'camasir',
      no: '05',
      name: 'Çamaşır Odası',
      x: 57, y: 60,
      summary: 'Yatak odalarına yakın konumlanan, mermer tezgâhlı ve kolonlu makine nişli servis odası; günlük işleri katın içinde çözer.',
      specs: ['Makine nişleri', 'Mermer tezgâh', 'Katta servis'],
      tur: {
        kareler: ['assets/kare/S60.jpg'] }
    }
  ]
};
