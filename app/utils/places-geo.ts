/**
 * Rough map positions for Indonesian destinations, so a route can be pinned on
 * a map from its name and place text alone (routes don't store coordinates).
 * First match wins; order the specific names before the broad ones.
 */
const SPOTS: [RegExp, [number, number]][] = [
  [/labuan bajo|komodo|flores/i, [119.9, -8.5]],
  [/sumba|waingapu|waikabubak/i, [120.0, -9.65]],
  [/lombok|gili|mataram|rinjani/i, [116.3, -8.65]],
  [/sumbawa/i, [117.4, -8.6]],
  [/bali|ubud|denpasar|nusa penida|canggu|seminyak/i, [115.2, -8.45]],
  [/bromo|ijen|banyuwangi|cemoro/i, [113.4, -7.95]],
  [/malang|\bbatu\b/i, [112.6, -7.97]],
  [/surabaya/i, [112.75, -7.25]],
  [/karimunjawa/i, [110.45, -5.85]],
  [/yogya|jogja|borobudur|prambanan/i, [110.37, -7.8]],
  [/solo|surakarta/i, [110.82, -7.57]],
  [/semarang|dieng/i, [110.1, -7.1]],
  [/pangandaran/i, [108.65, -7.7]],
  [/garut/i, [107.9, -7.2]],
  [/bandung|ciwidey|lembang/i, [107.6, -6.95]],
  [/bogor|puncak/i, [106.8, -6.6]],
  [/jakarta|kepulauan seribu/i, [106.85, -6.2]],
  [/belitung/i, [107.9, -2.85]],
  [/toba|samosir|medan/i, [98.8, 2.6]],
  [/bukittinggi|padang/i, [100.4, -0.6]],
  [/aceh|sabang/i, [95.3, 5.6]],
  [/derawan/i, [118.6, 2.3]],
  [/toraja/i, [119.9, -3.0]],
  [/makassar/i, [119.4, -5.15]],
  [/wakatobi/i, [123.6, -5.3]],
  [/manado|bunaken/i, [124.8, 1.5]],
  [/banda neira|\bbanda\b/i, [129.9, -4.52]],
  [/raja ampat|sorong/i, [130.5, -0.5]],
]

/** [lon, lat] for a destination text, or null when it isn't one we know */
export function placeAt(text: string): [number, number] | null {
  for (const [re, at] of SPOTS) if (re.test(text)) return at
  return null
}
