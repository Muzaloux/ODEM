import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ETS ODEM — Business Supply & Distribution",
    short_name: "ODEM",
    description: "Business supply and distribution from Douala, Cameroon.",
    start_url: "/en",
    display: "standalone",
    background_color: "#f5f6f8",
    theme_color: "#123b35",
    icons: [{ src: "/odem-icon.png", sizes: "512x512", type: "image/png", purpose: "any" }],
  };
}
