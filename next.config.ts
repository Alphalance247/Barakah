import type { NextConfig } from "next";

function resolveBackendOrigin(): string {
  const raw = (
    process.env.BACKEND_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    ""
  ).trim();
  if (!raw || raw.startsWith("/")) {
    return "http://127.0.0.1:8000";
  }
  return raw.replace(/\/+$/, "").replace(/\/api\/v1$/i, "");
}

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    const backendOrigin = resolveBackendOrigin();
    return [
      {
        source: "/api/v1/:path*",
        destination: `${backendOrigin}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
