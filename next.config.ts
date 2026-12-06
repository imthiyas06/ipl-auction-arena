import os from "node:os";
import type { NextConfig } from "next";

const lanIps = Object.values(os.networkInterfaces())
  .flat()
  .filter((n): n is os.NetworkInterfaceInfo => Boolean(n && n.family === "IPv4" && !n.internal))
  .map((n) => n.address);

const nextConfig: NextConfig = {
  /* config options here */
  output: process.env.DOCKER_BUILD === "1" ? "standalone" : undefined,
  allowedDevOrigins: Array.from(
    new Set([
      ...lanIps,
      "127.0.0.1",
      "*.trycloudflare.com",
      "*.ngrok-free.app",
      "*.loca.lt",
    ])
  ),
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
