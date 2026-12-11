/**
 * Proof photos for chores ("📸 the tidy room"): shrunk in the browser to a small JPEG,
 * stored on the family server (not in the shared state), shown to the parents in Approvals.
 * The server deletes them after two weeks.
 */
export { PHOTO_ID } from '../lib/photoId'

/** Decode the picture – createImageBitmap where it works, otherwise through an <img> (older phones). */
async function decode(file: File): Promise<{ src: CanvasImageSource; w: number; h: number; done: () => void }> {
  try {
    const img = await createImageBitmap(file)
    return { src: img, w: img.width, h: img.height, done: () => img.close() }
  } catch {
    const url = URL.createObjectURL(file)
    const img = new Image()
    await new Promise<void>((ok, fail) => { img.onload = () => ok(); img.onerror = () => fail(new Error('decode')); img.src = url })
    return { src: img, w: img.naturalWidth, h: img.naturalHeight, done: () => URL.revokeObjectURL(url) }
  }
}

export async function shrinkPhoto(file: File, max = 1280, quality = 0.72): Promise<Blob> {
  let pic
  try { pic = await decode(file) } catch { throw new Error('לא הצלחנו לפתוח את התמונה – נסו לצלם שוב') }
  const scale = Math.min(1, max / Math.max(pic.w, pic.h))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(pic.w * scale)
  canvas.height = Math.round(pic.h * scale)
  canvas.getContext('2d')!.drawImage(pic.src, 0, 0, canvas.width, canvas.height)
  pic.done()
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('לא הצלחנו לעבד את התמונה'))), 'image/jpeg', quality))
}

/** Uploads the photo and returns its id – tries up to 3 times (a weak connection can cut an upload in the middle). */
export async function uploadPhoto(file: File): Promise<string> {
  const blob = await shrinkPhoto(file)
  let last = 'לא הצלחנו לשלוח את התמונה – בדקו את החיבור ונסו שוב'
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 1200 * attempt))
    try {
      const r = await fetch('/api/photo', { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: blob })
      const j = (await r.json().catch(() => ({}))) as { id?: string; error?: string }
      if (r.ok && j.id) return j.id
      if (r.status === 400 || r.status === 401) throw new Error(j.error || last)
      last = j.error || last
    } catch (e) {
      if (e instanceof Error && e.message !== 'Failed to fetch' && !(e instanceof TypeError)) throw e
    }
  }
  throw new Error(last)
}

export const photoUrl = (id: string) => `/api/photo/${id}`
