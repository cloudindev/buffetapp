import type { MetadataRoute } from "next";

/** PWA manifest: kiosk tablets install BuffetApp to run full-screen (see docs/KIOSK.md). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "BuffetApp",
    short_name: "BuffetApp",
    description: "Pedidos por rondas para buffets libres",
    start_url: "/kiosk",
    scope: "/",
    display: "fullscreen",
    orientation: "landscape",
    background_color: "#0B0B0E",
    theme_color: "#0B0B0E",
    lang: "es",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
