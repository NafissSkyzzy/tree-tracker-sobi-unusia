import {
  ALLOWED_PHOTO_MIME_TYPES,
  MAX_PHOTO_SIZE_BYTES,
  MAX_UPLOAD_PHOTO_SIZE_BYTES,
} from '../constants/formOptions'

export type PhotoCompressionErrorCode =
  | 'invalid_type'
  | 'empty'
  | 'too_large'
  | 'too_many_pixels'
  | 'aborted'
  | 'decode_failed'
  | 'canvas_unavailable'
  | 'encode_failed'

export class PhotoCompressionError extends Error {
  readonly code: PhotoCompressionErrorCode

  constructor(code: PhotoCompressionErrorCode, message: string) {
    super(message)
    this.name = 'PhotoCompressionError'
    this.code = code
  }
}

export type SupportedInputPhotoMime = 'image/jpeg' | 'image/png' | 'image/webp'
export type CompressedOutputPhotoMime = 'image/webp' | 'image/jpeg'

export interface CompressedPhotoResult {
  file: File
  originalSizeBytes: number
  compressedSizeBytes: number
  originalWidth: number
  originalHeight: number
  width: number
  height: number
  mimeType: CompressedOutputPhotoMime
  wasResized: boolean
}

// Keep raw input cap at 10 MB while enforcing the 3 MB submit-tree Edge Function cap on output.
export const MAX_INPUT_PHOTO_BYTES = MAX_PHOTO_SIZE_BYTES
export const MAX_OUTPUT_PHOTO_BYTES = MAX_UPLOAD_PHOTO_SIZE_BYTES

export const PHOTO_COMPRESSION_CONFIG = {
  maxDimension: 1600,
  minDimension: 960,
  targetMaxBytes: 500 * 1024,
  // Guards mobile RAM against decompression bombs (25 MP RGBA canvas ~ 100 MB peak).
  maxSourceDimension: 8192,
  maxSourcePixels: 25_000_000,
  primaryQualitySteps: [0.82, 0.72, 0.6, 0.48] as readonly number[],
  downscaleFactor: 0.85,
  downscaleQualitySteps: [0.7, 0.54] as readonly number[],
} as const

export interface CompressTreePhotoOptions {
  signal?: AbortSignal | undefined
}

const HEIC_MIME_TYPES = new Set(['image/heic', 'image/heif', 'image/heic-sequence', 'image/heif-sequence'])

export function isHeicLikeFile(file: File): boolean {
  const normalizedType = file.type.trim().toLowerCase()
  if (HEIC_MIME_TYPES.has(normalizedType)) return true
  const ext = file.name.split('.').pop()?.trim().toLowerCase() ?? ''
  return ext === 'heic' || ext === 'heif'
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new PhotoCompressionError('aborted', 'Proses kompresi foto dibatalkan.')
  }
}

interface DecodedImageSource {
  source: CanvasImageSource
  width: number
  height: number
  cleanup: () => void
}

const MIME_TO_OUTPUT_EXTENSION: Readonly<Record<CompressedOutputPhotoMime, string>> = {
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
}

const EXTENSION_TO_INPUT_MIME: Readonly<Record<string, SupportedInputPhotoMime>> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
}

export function resolveAcceptedPhotoMime(file: File): SupportedInputPhotoMime | null {
  const normalizedType = file.type.trim().toLowerCase()
  if (normalizedType === 'image/jpg') {
    return 'image/jpeg'
  }
  if (
    (normalizedType === 'image/jpeg' ||
      normalizedType === 'image/png' ||
      normalizedType === 'image/webp') &&
    ALLOWED_PHOTO_MIME_TYPES.includes(normalizedType)
  ) {
    return normalizedType
  }

  // Some Android WebViews leave file.type empty; fall back cautiously to extension
  // while still verifying the actual image bytes during decode.
  if (normalizedType.length === 0) {
    const ext = file.name.split('.').pop()?.trim().toLowerCase() ?? ''
    const inferred = EXTENSION_TO_INPUT_MIME[ext]
    if (inferred && ALLOWED_PHOTO_MIME_TYPES.includes(inferred)) {
      return inferred
    }
  }

  return null
}

function buildOutputFilename(originalName: string, mimeType: CompressedOutputPhotoMime): string {
  const ext = MIME_TO_OUTPUT_EXTENSION[mimeType]
  const dotIndex = originalName.lastIndexOf('.')
  const rawBase = dotIndex > 0 ? originalName.slice(0, dotIndex) : originalName
  const safeBase = rawBase.trim().replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '')
  return `${safeBase || 'foto-pohon'}.${ext}`
}

function fitWithinMaxDimension(
  width: number,
  height: number,
  maxDimension: number,
): { width: number; height: number; wasResized: boolean } {
  const longest = Math.max(width, height)
  if (longest <= maxDimension) {
    return { width, height, wasResized: false }
  }
  const scale = maxDimension / longest
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    wasResized: true,
  }
}

