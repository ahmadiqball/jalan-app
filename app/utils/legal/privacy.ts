import type { LegalDoc, LegalLocale } from './types'

/** Kebijakan Privasi. Facts must match docs/legal-consent.md; bump POLICY_VERSION when this changes in substance. */
export const PRIVACY: Record<LegalLocale, LegalDoc> = {
  id: {
    title: 'Kebijakan Privasi',
    intro: 'Kebijakan ini menjelaskan data apa yang dikumpulkan Kelana, untuk apa, dengan siapa dibagikan, dan hak kamu atas data tersebut, sesuai Undang-Undang No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP).',
    sections: [
      { id: 'ringkas', title: 'Singkatnya', body: [{ list: [
        'Kami hanya mengumpulkan data yang dibutuhkan agar Kelana berjalan: akunmu, trip yang kamu buat, dan pembayaran paket.',
        'Kami tidak menjual data pribadi dan tidak memasang pelacak iklan atau analitik.',
        'Email newsletter dan promo hanya dikirim kalau kamu menyalakannya sendiri di halaman Akun, dan bisa dimatikan kapan saja.',
        'Detail kartu atau rekening tidak pernah sampai ke Kelana; semuanya diproses oleh penyedia pembayaran.',
        'Kamu bisa meminta salinan, perbaikan, atau penghapusan datamu lewat {email}.',
      ] }] },
      { id: 'kami', title: 'Siapa kami', body: [
        'Kelana (bersamakelana.com) adalah aplikasi untuk merencanakan perjalanan bersama teman. Untuk data yang dijelaskan di sini, Kelana bertindak sebagai pengendali data pribadi. Hubungi kami di {email}.',
      ] },
      { id: 'data', title: 'Data yang kami kumpulkan', body: [
        'Dari akunmu:',
        { list: [
          'Nama, alamat email, dan foto profil dari akun Google yang kamu pakai untuk masuk.',
          'Kata sandi, kalau kamu membuatnya. Kata sandi disimpan dalam bentuk acak (hash) oleh penyedia sistem masuk kami dan tidak bisa kami baca.',
        ] },
        'Dari yang kamu isi di Kelana:',
        { list: [
          'Isi trip: tujuan, tanggal, rencana harian, anggaran, pengeluaran dan patungan, barang bawaan, outfit, catatan, dan jawaban anggota.',
          'Nama dan email teman yang kamu tambahkan sebagai anggota trip.',
          'Tempat dan panduan yang kamu simpan.',
          'Pilihan email: apakah newsletter dan promo menyala, beserta catatan kapan dan di mana kamu mengubahnya.',
        ] },
        'Dari pembayaran:',
        { list: [
          'Pesanan paket: paket, periode, jumlah yang dibayar, waktu, status, dan kode promo yang dipakai.',
          'Kode promo atau referral yang kamu pakai saat mendaftar.',
          'Nomor kartu, rekening, atau dompet digital tidak kami terima. Pembayaran diproses langsung oleh DOKU atau Midtrans, dan Kelana tidak mengirimkan data pelanggan kepada mereka.',
        ] },
        'Data teknis:',
        { list: [
          'Klik pada tautan toko di daftar barang, dicatat tanpa identitas pengguna, hanya barang mana dan kapan.',
          'Log teknis biasa (seperti alamat IP dan jenis peramban) yang dicatat otomatis oleh penyedia hosting untuk keamanan dan memperbaiki gangguan.',
        ] },
      ] },
      { id: 'guna', title: 'Untuk apa data dipakai', body: [
        { list: [
          'Menjalankan layanan: membuat akunmu, menyimpan dan menyinkronkan trip, menampilkan trip kepada anggota yang kamu undang (dasar: pelaksanaan perjanjian).',
          'Memproses pembayaran, mengaktifkan paket, dan menghitung komisi mitra referral dari jumlah pemakaian kode, tanpa membagikan identitasmu kepada mitra (dasar: perjanjian dan kepentingan yang sah).',
          'Mengirim email layanan yang perlu, seperti tautan masuk atau informasi pembayaran (dasar: perjanjian).',
          'Mengirim newsletter dan promo, hanya kalau kamu menyalakannya (dasar: persetujuan).',
          'Menjaga keamanan, mencegah penyalahgunaan, dan memenuhi kewajiban hukum (dasar: kewajiban hukum dan kepentingan yang sah).',
        ] },
        'Kami tidak memakai datamu untuk iklan bertarget dan tidak membuat keputusan otomatis yang berdampak hukum bagimu.',
      ] },
      { id: 'email', title: 'Email dari Kelana', body: [
        'Ada dua jenis email. Email layanan (misalnya tautan masuk dan bukti pembayaran) dikirim karena dibutuhkan untuk memakai Kelana. Email newsletter (kabar dan tips perjalanan) dan email promo (diskon dan penawaran) hanya dikirim kalau kamu menyalakan masing-masing di halaman Akun. Keduanya mati sampai kamu menyalakannya.',
        'Kamu bisa mematikannya kapan saja di halaman Akun, atau lewat tautan berhenti berlangganan di setiap email. Kami mencatat kapan pilihan itu diberikan atau ditarik sebagai bukti persetujuan.',
      ] },
      { id: 'bagi', title: 'Dengan siapa data dibagikan', body: [
        { list: [
          'Anggota trip: semua yang ada di trip bisa dilihat oleh anggota trip itu. Siapa pun yang memegang tautan berbagi bisa melihat trip, jadi bagikan tautan dengan hati-hati.',
          'Penyedia layanan yang memproses data atas nama kami: Supabase (database dan sistem masuk), Vercel (hosting), Google (masuk dengan Google dan peta), OpenFreeMap (gambar peta), DOKU dan Midtrans (pembayaran). Mereka hanya memakai data sesuai keperluan layanan itu.',
          'Penyedia layanan email, kalau nanti kami memakainya untuk newsletter, hanya untuk orang yang menyalakan pilihan email.',
          'Pihak berwenang, kalau diwajibkan oleh hukum.',
        ] },
        'Kami tidak menjual atau menyewakan data pribadi kepada siapa pun.',
      ] },
      { id: 'lokasi', title: 'Tempat data disimpan', body: [
        'Penyedia layanan kami dapat menyimpan dan memproses data di server di luar Indonesia, misalnya Singapura atau Amerika Serikat. Kami memilih penyedia yang menerapkan perlindungan data yang setara atau lebih tinggi, sesuai Pasal 56 UU PDP. Dengan memakai Kelana, kamu memahami pemindahan ini.',
      ] },
      { id: 'simpan', title: 'Berapa lama disimpan', body: [
        { list: [
          'Data akun dan trip disimpan selama akunmu ada. Trip tetap tersimpan meski paketmu berakhir.',
          'Saat akun dihapus, kami menghapus akun, trip milikmu (termasuk bagi anggotanya), paket, riwayat pesanan, tempat tersimpan, catatan kode promo, dan pilihan email beserta catatannya.',
          'Namamu yang tercatat di trip milik orang lain tetap ada sampai pemilik trip menghapusnya, atau kamu memintanya kepada kami.',
          'Penyedia pembayaran menyimpan catatan transaksinya sendiri sesuai kewajiban mereka.',
        ] },
      ] },
      { id: 'perangkat', title: 'Penyimpanan di perangkat', body: [
        'Kelana menyimpan beberapa hal di peramban atau aplikasimu (local storage dan sejenisnya): sesi masuk, salinan trip agar bisa dibuka tanpa internet, pilihan bahasa, dan pengaturan kecil lain. Ini dibutuhkan agar aplikasi berjalan. Kami tidak memakai cookie iklan atau pelacak pihak ketiga.',
      ] },
      { id: 'hak', title: 'Hak kamu', body: [
        'Sesuai UU PDP, kamu berhak untuk:',
        { list: [
          'Mendapat informasi tentang pemrosesan datamu (kebijakan ini).',
          'Mengakses dan meminta salinan datamu.',
          'Memperbaiki data yang salah atau tidak lengkap; nama dan isi trip bisa kamu ubah sendiri.',
          'Meminta penghapusan data dan akunmu.',
          'Menarik persetujuan, misalnya mematikan email newsletter atau promo.',
          'Menunda atau membatasi pemrosesan dan mengajukan keberatan.',
        ] },
        'Kirim permintaan ke {email} dari email akunmu. Kami menanggapi paling lambat 3 x 24 jam dan menyelesaikannya secepat mungkin, paling lambat 14 hari kerja. Kami bisa meminta konfirmasi identitas sebelum menjalankan permintaan.',
      ] },
      { id: 'aman', title: 'Keamanan', body: [
        'Data dikirim lewat koneksi terenkripsi (HTTPS) dan disimpan di database dengan akses terbatas. Kunci rahasia tidak pernah ada di peramban. Tidak ada sistem yang sepenuhnya aman; kalau terjadi kebocoran data pribadi, kami memberi tahu kamu dan lembaga yang berwenang secara tertulis paling lambat 3 x 24 jam setelah mengetahuinya, sesuai Pasal 46 UU PDP.',
      ] },
      { id: 'anak', title: 'Anak', body: [
        'Kelana ditujukan untuk pengguna berusia 18 tahun ke atas. Pengguna di bawah 18 tahun hanya boleh memakai Kelana dengan persetujuan orang tua atau wali. Kalau kamu orang tua atau wali dan mengetahui anakmu memberi data tanpa persetujuan, hubungi kami agar datanya dihapus.',
      ] },
      { id: 'ubah', title: 'Perubahan kebijakan', body: [
        'Kami bisa memperbarui kebijakan ini. Tanggal berlaku di atas halaman selalu menunjukkan versi terbaru. Untuk perubahan penting, kami memberi tahu lewat situs (dan email, kalau tersedia) sebelum berlaku.',
      ] },
      { id: 'kontak', title: 'Kontak', body: [
        'Pertanyaan, permintaan, atau keluhan tentang data pribadi: {email}.',
      ] },
    ],
  },
  en: {
    title: 'Privacy Policy',
    intro: 'This policy explains what data Kelana collects, what it is used for, who it is shared with, and your rights over it, under Indonesia’s Personal Data Protection Law No. 27 of 2022 (UU PDP).',
    sections: [
      { id: 'ringkas', title: 'In short', body: [{ list: [
        'We only collect what Kelana needs to work: your account, the trips you make, and plan payments.',
        'We don’t sell personal data and we use no advertising or analytics trackers.',
        'Newsletter and promo emails are only sent if you turn them on yourself on the Account page, and you can turn them off any time.',
        'Card and bank details never reach Kelana; payment providers handle them.',
        'You can ask for a copy, a correction or deletion of your data at {email}.',
      ] }] },
      { id: 'kami', title: 'Who we are', body: [
        'Kelana (bersamakelana.com) is an app for planning trips with friends. For the data described here, Kelana is the personal data controller. Contact us at {email}.',
      ] },
      { id: 'data', title: 'What we collect', body: [
        'From your account:',
        { list: [
          'Your name, email address and profile photo from the Google account you sign in with.',
          'A password, if you set one. It is stored hashed by our sign-in provider and we can’t read it.',
        ] },
        'From what you enter in Kelana:',
        { list: [
          'Trip contents: destination, dates, daily plans, budget, expenses and splits, packing, outfits, notes and member answers.',
          'Names and emails of friends you add as trip members.',
          'Places and guides you save.',
          'Email choices: whether newsletter and promos are on, with a record of when and where you changed them.',
        ] },
        'From payments:',
        { list: [
          'Plan orders: plan, period, amount paid, time, status and any promo code used.',
          'The promo or referral code you used when signing up.',
          'We never receive card, bank or e-wallet numbers. DOKU or Midtrans process payments directly, and Kelana sends them no customer details.',
        ] },
        'Technical data:',
        { list: [
          'Clicks on shop links in packing lists, recorded without any user identity, only which item and when.',
          'Ordinary technical logs (such as IP address and browser type) kept automatically by our hosting provider for security and fixing problems.',
        ] },
      ] },
      { id: 'guna', title: 'What we use it for', body: [
        { list: [
          'Running the service: creating your account, saving and syncing trips, showing trips to the members you invite (basis: performing our agreement).',
          'Processing payments, turning plans on, and working out referral partners’ commission from how often a code is used, without sharing your identity with partners (basis: agreement and legitimate interest).',
          'Sending necessary service emails, such as sign-in links or payment information (basis: agreement).',
          'Sending newsletters and promos, only if you turn them on (basis: consent).',
          'Keeping things secure, preventing abuse and meeting legal obligations (basis: legal obligation and legitimate interest).',
        ] },
        'We don’t use your data for targeted advertising and make no automated decisions with legal effects on you.',
      ] },
      { id: 'email', title: 'Emails from Kelana', body: [
        'There are two kinds of email. Service emails (such as sign-in links and payment receipts) are sent because you need them to use Kelana. Newsletter emails (news and travel tips) and promo emails (discounts and offers) are only sent if you turn each one on on the Account page. Both are off until you do.',
        'You can turn them off any time on the Account page, or with the unsubscribe link in every email. We keep a record of when consent was given or withdrawn.',
      ] },
      { id: 'bagi', title: 'Who we share it with', body: [
        { list: [
          'Trip members: everything in a trip is visible to that trip’s members. Anyone holding a share link can view the trip, so share links with care.',
          'Service providers who process data for us: Supabase (database and sign-in), Vercel (hosting), Google (Google sign-in and maps), OpenFreeMap (map images), DOKU and Midtrans (payments). They use the data only to provide that service.',
          'An email service provider, if we use one for newsletters later, only for people who turned email on.',
          'Authorities, where the law requires it.',
        ] },
        'We don’t sell or rent personal data to anyone.',
      ] },
      { id: 'lokasi', title: 'Where data is stored', body: [
        'Our providers may store and process data on servers outside Indonesia, for example in Singapore or the United States. We choose providers with an equal or higher level of data protection, as Article 56 of the UU PDP requires. By using Kelana you understand this transfer.',
      ] },
      { id: 'simpan', title: 'How long we keep it', body: [
        { list: [
          'Account and trip data are kept while your account exists. Trips stay even after your plan ends.',
          'When an account is deleted, we delete the account, the trips it owns (for their members too), plan, order history, saved places, promo code record, and email choices with their record.',
          'Your name in trips owned by other people stays until the trip owner removes it, or you ask us to.',
          'Payment providers keep their own transaction records under their obligations.',
        ] },
      ] },
      { id: 'perangkat', title: 'Storage on your device', body: [
        'Kelana keeps a few things in your browser or app (local storage and similar): your sign-in session, copies of trips so they open offline, your language and other small settings. These are needed for the app to work. We use no advertising cookies or third-party trackers.',
      ] },
      { id: 'hak', title: 'Your rights', body: [
        'Under the UU PDP you have the right to:',
        { list: [
          'Be informed about how your data is processed (this policy).',
          'Access your data and get a copy.',
          'Correct wrong or incomplete data; you can change your name and trip contents yourself.',
          'Have your data and account deleted.',
          'Withdraw consent, for example turning newsletter or promo emails off.',
          'Pause or restrict processing, and object to it.',
        ] },
        'Send requests to {email} from your account’s email. We reply within 3 x 24 hours and finish as soon as we can, within 14 working days at most. We may ask you to confirm your identity first.',
      ] },
      { id: 'aman', title: 'Security', body: [
        'Data travels over encrypted connections (HTTPS) and is stored in a database with restricted access. Secret keys never reach the browser. No system is perfectly secure; if personal data leaks, we notify you and the competent authority in writing within 3 x 24 hours of finding out, as Article 46 of the UU PDP requires.',
      ] },
      { id: 'anak', title: 'Children', body: [
        'Kelana is meant for people aged 18 and over. People under 18 may only use Kelana with a parent’s or guardian’s consent. If you are a parent or guardian and learn that your child gave us data without consent, contact us and we will delete it.',
      ] },
      { id: 'ubah', title: 'Changes to this policy', body: [
        'We may update this policy. The date at the top always shows the current version. For important changes we announce them on the site (and by email, where available) before they take effect.',
      ] },
      { id: 'kontak', title: 'Contact', body: [
        'Questions, requests or complaints about personal data: {email}.',
      ] },
    ],
  },
}
