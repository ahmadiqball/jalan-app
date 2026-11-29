/**
 * English for the short, formulaic place fields of Kurasi Kelana: price,
 * opening hours, tags and badge. They follow a few patterns ("Rp 75.000 per
 * orang", "Setiap hari 08.00–18.00", "Sunset"), so the team doesn't write them
 * by hand: rules and a small glossary turn them into English on /en.
 *
 * Anything the rules don't know stays as the team wrote it in Indonesian, so
 * a visitor never sees a half-guessed translation. Extend GLOSSARY when a tag
 * or badge keeps showing up in Indonesian.
 */

/** keep the casing of the source word: "Gratis" → "Free", "gratis" → "free" */
function cased(src: string, en: string): string {
  return src[0] && src[0] === src[0].toUpperCase() && src[0] !== src[0].toLowerCase() ? en[0]!.toUpperCase() + en.slice(1) : en
}

/** whole-word / whole-phrase replacement, longest phrase first */
function replaceWords(text: string, words: [string, string][]): string {
  let out = text
  for (const [id, en] of [...words].sort((a, b) => b[0].length - a[0].length)) {
    const re = new RegExp(`(^|[^\\p{L}])(${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})(?![\\p{L}])`, 'giu')
    out = out.replace(re, (_m, pre: string, w: string) => pre + cased(w, en))
  }
  return out
}

const PRICE_WORDS: [string, string][] = [
  ['gratis', 'free'], ['bebas biaya', 'free'], ['donasi sukarela', 'voluntary donation'], ['donasi', 'donation'], ['sukarela', 'voluntary'],
  ['orang', 'person'], ['malam', 'night'], ['grup', 'group'], ['rombongan', 'group'], ['hari', 'day'], ['jam', 'hour'],
  ['kamar', 'room'], ['mobil', 'car'], ['motor', 'scooter'], ['perahu', 'boat'], ['kapal', 'boat'], ['tiket', 'ticket'], ['porsi', 'portion'], ['paket', 'package'],
  ['dewasa', 'adult'], ['anak-anak', 'children'], ['anak', 'child'], ['wisatawan asing', 'foreign visitors'], ['turis asing', 'foreign visitors'], ['domestik', 'domestic'],
  ['sewa perahu', 'boat rental'], ['sewa motor', 'scooter rental'], ['sewa mobil', 'car rental'], ['sewa', 'rental'],
  ['tiket masuk', 'entry'], ['masuk', 'entry'], ['parkir', 'parking'], ['pemandu', 'guide'], ['termasuk', 'incl.'],
  ['mulai dari', 'from'], ['mulai', 'from'], ['sekitar', 'about'], ['kisaran', 'about'], ['sampai', 'to'], ['hingga', 'to'], ['s/d', 'to'],
  ['dan', 'and'], ['atau', 'or'], ['per', 'per'],
]

/** "Rp 75.000 per orang" → "Rp 75,000 per person"; "Rp 25 rb/orang" → "Rp 25k/person" */
export function autoEnPrice(id: string | undefined): string | undefined {
  if (!id?.trim()) return id
  let s = id
  // Indonesian decimal comma before a unit: "1,5 jt" → "1.5 jt"
  s = s.replace(/(\d),(\d{1,2})(?=\s*(?:jt|juta|rb|ribu)\b)/gi, '$1.$2')
  // thousands dots → commas: 2.400.000 → 2,400,000
  s = s.replace(/\d{1,3}(?:\.\d{3})+(?!\d)/g, (n) => n.replace(/\./g, ','))
  // units: rb/ribu → k, jt/juta → M
  s = s.replace(/(\d)\s*(?:rb|ribu)\b/gi, '$1k').replace(/(\d)\s*(?:jt|juta)\b/gi, '$1M')
  return replaceWords(s, PRICE_WORDS)
}

