import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // pdfkit loads data files relative to its own package, so it must not be bundled.
  serverExternalPackages: ["pdfkit"],
  outputFileTracingIncludes: {
    "/api/export": ["./src/server/pdf/fonts/*.ttf"],
  },
};

export default nextConfig;
