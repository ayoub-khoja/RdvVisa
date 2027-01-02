import { getViewer } from "@/server/auth/session";
import { readPassportPhoto } from "@/server/modules/clients/passports";

/** Photo d'un passeport, pour l'agence du client et l'administrateur connectés. Elle n'est gardée dans aucun cache. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer();
  const id = Number((await params).id);
  const photo = viewer && !viewer.mustChangePassword && Number.isSafeInteger(id) ? await readPassportPhoto(viewer, id).catch(() => null) : null;
  if (!photo) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(photo), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store", "Content-Security-Policy": "default-src 'none'" },
  });
}