const DAYS: [string, string][] = [
  ['senin', 'Mon'], ['selasa', 'Tue'], ['rabu', 'Wed'], ['kamis', 'Thu'], ["jum'at", 'Fri'], ['jumat', 'Fri'], ['sabtu', 'Sat'], ['minggu', 'Sun'], ['ahad', 'Sun'],
]
const HOURS_WORDS: [string, string][] = [
  ['setiap hari', 'daily'], ['tiap hari', 'daily'], ['buka 24 jam', 'open 24 hours'], ['24 jam', '24 hours'],
  ['hari libur nasional', 'public holidays'], ['libur nasional', 'public holidays'], ['hari libur', 'holidays'], ['akhir pekan', 'weekends'], ['hari kerja', 'weekdays'],
  ['tutup', 'closed'], ['libur', 'closed'], ['buka', 'open'], ['musiman', 'seasonal'], ['dengan reservasi', 'by reservation'], ['reservasi', 'reservation'],
  ['pagi', 'morning'], ['siang', 'midday'], ['sore', 'afternoon'], ['malam', 'evening'],
  ['sampai', 'to'], ['hingga', 'to'], ['s/d', 'to'], ['dan', '&'], ['kecuali', 'except'], ['saat', 'during'], ['bulan puasa', 'Ramadan'], ['ramadan', 'Ramadan'],
]

/** "Setiap hari 08.00–18.00" → "Daily 08:00–18:00"; "Selasa–Minggu" → "Tue–Sun" */
export function autoEnHours(id: string | undefined): string | undefined {
  if (!id?.trim()) return id
  let s = id.replace(/\b(\d{1,2})\.(\d{2})\b/g, '$1:$2')
  s = replaceWords(s, HOURS_WORDS)
  for (const [d, en] of DAYS) s = s.replace(new RegExp(`(^|[^\\p{L}])${d}(?![\\p{L}])`, 'giu'), (_m, pre: string) => pre + en)
  return s
}

/**
 * Tags and badges are short labels. Known ones get their English, anything
 * else stays as written (a proper noun or a word the glossary hasn't met yet).
 */
