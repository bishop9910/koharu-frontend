import { signImageDownload } from '@/api/image'
import { API_BASE_URL } from '@/utils/env'
import { piniaTokenProvider } from '@/utils/token-provider'
import { RequestError, type ApiErrorBody } from '@/utils/request'
import { createZip, sanitizeFilename, saveBlob, type ZipEntryInput } from '@/utils/zip'

export interface DownloadableImage {
  id: string
  filename: string
  status?: string
}

export interface BatchFailure {
  image: DownloadableImage
  error: unknown
}

interface FetchFileResult {
  blob: Blob
  filename: string
}

function absoluteUrl(url: string): string {
  if (/^https?:\/\//i.test(url)) return url
  if (url.startsWith('/')) return `${window.location.origin}${url}`
  const relative = url.replace(/^\.?\//, '')
  if (/^https?:\/\//i.test(API_BASE_URL)) {
    return `${API_BASE_URL.replace(/\/$/, '')}/${relative}`
  }
  return `${window.location.origin}${API_BASE_URL}/${relative}`
}

function appendAccessToken(url: string): string {
  const accessToken = piniaTokenProvider.getAccess()
  if (!accessToken || url.includes('access_token=')) return url
  const separator = url.includes('?') ? '&' : '?'
  return `${url}${separator}access_token=${encodeURIComponent(accessToken)}`
}

function filenameFromResponse(response: Response, fallback: string): string {
  const disposition = response.headers.get('Content-Disposition')
  if (!disposition) return sanitizeFilename(fallback)

  const encoded = disposition.match(/filename\*=UTF-8''([^;]+)/i)
  if (encoded?.[1]) {
    try {
      return sanitizeFilename(decodeURIComponent(encoded[1]))
    } catch {
      return sanitizeFilename(encoded[1])
    }
  }

  const plain = disposition.match(/filename="?([^";]+)"?/i)
  return sanitizeFilename(plain?.[1] ?? fallback)
}

async function readErrorBody(response: Response): Promise<ApiErrorBody | null> {
  try {
    return (await response.json()) as ApiErrorBody
  } catch {
    return null
  }
}

export async function fetchImageFile(image: DownloadableImage): Promise<FetchFileResult> {
  const accessToken = piniaTokenProvider.getAccess() ?? undefined
  const link = await signImageDownload(image.id, accessToken)
  const url = appendAccessToken(absoluteUrl(link.downloadUrl))

  const response = await fetch(url, { credentials: 'include' })
  if (!response.ok) {
    throw new RequestError(response.status, await readErrorBody(response))
  }

  return {
    blob: await response.blob(),
    filename: filenameFromResponse(response, image.filename)
  }
}

export async function downloadSingleImage(image: DownloadableImage): Promise<void> {
  const file = await fetchImageFile(image)
  saveBlob(file.blob, file.filename)
}

export interface BatchDownloadOptions {
  zipName: string
  concurrency?: number
  onProgress?: (done: number, total: number) => void
}

export interface BatchDownloadResult {
  saved: number
  failures: BatchFailure[]
}

export async function downloadImagesAsZip(
  images: DownloadableImage[],
  options: BatchDownloadOptions
): Promise<BatchDownloadResult> {
  if (images.length === 0) throw new Error('请先选择要下载的图片')

  const total = images.length
  const results: Array<FetchFileResult | undefined> = new Array(total)
  const failures: BatchFailure[] = []
  let cursor = 0
  let done = 0
  const concurrency = Math.max(1, Math.min(options.concurrency ?? 3, 6))

  async function worker(): Promise<void> {
    while (cursor < total) {
      const index = cursor
      cursor += 1
      const image = images[index]
      if (!image) continue
      try {
        results[index] = await fetchImageFile(image)
      } catch (error) {
        failures.push({ image, error })
      } finally {
        done += 1
        options.onProgress?.(done, total)
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, total) }, () => worker())
  )

  const entries: ZipEntryInput[] = []
  const usedNames = new Set<string>()
  for (const file of results) {
    if (!file) continue
    const name = uniqueEntryName(file.filename, usedNames)
    entries.push({
      name,
      data: new Uint8Array(await file.blob.arrayBuffer())
    })
  }

  if (entries.length === 0) {
    throw failures[0]?.error ?? new Error('下载失败，请稍后重试')
  }

  saveBlob(createZip(entries), options.zipName)
  return { saved: entries.length, failures }
}

function uniqueEntryName(name: string, used: Set<string>): string {
  if (!used.has(name)) {
    used.add(name)
    return name
  }
  const dot = name.lastIndexOf('.')
  const stem = dot > 0 ? name.slice(0, dot) : name
  const ext = dot > 0 ? name.slice(dot) : ''
  let index = 2
  let candidate = `${stem} (${index})${ext}`
  while (used.has(candidate)) {
    index += 1
    candidate = `${stem} (${index})${ext}`
  }
  used.add(candidate)
  return candidate
}

export function albumZipName(title: string): string {
  return `${sanitizeFilename(title, 'album')}.zip`
}
