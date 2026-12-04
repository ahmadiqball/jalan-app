/**
 * Rough map positions for Indonesian destinations, so a route can be pinned on
 * a map from its name and place text alone (routes don't store coordinates).
 * First match wins; order the specific names before the broad ones.
 */
const SPOTS: [RegExp, [number, number], string][] = [
  [/labuan bajo|komodo|flores/i, [119.9, -8.5], 'Labuan Bajo'],
  [/sumba|waingapu|waikabubak/i, [120.0, -9.65], 'Sumba'],
  [/lombok|gili|mataram|rinjani/i, [116.3, -8.65], 'Lombok'],
  [/sumbawa/i, [117.4, -8.6], 'Sumbawa'],
  [/bali|ubud|denpasar|nusa penida|canggu|seminyak/i, [115.2, -8.45], 'Bali'],
  [/bromo|ijen|banyuwangi|cemoro/i, [113.4, -7.95], 'Bromo–Ijen'],
  [/malang|\bbatu\b/i, [112.6, -7.97], 'Malang'],
  [/surabaya/i, [112.75, -7.25], 'Surabaya'],
  [/karimunjawa/i, [110.45, -5.85], 'Karimunjawa'],
  [/yogya|jogja|borobudur|prambanan/i, [110.37, -7.8], 'Yogyakarta'],
  [/solo|surakarta/i, [110.82, -7.57], 'Solo'],
  [/semarang|dieng/i, [110.1, -7.1], 'Dieng'],
  [/pangandaran/i, [108.65, -7.7], 'Pangandaran'],
  [/garut/i, [107.9, -7.2], 'Garut'],
  [/bandung|ciwidey|lembang/i, [107.6, -6.95], 'Bandung'],
  [/bogor|puncak/i, [106.8, -6.6], 'Bogor'],
  [/jakarta|kepulauan seribu/i, [106.85, -6.2], 'Jakarta'],
  [/belitung/i, [107.9, -2.85], 'Belitung'],
  [/toba|samosir|medan/i, [98.8, 2.6], 'Toba'],
  [/bukittinggi|padang/i, [100.4, -0.6], 'Sumatra Barat'],
  [/aceh|sabang/i, [95.3, 5.6], 'Aceh'],
  [/derawan/i, [118.6, 2.3], 'Derawan'],
  [/toraja/i, [119.9, -3.0], 'Toraja'],
  [/makassar/i, [119.4, -5.15], 'Makassar'],
  [/wakatobi/i, [123.6, -5.3], 'Wakatobi'],
  [/manado|bunaken/i, [124.8, 1.5], 'Manado'],
  [/banda neira|\bbanda\b/i, [129.9, -4.52], 'Banda Neira'],
  [/raja ampat|sorong/i, [130.5, -0.5], 'Raja Ampat'],
]

/** [lon, lat] for a destination text, or null when it isn't one we know */
export function placeAt(text: string): [number, number] | null {
  for (const [re, at] of SPOTS) if (re.test(text)) return at
  return null
}

/** the area a destination text belongs to (name and spot), for grouping routes on a map */
export function placeArea(text: string): { key: string, label: string, at: [number, number] } | null {
  for (const [re, at, label] of SPOTS) if (re.test(text)) return { key: label.toLowerCase().replace(/[^a-z]+/g, '-'), label, at }
  return null
}
