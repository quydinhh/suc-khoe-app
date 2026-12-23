import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Sức khỏe",
    short_name: "Sức khỏe",
    description: "Theo dõi giấc ngủ, phục hồi, tập luyện và ăn uống.",
    lang: "vi",
    start_url: "/",
    display: "standalone",
    background_color: "#0c1210",
    theme_color: "#0f7a55",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
