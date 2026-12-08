export function GET() {
  return new Response(JSON.stringify({
    id: "/employee",
    name: "ODEM Business Suite",
    short_name: "ODEM Staff",
    start_url: "/en/admin",
    scope: "/",
    display: "standalone",
    background_color: "#f2f6f5",
    theme_color: "#123b35",
    icons: [{ src: "/odem-icon.png", sizes: "512x512", type: "image/png", purpose: "any" }],
  }), { headers: { "Content-Type": "application/manifest+json" } });
}
