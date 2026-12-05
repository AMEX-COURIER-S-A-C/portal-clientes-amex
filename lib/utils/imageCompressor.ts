/**
 * Compresor de imágenes en navegador (Canvas) para reducir fotos móviles de 4-12 MB
 * a archivos ligeros (~150-300 KB) antes de subir a Cloudflare R2.
 * Los archivos PDF se devuelven sin modificar.
 */
export async function compressEvidenceFileForUpload(
  file: File,
  options?: { maxWidth?: number; quality?: number }
): Promise<File> {
  if (typeof window === 'undefined' || !file) return file;
  if (!file.type.startsWith('image/') || file.type === 'image/gif') {
    return file;
  }

  const maxWidth = options?.maxWidth ?? 1600;
  const quality = options?.quality ?? 0.82;

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > maxWidth || height > maxWidth) {
          if (width >= height) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          } else {
            width = Math.round((width * maxWidth) / height);
            height = maxWidth;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const targetMime = 'image/webp';
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (!blob || blob.size >= file.size) {
              resolve(file);
              return;
            }
            const baseName = file.name.replace(/\.[^.]+$/, '') || 'evidencia';
            resolve(new File([blob], `${baseName}.webp`, { type: targetMime }));
          },
          targetMime,
          quality
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}
