export type ServiceLanding = {
  slug: string;
  serviceName: string;
  shortName: string;
  headline: string;
  metaTitle: string;
  description: string;
  keywords: string[];
  startingPriceRp: number;
  countriesSample: string[];
  benefits: string[];
  steps: string[];
  faqs: { q: string; a: string }[];
};

export const SITE_URL = "https://nokosreceh.my.id";

export const SEO_SERVICES: ServiceLanding[] = [
  {
    slug: "whatsapp",
    serviceName: "WhatsApp",
    shortName: "WA",
    headline: "Beli Nokos WhatsApp (WA) Murah — OTP Instan 24 Jam",
    metaTitle: "Beli Nokos WhatsApp (WA) Murah & Instan via QRIS | NokosReceh",
    description:
      "Beli nokos WhatsApp murah mulai Rp1.000-an di NokosReceh. Nomor virtual WA Indonesia & 180+ negara, OTP masuk instan, pembayaran QRIS otomatis 24/7, garansi auto-refund 100%.",
    keywords: [
      "nokos whatsapp",
      "beli nokos wa murah",
      "nokos wa indonesia",
      "nomor virtual whatsapp",
      "nokosreceh",
    ],
    startingPriceRp: 2500,
    countriesSample: ["Indonesia (+62)", "Filipina (+63)", "Malaysia (+60)", "Vietnam (+84)", "Amerika Serikat (+1)"],
    benefits: [
      "Cocok untuk WhatsApp personal maupun WhatsApp Business tanpa beli kartu SIM fisik.",
      "Pilihan server dan operator beragam dari 180+ negara dengan stok real-time.",
      "Garansi auto-refund 100% otomatis ke saldo jika kode OTP WA tidak masuk.",
    ],
    steps: [
      "Daftar gratis dan isi saldo mulai Rp1.000 via QRIS otomatis 24 jam di NokosReceh.",
      "Pilih layanan WhatsApp lalu pilih negara sesuai kebutuhan dan harga.",
      "Salin nomor virtual ke aplikasi WhatsApp, tunggu beberapa detik, dan masukkan kode 6 digit OTP.",
    ],
    faqs: [
      {
        q: "Apakah nokos WhatsApp di NokosReceh bisa untuk WhatsApp Business?",
        a: "Ya, nomor virtual dari NokosReceh dapat digunakan untuk verifikasi OTP WhatsApp reguler maupun WhatsApp Business.",
      },
      {
        q: "Bagaimana agar akun WA dari nokos tidak mudah terkena ban?",
        a: "Gunakan aplikasi WhatsApp resmi, segera aktifkan Verifikasi Dua Langkah (PIN 2FA), dan hindari mengirim pesan massal pada 24–72 jam pertama.",
      },
    ],
  },
  {
    slug: "telegram",
    serviceName: "Telegram",
    shortName: "Telegram",
    headline: "Beli Nokos Telegram Murah — Nomor Virtual OTP Instan",
    metaTitle: "Beli Nokos Telegram Murah Otomatis QRIS 24 Jam | NokosReceh",
    description:
      "Beli nokos Telegram murah di NokosReceh untuk verifikasi akun Telegram tanpa nomor pribadi. Tersedia Indonesia & 180+ negara, QRIS otomatis, auto-refund 100%.",
    keywords: [
      "nokos telegram",
      "beli nokos telegram murah",
      "nomor virtual telegram",
      "otp telegram instan",
      "nokosreceh",
    ],
    startingPriceRp: 3000,
    countriesSample: ["Indonesia (+62)", "Rusia (+7)", "Filipina (+63)", "Amerika Serikat (+1)", "Inggris (+44)"],
    benefits: [
      "Jaga privasi nomor utama saat bergabung di grup, channel, atau bot Telegram.",
      "Kode OTP Telegram masuk cepat dan tampil otomatis di panel pesanan.",
      "Auto-refund 100% apabila kode SMS tidak diterima.",
    ],
    steps: [
      "Login ke NokosReceh dan top up saldo via QRIS otomatis 24/7.",
      "Pilih layanan Telegram dan negara yang memiliki stok aktif.",
      "Masukkan nomor virtual di aplikasi Telegram, lalu salin kode OTP yang muncul.",
    ],
    faqs: [
      {
        q: "Apakah aman memakai nokos untuk Telegram?",
        a: "Aman jika Anda langsung mengaktifkan Two-Step Verification (Cloud Password) di pengaturan Telegram setelah berhasil masuk.",
      },
    ],
  },
  {
    slug: "google-gmail",
    serviceName: "Google / Gmail",
    shortName: "Gmail",
    headline: "Beli Nokos Google & Gmail Murah — Verifikasi OTP Instan",
    metaTitle: "Beli Nokos Google & Gmail Murah via QRIS 24/7 | NokosReceh",
    description:
      "Verifikasi akun Google, Gmail, dan YouTube dengan nokos murah di NokosReceh. Nomor virtual 180+ negara, pembayaran QRIS otomatis, garansi auto-refund 100%.",
    keywords: [
      "nokos gmail",
      "nokos google",
      "beli nomor virtual gmail",
      "otp google murah",
      "nokosreceh",
    ],
    startingPriceRp: 1500,
    countriesSample: ["Indonesia (+62)", "Malaysia (+60)", "Filipina (+63)", "India (+91)", "Amerika Serikat (+1)"],
    benefits: [
      "Praktis untuk verifikasi pembuatan akun Google/Gmail baru tanpa batas nomor HP pribadi.",
      "Harga hemat mulai ribuan rupiah dengan pembayaran QRIS instan.",
      "Saldo kembali otomatis jika SMS verifikasi Google tidak masuk.",
    ],
    steps: [
      "Isi saldo NokosReceh lewat QRIS (DANA, GoPay, OVO, ShopeePay, m-Banking).",
      "Pilih layanan Google / Gmail dan negara pilihan Anda.",
      "Gunakan nomor virtual pada halaman verifikasi Google lalu masukkan kode OTP.",
    ],
    faqs: [
      {
        q: "Apakah setelah verifikasi Gmail nomor bisa dilepas?",
        a: "Ya, setelah akun aktif Anda dapat menambahkan email pemulihan dan Authenticator App di pengaturan keamanan Google.",
      },
    ],
  },
  {
    slug: "openai-chatgpt",
    serviceName: "OpenAI / ChatGPT",
    shortName: "OpenAI",
    headline: "Beli Nokos OpenAI & ChatGPT — Nomor Virtual OTP Instan",
    metaTitle: "Beli Nokos OpenAI & ChatGPT Murah Otomatis | NokosReceh",
    description:
      "Butuh nomor virtual untuk verifikasi OpenAI / ChatGPT? Beli nokos OpenAI murah di NokosReceh dengan QRIS otomatis 24 jam dan garansi auto-refund 100%.",
    keywords: [
      "nokos openai",
      "nokos chatgpt",
      "nomor virtual chatgpt",
      "otp openai murah",
      "nokosreceh",
    ],
    startingPriceRp: 2000,
    countriesSample: ["Indonesia (+62)", "Amerika Serikat (+1)", "Inggris (+44)", "Singapura (+65)", "Belanda (+31)"],
    benefits: [
      "Mendukung verifikasi SMS untuk akun OpenAI, ChatGPT, dan API developer.",
      "Pilihan negara luas termasuk AS, Inggris, Singapura, dan Indonesia.",
      "Auto-refund 100% bila SMS tidak diterima.",
    ],
    steps: [
      "Masuk akun NokosReceh dan lakukan deposit QRIS mulai Rp1.000.",
      "Pilih layanan OpenAI / ChatGPT dan negara yang didukung.",
      "Masukkan nomor virtual di halaman verifikasi OpenAI dan terima OTP secara instan.",
    ],
    faqs: [
      {
        q: "Negara mana yang direkomendasikan untuk OpenAI?",
        a: "Indonesia, Amerika Serikat, Inggris, dan Singapura umumnya memiliki tingkat keberhasilan OTP tinggi untuk OpenAI.",
      },
    ],
  },
  {
    slug: "tiktok",
    serviceName: "TikTok",
    shortName: "TikTok",
    headline: "Beli Nokos TikTok Murah — Terima Kode OTP Instan",
    metaTitle: "Beli Nokos TikTok Murah via QRIS 24 Jam | NokosReceh",
    description:
      "Beli nokos TikTok murah di NokosReceh untuk verifikasi akun kreator maupun bisnis tanpa nomor pribadi. Top up QRIS otomatis 24/7 & auto-refund 100%.",
    keywords: [
      "nokos tiktok",
      "beli nokos tiktok murah",
      "nomor virtual tiktok",
      "otp tiktok instan",
      "nokosreceh",
    ],
    startingPriceRp: 1500,
    countriesSample: ["Indonesia (+62)", "Malaysia (+60)", "Filipina (+63)", "Thailand (+66)", "Vietnam (+84)"],
    benefits: [
      "Pisahkan akun TikTok konten/affiliator dari nomor HP pribadi Anda.",
      "Stok melimpah dengan harga terjangkau dan proses otomatis 24 jam.",
      "Saldo otomatis kembali jika OTP TikTok tidak masuk.",
    ],
    steps: [
      "Daftar akun NokosReceh dan top up saldo via QRIS.",
      "Pilih layanan TikTok dan negara tujuan.",
      "Salin nomor virtual ke aplikasi TikTok dan masukkan kode OTP yang diterima.",
    ],
    faqs: [
      {
        q: "Apakah nokos TikTok bisa dipakai untuk daftar TikTok Shop?",
        a: "Nokos cocok untuk verifikasi SMS awal akun; untuk akun bisnis jangka panjang pastikan menautkan email aktif dan kata sandi kuat.",
      },
    ],
  },
  {
    slug: "instagram",
    serviceName: "Instagram",
    shortName: "Instagram",
    headline: "Beli Nokos Instagram Murah — Nomor Virtual OTP Instan",
    metaTitle: "Beli Nokos Instagram Murah Otomatis QRIS | NokosReceh",
    description:
      "Beli nokos Instagram murah di NokosReceh untuk menerima kode verifikasi OTP Instagram secara instan 24/7 via QRIS dengan garansi auto-refund 100%.",
    keywords: [
      "nokos instagram",
      "beli nokos ig murah",
      "nomor virtual instagram",
      "otp instagram",
      "nokosreceh",
    ],
    startingPriceRp: 1500,
    countriesSample: ["Indonesia (+62)", "Filipina (+63)", "Malaysia (+60)", "Brasil (+55)", "Amerika Serikat (+1)"],
    benefits: [
      "Verifikasi akun Instagram baru atau akun brand tanpa mengekspos nomor pribadi.",
      "Proses cepat, harga hemat, dan tersedia pilihan 180+ negara.",
      "Garansi auto-refund 100% jika kode SMS tidak masuk.",
    ],
    steps: [
      "Isi saldo via QRIS otomatis di NokosReceh.",
      "Pilih layanan Instagram dan negara tujuan.",
      "Masukkan nomor virtual di Instagram lalu salin kode OTP yang muncul.",
    ],
    faqs: [
      {
        q: "Bagaimana cara mengamankan akun Instagram setelah memakai nokos?",
        a: "Tambahkan email aktif dan aktifkan autentikasi dua faktor melalui aplikasi Authenticator setelah akun berhasil terverifikasi.",
      },
    ],
  },
  {
    slug: "discord",
    serviceName: "Discord",
    shortName: "Discord",
    headline: "Beli Nokos Discord Murah — Verifikasi Nomor Virtual OTP",
    metaTitle: "Beli Nokos Discord Murah & Instan via QRIS | NokosReceh",
    description:
      "Verifikasi nomor HP Discord dengan nokos murah di NokosReceh. OTP masuk cepat, tersedia 180+ negara, top up QRIS otomatis 24 jam, auto-refund 100%.",
    keywords: [
      "nokos discord",
      "beli nokos discord murah",
      "nomor virtual discord",
      "otp discord instan",
      "nokosreceh",
    ],
    startingPriceRp: 2000,
    countriesSample: ["Indonesia (+62)", "Amerika Serikat (+1)", "Inggris (+44)", "Filipina (+63)", "Jerman (+49)"],
    benefits: [
      "Lewati syarat verifikasi telepon server Discord tanpa membocorkan nomor pribadi.",
      "OTP muncul instan di dashboard NokosReceh.",
      "Auto-refund 100% jika kode tidak terkirim.",
    ],
    steps: [
      "Daftar & isi saldo QRIS di NokosReceh.",
      "Pilih layanan Discord dan negara yang tersedia.",
      "Masukkan nomor virtual pada menu Verifikasi Telepon Discord dan salin kode OTP.",
    ],
    faqs: [
      {
        q: "Apakah nokos Discord mendukung verifikasi server?",
        a: "Ya, kode SMS OTP dari Discord langsung terbaca untuk menyelesaikan verifikasi nomor telepon akun Anda.",
      },
    ],
  },
  {
    slug: "shopee",
    serviceName: "Shopee",
    shortName: "Shopee",
    headline: "Beli Nokos Shopee Murah — Nomor Virtual OTP Indonesia",
    metaTitle: "Beli Nokos Shopee Murah Otomatis QRIS 24 Jam | NokosReceh",
    description:
      "Beli nokos Shopee murah di NokosReceh untuk terima kode SMS OTP secara instan. Pembayaran QRIS otomatis 24/7 mulai Rp1.000 dengan garansi auto-refund 100%.",
    keywords: [
      "nokos shopee",
      "beli nokos shopee murah",
      "nomor virtual shopee",
      "otp shopee instan",
      "nokosreceh",
    ],
    startingPriceRp: 2000,
    countriesSample: ["Indonesia (+62)", "Malaysia (+60)", "Filipina (+63)", "Singapura (+65)", "Thailand (+66)"],
    benefits: [
      "Terima kode verifikasi SMS Shopee secara cepat dan otomatis 24 jam.",
      "Top up mudah lewat QRIS mulai Rp1.000.",
      "Garansi auto-refund 100% jika SMS OTP tidak masuk.",
    ],
    steps: [
      "Masuk ke NokosReceh dan top up saldo via QRIS otomatis.",
      "Pilih layanan Shopee dan negara Indonesia atau Asia Tenggara lainnya.",
      "Masukkan nomor virtual di Shopee lalu salin kode OTP yang muncul di layar.",
    ],
    faqs: [
      {
        q: "Apakah nokos cocok untuk transaksi keuangan besar di ShopeePay?",
        a: "Untuk akun utama dengan saldo ShopeePay besar, kami menyarankan tetap menggunakan nomor pribadi Anda sendiri demi keamanan pemulihan akun.",
      },
    ],
  },
  {
    slug: "facebook",
    serviceName: "Facebook",
    shortName: "Facebook",
    headline: "Beli Nokos Facebook (FB) Murah — OTP Instan 24 Jam",
    metaTitle: "Beli Nokos Facebook (FB) Murah via QRIS Otomatis | NokosReceh",
    description:
      "Beli nokos Facebook (FB) murah di NokosReceh untuk verifikasi akun FB baru atau halaman bisnis tanpa nomor pribadi. Top up QRIS 24/7 & garansi auto-refund 100%.",
    keywords: [
      "nokos facebook",
      "nokos fb murah",
      "beli nokos facebook",
      "nomor virtual facebook",
      "nokosreceh",
    ],
    startingPriceRp: 1500,
    countriesSample: ["Indonesia (+62)", "Filipina (+63)", "Vietnam (+84)", "Malaysia (+60)", "Amerika Serikat (+1)"],
    benefits: [
      "Verifikasi akun Facebook personal, jualan, maupun akun iklan secara cepat.",
      "Tersedia pilihan 180+ negara dengan harga mulai Rp1.500-an.",
      "Auto-refund 100% otomatis apabila kode SMS Facebook tidak masuk.",
    ],
    steps: [
      "Daftar akun gratis dan isi saldo QRIS di NokosReceh.",
      "Pilih layanan Facebook dan negara yang tersedia.",
      "Masukkan nomor virtual di Facebook lalu salin kode OTP yang muncul.",
    ],
    faqs: [
      {
        q: "Apakah akun Facebook yang diverifikasi dengan nokos bisa memakai email pemulihan?",
        a: "Ya, sangat disarankan menautkan email aktif dan 2FA Authenticator setelah verifikasi SMS selesai.",
      },
    ],
  },
  {
    slug: "twitter-x",
    serviceName: "X (Twitter)",
    shortName: "X / Twitter",
    headline: "Beli Nokos X (Twitter) Murah — Nomor Virtual OTP Instan",
    metaTitle: "Beli Nokos X / Twitter Murah Otomatis QRIS | NokosReceh",
    description:
      "Beli nokos X (Twitter) murah di NokosReceh untuk verifikasi nomor telepon akun X/Twitter instan 24/7 via QRIS dengan garansi auto-refund 100%.",
    keywords: [
      "nokos twitter",
      "nokos x murah",
      "nomor virtual twitter",
      "otp twitter murah",
      "nokosreceh",
    ],
    startingPriceRp: 1500,
    countriesSample: ["Indonesia (+62)", "Amerika Serikat (+1)", "Inggris (+44)", "Filipina (+63)", "Jepang (+81)"],
    benefits: [
      "Cocok untuk verifikasi akun baru maupun membuka kunci keamanan nomor di X (Twitter).",
      "Kode OTP masuk cepat langsung di dashboard NokosReceh.",
      "Garansi auto-refund 100% jika SMS tidak diterima.",
    ],
    steps: [
      "Top up saldo NokosReceh melalui QRIS otomatis 24 jam.",
      "Pilih layanan X / Twitter dan negara tujuan.",
      "Salin nomor virtual ke X (Twitter) lalu masukkan kode OTP.",
    ],
    faqs: [
      {
        q: "Apakah nokos X (Twitter) bisa menggunakan nomor Indonesia?",
        a: "Bisa, Anda dapat memilih nomor Indonesia (+62) maupun negara lain sesuai ketersediaan stok real-time.",
      },
    ],
  },
  {
    slug: "line",
    serviceName: "LINE",
    shortName: "LINE",
    headline: "Beli Nokos LINE Murah — Nomor Virtual OTP Indonesia & Global",
    metaTitle: "Beli Nokos LINE Murah Otomatis QRIS 24 Jam | NokosReceh",
    description:
      "Beli nokos LINE murah di NokosReceh untuk verifikasi akun LINE tanpa nomor HP pribadi. Mendukung Indonesia, Jepang, Thailand, dan 180+ negara via QRIS 24/7.",
    keywords: [
      "nokos line",
      "beli nokos line murah",
      "nomor virtual line",
      "otp line instan",
      "nokosreceh",
    ],
    startingPriceRp: 2000,
    countriesSample: ["Indonesia (+62)", "Thailand (+66)", "Jepang (+81)", "Taiwan (+886)", "Malaysia (+60)"],
    benefits: [
      "Tersedia nomor Indonesia, Thailand, Jepang, dan negara Asia lainnya.",
      "Proses instan otomatis 24 jam via QRIS mulai Rp1.000.",
      "Auto-refund 100% jika OTP LINE tidak masuk.",
    ],
    steps: [
      "Login ke NokosReceh dan isi saldo via QRIS.",
      "Pilih layanan LINE dan negara tujuan.",
      "Masukkan nomor virtual di aplikasi LINE lalu salin kode OTP yang masuk.",
    ],
    faqs: [
      {
        q: "Apakah bisa beli nokos LINE negara Thailand atau Jepang?",
        a: "Ya, Anda dapat memilih berbagai negara sesuai stok yang tampil di menu Beli Nomor NokosReceh.",
      },
    ],
  },
  {
    slug: "wechat",
    serviceName: "WeChat",
    shortName: "WeChat",
    headline: "Beli Nokos WeChat Murah — Nomor Virtual OTP Instan",
    metaTitle: "Beli Nokos WeChat Murah via QRIS 24/7 | NokosReceh",
    description:
      "Beli nokos WeChat murah di NokosReceh untuk menerima kode SMS verifikasi WeChat secara instan. QRIS otomatis 24 jam & garansi auto-refund 100%.",
    keywords: [
      "nokos wechat",
      "beli nokos wechat murah",
      "nomor virtual wechat",
      "otp wechat",
      "nokosreceh",
    ],
    startingPriceRp: 3000,
    countriesSample: ["Indonesia (+62)", "Malaysia (+60)", "Singapura (+65)", "Hong Kong (+852)", "Amerika Serikat (+1)"],
    benefits: [
      "Dukungan pilihan negara Asia dan global untuk verifikasi SMS WeChat.",
      "Saldo otomatis kembali 100% jika kode OTP tidak masuk.",
      "Top up praktis via QRIS otomatis tanpa konfirmasi manual.",
    ],
    steps: [
      "Daftar & isi saldo di NokosReceh via QRIS.",
      "Pilih layanan WeChat dan negara yang tersedia.",
      "Salin nomor virtual ke WeChat dan masukkan kode SMS OTP yang muncul.",
    ],
    faqs: [
      {
        q: "Jika WeChat meminta scan QR teman, apakah nokos tetap membantu?",
        a: "Nokos berfungsi untuk menerima kode SMS OTP. Jika WeChat meminta verifikasi keamanan tambahan seperti QR teman, proses tersebut dilakukan langsung di aplikasi WeChat.",
      },
    ],
  },
  {
    slug: "snapchat",
    serviceName: "Snapchat",
    shortName: "Snapchat",
    headline: "Beli Nokos Snapchat Murah — Nomor Virtual OTP Instan",
    metaTitle: "Beli Nokos Snapchat Murah via QRIS Otomatis | NokosReceh",
    description:
      "Beli nokos Snapchat murah di NokosReceh untuk verifikasi akun Snapchat tanpa nomor HP pribadi. Top up QRIS otomatis 24/7 & auto-refund 100%.",
    keywords: [
      "nokos snapchat",
      "beli nokos snapchat murah",
      "nomor virtual snapchat",
      "otp snapchat",
      "nokosreceh",
    ],
    startingPriceRp: 1500,
    countriesSample: ["Indonesia (+62)", "Amerika Serikat (+1)", "Inggris (+44)", "Filipina (+63)", "Prancis (+33)"],
    benefits: [
      "Daftar dan verifikasi Snapchat secara privat tanpa nomor utama Anda.",
      "Harga terjangkau dengan sistem otomatis 24/7.",
      "Garansi auto-refund 100% jika OTP gagal masuk.",
    ],
    steps: [
      "Isi saldo via QRIS di NokosReceh.",
      "Pilih layanan Snapchat dan negara tujuan.",
      "Masukkan nomor virtual di Snapchat dan salin kode OTP yang muncul.",
    ],
    faqs: [
      {
        q: "Apakah kode OTP Snapchat langsung masuk?",
        a: "Ya, umumnya kode OTP masuk dalam 5–30 detik di halaman pesanan NokosReceh.",
      },
    ],
  },
  {
    slug: "roblox",
    serviceName: "Roblox",
    shortName: "Roblox",
    headline: "Beli Nokos Roblox Murah — Verifikasi Nomor Virtual OTP",
    metaTitle: "Beli Nokos Roblox Murah Otomatis QRIS 24 Jam | NokosReceh",
    description:
      "Beli nokos Roblox murah di NokosReceh untuk verifikasi nomor telepon & fitur Voice Chat Roblox secara cepat. QRIS otomatis 24/7 & auto-refund 100%.",
    keywords: [
      "nokos roblox",
      "beli nokos roblox murah",
      "nomor virtual roblox",
      "otp roblox voice chat",
      "nokosreceh",
    ],
    startingPriceRp: 1500,
    countriesSample: ["Indonesia (+62)", "Filipina (+63)", "Malaysia (+60)", "Amerika Serikat (+1)", "Inggris (+44)"],
    benefits: [
      "Praktis untuk verifikasi nomor telepon di akun Roblox tanpa nomor pribadi.",
      "Harga receh mulai Rp1.500-an dengan top up QRIS otomatis 24 jam.",
      "Saldo otomatis kembali 100% jika SMS tidak masuk.",
    ],
    steps: [
      "Daftar akun dan top up QRIS di NokosReceh.",
      "Pilih layanan Roblox dan negara tujuan.",
      "Masukkan nomor virtual di pengaturan akun Roblox lalu ketik kode OTP yang diterima.",
    ],
    faqs: [
      {
        q: "Apakah nokos Roblox bisa untuk verifikasi nomor HP di pengaturan akun?",
        a: "Ya, kode SMS verifikasi dari Roblox langsung tampil di layar pesanan NokosReceh.",
      },
    ],
  },
];

export function getServiceBySlug(slug: string): ServiceLanding | undefined {
  return SEO_SERVICES.find((s) => s.slug === slug);
}
