import type { LegalDoc, LegalLocale } from './types'

/** Syarat dan Ketentuan. Facts must match docs/legal-consent.md; bump POLICY_VERSION when this changes in substance. */
export const TERMS: Record<LegalLocale, LegalDoc> = {
  id: {
    title: 'Syarat dan Ketentuan',
    intro: 'Syarat ini mengatur pemakaian Kelana (bersamakelana.com). Dengan masuk atau memakai Kelana, kamu setuju dengan syarat ini dan sudah membaca Kebijakan Privasi kami. Kalau tidak setuju, mohon jangan memakai Kelana.',
    sections: [
      { id: 'layanan', title: 'Tentang Kelana', body: [
        'Kelana adalah aplikasi untuk merencanakan perjalanan bersama: rencana harian, anggaran, patungan, barang bawaan, dan panduan tempat (Kurasi dan Rute). Sebagian fitur gratis, sebagian membutuhkan paket berbayar.',
      ] },
      { id: 'akun', title: 'Akun', body: [{ list: [
        'Kamu masuk dengan akun Google, atau dengan email dan kata sandi yang kamu buat sendiri. Data yang kamu berikan harus benar.',
        'Kamu bertanggung jawab menjaga akses ke akunmu dan atas semua yang terjadi lewat akunmu. Beri tahu kami segera kalau ada yang memakai akunmu tanpa izin.',
        'Satu akun untuk satu orang. Akun tidak boleh dijual atau dipindahtangankan.',
        'Kamu harus berusia 18 tahun atau lebih, atau memakai Kelana dengan persetujuan orang tua atau wali.',
      ] }] },
      { id: 'pakai', title: 'Aturan pemakaian', body: [
        'Saat memakai Kelana, kamu tidak boleh:',
        { list: [
          'Melanggar hukum, atau memakai Kelana untuk penipuan, pelecehan, atau konten yang melanggar hak orang lain.',
          'Memasukkan data pribadi orang lain tanpa izin mereka.',
          'Mengirim spam lewat undangan atau tautan berbagi.',
          'Mencoba membobol, mengganggu, atau membebani sistem, atau mengambil data secara otomatis (scraping) dalam jumlah besar.',
          'Menyalin dan menjual ulang konten Kurasi dan Rute.',
        ] },
        'Kami bisa menangguhkan atau menutup akun yang melanggar aturan ini.',
      ] },
      { id: 'trip', title: 'Trip bersama dan isi milikmu', body: [{ list: [
        'Isi yang kamu masukkan tetap milikmu. Kamu memberi Kelana izin untuk menyimpan, memproses, dan menampilkannya kepada anggota trip, sejauh yang dibutuhkan untuk menjalankan layanan.',
        'Pemilik trip mengatur siapa yang bisa melihat (Hanya lihat) dan mengubah (Bisa ubah). Siapa pun yang memegang tautan berbagi bisa melihat trip; kamu bertanggung jawab ke mana tautan itu dibagikan.',
        'Kalau kamu menambahkan nama atau email teman ke trip, pastikan mereka setuju. Menambahkan seseorang ke trip tidak pernah mendaftarkannya ke email apa pun.',
        'Jumlah pengeluaran dan hasil patungan adalah alat bantu hitung. Penyelesaian uang antar anggota adalah urusan anggota sendiri.',
      ] }] },
      { id: 'paket', title: 'Paket dan pembayaran', body: [{ list: [
        'Harga paket tercantum di halaman Langganan dalam Rupiah dan sudah merupakan harga akhir yang kamu bayar.',
        'Pembayaran diproses oleh DOKU atau Midtrans. Paket aktif setelah pembayaran berhasil dikonfirmasi.',
        'Setiap periode (1 bulan, 3 bulan, atau 1 tahun) dibayar sekali. Paket tidak diperpanjang otomatis dan kamu tidak akan ditagih lagi tanpa membayar sendiri.',
        'Batas tiap paket (jumlah trip aktif, anggota, versi anggaran, akses panduan) tertulis di halaman Langganan. Saat paket berakhir atau turun, trip di luar batas menjadi hanya bisa dibaca; datanya tidak dihapus.',
        'Kami bisa mengubah harga atau isi paket untuk pembelian berikutnya. Paket yang sudah dibayar berjalan sesuai ketentuan saat dibeli sampai periodenya habis.',
      ] }] },
      { id: 'promo', title: 'Kode promo dan referral', body: [{ list: [
        'Satu kode promo per pesanan. Setiap kode punya syarat sendiri, seperti masa berlaku, batas pemakaian, paket tertentu, atau khusus akun baru, yang ditampilkan saat kode dipakai.',
        'Kode promo tidak bisa ditukar uang dan bisa dihentikan kapan saja, tanpa mengubah pesanan yang sudah dibayar.',
        'Mitra referral mendapat komisi dari pemakaian kodenya. Mitra tidak menerima data pribadimu.',
        'Kode yang didapat atau dipakai dengan cara curang dapat dibatalkan.',
      ] }] },
      { id: 'refund', title: 'Pengembalian dana', body: [
        'Paket yang sudah aktif tidak bisa dikembalikan dananya, termasuk bila tidak dipakai sampai habis. Kami mengembalikan dana atau memperbaiki masalahnya kalau terjadi kesalahan, yaitu:',
        { list: [
          'Kamu tertagih dua kali untuk pesanan yang sama.',
          'Pembayaran berhasil tetapi paket tidak aktif.',
        ] },
        'Kirim permintaan ke {email} paling lambat 30 hari setelah pembayaran, dengan nomor pesanan dan bukti pembayaran. Setelah diperiksa, kami mengaktifkan paket atau mengembalikan dana ke metode pembayaran semula paling lambat 14 hari kerja. Waktu dana masuk juga bergantung pada bank atau penyedia pembayaran.',
      ] },
      { id: 'konten', title: 'Kurasi, Rute, dan tautan toko', body: [{ list: [
        'Informasi tempat, harga, jam buka, dan rute disusun sebaik mungkin tetapi bisa berubah. Selalu periksa kembali sebelum berangkat.',
        'Beberapa tautan toko di daftar barang adalah tautan afiliasi: Kelana bisa mendapat komisi bila kamu membeli lewat tautan itu, tanpa biaya tambahan bagimu.',
        'Kami tidak bertanggung jawab atas layanan, produk, atau situs pihak ketiga yang ditautkan.',
      ] }] },
      { id: 'tersedia', title: 'Ketersediaan layanan', body: [
        'Kami berusaha menjaga Kelana tetap berjalan dan datamu aman, tetapi layanan disediakan sebagaimana adanya. Kelana bisa sesekali terganggu, diperbarui, atau berubah fitur. Simpan salinan informasi penting perjalananmu (seperti tiket dan reservasi) di tempat lain juga.',
      ] },
      { id: 'tanggung', title: 'Batas tanggung jawab', body: [
        'Sejauh diizinkan hukum, Kelana tidak bertanggung jawab atas kerugian tidak langsung, seperti perjalanan yang batal, kehilangan keuntungan, atau perselisihan antar anggota trip. Tanggung jawab kami atas suatu tuntutan paling banyak sebesar jumlah yang kamu bayar ke Kelana dalam 3 bulan sebelum kejadian. Ini tidak membatasi hak yang dijamin Undang-Undang Perlindungan Konsumen.',
      ] },
      { id: 'henti', title: 'Berhenti memakai Kelana', body: [
        'Kamu bisa berhenti kapan saja dan meminta akunmu dihapus lewat {email}; kami menghapusnya paling lambat 14 hari. Kami bisa menangguhkan atau menutup akun yang melanggar syarat ini, dan akan memberi tahu alasannya kecuali dilarang hukum.',
      ] },
      { id: 'ubah', title: 'Perubahan syarat', body: [
        'Kami bisa memperbarui syarat ini. Tanggal berlaku di atas halaman selalu menunjukkan versi terbaru. Untuk perubahan penting, kami memberi tahu lewat situs (dan email, kalau tersedia) sebelum berlaku. Memakai Kelana setelah perubahan berlaku berarti kamu menerima syarat yang baru.',
      ] },
      { id: 'hukum', title: 'Hukum yang berlaku', body: [
        'Syarat ini tunduk pada hukum Republik Indonesia. Perselisihan diselesaikan dulu secara musyawarah. Kalau tidak tercapai dalam 30 hari, perselisihan diselesaikan melalui pengadilan negeri yang berwenang di Indonesia atau lembaga penyelesaian sengketa konsumen.',
      ] },
      { id: 'kontak', title: 'Kontak', body: [
        'Pertanyaan tentang syarat ini, bantuan, atau pengembalian dana: {email}.',
      ] },
    ],
  },
  en: {
    title: 'Terms and Conditions',
    intro: 'These terms govern your use of Kelana (bersamakelana.com). By signing in or using Kelana, you agree to these terms and confirm you have read our Privacy Policy. If you don’t agree, please don’t use Kelana.',
    sections: [
      { id: 'layanan', title: 'About Kelana', body: [
        'Kelana is an app for planning trips together: daily plans, budgets, splitting costs, packing and place guides (Kurasi and Rute). Some features are free; some need a paid plan.',
      ] },
      { id: 'akun', title: 'Your account', body: [{ list: [
        'You sign in with a Google account, or with an email and a password you set. The details you give must be accurate.',
        'You are responsible for keeping access to your account safe and for everything done through it. Tell us right away if someone uses your account without permission.',
        'One account per person. Accounts may not be sold or transferred.',
        'You must be 18 or older, or use Kelana with a parent’s or guardian’s consent.',
      ] }] },
      { id: 'pakai', title: 'Rules of use', body: [
        'When using Kelana you may not:',
        { list: [
          'Break the law, or use Kelana for fraud, harassment, or content that infringes other people’s rights.',
          'Enter other people’s personal data without their permission.',
          'Send spam through invitations or share links.',
          'Try to break into, disrupt or overload the system, or collect data automatically (scraping) at scale.',
          'Copy and resell Kurasi and Rute content.',
        ] },
        'We may suspend or close accounts that break these rules.',
      ] },
      { id: 'trip', title: 'Shared trips and your content', body: [{ list: [
        'What you enter stays yours. You allow Kelana to store, process and show it to trip members, as far as needed to run the service.',
        'Trip owners decide who can view (View only) and edit (Can edit). Anyone holding a share link can view the trip; you are responsible for where you share it.',
        'If you add friends’ names or emails to a trip, make sure they agree. Adding someone to a trip never signs them up for any email.',
        'Expense totals and splits are a calculation aid. Settling money between members is up to the members.',
      ] }] },
      { id: 'paket', title: 'Plans and payment', body: [{ list: [
        'Plan prices are shown on the Plans page in Rupiah and are the final price you pay.',
        'Payments are processed by DOKU or Midtrans. A plan turns on once payment is confirmed.',
        'Each period (1 month, 3 months or 1 year) is paid once. Plans don’t renew automatically and you are never charged again unless you pay yourself.',
        'Each plan’s limits (active trips, members, budget versions, guide access) are on the Plans page. When a plan ends or is downgraded, trips beyond the limit become read-only; nothing is deleted.',
        'We may change prices or plan contents for future purchases. A paid plan runs on the terms it was bought under until its period ends.',
      ] }] },
      { id: 'promo', title: 'Promo and referral codes', body: [{ list: [
        'One promo code per order. Each code has its own conditions, such as validity dates, usage limits, specific plans or new accounts only, shown when the code is used.',
        'Promo codes can’t be exchanged for cash and may be stopped at any time, without affecting orders already paid.',
        'Referral partners earn a commission when their code is used. Partners don’t receive your personal data.',
        'Codes obtained or used through fraud may be cancelled.',
      ] }] },
      { id: 'refund', title: 'Refunds', body: [
        'An active plan can’t be refunded, including when it isn’t used up. We refund or fix the problem when something went wrong, namely:',
        { list: [
          'You were charged twice for the same order.',
          'Payment succeeded but the plan didn’t turn on.',
        ] },
        'Send a request to {email} within 30 days of payment, with the order number and proof of payment. After checking, we turn the plan on or refund to the original payment method within 14 working days. When the money arrives also depends on the bank or payment provider.',
      ] },
      { id: 'konten', title: 'Kurasi, Rute and shop links', body: [{ list: [
        'Information about places, prices, opening hours and routes is put together carefully but can change. Always double-check before you travel.',
        'Some shop links in packing lists are affiliate links: Kelana may earn a commission if you buy through them, at no extra cost to you.',
        'We aren’t responsible for third-party services, products or sites we link to.',
      ] }] },
      { id: 'tersedia', title: 'Availability', body: [
        'We work to keep Kelana running and your data safe, but the service is provided as is. Kelana may occasionally be interrupted, updated, or change features. Keep copies of important travel information (such as tickets and bookings) elsewhere too.',
      ] },
      { id: 'tanggung', title: 'Limits of liability', body: [
        'As far as the law allows, Kelana isn’t liable for indirect losses, such as cancelled trips, lost profits, or disputes between trip members. Our liability for any claim is at most the amount you paid Kelana in the 3 months before it arose. This doesn’t limit rights guaranteed by the Consumer Protection Law.',
      ] },
      { id: 'henti', title: 'Stopping', body: [
        'You can stop any time and ask for your account to be deleted at {email}; we delete it within 14 days. We may suspend or close accounts that break these terms, and will tell you why unless the law forbids it.',
      ] },
      { id: 'ubah', title: 'Changes to these terms', body: [
        'We may update these terms. The date at the top always shows the current version. For important changes we announce them on the site (and by email, where available) before they take effect. Using Kelana after a change takes effect means you accept the new terms.',
      ] },
      { id: 'hukum', title: 'Governing law', body: [
        'These terms are governed by the laws of the Republic of Indonesia. Disputes are first settled by discussion. If that fails within 30 days, they go to the competent district court in Indonesia or a consumer dispute settlement body.',
      ] },
      { id: 'kontak', title: 'Contact', body: [
        'Questions about these terms, help or refunds: {email}.',
      ] },
    ],
  },
}
