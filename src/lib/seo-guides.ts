export type SeoFaq = {
  q: string;
  a: string;
};

export type SeoSection = {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
};

export type SeoGuide = {
  slug: string;
  title: string;
  metaTitle: string;
  description: string;
  keywords: string[];
  publishedAt: string;
  updatedAt: string;
  readMinutes: number;
  category: string;
  excerpt: string;
  sections: SeoSection[];
  faqs: SeoFaq[];
};

export const SITE_URL = "https://nokosreceh.my.id";

export const SEO_GUIDES: SeoGuide[] = [
  {
    slug: "apa-itu-nokos",
    title: "Apa Itu Nokos? Pengertian, Fungsi, dan Cara Kerja Nomor Virtual OTP",
    metaTitle: "Apa Itu Nokos? Pengertian, Fungsi & Cara Kerja Nomor Virtual OTP | NokosReceh",
    description:
      "Pelajari apa itu nokos (nomor kosong), fungsi nomor virtual OTP untuk privasi WhatsApp, Telegram, Google, serta cara kerjanya secara aman dan instan di NokosReceh.",
    keywords: [
      "apa itu nokos",
      "pengertian nokos",
      "nomor kosong",
      "nomor virtual otp",
      "nokosreceh",
      "nokos murah",
    ],
    publishedAt: "2026-12-25",
    updatedAt: "2026-12-25",
    readMinutes: 4,
    category: "Dasar Nokos",
    excerpt:
      "Pahami arti istilah nokos (nomor kosong), manfaatnya untuk menjaga privasi nomor pribadi, serta bagaimana sistem penerima SMS OTP instan bekerja.",
    sections: [
      {
        heading: "Pengertian Nokos (Nomor Kosong)",
        paragraphs: [
          "Nokos adalah singkatan dari nomor kosong, yaitu nomor telepon virtual sementara yang dapat digunakan untuk menerima kode verifikasi SMS (OTP) secara online tanpa harus membeli kartu SIM fisik.",
          "Di Indonesia, layanan nokos banyak dicari oleh pengguna yang ingin menjaga privasi nomor pribadi, memisahkan akun bisnis dengan akun personal, atau melakukan pengujian aplikasi yang membutuhkan verifikasi SMS.",
        ],
      },
      {
        heading: "Fungsi dan Manfaat Utama Nomor Virtual OTP",
        paragraphs: [
          "Menggunakan nokos memberikan sejumlah keunggulan praktis dibandingkan mendaftarkan nomor pribadi ke berbagai situs dan aplikasi:",
        ],
        bullets: [
          "Melindungi privasi nomor HP utama dari spam SMS, telemarketing, maupun kebocoran data.",
          "Biaya jauh lebih hemat dibandingkan membeli kartu perdana baru untuk setiap kebutuhan verifikasi.",
          "Mendukung 400+ layanan global (WhatsApp, Telegram, Google, OpenAI, Discord, dan lainnya) dari 180+ negara.",
          "Proses instan 24 jam tanpa perlu registrasi kartu SIM fisik.",
        ],
      },
      {
        heading: "Bagaimana Cara Kerja Nokos di NokosReceh?",
        paragraphs: [
          "Di NokosReceh, seluruh proses berjalan otomatis. Setelah Anda memilih aplikasi dan negara tujuan, sistem langsung menyiapkan nomor virtual aktif yang terhubung ke penerima SMS cloud.",
          "Anda cukup menyalin nomor tersebut ke aplikasi yang ingin diverifikasi. Dalam hitungan detik, kode OTP akan muncul otomatis di halaman pesanan Anda. Jika kode OTP tidak masuk sebelum batas waktu habis, saldo Anda otomatis kembali 100% (auto-refund).",
        ],
      },
    ],
    faqs: [
      {
        q: "Apakah nokos bisa digunakan untuk menerima telepon?",
        a: "Umumnya nokos dirancang khusus untuk menerima pesan SMS OTP satu kali (one-time verification), bukan untuk panggilan suara jangka panjang.",
      },
      {
        q: "Berapa harga beli nokos di NokosReceh?",
        a: "Harga nokos sangat terjangkau mulai dari Rp1.000-an tergantung layanan dan negara yang dipilih. Anda bisa mengisi saldo via QRIS otomatis 24/7.",
      },
      {
        q: "Apakah saldo hangus jika OTP tidak masuk?",
        a: "Tidak. NokosReceh memberikan garansi auto-refund 100% apabila kode OTP tidak masuk atau pesanan dibatalkan sebelum OTP diterima.",
      },
    ],
  },
  {
    slug: "cara-beli-nokos-whatsapp-murah",
    title: "Cara Beli Nokos WhatsApp & Telegram Murah Otomatis via QRIS",
    metaTitle: "Cara Beli Nokos WhatsApp & Telegram Murah via QRIS 24 Jam | NokosReceh",
    description:
      "Panduan lengkap cara beli nokos WhatsApp dan Telegram murah di NokosReceh. Pembayaran QRIS otomatis 24/7, OTP masuk hitungan detik, garansi auto-refund 100%.",
    keywords: [
      "cara beli nokos",
      "beli nokos whatsapp murah",
      "nokos whatsapp",
      "nokos telegram",
      "beli nokos qris",
      "nokosreceh",
    ],
    publishedAt: "2026-12-25",
    updatedAt: "2026-12-25",
    readMinutes: 4,
    category: "Tutorial",
    excerpt:
      "Langkah demi langkah membeli nomor virtual OTP untuk WhatsApp dan Telegram mulai dari daftar akun, top up QRIS otomatis, hingga menerima kode verifikasi.",
    sections: [
      {
        heading: "Langkah 1: Daftar & Masuk Akun NokosReceh",
        paragraphs: [
          "Buka halaman utama nokosreceh.my.id lalu klik tombol Daftar Gratis. Anda hanya perlu membuat username dan kata sandi — tanpa verifikasi KTP atau formulir rumit.",
        ],
      },
      {
        heading: "Langkah 2: Top Up Saldo via QRIS Otomatis 24 Jam",
        paragraphs: [
          "Masuk ke menu Deposit / Top Up, pilih nominal yang diinginkan (mulai Rp1.000), lalu scan kode QRIS menggunakan aplikasi e-wallet atau mobile banking apa pun (DANA, GoPay, OVO, ShopeePay, BCA, BRI, Mandiri, dan lainnya).",
          "Begitu pembayaran berhasil, saldo otomatis masuk ke dompet akun Anda dalam hitungan detik tanpa perlu konfirmasi manual ke admin.",
        ],
      },
      {
        heading: "Langkah 3: Pilih Layanan (WhatsApp / Telegram) dan Negara",
        paragraphs: [
          "Pada menu Beli Nomor, pilih layanan WhatsApp atau Telegram, kemudian pilih negara tujuan (misalnya Indonesia, Filipina, Malaysia, Amerika Serikat, atau negara lainnya sesuai budget dan stok).",
          "Klik Beli, salin nomor virtual yang muncul, lalu tempelkan pada aplikasi WhatsApp atau Telegram Anda untuk meminta kode OTP.",
        ],
      },
      {
        heading: "Langkah 4: Terima Kode OTP & Selesai",
        paragraphs: [
          "Tunggu beberapa detik hingga kode 6 digit OTP tampil otomatis di panel pesanan NokosReceh. Masukkan kode tersebut ke aplikasi Anda dan akun siap digunakan.",
          "Apabila kode tidak kunjung masuk setelah waktu tunggu minimum, Anda dapat membatalkan pesanan dan saldo akan otomatis dikembalikan 100%.",
        ],
      },
    ],
    faqs: [
      {
        q: "Metode pembayaran apa saja yang didukung?",
        a: "NokosReceh mendukung QRIS otomatis 24 jam yang kompatibel dengan seluruh e-wallet (DANA, OVO, GoPay, ShopeePay, LinkAja) dan mobile banking di Indonesia.",
      },
      {
        q: "Apakah stok nokos Indonesia selalu tersedia?",
        a: "Stok diperbarui secara real-time dari beberapa server provider. Anda dapat memeriksa ketersediaan stok dan harga langsung di menu Cek Harga pada beranda NokosReceh.",
      },
    ],
  },
  {
    slug: "tips-nokos-aman-anti-ban",
    title: "Tips Menggunakan Nokos Agar Aman & Minim Risiko Terkena Ban",
    metaTitle: "Tips Nokos Aman & Anti-Ban untuk WhatsApp dan Telegram | NokosReceh",
    description:
      "Simak tips praktis menggunakan nokos WhatsApp dan Telegram agar akun lebih awet, aman, serta meminimalkan risiko pembatasan atau ban otomatis.",
    keywords: [
      "tips nokos anti ban",
      "nokos aman",
      "cara agar nokos tidak kena ban",
      "keamanan nomor virtual",
      "nokos whatsapp awet",
    ],
    publishedAt: "2026-12-25",
    updatedAt: "2026-12-25",
    readMinutes: 5,
    category: "Tips & Keamanan",
    excerpt:
      "Pelajari kebiasaan terbaik saat mengaktifkan akun baru dengan nomor virtual agar tidak memicu sistem deteksi spam otomatis dan akun tetap terlindungi.",
    sections: [
      {
        heading: "1. Aktifkan Verifikasi Dua Langkah (2FA / PIN)",
        paragraphs: [
          "Hal pertama yang wajib dilakukan tepat setelah kode OTP berhasil masuk adalah mengaktifkan Verifikasi Dua Langkah (Two-Step Verification) di pengaturan akun WhatsApp atau Telegram Anda.",
          "Dengan memasang PIN 6 digit dan email pemulihan, akun Anda terlindungi dari pengambilalihan apabila suatu saat nomor virtual didaur ulang oleh operator.",
        ],
      },
      {
        heading: "2. Hindari Aktivitas Agresif di 24–72 Jam Pertama",
        paragraphs: [
          "Akun baru sangat sensitif terhadap filter anti-spam otomatis. Hindari langsung mengirim pesan massal, bergabung ke banyak grup sekaligus, atau mengirim tautan ke orang yang belum menyimpan kontak Anda pada hari-hari pertama.",
        ],
        bullets: [
          "Lengkapi nama profil dan foto profil secara wajar.",
          "Lakukan percakapan natural terlebih dahulu dengan beberapa kontak yang saling menyimpan nomor.",
          "Gunakan aplikasi resmi (WhatsApp / WhatsApp Business / Telegram resmi) daripada aplikasi modifikasi.",
        ],
      },
      {
        heading: "3. Gunakan Jaringan & Perangkat yang Bersih",
        paragraphs: [
          "Hindari berpindah-pindah VPN secara ekstrem tepat saat proses registrasi OTP. Jika Anda menggunakan nomor negara tertentu, pastikan koneksi stabil dan tidak menggunakan perangkat yang sebelumnya sering terkena pembatasan akun.",
        ],
      },
    ],
    faqs: [
      {
        q: "Apakah mengaktifkan PIN 2FA wajib untuk akun nokos?",
        a: "Sangat disarankan. PIN 2FA mencegah pihak lain masuk ke akun Anda bahkan jika nomor virtual tersebut sudah berakhir masa sewanya.",
      },
      {
        q: "Apakah aplikasi resmi berpengaruh terhadap keawetan akun?",
        a: "Ya, aplikasi resmi jauh lebih aman dan memiliki risiko pembatasan lebih rendah dibandingkan klien tidak resmi.",
      },
    ],
  },
  {
    slug: "perbedaan-nokos-dan-nomor-pribadi",
    title: "Perbedaan Nokos (Nomor Virtual OTP) vs Kartu SIM Pribadi: Mana Lebih Untung?",
    metaTitle: "Perbedaan Nokos vs Kartu SIM Pribadi: Kelebihan & Kegunaan | NokosReceh",
    description:
      "Bandingkan nokos (nomor virtual OTP) dengan kartu SIM fisik pribadi dari sisi harga, privasi, kecepatan aktivasi, dan skenario penggunaan terbaik.",
    keywords: [
      "perbedaan nokos dan sim card",
      "kelebihan nokos",
      "nomor virtual vs nomor pribadi",
      "beli nokos murah",
      "nokosreceh",
    ],
    publishedAt: "2026-12-25",
    updatedAt: "2026-12-25",
    readMinutes: 4,
    category: "Perbandingan",
    excerpt:
      "Kapan sebaiknya memakai nokos dan kapan harus memakai kartu SIM fisik? Simak perbandingan lengkap biaya, privasi, dan fleksibilitas keduanya.",
    sections: [
      {
        heading: "Perbandingan Biaya & Kemudahan",
        paragraphs: [
          "Membeli kartu SIM fisik baru biasanya membutuhkan biaya puluhan ribu rupiah, waktu pergi ke konter, serta kuota registrasi NIK yang terbatas.",
          "Sebaliknya, nokos dapat dibeli secara online dalam hitungan detik mulai dari Rp1.000-an tanpa harus keluar rumah dan tanpa mengganti kartu di HP Anda.",
        ],
      },
      {
        heading: "Privasi & Keamanan Data",
        paragraphs: [
          "Nomor pribadi Anda sering terhubung ke mobile banking, e-wallet, dan akun penting lainnya. Memakai nokos untuk mendaftar layanan sekunder, forum, atau akun testing membantu menjaga nomor utama tetap bersih dari spam.",
        ],
      },
      {
        heading: "Kapan Harus Memilih Nomor Pribadi vs Nokos?",
        paragraphs: [
          "Gunakan kartu SIM pribadi untuk akun perbankan, pemerintahan, dan akun utama jangka panjang yang membutuhkan pemulihan SMS berulang di masa depan.",
          "Gunakan nokos dari NokosReceh untuk kebutuhan verifikasi OTP cepat, pemisahan akun kerja/komunitas, testing aplikasi developer, dan menjaga privasi digital harian.",
        ],
      },
    ],
    faqs: [
      {
        q: "Apakah nokos cocok untuk akun m-banking?",
        a: "Tidak. Untuk akun perbankan dan finansial penting, selalu gunakan nomor kartu SIM pribadi yang terdaftar atas nama Anda sendiri.",
      },
      {
        q: "Bisakah beli banyak nokos sekaligus untuk kebutuhan bisnis atau testing?",
        a: "Bisa. Anda cukup mengisi saldo QRIS di NokosReceh dan memesan nomor virtual satu per satu secara instan kapan saja dibutuhkan.",
      },
    ],
  },
  {
    slug: "website-beli-nokos-murah-terpercaya",
    title: "NokosReceh: Website Beli Nokos Murah & Terpercaya Otomatis QRIS 24 Jam",
    metaTitle: "Website Beli Nokos Murah & Terpercaya 24 Jam (QRIS) — NokosReceh",
    description:
      "Cari website beli nokos murah, cepat, dan terpercaya? Kenali NokosReceh (nokosreceh.my.id) — layanan nokos receh mulai Rp1.000 via QRIS otomatis 24/7 & auto-refund 100%.",
    keywords: [
      "nokos murah",
      "nokosreceh",
      "nokos receh",
      "web beli nokos murah",
      "website nokos terpercaya",
      "beli nokos termurah",
      "jasa otp murah",
    ],
    publishedAt: "2026-12-25",
    updatedAt: "2026-12-25",
    readMinutes: 4,
    category: "Rekomendasi",
    excerpt:
      "Alasan mengapa NokosReceh menjadi pilihan utama untuk beli nokos murah di Indonesia: deposit mulai Rp1.000 via QRIS, stok 180+ negara, dan garansi auto-refund 100%.",
    sections: [
      {
        heading: "Ciri Website Beli Nokos Murah yang Aman & Terpercaya",
        paragraphs: [
          "Saat mencari layanan nokos murah di internet, banyak pengguna khawatir saldo hilang jika OTP gagal masuk atau harus menunggu admin membalas chat berjam-jam.",
          "Website nokos yang terpercaya wajib memiliki sistem otomatis 24 jam, transparansi harga sebelum membeli, riwayat transaksi yang jelas, serta kebijakan auto-refund 100% apabila SMS OTP tidak diterima.",
        ],
      },
      {
        heading: "Keunggulan NokosReceh (nokosreceh.my.id)",
        paragraphs: [
          "NokosReceh dirancang khusus untuk pengguna Indonesia yang menginginkan pengalaman beli nokos murah tanpa ribet:",
        ],
        bullets: [
          "Minimal top up super ringan mulai Rp1.000 lewat QRIS otomatis 24/7 (DANA, GoPay, OVO, ShopeePay, m-Banking).",
          "Harga transparan dan bersaing untuk 400+ aplikasi seperti WhatsApp, Telegram, Gmail, OpenAI, TikTok, Instagram, Discord, hingga Shopee.",
          "Dukungan 180+ negara termasuk Indonesia (+62), Filipina, Malaysia, Vietnam, hingga Amerika Serikat.",
          "Garansi auto-refund 100% otomatis kembali ke saldo jika OTP tidak masuk.",
        ],
      },
    ],
    faqs: [
      {
        q: "Apakah NokosReceh melayani pembelian 24 jam nonstop?",
        a: "Ya, seluruh proses deposit QRIS, pembelian nomor virtual, hingga penerimaan kode OTP di NokosReceh berjalan otomatis 24 jam sehari.",
      },
      {
        q: "Apakah harus deposit besar untuk mulai beli nokos?",
        a: "Tidak. Anda bisa mulai top up saldo di NokosReceh mulai dari Rp1.000 saja.",
      },
    ],
  },
  {
    slug: "nokos-indonesia-vs-luar-negeri",
    title: "Nokos Indonesia (+62) vs Nokos Luar Negeri: Mana Lebih Murah & Cepat?",
    metaTitle: "Nokos Indonesia (+62) vs Nokos Luar Negeri: Perbandingan Harga & OTP | NokosReceh",
    description:
      "Bingung pilih nokos Indonesia (+62) atau nokos luar negeri (Filipina, Malaysia, AS)? Simak perbandingan harga, kecepatan OTP, dan rekomendasinya di NokosReceh.",
    keywords: [
      "nokos indonesia",
      "nokos +62",
      "nokos luar negeri",
      "nokos murah",
      "beli nokos indonesia",
      "nokosreceh",
    ],
    publishedAt: "2026-12-25",
    updatedAt: "2026-12-25",
    readMinutes: 4,
    category: "Perbandingan",
    excerpt:
      "Perbandingan lengkap antara nokos Indonesia (+62) dan nokos luar negeri dari segi harga, ketersediaan stok, dan kecocokan dengan aplikasi target.",
    sections: [
      {
        heading: "Kelebihan Nokos Indonesia (+62)",
        paragraphs: [
          "Nokos Indonesia (+62) terasa lebih natural untuk komunikasi dengan pelanggan lokal maupun registrasi layanan khusus Indonesia seperti Shopee atau marketplace lokal.",
          "Karena permintaan nokos Indonesia sangat tinggi, stoknya cepat bergerak dan harganya biasanya sedikit lebih tinggi dibanding beberapa negara Asia Tenggara lainnya.",
        ],
      },
      {
        heading: "Kelebihan Nokos Luar Negeri (Filipina, Malaysia, AS, dll.)",
        paragraphs: [
          "Untuk aplikasi global seperti Telegram, Discord, OpenAI, Gmail, atau TikTok, nokos luar negeri sering kali menawarkan harga jauh lebih murah dengan stok sangat melimpah.",
          "Di NokosReceh, Anda dapat membandingkan harga seluruh negara secara real-time sebelum membeli agar selalu mendapatkan harga termurah.",
        ],
      },
    ],
    faqs: [
      {
        q: "Apakah nokos luar negeri bisa dipakai dari Indonesia tanpa VPN?",
        a: "Pada sebagian besar aplikasi seperti WhatsApp, Telegram, Discord, dan Gmail, Anda cukup memilih kode negara yang sesuai dengan nomor virtual tanpa perlu VPN khusus.",
      },
    ],
  },
  {
    slug: "cara-top-up-nokos-pakai-qris",
    title: "Cara Top Up Saldo Nokos Pakai QRIS (DANA, GoPay, OVO, ShopeePay) 24 Jam",
    metaTitle: "Cara Beli & Top Up Nokos Pakai QRIS (DANA, GoPay, OVO) | NokosReceh",
    description:
      "Panduan cepat top up saldo nokos menggunakan QRIS dari DANA, GoPay, OVO, ShopeePay, atau mobile banking di NokosReceh. Saldo masuk otomatis dalam hitungan detik.",
    keywords: [
      "nokos qris",
      "beli nokos pakai dana",
      "beli nokos pakai gopay",
      "top up nokos murah",
      "nokos 1000",
      "nokosreceh",
    ],
    publishedAt: "2026-12-25",
    updatedAt: "2026-12-25",
    readMinutes: 3,
    category: "Tutorial",
    excerpt:
      "Cara isi saldo NokosReceh mulai Rp1.000 memakai QRIS dari e-wallet maupun bank apa saja dengan proses verifikasi otomatis tanpa chat admin.",
    sections: [
      {
        heading: "Langkah Isi Saldo QRIS Otomatis di NokosReceh",
        paragraphs: [
          "NokosReceh menggunakan gateway QRIS otomatis sehingga Anda tidak perlu mengirim bukti transfer secara manual:",
        ],
        bullets: [
          "Login ke akun Anda di nokosreceh.my.id lalu buka menu Top Up / Deposit.",
          "Pilih nominal deposit (tersedia mulai Rp1.000, Rp5.000, Rp10.000, hingga Rp100.000+).",
          "Scan atau simpan gambar QRIS lalu bayar lewat DANA, GoPay, OVO, ShopeePay, LinkAja, SeaBank, BCA, BRI, Mandiri, atau BNI.",
          "Dalam 3–10 detik setelah pembayaran berhasil, saldo otomatis masuk ke akun Anda dan siap dipakai membeli nokos.",
        ],
      },
    ],
    faqs: [
      {
        q: "Apakah bisa beli nokos pakai DANA tanpa upgrade Premium?",
        a: "Selama akun e-wallet atau m-banking Anda mendukung pembayaran scan QRIS, Anda dapat langsung melakukan deposit di NokosReceh.",
      },
    ],
  },
  {
    slug: "solusi-otp-nokos-tidak-masuk",
    title: "Solusi Kode OTP Nokos Tidak Masuk & Cara Auto-Refund 100%",
    metaTitle: "Kode OTP Nokos Tidak Masuk? Ini Solusi & Cara Auto-Refund 100% | NokosReceh",
    description:
      "Kode SMS OTP nokos belum masuk? Pelajari penyebab umum OTP tertunda, tips memilih server/negara yang lancar, dan cara klaim auto-refund 100% di NokosReceh.",
    keywords: [
      "otp nokos tidak masuk",
      "refund nokos",
      "cara batal nokos",
      "nokos auto refund",
      "nokosreceh",
    ],
    publishedAt: "2026-12-25",
    updatedAt: "2026-12-25",
    readMinutes: 4,
    category: "Bantuan",
    excerpt:
      "Jangan panik jika SMS OTP belum masuk. Ketahui langkah cepat mengecek kode negara, mengganti server, dan mendapatkan auto-refund 100% ke saldo Anda.",
    sections: [
      {
        heading: "Penyebab Umum Kode OTP Belum Masuk",
        paragraphs: [
          "Kadang jaringan operator tujuan sedang padat atau aplikasi target menunda pengiriman SMS. Pastikan hal-hal berikut sudah benar:",
        ],
        bullets: [
          "Kode negara (+62, +63, +1, dll.) sudah sesuai dan tidak ditulis ganda saat menempel nomor.",
          "Anda memilih opsi verifikasi lewat SMS (bukan panggilan telepon) pada aplikasi tujuan.",
          "Tunggu minimal 1–2 menit karena beberapa layanan membutuhkan jeda pengiriman SMS.",
        ],
      },
      {
        heading: "Cara Batalkan Pesanan & Auto-Refund 100%",
        paragraphs: [
          "Jika OTP tetap belum masuk setelah jendela tunggu pembatalan selesai, cukup klik tombol Batal di panel pesanan aktif NokosReceh. Saldo akan otomatis kembali 100% ke dompet akun Anda tanpa potongan, dan Anda bisa langsung mencoba nomor atau server lain.",
        ],
      },
    ],
    faqs: [
      {
        q: "Apakah ada biaya potongan saat membatalkan order yang belum menerima OTP?",
        a: "Tidak ada potongan sama sekali. Saldo dikembalikan 100% utuh ke dompet akun NokosReceh Anda.",
      },
    ],
  },
  {
    slug: "nokos",
    title: "Nokos: Pengertian, Harga, dan Tempat Beli Nokos Terpercaya",
    metaTitle: "Nokos Murah & Terpercaya — Beli Nomor Kosong OTP Instan | NokosReceh",
    description: "Cari nokos? Beli nomor kosong OTP instan untuk WhatsApp, Telegram, Google dan 400+ layanan mulai Rp 140. Top up QRIS 24 jam, auto-refund 100%.",
    keywords: ["nokos", "nokos murah", "beli nokos", "nokos terpercaya", "nomor kosong", "nokosreceh"],
    publishedAt: "2026-12-26",
    updatedAt: "2026-12-26",
    readMinutes: 3,
    category: "Dasar Nokos",
    excerpt: "Panduan lengkap tentang nokos: apa itu, berapa harganya, dan bagaimana memilih penyedia yang aman.",
    sections: [
      { heading: "Apa Itu Nokos?", paragraphs: ["Nokos adalah singkatan dari nomor kosong, yaitu nomor telepon virtual sementara untuk menerima SMS verifikasi (OTP) tanpa kartu SIM fisik.", "Layanan ini populer di Indonesia untuk menjaga privasi nomor pribadi dan memisahkan akun bisnis dari akun personal."] },
      { heading: "Berapa Harga Nokos?", paragraphs: ["Harga nokos berbeda untuk tiap aplikasi dan negara. Di NokosReceh harga bergerak real-time dan dapat dicek langsung di halaman utama."], bullets: ["Shopee mulai Rp 140", "Google/Gmail mulai Rp 200", "OpenAI/ChatGPT mulai Rp 551", "Telegram mulai Rp 1.580", "WhatsApp Indonesia (+62) mulai Rp 3.108"] },
      { heading: "Ciri Penyedia Nokos Terpercaya", paragraphs: ["Pilih penyedia dengan harga transparan, stok terlihat, pembayaran otomatis, dan garansi refund jika OTP tidak masuk."], bullets: ["Harga dan stok tampil sebelum membeli", "Top up otomatis via QRIS", "Auto-refund 100% jika OTP tidak masuk", "Riwayat pesanan lengkap"] },
    ],
    faqs: [
      { q: "Apakah nokos legal?", a: "Nomor virtual adalah layanan penerima SMS. Gunakan hanya untuk kebutuhan yang sah dan patuhi aturan setiap aplikasi." },
    ],
  },
  {
    slug: "nokos-murah",
    title: "Nokos Murah Mulai Rp 140: Cara Dapat Harga Termurah",
    metaTitle: "Nokos Murah Mulai Rp 140 — Harga Termurah Hari Ini | NokosReceh",
    description: "Nokos murah mulai Rp 140 untuk Shopee, Rp 200 Google. Tips memilih provider Hemat, Express, atau Prioritas dan hemat biaya OTP tiap hari.",
    keywords: ["nokos murah", "nokos termurah", "harga nokos", "nomor otp murah", "nokosreceh"],
    publishedAt: "2026-12-26",
    updatedAt: "2026-12-26",
    readMinutes: 3,
    category: "Harga",
    excerpt: "Cara mendapatkan nokos termurah tanpa mengorbankan kecepatan OTP.",
    sections: [
      { heading: "Kenapa Harga Nokos Berbeda-beda?", paragraphs: ["Harga dipengaruhi aplikasi tujuan, negara, stok, dan kecepatan provider. Layanan umum seperti Shopee atau Google biasanya paling murah."] },
      { heading: "Tips Hemat Beli Nokos", paragraphs: ["Bandingkan beberapa negara dan provider sebelum membeli."], bullets: ["Gunakan provider Hemat untuk aplikasi yang tidak mendesak", "Pakai Express/Prioritas bila butuh OTP cepat", "Manfaatkan promo: deposit minimal Rp 10.000 dapat 1x nokos gratis selama event", "Top up kecil mulai Rp 1.000 lewat QRIS"] },
      { heading: "Aman Karena Ada Auto-Refund", paragraphs: ["Jika OTP tidak masuk, saldo kembali 100% sehingga risiko rugi hampir nol."] },
    ],
    faqs: [
      { q: "Berapa minimal top up?", a: "Mulai Rp 1.000 lewat QRIS otomatis 24 jam." },
    ],
  },
  {
    slug: "nomor-virtual",
    title: "Nomor Virtual: Fungsi, Cara Pakai, dan Rekomendasi Layanan",
    metaTitle: "Nomor Virtual OTP Indonesia & Luar Negeri 180+ Negara | NokosReceh",
    description: "Beli nomor virtual untuk verifikasi SMS WhatsApp, Telegram, Google. Tersedia 180+ negara, instan 24 jam, harga mulai Rp 140. Pelajari cara pakainya.",
    keywords: ["nomor virtual", "nomor virtual indonesia", "nomor virtual otp", "beli nomor virtual", "nomor sementara", "nokosreceh"],
    publishedAt: "2026-12-26",
    updatedAt: "2026-12-26",
    readMinutes: 3,
    category: "Dasar Nokos",
    excerpt: "Nomor virtual untuk menerima SMS OTP: fungsi, cara kerja, dan cara membelinya.",
    sections: [
      { heading: "Apa Itu Nomor Virtual?", paragraphs: ["Nomor virtual adalah nomor telepon berbasis internet yang bisa menerima SMS tanpa SIM card. Sering dipakai untuk verifikasi akun dan menjaga privasi."] },
      { heading: "Cara Pakai Nomor Virtual di NokosReceh", paragraphs: ["Prosesnya hanya beberapa langkah dan sepenuhnya otomatis."], bullets: ["Daftar atau login di nokosreceh.my.id", "Top up saldo via QRIS", "Pilih aplikasi dan negara", "Salin nomor, minta kode di aplikasi tujuan", "Kode OTP muncul otomatis di halaman pesanan"] },
      { heading: "Pilihan Negara", paragraphs: ["Tersedia 180+ negara termasuk Indonesia (+62), dengan stok jutaan nomor."] },
    ],
    faqs: [
      { q: "Apakah nomor virtual bisa untuk telepon?", a: "Layanan ini khusus menerima SMS OTP, bukan panggilan telepon." },
    ],
  },
  {
    slug: "nomor-virtual-whatsapp",
    title: "Nomor Virtual WhatsApp: Cara Verifikasi Tanpa SIM",
    metaTitle: "Nomor Virtual WhatsApp Indonesia +62 — Verifikasi OTP Instan | NokosReceh",
    description: "Beli nomor virtual WhatsApp Indonesia (+62) untuk verifikasi OTP instan. Stok jutaan, auto-refund 100%, bayar QRIS. Panduan lengkap anti gagal.",
    keywords: ["nomor virtual whatsapp", "nokos whatsapp", "nomor wa virtual", "beli nomor whatsapp", "otp whatsapp", "nokosreceh"],
    publishedAt: "2026-12-26",
    updatedAt: "2026-12-26",
    readMinutes: 3,
    category: "Aplikasi",
    excerpt: "Cara memakai nomor virtual untuk verifikasi WhatsApp, termasuk WhatsApp Business.",
    sections: [
      { heading: "Kenapa Pakai Nomor Virtual untuk WhatsApp?", paragraphs: ["Berguna untuk akun kedua, WhatsApp Business, atau menjaga nomor pribadi tetap privat."] },
      { heading: "Langkah Verifikasi WhatsApp", paragraphs: ["Ikuti urutan berikut agar OTP masuk."], bullets: ["Pilih WhatsApp dan negara Indonesia (+62)", "Salin nomor tanpa menambah kode negara ganda", "Pilih verifikasi lewat SMS", "Tunggu kode muncul di NokosReceh, lalu masukkan ke WhatsApp"] },
      { heading: "Tips Agar Akun Aman", paragraphs: ["Gunakan nomor segar, jangan meminta kode berulang kali dalam waktu singkat, dan simpan cadangan akun."] },
    ],
    faqs: [
      { q: "Berapa harga nokos WhatsApp?", a: "WhatsApp Indonesia mulai sekitar Rp 3.108, harga dapat berubah mengikuti stok." },
    ],
  },
  {
    slug: "jual-nokos-telegram",
    title: "Nokos Telegram: Beli Nomor OTP Telegram Murah",
    metaTitle: "Nokos Telegram Murah — Beli Nomor OTP Telegram Instan | NokosReceh",
    description: "Beli nokos Telegram mulai Rp 1.580. Nomor OTP instan, banyak negara, QRIS 24 jam, auto-refund bila kode tidak masuk.",
    keywords: ["nokos telegram", "nomor telegram virtual", "beli nomor telegram", "otp telegram", "nokosreceh"],
    publishedAt: "2026-12-26",
    updatedAt: "2026-12-26",
    readMinutes: 3,
    category: "Aplikasi",
    excerpt: "Panduan membeli dan memakai nokos untuk Telegram.",
    sections: [
      { heading: "Nokos untuk Telegram", paragraphs: ["Telegram mewajibkan nomor telepon untuk mendaftar. Nokos memungkinkan Anda membuat akun tanpa membagikan nomor pribadi."] },
      { heading: "Cara Beli", paragraphs: ["Pilih Telegram di tab Beli Nomor, pilih negara, lalu tunggu OTP muncul otomatis."], bullets: ["Harga mulai Rp 1.580", "Pembayaran QRIS otomatis", "Refund 100% jika OTP gagal"] },
    ],
    faqs: [
      { q: "Apakah akun Telegram aman?", a: "Simpan sesi login dan aktifkan verifikasi dua langkah agar akun tidak hilang." },
    ],
  },
  {
    slug: "terima-sms-online",
    title: "Terima SMS Online: Cara Menerima Kode OTP Tanpa SIM",
    metaTitle: "Terima SMS Online & Kode OTP Instan Tanpa SIM | NokosReceh",
    description: "Terima SMS online untuk kode OTP tanpa kartu SIM. Pilih aplikasi dan negara, kode muncul otomatis. Mulai Rp 140, bayar QRIS.",
    keywords: ["terima sms online", "sms online", "terima otp online", "sewa nomor otp", "nomor otp", "nokosreceh"],
    publishedAt: "2026-12-26",
    updatedAt: "2026-12-26",
    readMinutes: 3,
    category: "Dasar Nokos",
    excerpt: "Cara menerima SMS online yang aman, cepat, dan murah.",
    sections: [
      { heading: "Bagaimana Terima SMS Online Bekerja?", paragraphs: ["Nomor virtual terhubung ke sistem penerima SMS di cloud. Pesan yang masuk langsung tampil di akun Anda."] },
      { heading: "Pilih Layanan yang Berbayar, Bukan Gratis", paragraphs: ["Nomor gratis publik dipakai banyak orang sehingga OTP sering gagal atau sudah terpakai. Nomor berbayar bersifat privat dan lebih andal."], bullets: ["Nomor eksklusif untuk satu pesanan", "Garansi refund", "Dukungan 400+ layanan"] },
    ],
    faqs: [
      { q: "Apakah ada nomor gratis?", a: "Ada, tetapi tidak dapat diandalkan. Nokos berbayar jauh lebih stabil." },
    ],
  },
  {
    slug: "nokos-receh-vs-nokos-murah",
    title: "NokosReceh: Review Platform Nokos Murah Indonesia",
    metaTitle: "NokosReceh — Review Website Nokos Murah & Terpercaya",
    description: "Review NokosReceh: fitur, harga, metode bayar QRIS, garansi auto-refund, dan tampilan iOS Liquid Glass. Cari 'nokosreceh' di Google.",
    keywords: ["nokosreceh", "nokos receh", "review nokosreceh", "website nokos murah", "nokosreceh.my.id"],
    publishedAt: "2026-12-26",
    updatedAt: "2026-12-26",
    readMinutes: 3,
    category: "Brand",
    excerpt: "Mengenal NokosReceh: platform nokos dan nomor virtual OTP dengan harga receh.",
    sections: [
      { heading: "Apa Itu NokosReceh?", paragraphs: ["NokosReceh (nokosreceh.my.id) adalah platform nomor virtual OTP dengan 400+ layanan dan 180+ negara, harga mulai Rp 140."] },
      { heading: "Fitur Unggulan", paragraphs: ["Berikut hal yang membedakan NokosReceh."], bullets: ["Top up QRIS otomatis 24/7 mulai Rp 1.000", "Auto-refund 100%", "Tampilan iOS Liquid Glass, mode terang dan gelap", "Program referral dan event nokos gratis"] },
      { heading: "Cara Menemukan Kami", paragraphs: ["Ketik nokosreceh di Google atau buka langsung nokosreceh.my.id."] },
    ],
    faqs: [
      { q: "Apakah NokosReceh sama dengan nokos murah?", a: "NokosReceh adalah brand yang fokus pada harga nokos murah dengan layanan otomatis dan garansi refund." },
    ],
  },
];

export function getGuideBySlug(slug: string): SeoGuide | undefined {
  return SEO_GUIDES.find((g) => g.slug === slug);
}
