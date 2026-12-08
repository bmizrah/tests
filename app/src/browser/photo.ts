/**
 * Proof photos for chores ("📸 the tidy room"): shrunk in the browser to a small JPEG,
 * stored on the family server (not in the shared state), shown to the parents in Approvals.
 * The server deletes them after two weeks.
 */
export { PHOTO_ID } from '../lib/photoId'

export async function shrinkPhoto(file: File, max = 1280, quality = 0.72): Promise<Blob> {
  const img = await createImageBitmap(file)
  const scale = Math.min(1, max / Math.max(img.width, img.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(img.width * scale)
  canvas.height = Math.round(img.height * scale)
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
  img.close()
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('photo'))), 'image/jpeg', quality))
}

/** Uploads the photo and returns its id. */
export async function uploadPhoto(file: File): Promise<string> {
  const blob = await shrinkPhoto(file)
  const r = await fetch('/api/photo', { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: blob })
  const j = (await r.json().catch(() => ({}))) as { id?: string; error?: string }
  if (!r.ok || !j.id) throw new Error(j.error || 'לא הצלחנו לשלוח את התמונה')
  return j.id
}

export const photoUrl = (id: string) => `/api/photo/${id}`
