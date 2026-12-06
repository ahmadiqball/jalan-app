/**
 * Photos are shown at most ~800px wide (x2 for sharp screens), so anything
 * bigger only makes pages slow: a 3 MB phone PNG took 8 s to load as a thumbnail.
 * Before upload, photos are scaled to fit PHOTO_MAX_SIDE and re-encoded as WebP
 * (JPEG where the browser can't write WebP). Runs in the browser only.
 */
export const PHOTO_MAX_SIDE = 1600
const QUALITY = 0.82
/** a photo already this small and within the size is sent as it is */
const SMALL_ENOUGH = 400_000

export async function shrinkImage(file: File, maxSide = PHOTO_MAX_SIDE): Promise<File> {
  // GIFs may be animated, SVGs are drawings; HEIC can't be decoded by most browsers
  if (!/^image\/(jpeg|png|webp|avif|bmp)$/.test(file.type)) return file
  let bmp: ImageBitmap
  try {
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    return file // not decodable here: let the size check and the server decide
  }
  try {
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height))
    if (scale === 1 && file.size <= SMALL_ENOUGH) return file
    const w = Math.max(1, Math.round(bmp.width * scale))
    const h = Math.max(1, Math.round(bmp.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    ctx.imageSmoothingQuality = 'high'
    const encode = (type: string) => new Promise<Blob | null>((res) => canvas.toBlob(res, type, QUALITY))

    ctx.drawImage(bmp, 0, 0, w, h)
    let blob = await encode('image/webp')
    let ext = 'webp'
    // Safari before 17 writes PNG when asked for WebP: use JPEG on white instead
    if (!blob || blob.type !== 'image/webp') {
      ctx.globalCompositeOperation = 'destination-over'
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, w, h)
      blob = await encode('image/jpeg')
      ext = 'jpg'
    }
    if (!blob || (scale === 1 && blob.size >= file.size)) return file
    const base = file.name.replace(/\.[^.]+$/, '') || 'foto'
    return new File([blob], `${base}.${ext}`, { type: blob.type, lastModified: file.lastModified })
  } finally {
    bmp.close()
  }
}
