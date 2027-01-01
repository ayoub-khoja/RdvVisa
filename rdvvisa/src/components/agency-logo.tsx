import Image from "next/image";
import { logoUrl } from "@/lib/logo";

/** `version` change à chaque nouveau logo. Sans logo, rien ne s'affiche : le nom est toujours écrit à côté. */
export function AgencyLogo({ agencyId, version, className = "max-h-9 max-w-24" }: { agencyId: number; version: number | null; className?: string }) {
  const url = logoUrl(agencyId, version);
  if (!url) return null;
  return <Image src={url} alt="" width={240} height={96} unoptimized className={`h-auto w-auto shrink-0 rounded-md ${className}`} />;
}
