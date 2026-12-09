import { Capacitor } from "@capacitor/core";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

export type DownloadableData = Blob | Uint8Array | ArrayBuffer | string;

export interface DownloadFileOptions {
  /** Filename presented to the user (e.g. `statement-john-2026-12-09.pdf`). */
  filename: string;
  /** File contents as text, Blob, or binary buffer. */
  data: DownloadableData;
  /** MIME type used when constructing a Blob on web. */
  mimeType?: string;
  /** Optional title passed to the native Android/iOS share sheet. */
  shareTitle?: string;
  /** Optional message text passed to the native share sheet. */
  shareText?: string;
  /** Optional Android share sheet chooser title. */
  shareDialogTitle?: string;
  /**
   * Native Capacitor directory to write temporary/export files to.
   * Defaults to `Directory.Cache` so sharing via Android FileProvider works
   * across all Android versions without extra runtime storage permissions.
   */
  directory?: Directory;
}

export interface FileDownloadResult {
  platform: "web" | "native";
  filename: string;
  uri?: string;
  cancelled?: boolean;
}

export interface MultiFileDownloadResult {
  platform: "web" | "native";
  filenames: string[];
  uris?: string[];
  cancelled?: boolean;
}

function sanitizeFilename(filename: string): string {
  const cleaned = filename
    .trim()
    .replace(/[/\\:*?"<>|]+/g, "-")
    .replace(/^\.+/, "");
  return cleaned || "download";
}

function toBlob(data: DownloadableData, mimeType: string): Blob {
  if (data instanceof Blob) {
    return data.type ? data : new Blob([data], { type: mimeType });
  }
  if (data instanceof Uint8Array) {
    return new Blob([new Uint8Array(data)], { type: mimeType });
  }
  return new Blob([data], { type: mimeType });
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    chunks.push(String.fromCharCode(...slice));
  }
  return btoa(chunks.join(""));
}

async function binaryDataToBase64(
  data: Blob | Uint8Array | ArrayBuffer
): Promise<string> {
  if (data instanceof Blob) {
    const buffer = await data.arrayBuffer();
    return uint8ArrayToBase64(new Uint8Array(buffer));
  }
  if (data instanceof ArrayBuffer) {
    return uint8ArrayToBase64(new Uint8Array(data));
  }
  return uint8ArrayToBase64(data);
}

function isShareCancelledError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return /cancel/i.test(err.message);
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function triggerWebBlobDownload(
  filename: string,
  data: DownloadableData,
  mimeType: string
): void {
  if (typeof window === "undefined" || typeof document === "undefined") {
    throw new Error("File download requires a browser environment.");
  }

  const blob = toBlob(data, mimeType);
  if (blob.size === 0) {
    throw new Error(`Generated file "${filename}" is empty.`);
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  // Delay revoking so WebViews/Safari finish reading the object URL
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 10000);
}

async function writeNativeFile(
  filename: string,
  data: DownloadableData,
  directory: Directory
): Promise<string> {
  if (typeof data === "string") {
    const result = await Filesystem.writeFile({
      path: filename,
      data,
      directory,
      encoding: Encoding.UTF8,
      recursive: true,
    });
    return result.uri;
  }

  const base64Data = await binaryDataToBase64(data);
  const result = await Filesystem.writeFile({
    path: filename,
    data: base64Data,
    directory,
    recursive: true,
  });
  return result.uri;
}

async function openNativeShareSheet(params: {
  uris: string[];
  title: string;
  text?: string;
  dialogTitle: string;
}): Promise<{ cancelled: boolean }> {
  try {
    await Share.share({
      title: params.title,
      text: params.text,
      files: params.uris,
      dialogTitle: params.dialogTitle,
    });
    return { cancelled: false };
  } catch (err) {
    if (isShareCancelledError(err)) {
      return { cancelled: true };
    }
    throw err;
  }
}

/**
 * Cross-platform file download helper for QuiteLedger exports (CSV, PDF, Excel, JSON backups).
 *
 * - Web (`!Capacitor.isNativePlatform()`): triggers a standard browser Blob download.
 * - Android / iOS (`Capacitor.isNativePlatform()`): writes the file using `@capacitor/filesystem`
 *   and opens the native share/save sheet using `@capacitor/share`.
 */
export async function downloadFile(
  options: DownloadFileOptions
): Promise<FileDownloadResult> {
  const safeFilename = sanitizeFilename(options.filename);
  const mimeType = options.mimeType ?? "application/octet-stream";

  if (!Capacitor.isNativePlatform()) {
    triggerWebBlobDownload(safeFilename, options.data, mimeType);
    return {
      platform: "web",
      filename: safeFilename,
    };
  }

  const directory = options.directory ?? Directory.Cache;
  const uri = await writeNativeFile(safeFilename, options.data, directory);
  const { cancelled } = await openNativeShareSheet({
    uris: [uri],
    title: options.shareTitle ?? safeFilename,
    text: options.shareText,
    dialogTitle: options.shareDialogTitle ?? `Save or share ${safeFilename}`,
  });

  return {
    platform: "native",
    filename: safeFilename,
    uri,
    cancelled,
  };
}

/**
 * Downloads or shares multiple files together (e.g. bundled `.xlsx` + `.json` backups).
 * On Android/iOS, writes all files first and opens a single native share sheet so
 * concurrent share calls never collide.
 */
export async function downloadFiles(
  items: DownloadFileOptions[],
  sharedOptions?: {
    shareTitle?: string;
    shareText?: string;
    shareDialogTitle?: string;
    directory?: Directory;
  }
): Promise<MultiFileDownloadResult> {
  if (items.length === 0) {
    throw new Error("No files provided for download.");
  }

  if (items.length === 1) {
    const single = await downloadFile({
      ...items[0],
      shareTitle: sharedOptions?.shareTitle ?? items[0].shareTitle,
      shareText: sharedOptions?.shareText ?? items[0].shareText,
      shareDialogTitle:
        sharedOptions?.shareDialogTitle ?? items[0].shareDialogTitle,
      directory: sharedOptions?.directory ?? items[0].directory,
    });
    return {
      platform: single.platform,
      filenames: [single.filename],
      uris: single.uri ? [single.uri] : undefined,
      cancelled: single.cancelled,
    };
  }

  if (!Capacitor.isNativePlatform()) {
    const filenames: string[] = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const safeFilename = sanitizeFilename(item.filename);
      triggerWebBlobDownload(
        safeFilename,
        item.data,
        item.mimeType ?? "application/octet-stream"
      );
      filenames.push(safeFilename);
      if (i < items.length - 1) {
        // Short gap prevents browsers from suppressing rapid back-to-back file downloads.
        await delay(250);
      }
    }
    return {
      platform: "web",
      filenames,
    };
  }

  const directory = sharedOptions?.directory ?? Directory.Cache;
  const filenames: string[] = [];
  const uris: string[] = [];

  for (const item of items) {
    const safeFilename = sanitizeFilename(item.filename);
    const uri = await writeNativeFile(
      safeFilename,
      item.data,
      item.directory ?? directory
    );
    filenames.push(safeFilename);
    uris.push(uri);
  }

  const { cancelled } = await openNativeShareSheet({
    uris,
    title: sharedOptions?.shareTitle ?? filenames.join(", "),
    text: sharedOptions?.shareText,
    dialogTitle:
      sharedOptions?.shareDialogTitle ??
      `Save or share ${filenames.length} files`,
  });

  return {
    platform: "native",
    filenames,
    uris,
    cancelled,
  };
}

/**
 * Convenience helper for exporting JSON backup payloads across Web and Android APK.
 */
export async function downloadJsonBackup(params: {
  filename: string;
  payload: unknown;
  shareTitle?: string;
}): Promise<FileDownloadResult> {
  const json = JSON.stringify(params.payload, null, 2);
  return downloadFile({
    filename: params.filename.endsWith(".json")
      ? params.filename
      : `${params.filename}.json`,
    data: json,
    mimeType: "application/json;charset=utf-8;",
    shareTitle: params.shareTitle ?? "QuiteLedger Backup",
  });
}
