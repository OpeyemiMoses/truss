import type { Metadata } from "next";

export const SITE_URL = "https://truss-bice.vercel.app";

export type OgImageSlug =
  | "home"
  | "app"
  | "docs"
  | "guide"
  | "privacy"
  | "policy"
  | "disclaimer";

export function buildOgImage(slug: OgImageSlug, alt: string) {
  return {
    url: `/og/${slug}.png`,
    width: 1200,
    height: 630,
    alt,
  };
}

export function buildPageMetadata(params: {
  title: string;
  description: string;
  path: string;
  imageSlug: OgImageSlug;
}): Metadata {
  const ogImage = buildOgImage(params.imageSlug, `${params.title} | Built on Stellar`);
  return {
    title: params.title,
    description: params.description,
    openGraph: {
      title: params.title,
      description: params.description,
      url: params.path,
      siteName: "TRUSS",
      type: "website",
      images: [ogImage],
    },
    twitter: {
      card: "summary_large_image",
      title: params.title,
      description: params.description,
      images: [ogImage.url],
    },
  };
}
