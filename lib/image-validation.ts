export const MAX_IMAGE_BYTES = 22 * 1024 * 1024;
export const MAX_IMAGE_PIXELS = 10_000_000;

const ACCEPTED_IMAGE_TYPES = new Set(["image/jpeg", "image/png"]);

export function validateImageFile(file: Pick<File, "size" | "type">) {
  if (!file.size) {
    return "This image is empty. Choose another JPG or PNG.";
  }
  if (!ACCEPTED_IMAGE_TYPES.has(file.type.toLowerCase())) {
    return "Only JPG and PNG images are supported.";
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return "This image is larger than 22 MB. Choose a smaller image.";
  }
  return null;
}

export function validateImageDimensions(width: number, height: number) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    return "This image has invalid dimensions. Choose another image.";
  }
  if (width * height > MAX_IMAGE_PIXELS) {
    return "This image is larger than 10 megapixels. Choose a smaller image.";
  }
  return null;
}

