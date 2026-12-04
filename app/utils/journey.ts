import { geoDistance } from 'd3-geo'

/**
 * The sample trip the landing page plays on the globe and the journey map:
 * ten days from Jakarta to Sumba. Real places and coordinates; the prices
 * are typical, rounded figures for the example.
 */
export interface JourneyAct { time: string; id: string; en: string; cost: string }
export interface JourneyStop {
  key: string
  name: string
  /** [lon, lat] */
  at: [number, number]
  day: { id: string; en: string }
  /** island this stop is on, for the "pulau" counter */
  island: string
  photo?: string
  /** accent for this stop's postcard and stamp */
  tint: string
  acts: JourneyAct[]
  /** where the group sleeps, with the price per room per night */
  stay: { id: string; en: string; cost: string }
  /** a tip someone in the group left on this stop */
  tip: { id: string; en: string; who: string }
  /** how the group gets to the next stop */
  next?: { id: string; en: string; icon: string }
  /** what the stop costs each person, all in */
  total: string
}

export const JOURNEY: JourneyStop[] = [
  { key: 'jakarta', tint: '#F0713A', name: 'Jakarta', at: [106.85, -6.21], day: { id: 'Hari 1', en: 'Day 1' }, island: 'Jawa', photo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f3/Jakarta_Panorama.jpg/500px-Jakarta_Panorama.jpg', acts: [
    { time: '09.00', id: 'Kumpul di Stasiun Gambir', en: 'Meet at Gambir station', cost: '' },
    { time: '11.00', id: 'Kota Tua dan Museum Fatahillah', en: 'Old Town and Fatahillah Museum', cost: '5rb' },
    { time: '13.00', id: 'Makan siang di Glodok', en: 'Lunch in Glodok', cost: '60rb' },
    { time: '21.15', id: 'Kereta malam ke Yogyakarta', en: 'Night train to Yogyakarta', cost: '350rb' },
  ],
    stay: { id: 'Tidur di kereta', en: 'Sleep on the train', cost: '—' },
    tip: { id: 'Bawa jaket, AC kereta malam dingin banget.', en: 'Bring a jacket, the night train AC is freezing.', who: 'Dimas' },
    next: { id: 'Kereta malam · 8 jam', en: 'Night train · 8 hrs', icon: 'i-lucide-train-front' },
    total: '415rb',
   },
  { key: 'yogya', tint: '#F6C453', name: 'Yogyakarta', at: [110.37, -7.8], day: { id: 'Hari 2–3', en: 'Days 2–3' }, island: 'Jawa', photo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/66/Yogyakarta_Indonesia_Prambanan-temple-complex-02.jpg/500px-Yogyakarta_Indonesia_Prambanan-temple-complex-02.jpg', acts: [
    { time: '05.00', id: 'Matahari terbit di Borobudur', en: 'Sunrise at Borobudur', cost: '450rb' },
    { time: '10.30', id: 'Sepeda keliling desa Candirejo', en: 'Cycling around Candirejo village', cost: '75rb' },
    { time: '16.00', id: 'Prambanan saat senja', en: 'Prambanan at dusk', cost: '50rb' },
    { time: '19.00', id: 'Gudeg di Wijilan', en: 'Gudeg at Wijilan', cost: '35rb' },
  ],
    stay: { id: 'Guesthouse dekat Prawirotaman', en: 'Guesthouse near Prawirotaman', cost: '280rb' },
    tip: { id: 'Tiket sunrise Borobudur dipesan H-7, cepat habis.', en: 'Book Borobudur sunrise a week ahead, it sells out.', who: 'Ayu' },
    next: { id: 'Travel ke Cemoro Lawang · 7 jam', en: 'Shuttle to Cemoro Lawang · 7 hrs', icon: 'i-lucide-bus' },
    total: '1,1jt',
   },
  { key: 'bromo', tint: '#9ED3E6', name: 'Bromo', at: [112.95, -7.94], day: { id: 'Hari 4', en: 'Day 4' }, island: 'Jawa', photo: '/img/photo-bromo.jpg', acts: [
    { time: '03.30', id: 'Jeep ke Penanjakan', en: 'Jeep to Penanjakan', cost: '200rb' },
    { time: '05.15', id: 'Matahari terbit di Penanjakan', en: 'Sunrise at Penanjakan', cost: '' },
    { time: '07.00', id: 'Naik ke kawah Bromo', en: 'Climb to the Bromo crater', cost: '20rb' },
    { time: '09.00', id: 'Sarapan rawon di Cemoro Lawang', en: 'Rawon breakfast in Cemoro Lawang', cost: '30rb' },
  ],
    stay: { id: 'Homestay Cemoro Lawang', en: 'Homestay in Cemoro Lawang', cost: '250rb' },
    tip: { id: 'Sewa sarung tangan di bawah, jam 4 pagi bisa 5°C.', en: 'Rent gloves at the bottom, it’s 5°C at 4am.', who: 'Sari' },
    next: { id: 'Mobil + kapal ke Bali · 9 jam', en: 'Car + ferry to Bali · 9 hrs', icon: 'i-lucide-ship' },
    total: '625rb',
   },
  { key: 'ubud', tint: '#8CC7A1', name: 'Ubud', at: [115.26, -8.51], day: { id: 'Hari 5–6', en: 'Days 5–6' }, island: 'Bali', photo: '/img/photo-ubud.jpg', acts: [
    { time: '08.00', id: 'Sawah Tegallalang', en: 'Tegallalang rice terraces', cost: '25rb' },
    { time: '11.00', id: 'Kelas memasak Bali', en: 'Balinese cooking class', cost: '350rb' },
    { time: '16.00', id: 'Pura Tirta Empul', en: 'Tirta Empul temple', cost: '50rb' },
    { time: '19.30', id: 'Tari Kecak di Pura Dalem', en: 'Kecak dance at Pura Dalem', cost: '100rb' },
  ],
    stay: { id: 'Villa kecil di Penestanan', en: 'Small villa in Penestanan', cost: '450rb' },
    tip: { id: 'Pakai kain saat ke pura, bisa pinjam di pintu masuk.', en: 'Wear a sarong at temples, you can borrow one at the gate.', who: 'Ayu' },
    next: { id: 'Fast boat ke Gili Air · 2 jam', en: 'Fast boat to Gili Air · 2 hrs', icon: 'i-lucide-sailboat' },
    total: '1,4jt',
   },
  { key: 'lombok', tint: '#F4A6A0', name: 'Lombok', at: [116.32, -8.65], day: { id: 'Hari 7', en: 'Day 7' }, island: 'Lombok', photo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/ef/Gili_Air_Island_from_Gili_Meno_Island%2C_Indonesia.jpg/500px-Gili_Air_Island_from_Gili_Meno_Island%2C_Indonesia.jpg', acts: [
    { time: '10.00', id: 'Kapal ke Gili Air', en: 'Boat to Gili Air', cost: '85rb' },
    { time: '13.00', id: 'Snorkeling dengan penyu', en: 'Snorkelling with turtles', cost: '150rb' },
    { time: '17.30', id: 'Sunset di sisi barat pulau', en: 'Sunset on the west side', cost: '' },
    { time: '18.30', id: 'Ayam taliwang', en: 'Ayam taliwang dinner', cost: '60rb' },
  ],
    stay: { id: 'Bungalow di Gili Air', en: 'Bungalow on Gili Air', cost: '400rb' },
    tip: { id: 'Bawa uang tunai, ATM di Gili sering kosong.', en: 'Bring cash, the ATMs on Gili often run dry.', who: 'Dimas' },
    next: { id: 'Pesawat ke Waingapu · 1,5 jam', en: 'Flight to Waingapu · 1.5 hrs', icon: 'i-lucide-plane' },
    total: '895rb',
   },
  { key: 'sumba', tint: '#F6C453', name: 'Sumba', at: [119.99, -9.65], day: { id: 'Hari 8–10', en: 'Days 8–10' }, island: 'Sumba', photo: '/img/photo-sumba.jpg', acts: [
    { time: '07.30', id: 'Bukit Wairinding', en: 'Wairinding hills', cost: '40rb' },
    { time: '11.00', id: 'Kampung adat Praijing', en: 'Praijing traditional village', cost: '50rb' },
    { time: '14.00', id: 'Air terjun Tanggedu', en: 'Tanggedu waterfall', cost: '100rb' },
    { time: '16.30', id: 'Senja di Pantai Walakiri', en: 'Sunset at Walakiri beach', cost: 'gratis' },
  ],
    stay: { id: 'Penginapan di Waingapu', en: 'Guesthouse in Waingapu', cost: '350rb' },
    tip: { id: 'Sewa mobil + sopir, jalan ke Tanggedu berat.', en: 'Hire a car with a driver, the road to Tanggedu is rough.', who: 'Sari' },
    total: '1,6jt',
   },
]

const EARTH_KM = 6371
/** straight-line km from the previous stop (0 for the first) */
export const JOURNEY_LEGS_KM = JOURNEY.map((s, i) => (i ? Math.round(geoDistance(JOURNEY[i - 1]!.at, s.at) * EARTH_KM) : 0))
export const JOURNEY_TOTAL_KM = JOURNEY_LEGS_KM.reduce((a, b) => a + b, 0)
/** last day number reached at each stop */
export const JOURNEY_DAYS = [1, 3, 4, 6, 7, 10]

/** km travelled, days and islands at a point along the route (0..stops-1, fractional mid-leg) */
export function journeyAt(t: number) {
  const i = Math.max(0, Math.min(JOURNEY.length - 1, Math.floor(t)))
  const f = t - i
  let km = 0
  for (let j = 1; j <= i; j++) km += JOURNEY_LEGS_KM[j]!
  if (i < JOURNEY.length - 1) km += JOURNEY_LEGS_KM[i + 1]! * f
  const islands = new Set(JOURNEY.slice(0, i + 1).map((s) => s.island)).size
  return { km: Math.round(km), days: JOURNEY_DAYS[i]!, islands, stop: i }
}
