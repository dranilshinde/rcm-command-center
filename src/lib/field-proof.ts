import { MAX_PROOF_BYTES, formatFileSize, proofFileError } from "./field-submission";

export type PreparedProof = {
  file: File;
  originalName: string;
  originalSize: number;
  previewUrl: string;
};

async function imageSource(
  file: File,
): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  if ("createImageBitmap" in window) {
    const bitmap = await createImageBitmap(file);
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      close: () => bitmap.close(),
    };
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      close: () => URL.revokeObjectURL(url),
    };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

export async function prepareProof(sourceFile: File): Promise<PreparedProof> {
  const invalid = proofFileError(sourceFile);
  if (invalid) throw new Error(invalid);
  if (sourceFile.type === "application/pdf") {
    return {
      file: sourceFile,
      originalName: sourceFile.name,
      originalSize: sourceFile.size,
      previewUrl: URL.createObjectURL(sourceFile),
    };
  }

  try {
    const image = await imageSource(sourceFile);
    try {
      const scale = Math.min(1, 1920 / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("This browser could not prepare the photo.");
      ctx.drawImage(image.source, 0, 0, canvas.width, canvas.height);
      const compressed = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.84),
      );
      if (!compressed) throw new Error("This browser could not prepare the photo.");
      const useOriginal = sourceFile.size <= MAX_PROOF_BYTES && compressed.size >= sourceFile.size;
      const blob = useOriginal ? sourceFile : compressed;
      if (blob.size > MAX_PROOF_BYTES)
        throw new Error(
          `The prepared photo is still ${formatFileSize(blob.size)}. Choose a smaller image.`,
        );
      const name = useOriginal
        ? sourceFile.name
        : `${sourceFile.name.replace(/\.[^.]+$/, "") || "acknowledgement"}.jpg`;
      const file = new File([blob], name, { type: blob.type, lastModified: Date.now() });
      return {
        file,
        originalName: sourceFile.name,
        originalSize: sourceFile.size,
        previewUrl: URL.createObjectURL(file),
      };
    } finally {
      image.close();
    }
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes("prepared photo") || error.message.includes("browser"))
    )
      throw error;
    throw new Error("We could not read this image. Choose another photo or a PDF.");
  }
}
