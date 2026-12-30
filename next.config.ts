import type { NextConfig } from "next";

function buildBlogMediaRemotePatterns(): NonNullable<
  NextConfig["images"]
>["remotePatterns"] {
  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!rawUrl) return [];

  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return [];
    return [
      {
        protocol: "https",
        hostname: parsed.hostname,
        port: parsed.port,
        pathname: "/storage/v1/object/public/blog-media/**",
        search: "",
      },
    ];
  } catch {
    return [];
  }
}

const nextConfig: NextConfig = {
  images: {
    remotePatterns: buildBlogMediaRemotePatterns(),
  },
  async rewrites() {
    return {
      beforeFiles: [
        { source: "/", destination: "/legacy/index.html" },
        { source: "/index.html", destination: "/legacy/index.html" },
        {
          source: "/register",
          destination: "/legacy/register/register.html",
        },
        {
          source: "/register/register.html",
          destination: "/legacy/register/register.html",
        },
        { source: "/styles/:path*", destination: "/legacy/styles/:path*" },
        { source: "/js/:path*", destination: "/legacy/js/:path*" },
        { source: "/images/:path*", destination: "/legacy/images/:path*" },
      ],
    };
  },
  async headers() {
    const appSecurityHeaders = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "X-Frame-Options", value: "DENY" },
      {
        key: "Permissions-Policy",
        value: "camera=(), microphone=(), geolocation=()",
      },
    ];

    return [
      {
        source: "/legacy/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      },
      { source: "/blog", headers: appSecurityHeaders },
      { source: "/blog/:path*", headers: appSecurityHeaders },
      { source: "/admin", headers: appSecurityHeaders },
      { source: "/admin/:path*", headers: appSecurityHeaders },
      { source: "/api/:path*", headers: appSecurityHeaders },
      { source: "/privacy", headers: appSecurityHeaders },
      { source: "/terms", headers: appSecurityHeaders },
    ];
  },
};

export default nextConfig;
