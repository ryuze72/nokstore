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
];

export function getGuideBySlug(slug: string): SeoGuide | undefined {
  return SEO_GUIDES.find((g) => g.slug === slug);
}
