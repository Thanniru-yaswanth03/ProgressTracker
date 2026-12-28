import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ProgressTracker",
    short_name: "ProgressTracker",
    description:
      "Track habits, manage action tasks, maintain streaks, and achieve your goals with seamless precision.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#f5f6f7",
    theme_color: "#163931",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
