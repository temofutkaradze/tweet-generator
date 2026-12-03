import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Postcraft",
    short_name: "Postcraft",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#2878e5",
    icons: [{ src: "/icon-512.png", sizes: "512x512", type: "image/png" }],
  };
}
