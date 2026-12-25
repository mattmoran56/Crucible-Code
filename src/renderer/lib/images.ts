const MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  bmp: 'image/bmp',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  ico: 'image/x-icon',
  avif: 'image/avif',
}

const extension = (path: string) => path.split('.').pop()?.toLowerCase() ?? ''

/** Whether the app shows this file as a picture rather than as text. */
export const isImageFile = (path: string): boolean => extension(path) in MIME

export const imageDataUrl = (path: string, base64: string): string =>
  `data:${MIME[extension(path)] ?? 'image/png'};base64,${base64}`
