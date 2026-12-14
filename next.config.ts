import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // @ts-ignore
  allowedDevOrigins: [
    '100.123.196.108', 
    '192.168.1.40',
    'tions-water-obvious-sanyo.trycloudflare.com',
    'medline-penetration-drives-show.trycloudflare.com',
    'depending-bingo-jury-ongoing.trycloudflare.com',
    'instrument-diverse-him-exhaust.trycloudflare.com',
    'decor-losses-sci-none.trycloudflare.com',
    'alone-postings-anthropology-warehouse.trycloudflare.com',
    'busy-answered-addition-manga.trycloudflare.com',
    '*.trycloudflare.com'
  ],
  experimental: {
    serverActions: {
      bodySizeLimit: '10mb',
    },
  },
  typescript: {
    ignoreBuildErrors: true,
  }
};

function createNextConfig(): NextConfig {
  // En desarrollo no cargamos @ducanh2912/next-pwa para evitar los ~14s extra al arrancar
  if (process.env.NODE_ENV === "development") {
    return nextConfig;
  }

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const withPWAInit = require("@ducanh2912/next-pwa").default;
  const withPWA = withPWAInit({
    dest: "public",
    disable: false,
    register: true,
  });

  return withPWA(nextConfig);
}

export default createNextConfig();