async function decodeWithImageElement(file: File): Promise<DecodedImageSource> {
  const objectUrl = URL.createObjectURL(file)
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => reject(new Error('Image decode failed'))
      img.src = objectUrl
    })

    const width = image.naturalWidth
    const height = image.naturalHeight
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
      throw new Error('Invalid image dimensions')
    }

    return {
      source: image,
      width,
      height,
      cleanup: () => {
        URL.revokeObjectURL(objectUrl)
      },
    }
  } catch {
    URL.revokeObjectURL(objectUrl)
    throw new PhotoCompressionError(
      'decode_failed',
      'Foto tidak dapat dibaca atau file rusak. Ambil atau pilih foto JPEG, PNG, atau WebP lain.',
    )
  }
}

async function decodePhoto(file: File): Promise<DecodedImageSource> {
  // Prefer createImageBitmap with EXIF orientation normalization; fall back to HTMLImageElement.
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
      if (bitmap.width > 0 && bitmap.height > 0) {
        return {
          source: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          cleanup: () => {
            bitmap.close()
          },
        }
      }
      bitmap.close()
    } catch {
      // Fall through to HTMLImageElement for browsers lacking createImageBitmap options support.
    }
  }

  return await decodeWithImageElement(file)
}

function drawToCanvas(
  canvas: HTMLCanvasElement,
  source: CanvasImageSource,
  width: number,
  height: number,
  fillWhiteBackground: boolean,
): void {
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new PhotoCompressionError(
      'canvas_unavailable',
      'Browser tidak mendukung pengolahan gambar. Gunakan browser versi terbaru.',
    )
  }

  ctx.clearRect(0, 0, width, height)
  if (fillWhiteBackground) {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, width, height)
  }

  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, 0, 0, width, height)
}

function encodeCanvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: CompressedOutputPhotoMime,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality)
  })
}

async function tryEncodeFormat(
  canvas: HTMLCanvasElement,
  source: CanvasImageSource,
  width: number,
  height: number,
  mimeType: CompressedOutputPhotoMime,
  qualities: readonly number[],
  bestExisting: Blob | null,
  signal?: AbortSignal,
): Promise<{
  supported: boolean
  blob: Blob | null
  updatedBest: boolean
  hitTarget: boolean
}> {
  throwIfAborted(signal)
  drawToCanvas(canvas, source, width, height, mimeType === 'image/jpeg')

  let best = bestExisting
  let updatedBest = false
  for (let i = 0; i < qualities.length; i += 1) {
    throwIfAborted(signal)
    const quality = qualities[i]
    if (quality === undefined) continue
    const blob = await encodeCanvasToBlob(canvas, mimeType, quality)
    throwIfAborted(signal)
    if (!blob) {
      return { supported: false, blob: best, updatedBest, hitTarget: false }
    }

    // Some browsers silently return image/png when requested WebP encoding is unsupported.
    if (blob.type !== mimeType) {
      return { supported: false, blob: best, updatedBest, hitTarget: false }
    }

    if (!best || blob.size < best.size) {
      best = blob
      updatedBest = true
    }

    if (blob.size <= PHOTO_COMPRESSION_CONFIG.targetMaxBytes) {
      return { supported: true, blob, updatedBest: true, hitTarget: true }
    }
  }

  return { supported: true, blob: best, updatedBest, hitTarget: false }
}

