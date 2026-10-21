import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The libSQL client ships a native binary; keep it out of the server bundle.
  serverExternalPackages: ["@libsql/client", "@prisma/adapter-libsql"],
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
