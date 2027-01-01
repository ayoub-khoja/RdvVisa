import { getI18n } from "@/i18n/server";

/** Étoile à cinq branches, pointe en haut. */
function starPath(x: number, y: number, radius: number) {
  const points = Array.from({ length: 10 }, (_, index) => {
    const angle = (Math.PI / 5) * index - Math.PI / 2;
    const length = index % 2 ? radius * 0.4 : radius;
    return `${(x + length * Math.cos(angle)).toFixed(1)},${(y + length * Math.sin(angle)).toFixed(1)}`;
  });
  return `M${points.join("L")}Z`;
}

/** Trajet de Tunis vers le nord, dans le repère de la carte (900 × 1000). */
const [START, BEND, END] = [[486, 806], [800, 560], [560, 262]] as const;
const STARS = Array.from({ length: 11 }, (_, index) => {
  const t = index / 10;
  const at = (axis: 0 | 1) => (1 - t) ** 2 * START[axis] + 2 * t * (1 - t) * BEND[axis] + t ** 2 * END[axis];
  return { x: at(0), y: at(1), radius: 9 + 13 * t };
});

/** Illustration : la carte Schengen, un passeport dessiné pour RdvVisa et un exemple de rendez-vous. */
export async function HeroScene({ className = "w-full" }: { className?: string }) {
  const { t } = await getI18n();
  return (
    <div className={`relative aspect-[9/10] ${className}`} aria-hidden="true">
      <svg viewBox="0 0 900 1000" className="absolute inset-0 size-full overflow-visible">
        <image href="/vitrine/carte.svg" width="900" height="1000" className="map-fade" />
        {STARS.map((star, index) => (
          <path key={index} d={starPath(star.x, star.y, star.radius)} className="star-on fill-gold" style={{ animationDelay: `${0.25 + index * 0.09}s` }} />
        ))}
        {/* Photo : Habib M'henni, Wikimedia Commons, CC BY-SA 4.0, détourée. Le crédit est dans le pied de page de l'accueil. */}
        <g transform="translate(36 572) rotate(-9 145 207)">
          <rect x="6" y="18" width="290" height="415" rx="14" fill="#04103a" opacity="0.5" />
          <rect x="-5" y="6" width="288" height="413" rx="12" fill="#efe8d6" />
          <rect x="-2.5" y="3" width="288" height="413" rx="12" fill="#cfc6ae" />
          <image href="/vitrine/passeport.webp" width="290" height="415" />
        </g>
      </svg>
      <div className="absolute top-[27%] start-0 w-[52%] max-w-72 sm:w-[48%] rounded-xl bg-white text-ink shadow-[0_18px_40px_-12px_rgb(4_16_58/0.7)]">
        <div className="flex items-stretch">
          <div className="grid w-14 content-center justify-items-center rounded-s-xl bg-brand-800 px-1 py-3 sm:w-20 sm:py-4 leading-tight text-white">
            <span className="text-2xl font-semibold sm:text-3xl">16</span><span className="text-sm">{t("févr.")}</span>
          </div>
          <div className="grid flex-1 content-center border-s-2 border-dashed border-line px-3 py-2.5 sm:px-4 sm:py-3">
            <span className="text-sm text-ink-soft">{t("Exemple")}</span>
            <span className="leading-tight font-semibold sm:text-lg">{t("Mardi 09:30")}</span>
            <span className="mt-0.5 font-medium text-success">{t("Confirmé")}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
