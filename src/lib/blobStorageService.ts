export interface UploadedPdf {
  id: string;
  name: string;
  size: number;
  uploadedAt: string;
}

interface StoredPdf {
  details: UploadedPdf;
  file: File;
  objectUrl?: string;
}

export const MAX_PDF_SIZE = 50 * 1024 * 1024;

const storedPdfs = new Map<string, StoredPdf>();

const wait = (milliseconds: number) => new Promise((resolve) => window.setTimeout(resolve, milliseconds));

export async function listFiles(): Promise<UploadedPdf[]> {
  return Array.from(storedPdfs.values())
    .map(({ details }) => ({ ...details }))
    .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
}

export async function uploadFile(
  file: File,
  onProgress?: (progress: number) => void,
): Promise<UploadedPdf> {
  const hasPdfExtension = file.name.toLowerCase().endsWith(".pdf");
  if (!hasPdfExtension || (file.type && file.type !== "application/pdf")) {
    throw new Error("Solo se permiten archivos PDF.");
  }
  if (file.size > MAX_PDF_SIZE) {
    throw new Error("El archivo supera el límite de 50 MB.");
  }

  for (const progress of [18, 42, 67, 88, 100]) {
    await wait(100);
    onProgress?.(progress);
  }

  const details: UploadedPdf = {
    id: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
    name: file.name,
    size: file.size,
    uploadedAt: new Date().toISOString(),
  };

  storedPdfs.set(details.id, { details, file });
  return { ...details };
}

export async function deleteFile(id: string): Promise<boolean> {
  const stored = storedPdfs.get(id);
  if (!stored) return false;
  if (stored.objectUrl) URL.revokeObjectURL(stored.objectUrl);
  return storedPdfs.delete(id);
}

export function getFileUrl(id: string): string | null {
  const stored = storedPdfs.get(id);
  if (!stored) return null;
  stored.objectUrl ??= URL.createObjectURL(stored.file);
  return stored.objectUrl;
}