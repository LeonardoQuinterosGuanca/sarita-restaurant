import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Enlace temporal (Cloudflare) o por la red del local, para ver la app desde el celular mientras se desarrolla.
  allowedDevOrigins: ["*.trycloudflare.com", "192.168.100.144", "192.168.100.138"],
};

export default nextConfig;
