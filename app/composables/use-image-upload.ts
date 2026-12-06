import { MAX_IMAGE_BYTES, MAX_IMAGE_LABEL, tooBigMessage } from '#shared/utils/upload'
import { shrinkImage } from '~/utils/shrink-image'

/**
 * Admin image upload → Supabase Storage (through /api/admin/upload), returns
 * public URLs. Photos are first scaled down and compressed in the browser
 * (see shrinkImage), so a big phone photo just works; a file that is still over
 * the limit is stopped here, and `error` keeps a plain reason on screen until
 * the next pick or `clearError()`.
 */
export function useImageUpload() {
  const { apiFetch } = useApi()
  const uploading = ref(false)
  /** what went wrong on the last pick, shown inline under the field */
  const error = ref('')

  /** why a file isn't a picture, or '' when it is */
  function notImage(file: File): string {
    if (file.type && !file.type.startsWith('image/')) return `"${file.name}" bukan gambar.`
    if (!file.type && !/\.(jpe?g|png|webp|gif|avif|heic|heif)$/i.test(file.name)) return `"${file.name}" bukan gambar.`
    return ''
  }

  /** the file to send (smaller when it could be shrunk), or the reason it can't be sent */
  async function prepare(file: File): Promise<{ file: File } | { why: string }> {
    const why = notImage(file)
    if (why) return { why }
    const small = await shrinkImage(file)
    // name the original in the message: that's the file the admin picked
    if (small.size > MAX_IMAGE_BYTES) return { why: tooBigMessage(file.name, small.size) }
    return { file: small }
  }

  /** the server's or the host's reason, in words an admin can act on */
  function reason(file: File, e: unknown): string {
    const err = e as { statusCode?: number; status?: number; data?: { statusMessage?: string; message?: string } }
    const code = err?.statusCode ?? err?.status
    // 413 comes from the host (Vercel) when the body is too large, before our code runs
    if (code === 413) return tooBigMessage(file.name, file.size)
    if (code === 401 || code === 403) return 'Sesi admin habis atau akun ini bukan admin. Masuk lagi lalu coba unggah ulang.'
    const msg = err?.data?.statusMessage || err?.data?.message
    if (msg) return `"${file.name}" gagal diunggah: ${msg}`
    if (!code) return `"${file.name}" gagal diunggah: koneksi terputus. Coba lagi.`
    return `"${file.name}" gagal diunggah (kode ${code}). Coba lagi.`
  }

  async function send(file: File): Promise<string> {
    const fd = new FormData()
    fd.append('file', file)
    const res = await apiFetch<{ url: string }>('/api/admin/upload', { method: 'POST', body: fd })
    return res.url
  }

  /** one file; null when it was refused or failed (see `error`) */
  async function upload(file: File | undefined | null): Promise<string | null> {
    if (!file) return null
    error.value = ''
    uploading.value = true
    try {
      const ready = await prepare(file)
      if ('why' in ready) { error.value = ready.why; return null }
      return await send(ready.file)
    } catch (e) {
      error.value = reason(file, e)
      return null
    } finally {
      uploading.value = false
    }
  }

  /**
   * Several files, one after another, at most `room` of them. Returns the URLs
   * that made it; `error` lists every file that didn't and why.
   */
  async function uploadMany(files: FileList | File[] | null | undefined, room = Infinity): Promise<string[]> {
    const all = [...(files || [])]
    if (!all.length) return []
    const problems: string[] = []
    const take = all.slice(0, Math.max(0, room))
    if (all.length > take.length) problems.push(`${all.length - take.length} foto tidak diunggah karena galeri sudah penuh.`)
    const urls: string[] = []
    uploading.value = true
    try {
      for (const f of take) {
        const ready = await prepare(f)
        if ('why' in ready) { problems.push(ready.why); continue }
        try { urls.push(await send(ready.file)) } catch (e) { problems.push(reason(f, e)) }
      }
    } finally {
      uploading.value = false
    }
    error.value = problems.join('\n')
    return urls
  }

  const clearError = () => { error.value = '' }
  return { uploading, error, upload, uploadMany, clearError, maxLabel: MAX_IMAGE_LABEL }
}
