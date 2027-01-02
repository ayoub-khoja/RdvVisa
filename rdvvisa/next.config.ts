import type { NextConfig } from "next";

const config: NextConfig = {
  // Modules natifs ou Node purs : chargés depuis node_modules, pas empaquetés.
  serverExternalPackages: ["@libsql/client", "libsql", "imapflow", "mailparser", "web-push"],
  // Un fichier de sauvegarde passe par un formulaire ; Vercel refuse au-delà de 4,5 Mo.
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  poweredByHeader: false,
  turbopack: { root: __dirname },
  // L'ancienne adresse de la page Abonnement reste valable.
  async redirects() {
    return [{ source: "/paiements/:path*", destination: "/abonnement/:path*", permanent: false }];
  },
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
