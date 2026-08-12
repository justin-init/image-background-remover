import { describe, expect, it } from "vitest";

import {
  MAX_IMAGE_BYTES,
  validateImageDimensions,
  validateImageFile,
} from "@/lib/image-validation";

describe("browser image validation", () => {
  it("accepts JPG and PNG files at the size boundary", () => {
    expect(validateImageFile({ type: "image/jpeg", size: MAX_IMAGE_BYTES })).toBeNull();
    expect(validateImageFile({ type: "image/png", size: 1024 })).toBeNull();
  });

  it("rejects empty, unsupported and oversized files", () => {
    expect(validateImageFile({ type: "image/png", size: 0 })).toMatch(/empty/i);
    expect(validateImageFile({ type: "image/webp", size: 1024 })).toMatch(/JPG and PNG/i);
    expect(validateImageFile({ type: "image/jpeg", size: MAX_IMAGE_BYTES + 1 })).toMatch(/22 MB/i);
  });

  it("accepts an image at exactly 10 megapixels", () => {
    expect(validateImageDimensions(4000, 2500)).toBeNull();
  });

  it("rejects invalid dimensions and images above 10 megapixels", () => {
    expect(validateImageDimensions(0, 2500)).toMatch(/invalid dimensions/i);
    expect(validateImageDimensions(4001, 2500)).toMatch(/10 megapixels/i);
  });
});

