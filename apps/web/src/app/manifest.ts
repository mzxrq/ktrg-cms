import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

// What "Add to Home Screen" uses: it opens full screen like an app, on the paper colour (the same as the theme colour in layout.tsx).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE.name.ja,
    short_name: SITE.name.ja,
    start_url: "/",
    display: "standalone",
    background_color: "#fcfaf5",
    theme_color: "#fcfaf5",
    icons: [
      // Chrome offers "Install" only with a 192 px and a 512 px PNG; the maskable one has the picture inside the safe zone so Android can crop it to any shape.
      // A new picture gets a new file name: phones and the service worker keep the old one under its address.
      { src: "/icon-ennogyoja-pink-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-ennogyoja-pink-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-ennogyoja-pink-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
