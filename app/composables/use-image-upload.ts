import { MAX_IMAGE_BYTES, MAX_IMAGE_LABEL, tooBigMessage } from '#shared/utils/upload'

/**
 * Admin image upload → Supabase Storage (through /api/admin/upload), returns
 * public URLs. Files over the limit are stopped here, before uploading, and
 * `error` keeps a plain reason on screen until the next pick or `clearError()`.
 */
export function useImageUpload() {
  const { apiFetch } = useApi()
  const uploading = ref(false)
  /** what went wrong on the last pick, shown inline under the field */
  const error = ref('')

  /** why a file can't be sent, or '' when it can */
  function check(file: File): string {
    if (file.type && !file.type.startsWith('image/')) return `"${file.name}" bukan gambar.`
    if (!file.type && !/\.(jpe?g|png|webp|gif|avif|heic|heif)$/i.test(file.name)) return `"${file.name}" bukan gambar.`
    if (file.size > MAX_IMAGE_BYTES) return tooBigMessage(file.name, file.size)
    return ''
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
    error.value = check(file)
    if (error.value) return null
    uploading.value = true
    try {
      return await send(file)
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
        const why = check(f)
        if (why) { problems.push(why); continue }
        try { urls.push(await send(f)) } catch (e) { problems.push(reason(f, e)) }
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
