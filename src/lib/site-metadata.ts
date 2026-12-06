import type { Metadata } from "next";
import { env } from "@/lib/env";

type PublicMetadataInput = {
  locale: string;
  path: string;
  title: string;
  description: string;
};

export function publicPageMetadata({ locale, path, title, description }: PublicMetadataInput): Metadata {
  const canonicalPath = `/${locale}${path}`;
  const imageAlt = "ETS ODEM — business supply and distribution in Douala, Cameroon";

  return {
    metadataBase: new URL(env.APP_URL),
    title,
    description,
    alternates: {
      canonical: canonicalPath,
      languages: { en: `/en${path}`, fr: `/fr${path}`, "x-default": `/en${path}` },
    },
    openGraph: {
      type: "website",
      siteName: "ETS ODEM",
      locale: locale === "fr" ? "fr_CM" : "en_CM",
      url: canonicalPath,
      title,
      description,
      images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: imageAlt }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [{ url: "/opengraph-image", alt: imageAlt }],
    },
  };
}
