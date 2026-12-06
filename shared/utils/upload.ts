/**
 * Image upload limit. Uploads go through the app's server, which on Vercel is a
 * function that refuses request bodies over 4.5 MB before our code runs, so the
 * limit is set there (decimal MB, a little under Vercel's own cap).
 */
export const MAX_IMAGE_BYTES = 4_500_000
export const MAX_IMAGE_LABEL = '4,5 MB'

/** 6.234.112 bytes -> "6,2 MB" */
export function formatMb(bytes: number): string {
  return (bytes / 1_000_000).toLocaleString('id-ID', { maximumFractionDigits: 1, minimumFractionDigits: 1 }) + ' MB'
}

/** the message shown when a file is over the limit */
export function tooBigMessage(name: string, bytes: number): string {
  return `"${name}" ${formatMb(bytes)}, lebih dari batas ${MAX_IMAGE_LABEL} per foto dan tidak bisa dikecilkan otomatis di browser ini. Ekspor ulang sebagai JPG dengan lebar 1600px lalu unggah lagi.`
}
