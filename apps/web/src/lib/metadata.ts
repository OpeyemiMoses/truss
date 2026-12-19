import type { Metadata } from "next";

export const SITE_URL = "https://truss-bice.vercel.app";

export const DEFAULT_OG_IMAGE = {
  url: "/og-preview.png",
  width: 1200,
  height: 630,
  alt: "TRUSS - Your strategy. Your liquidity. Built on Stellar.",
};

export function buildPageMetadata(params: {
  title: string;
  description: string;
  path: string;
}): Metadata {
  return {
    title: params.title,
    description: params.description,
    openGraph: {
      title: params.title,
      description: params.description,
      url: params.path,
      siteName: "TRUSS",
      type: "website",
      images: [DEFAULT_OG_IMAGE],
    },
    twitter: {
      card: "summary_large_image",
      title: params.title,
      description: params.description,
      images: [DEFAULT_OG_IMAGE.url],
    },
  };
}
