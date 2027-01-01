import { getViewer } from "@/server/auth/session";
import { readLogo } from "@/server/modules/agencies/logo";

/** Une agence ne voit que son propre logo. L'adresse change à chaque nouveau logo, d'où le cache long. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer();
  const id = Number((await params).id);
  const allowed = viewer && (viewer.role === "admin" || viewer.agencyId === id);
  const logo = allowed && Number.isSafeInteger(id) ? await readLogo(id) : undefined;
  if (!logo) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(Buffer.from(logo.data, "base64")), {
    headers: { "Content-Type": logo.type, "Cache-Control": "private, max-age=31536000, immutable", "Content-Security-Policy": "default-src 'none'" },
  });
}
