import type { NextConfig } from "next";

const config: NextConfig = {
  // Modules natifs ou Node purs : chargés depuis node_modules, pas empaquetés.
  serverExternalPackages: ["better-sqlite3", "imapflow", "mailparser"],
  poweredByHeader: false,
  turbopack: { root: __dirname },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};

export default config;
