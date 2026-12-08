import type { LogoStorageType } from "@/types";

export interface CompressedImageResult {
  dataUrl: string;
  byteSize: number;
  mimeType: "image/webp" | "image/jpeg";
  width: number;
  height: number;
}

export interface LogoUploadResult {
  storageType: LogoStorageType;
  logoBase64?: string;
  logoUrl?: string;
  byteSize: number;
  width: number;
  height: number;
}

const DEFAULT_MAX_DIMENSION = 200;
const DEFAULT_MAX_BYTES = 80 * 1024; // 80 KB

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not decode the selected image file."));
    };
    img.src = objectUrl;
  });
}

function getTargetDimensions(
  naturalWidth: number,
  naturalHeight: number,
  maxDimension: number
): { width: number; height: number } {
  if (naturalWidth <= maxDimension && naturalHeight <= maxDimension) {
    return { width: naturalWidth, height: naturalHeight };
  }
  const ratio = Math.min(
    maxDimension / naturalWidth,
    maxDimension / naturalHeight
  );
  return {
    width: Math.max(1, Math.round(naturalWidth * ratio)),
    height: Math.max(1, Math.round(naturalHeight * ratio)),
  };
}

function renderToDataUrl(
  img: HTMLImageElement,
  width: number,
  height: number,
  mimeType: "image/webp" | "image/jpeg",
  quality: number
): string {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context is not available in this browser.");
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  if (mimeType === "image/jpeg") {
    // JPEG has no alpha channel; fill transparent pixels with white.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
  }

  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL(mimeType, quality);
}

function getDataUrlByteSize(dataUrl: string): number {
  return new Blob([dataUrl]).size;
}

/**
 * Compresses an uploaded shop logo client-side using the Canvas API.
 * Enforces max 200x200px dimensions and strictly < 80KB Base64 payload size.
 */
export async function compressLogoImage(
  file: File,
  options?: { maxDimension?: number; maxBytes?: number }
): Promise<CompressedImageResult> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select a valid image file (PNG, JPG, WebP, etc.).");
  }

  const maxDimension = options?.maxDimension ?? DEFAULT_MAX_DIMENSION;
  const maxBytes = options?.maxBytes ?? DEFAULT_MAX_BYTES;
  const img = await loadImage(file);

  let { width, height } = getTargetDimensions(
    img.naturalWidth,
    img.naturalHeight,
    maxDimension
  );

  // Check if WebP encoding is supported (browsers without WebP return image/png)
  const webpProbe = renderToDataUrl(img, 2, 2, "image/webp", 0.8);
  const supportsWebp = webpProbe.startsWith("data:image/webp");
  const formats: Array<"image/webp" | "image/jpeg"> = supportsWebp
    ? ["image/webp", "image/jpeg"]
    : ["image/jpeg"];

  const qualities = [0.85, 0.72, 0.6, 0.48, 0.35];

  for (let scaleStep = 0; scaleStep < 3; scaleStep++) {
    for (const mimeType of formats) {
      for (const quality of qualities) {
        const dataUrl = renderToDataUrl(img, width, height, mimeType, quality);
        const byteSize = getDataUrlByteSize(dataUrl);
        if (byteSize < maxBytes) {
          return {
            dataUrl,
            byteSize,
            mimeType,
            width,
            height,
          };
        }
      }
    }
    // Further downscale only if even low-quality compression still exceeds maxBytes
    width = Math.max(64, Math.round(width * 0.75));
    height = Math.max(64, Math.round(height * 0.75));
  }

  throw new Error(
    "Image could not be compressed below 80KB. Please choose a simpler logo image."
  );
}

/**
 * Logo upload abstraction.
 * Defaults to Base64 in Firestore (free-tier friendly, no Firebase Storage billing required).
 * Can later be switched to 'storage' (Firebase Storage) in one place without UI changes.
 */
export async function prepareShopLogo(
  file: File,
  storageProvider: LogoStorageType = "base64"
): Promise<LogoUploadResult> {
  const compressed = await compressLogoImage(file);

  if (storageProvider === "storage") {
    // Future Firebase Storage hook:
    // Upload `compressed.dataUrl` blob to `shops/${shopId}/logo` and return `{ storageType: "storage", logoUrl }`.
    throw new Error(
      "Firebase Storage provider is not enabled yet. Switch storageProvider to 'base64'."
    );
  }

  return {
    storageType: "base64",
    logoBase64: compressed.dataUrl,
    byteSize: compressed.byteSize,
    width: compressed.width,
    height: compressed.height,
  };
}
