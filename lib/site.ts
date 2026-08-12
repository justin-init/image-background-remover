export const siteConfig = {
  name: "Image Background Remover",
  title: "Image Background Remover — Remove Background Online",
  description:
    "Remove image backgrounds online and download a transparent PNG. No sign-up required, and we do not store your images.",
  url: normalizeSiteUrl(process.env.NEXT_PUBLIC_SITE_URL),
} as const;

function normalizeSiteUrl(value: string | undefined) {
  if (!value) {
    return "http://localhost:3000";
  }

  try {
    const url = new URL(value);
    return url.origin;
  } catch {
    return "http://localhost:3000";
  }
}

