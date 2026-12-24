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
        // Fotoğraf videolardan geniştir. Videonun karesi, fotoğrafta tam olarak
        // bu büyütme ve merkezle bulunur (yüzde, büyütme).
        yakin: {
          drone:   { x: 50.12, y: 75.81, olcek: 1.3397 },
          fragman: { x: 48.11, y: 63.23, olcek: 1.3406 }
        },
        plan: true   // drone yükselişi ve kat planları bu villaya ait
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
      tur: { pano: 'assets/oda/salon', gece: true, bas: -70, kuzey: 90, yer: { x: 53.6, y: 37.6 },
        kareler: ['assets/kare/S10.jpg', 'assets/kare/S11.jpg', 'assets/kare/S12.jpg', 'assets/kare/S13.jpg', 'assets/kare/S14.jpg', 'assets/kare/S15.jpg'] }
    },
    {
      id: 'ada-mutfak',
      no: '02',
      name: 'Ada Mutfak & Yemek',
      x: 36, y: 55,
      summary: 'Mermer tezgâhlı mutfak adası ve sekiz kişilik yemek masası tek bir akışta birleşir. Kuzey terasla doğrudan bağlantılı, servis odaklı açık plan kurgu.',
      specs: ['Mermer ada tezgâh', '8 kişilik yemek alanı', 'Teras bağlantısı'],
      tur: { pano: 'assets/oda/mutfak', gece: true, bas: 120, kuzey: 90, yer: { x: 39.1, y: 49.3 },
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
        kareler: ['assets/kare/S07.jpg', 'assets/kare/S04.jpg', 'assets/kare/S05.jpg', 'assets/kare/S06.jpg', 'assets/kare/S08.jpg'] }
    },
    {
      id: 'misafir-suiti',
      no: '04',
      name: 'Misafir Süiti',
      x: 66, y: 34,
      summary: 'Bahçe cephesine yönlenen, kendi banyosu ve gömme dolabıyla bağımsız çalışan misafir süiti. Balıksırtı ahşap zemin ve yumuşak dolaylı aydınlatma.',
      specs: ['Özel banyo', 'Gömme dolap', 'Bahçe manzarası'],
      tur: { pano: 'assets/oda/misafir', gece: true, bas: -35, kuzey: 90, yer: { x: 65.4, y: 39.9 },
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
      summary: 'Batı kanadını boydan boya kaplayan ebeveyn süiti; serbest duran küvetli banyo, ayrı giyinme odası ve bahçeye bakan yatak nişiyle evin en mahrem bölümü.',
      specs: ['Serbest küvetli banyo', 'Giyinme odası', 'Bahçe cephesi'],
      tur: { pano: 'assets/oda/ebeveyn', gece: true, bas: 200, kuzey: 90, yer: { x: 38.2, y: 44.8 },
        kareler: ['assets/kare/S49.jpg', 'assets/kare/S50.jpg', 'assets/kare/S51.jpg', 'assets/kare/S52.jpg', 'assets/kare/S57.jpg', 'assets/kare/S58.jpg'] }
    },
    {
      id: 'giyinme',
      no: '06',
      name: 'Giyinme Odası',
      x: 35, y: 61,
      summary: 'Ebeveyn süitine bağlı giyinme odası. İki yanda boydan dolaplar, ortada puf, yanda ışıklı makyaj masası.',
      specs: ['Boydan dolaplar', 'Işıklı vitrin rafı', 'Makyaj masası'],
      tur: { pano: 'assets/oda/giyinme', gece: true, bas: 90, kuzey: 90, yer: { x: 34.6, y: 57.5 },
        kareler: ['assets/kare/S55.jpg', 'assets/kare/S53.jpg', 'assets/kare/S56.jpg'] }
    },
    {
      id: 'galeri-boslugu',
      no: '02',
      name: 'Galeri Boşluğu',
      x: 50, y: 36,
      summary: 'Zemin kat salonuna açılan galeri; iki katı görsel olarak birleştirir, avize aksı ve şömine bacasıyla mekânın dikey odağını oluşturur.',
      specs: ['Çift yükseklik', 'Avize aksı', 'Cam korkuluk'],
      tur: { pano: 'assets/oda/salon', gece: true, bas: -70, kuzey: 90, yer: { x: 53.6, y: 37.6 },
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