// Compresses a participant photo strictly in the browser before preview and upload.
// Never returns the original file on failure so unoptimized/corrupt uploads cannot slip through.
export async function compressTreePhoto(
  file: File,
  options: CompressTreePhotoOptions = {},
): Promise<CompressedPhotoResult> {
  const { signal } = options
  throwIfAborted(signal)

  if (!(file instanceof File)) {
    throw new PhotoCompressionError('invalid_type', 'File foto tidak valid.')
  }

  if (isHeicLikeFile(file)) {
    throw new PhotoCompressionError(
      'invalid_type',
      'Format HEIC/HEIF belum didukung langsung. Ubah pengaturan kamera ke JPEG atau pilih file JPEG, PNG, atau WebP.',
    )
  }

  const inputMime = resolveAcceptedPhotoMime(file)
  if (!inputMime) {
    throw new PhotoCompressionError(
      'invalid_type',
      'Format foto tidak didukung. Gunakan file JPEG, PNG, atau WebP.',
    )
  }

  if (file.size <= 0) {
    throw new PhotoCompressionError('empty', 'File foto kosong. Ambil atau pilih foto lain.')
  }

  if (file.size > MAX_INPUT_PHOTO_BYTES) {
    throw new PhotoCompressionError(
      'too_large',
      `Ukuran file input melebihi batas ${(MAX_INPUT_PHOTO_BYTES / (1024 * 1024)).toFixed(0)} MB (${(file.size / (1024 * 1024)).toFixed(2)} MB).`,
    )
  }

  if (typeof document === 'undefined') {
    throw new PhotoCompressionError(
      'canvas_unavailable',
      'Kompresi foto hanya dapat dijalankan di browser.',
    )
  }

  const decoded = await decodePhoto(file)
  let canvas: HTMLCanvasElement | null = null
  try {
    throwIfAborted(signal)

    const sourcePixels = decoded.width * decoded.height
    if (
      decoded.width > PHOTO_COMPRESSION_CONFIG.maxSourceDimension ||
      decoded.height > PHOTO_COMPRESSION_CONFIG.maxSourceDimension ||
      !Number.isFinite(sourcePixels) ||
      sourcePixels > PHOTO_COMPRESSION_CONFIG.maxSourcePixels
    ) {
      const megapixels = (sourcePixels / 1_000_000).toFixed(1)
      throw new PhotoCompressionError(
        'too_many_pixels',
        `Resolusi foto terlalu besar (${decoded.width}x${decoded.height} px, ${megapixels} MP). Gunakan foto dengan resolusi maksimal 25 MP dan sisi terpanjang 8.192 px agar perangkat tetap stabil.`,
      )
    }

    const initialSize = fitWithinMaxDimension(
      decoded.width,
      decoded.height,
      PHOTO_COMPRESSION_CONFIG.maxDimension,
    )

    canvas = document.createElement('canvas')
    let currentWidth = initialSize.width
    let currentHeight = initialSize.height
    let bestWidth = initialSize.width
    let bestHeight = initialSize.height
    let outputMime: CompressedOutputPhotoMime = 'image/webp'

    // Prefer WebP (smaller size + preserves transparency); fall back cleanly to JPEG.
    let attempt = await tryEncodeFormat(
      canvas,
      decoded.source,
      currentWidth,
      currentHeight,
      'image/webp',
      PHOTO_COMPRESSION_CONFIG.primaryQualitySteps,
      null,
      signal,
    )

    if (!attempt.supported) {
      outputMime = 'image/jpeg'
      attempt = await tryEncodeFormat(
        canvas,
        decoded.source,
        currentWidth,
        currentHeight,
        'image/jpeg',
        PHOTO_COMPRESSION_CONFIG.primaryQualitySteps,
        null,
        signal,
      )
    }

    if (!attempt.supported) {
      throw new PhotoCompressionError(
        'encode_failed',
        'Browser gagal mengompresi foto ke format WebP atau JPEG. Coba gunakan browser lain.',
      )
    }

    let bestBlob = attempt.blob
    let hitTarget = attempt.hitTarget

    // If still above the 500 KB target after quality steps, gently step down dimensions.
    while (
      !hitTarget &&
      Math.max(currentWidth, currentHeight) > PHOTO_COMPRESSION_CONFIG.minDimension
    ) {
      throwIfAborted(signal)
      const nextLongest = Math.max(
        PHOTO_COMPRESSION_CONFIG.minDimension,
        Math.round(Math.max(currentWidth, currentHeight) * PHOTO_COMPRESSION_CONFIG.downscaleFactor),
      )
      const resized = fitWithinMaxDimension(decoded.width, decoded.height, nextLongest)
      if (resized.width >= currentWidth && resized.height >= currentHeight) {
        break
      }

      currentWidth = resized.width
      currentHeight = resized.height
      const pass = await tryEncodeFormat(
        canvas,
        decoded.source,
        currentWidth,
        currentHeight,
        outputMime,
        PHOTO_COMPRESSION_CONFIG.downscaleQualitySteps,
        bestBlob,
        signal,
      )

      if (!pass.supported) break
      if (pass.updatedBest && pass.blob) {
        bestBlob = pass.blob
        bestWidth = currentWidth
        bestHeight = currentHeight
      }
      hitTarget = pass.hitTarget
    }

    throwIfAborted(signal)

    if (!bestBlob || bestBlob.size <= 0) {
      throw new PhotoCompressionError(
        'encode_failed',
        'Gagal menghasilkan file foto hasil kompresi. Silakan ambil atau pilih ulang foto.',
      )
    }

    if (bestBlob.type !== 'image/webp' && bestBlob.type !== 'image/jpeg') {
      throw new PhotoCompressionError(
        'encode_failed',
        'Format hasil kompresi tidak sesuai kebijakan penyimpanan. Gunakan foto lain.',
      )
    }

    if (bestBlob.size > MAX_OUTPUT_PHOTO_BYTES) {
      throw new PhotoCompressionError(
        'too_large',
        `Ukuran foto hasil kompresi masih melebihi batas penyimpanan ${(MAX_OUTPUT_PHOTO_BYTES / (1024 * 1024)).toFixed(0)} MB.`,
      )
    }

    const finalMime: CompressedOutputPhotoMime = bestBlob.type
    const outputFile = new File(
      [bestBlob],
      buildOutputFilename(file.name, finalMime),
      {
        type: finalMime,
        lastModified: Date.now(),
      },
    )

    return {
      file: outputFile,
      originalSizeBytes: file.size,
      compressedSizeBytes: outputFile.size,
      originalWidth: decoded.width,
      originalHeight: decoded.height,
      width: bestWidth,
      height: bestHeight,
      mimeType: finalMime,
      wasResized: bestWidth !== decoded.width || bestHeight !== decoded.height,
    }
  } finally {
    // Release both canvas backing store and decoded bitmap/object URL even on error or abort.
    if (canvas) {
      canvas.width = 0
      canvas.height = 0
    }
    decoded.cleanup()
  }
}