const GLOSSARY: Record<string, string> = {
  // nature & views
  'pantai': 'Beach', 'tepi pantai': 'Beachfront', 'tepi laut': 'Seaside', 'laut': 'Sea', 'pemandangan': 'Views', 'pemandangan laut': 'Sea view', 'pemandangan gunung': 'Mountain view',
  'gunung': 'Mountain', 'pegunungan': 'Mountains', 'bukit': 'Hills', 'tebing': 'Cliffs', 'air terjun': 'Waterfall', 'danau': 'Lake', 'sungai': 'River', 'goa': 'Cave', 'gua': 'Cave',
  'hutan': 'Forest', 'sawah': 'Rice fields', 'kebun': 'Gardens', 'kebun teh': 'Tea gardens', 'taman': 'Park', 'pulau': 'Island', 'air': 'Water', 'air jernih': 'Clear water',
  'pasir putih': 'White sand', 'pasir pink': 'Pink sand', 'udara sejuk': 'Cool air', 'sejuk': 'Cool', 'terumbu karang': 'Coral reef', 'bawah laut': 'Underwater',
  // mood
  'tenang': 'Quiet', 'suasana tenang': 'Calm atmosphere', 'santai': 'Relaxed', 'ramah': 'Friendly', 'ramai': 'Lively', 'sepi': 'Quiet', 'terpencil': 'Remote', 'romantis': 'Romantic',
  'asri': 'Lush', 'bersih': 'Clean', 'murah': 'Budget', 'ramah anak': 'Kid-friendly', 'ramah keluarga': 'Family-friendly', 'mewah': 'Luxury',
  // activities
  'pendakian': 'Hiking', 'mendaki': 'Hiking', 'trekking': 'Trekking', 'berenang': 'Swimming', 'renang': 'Swimming', 'menyelam': 'Diving', 'selam': 'Diving',
  'bersepeda': 'Cycling', 'berselancar': 'Surfing', 'selancar': 'Surfing', 'memancing': 'Fishing', 'berkemah': 'Camping', 'kemah': 'Camping', 'belanja': 'Shopping',
  'foto': 'Photos', 'spot foto': 'Photo spot', 'aktivitas': 'Activities', 'wisata': 'Sightseeing', 'kuliner': 'Culinary', 'oleh-oleh': 'Souvenirs', 'kerajinan': 'Crafts',
  // food & drink
  'makan & minum': 'Food & drink', 'makan dan minum': 'Food & drink', 'makanan': 'Food', 'minuman': 'Drinks', 'kopi': 'Coffee', 'teh': 'Tea', 'ikan bakar': 'Grilled fish',
  'makanan laut': 'Seafood', 'jajanan': 'Snacks', 'sarapan': 'Breakfast', 'makan malam': 'Dinner', 'makan siang': 'Lunch', 'halal': 'Halal', 'vegetarian': 'Vegetarian',
  'lokal': 'Local', 'khas': 'Local specialty', 'tradisional': 'Traditional', 'pala': 'Nutmeg', 'cengkeh': 'Cloves', 'rempah': 'Spices', 'khas pala': 'Nutmeg specialty',
  // culture & history
  'sejarah': 'History', 'bersejarah': 'Historic', 'budaya': 'Culture', 'adat': 'Customs', 'kolonial': 'Colonial', 'benteng': 'Fort', 'museum': 'Museum', 'candi': 'Temple',
  'pura': 'Temple', 'masjid': 'Mosque', 'gereja': 'Church', 'klenteng': 'Chinese temple', 'keraton': 'Palace', 'desa adat': 'Traditional village', 'desa': 'Village',
  'pasar': 'Market', 'pasar tradisional': 'Traditional market', 'sumur tua': 'Old well', 'warisan': 'Heritage', 'heritage': 'Heritage',
  // timing
  'pagi hari': 'Mornings', 'sore hari': 'Afternoons', 'malam hari': 'Evenings', 'matahari terbit': 'Sunrise', 'matahari terbenam': 'Sunset', 'senja': 'Dusk',
  // stays
  'penginapan': 'Stay', 'kolam renang': 'Pool', 'dekat pantai': 'Near the beach', 'dekat bandara': 'Near the airport',
  // badges
  'pilihan kelana': "Kelana's pick", 'favorit': 'Favourite', 'favorit lokal': 'Local favourite', 'paling populer': 'Most popular', 'populer': 'Popular', 'baru': 'New',
  'tersembunyi': 'Hidden gem', 'wajib dikunjungi': 'Must visit', 'wajib coba': 'Must try', 'cocok untuk pasangan': 'Great for couples', 'cocok untuk keluarga': 'Great for families',
  'cocok pagi hari': 'Best in the morning', 'cocok sore hari': 'Best in the afternoon', 'snorkeling terbaik': 'Best snorkeling', 'sunset terbaik': 'Best sunset', 'sunrise terbaik': 'Best sunrise',
  'pemandangan terbaik': 'Best views', 'harga terjangkau': 'Good value', 'murah meriah': 'Budget-friendly',
}

/** "Cocok untuk X" / "X terbaik" when X is known; otherwise the glossary, otherwise as written */
export function autoEnLabel(id: string | undefined): string | undefined {
  const s = id?.trim()
  if (!s) return id
  const key = s.toLowerCase().replace(/\s+/g, ' ')
  if (GLOSSARY[key]) return GLOSSARY[key]
  const lc = (x: string) => x[0]!.toLowerCase() + x.slice(1)
  let m = key.match(/^cocok untuk (.+)$/)
  if (m && GLOSSARY[m[1]!]) return 'Great for ' + lc(GLOSSARY[m[1]!]!)
  m = key.match(/^(.+) terbaik$/)
  if (m && GLOSSARY[m[1]!]) return 'Best ' + lc(GLOSSARY[m[1]!]!)
  return s
}

export const autoEnTags = (tags: string[] | undefined) => tags?.map((t) => autoEnLabel(t) ?? t)
