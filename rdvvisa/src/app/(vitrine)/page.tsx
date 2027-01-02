import { ArrowRight, Mail, MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Logo } from "@/components/layout/logo";
import { AGENCY_FEATURES, DESTINATIONS, QUESTIONS, SCHENGEN, TRAVELLER_STEPS } from "@/components/vitrine/content";
import { HeroScene } from "@/components/vitrine/hero-scene";
import { LanguageMenu } from "@/components/language-switcher";
import { MobileMenu } from "@/components/vitrine/mobile-menu";
import type { Locale } from "@/i18n/config";
import { ltr, rich } from "@/i18n/rich";
import { getI18n } from "@/i18n/server";
import { APP_NAME, CONTACT } from "@/lib/constants";
import { whatsappLink } from "@/lib/whatsapp";
import { AGENCY_SCREENS } from "./ecrans";
import agencyPhoto from "./photos/agence.webp";
import germany from "./photos/allemagne.webp";
import spain from "./photos/espagne.webp";
import france from "./photos/france.webp";
import italy from "./photos/italie.webp";
import airport from "./photos/passeport-aeroport.webp";
import family from "./photos/voyageurs.webp";
import ramezLogo from "./ramez-it-solutions.webp";

const OG_LOCALE: Record<Locale, string> = { fr: "fr_TN", en: "en_GB", ar: "ar_TN" };

export async function generateMetadata(): Promise<Metadata> {
  const { t, locale } = await getI18n();
  const title = t("RdvVisa : suivi des rendez-vous visa Schengen en Tunisie");
  const description = t("Service privé de suivi des rendez-vous de visa pour les 29 pays Schengen, pour les voyageurs et les agences en Tunisie.");
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: "/" },
    robots: { index: true, follow: true },
    openGraph: { title, description, url: "/", siteName: APP_NAME, locale: OG_LOCALE[locale], type: "website" },
  };
}

const whatsapp = (message: string) => whatsappLink(CONTACT.whatsapp, message);

const SECTIONS = [
  { href: "#voyageurs", label: "Voyageurs" }, { href: "#agences", label: "Agences" },
  { href: "#pays", label: "Pays" }, { href: "#questions", label: "Questions" }, { href: "#contact", label: "Contact" },
] as const;
const PHOTOS = { France: france, Italie: italy, Espagne: spain, Allemagne: germany };
const WRAP = "mx-auto w-full max-w-7xl px-5 sm:px-8";
const ACTION = "inline-flex min-h-12 items-center justify-center gap-2.5 rounded-lg px-5 py-2.5 text-base font-semibold transition-colors";
const GOLD = `${ACTION} bg-gold text-europe-950 hover:bg-gold-strong`;
const HEADING = "text-3xl leading-[1.1] font-semibold tracking-tight sm:text-[2.75rem]";

export default async function HomePage() {
  const { t, locale } = await getI18n();
  const links = SECTIONS.map(({ href, label }) => ({ href, label: t(label) }));
  const travellerChat = whatsapp(t("Bonjour, je prépare un voyage dans l'espace Schengen et je voudrais faire suivre mon rendez-vous de visa."));
  const countryChat = (country: (typeof SCHENGEN)[number]) => whatsapp(t("Bonjour, je prépare un voyage et je voudrais faire suivre mon rendez-vous de visa. Pays : {country}.", { country: t(country) }));
  const nowrap = { n: (content: string) => <span className="whitespace-nowrap">{content}</span> };
  return (
    <div className="bg-white text-base">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:start-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2">{t("Aller au contenu")}</a>
      <header className="sticky top-0 z-40 bg-europe-950 text-white">
        <div className={`${WRAP} flex h-16 items-center justify-between gap-2 sm:gap-6`}>
          <Link href="/" aria-label={t("RdvVisa, accueil")} className="rounded focus-visible:outline-white"><Logo className="text-2xl max-[359px]:text-lg" /></Link>
          <nav aria-label={t("Navigation principale")} className="hidden gap-7 lg:flex">
            {links.map((link) => <a key={link.href} href={link.href} className="rounded py-2 text-europe-100 hover:text-white focus-visible:outline-white">{link.label}</a>)}
          </nav>
          <div className="flex items-center gap-1 sm:gap-2">
            <LanguageMenu />
            <Link href="/connexion" className="inline-flex h-10 items-center rounded-lg bg-white px-4 font-semibold whitespace-nowrap max-[429px]:px-3 text-europe-900 hover:bg-europe-100 focus-visible:outline-white">{t("Connexion")}</Link>
            <MobileMenu links={links} />
          </div>
        </div>
      </header>

      <main id="contenu">
        <section className="overflow-hidden bg-europe-900 text-white">
          <div className={`${WRAP} grid items-center gap-10 pt-12 pb-14 lg:grid-cols-[1.05fr_1fr] lg:gap-6 lg:py-8`}>
            <div>
              <h1 className="text-[2.6rem] leading-[1.04] font-semibold tracking-tight sm:text-6xl xl:text-[4.25rem]">{rich(t("Votre <n>rendez-vous</n> visa Schengen, suivi jusqu'à la date."), nowrap)}</h1>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-europe-100">{t("{name} suit les demandes de rendez-vous des voyageurs et des agences en Tunisie, pour tout l'espace Schengen.", { name: APP_NAME })}</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a href={travellerChat} target="_blank" rel="noopener" className={`${GOLD} focus-visible:outline-white`}><MessageCircle size={20} aria-hidden="true" />{t("Écrire sur WhatsApp")}</a>
                <a href="#agences" className={`${ACTION} border border-white/40 hover:bg-white/10 focus-visible:outline-white`}>{t("Je suis une agence")}</a>
              </div>
              <p className="mt-6 text-europe-100">{t("Service privé. Nous ne délivrons pas de visa.")}</p>
            </div>
            <div className="mx-auto w-full max-w-xl lg:max-w-none"><HeroScene /></div>
          </div>
        </section>

        <section id="voyageurs" className={`${WRAP} py-16 sm:py-24`}>
          <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
            <Image src={family} alt={t("Une famille marche vers les avions dans un aéroport, au lever du soleil.")} sizes="(min-width: 1024px) 600px, 100vw" className="h-auto w-full rounded-2xl object-cover max-sm:aspect-[4/3] lg:h-full" />
            <div>
              <h2 className={HEADING}>{t("Vous partez. Nous gardons un œil sur la date.")}</h2>
              <p className="mt-5 max-w-xl text-lg leading-relaxed text-ink-soft">{t("L'email de rendez-vous peut arriver à tout moment. Confiez-nous le suivi pour ne pas le manquer.")}</p>
              <ol className="mt-8 border-t border-line">
                {TRAVELLER_STEPS.map((step, index) => (
                  <li key={step.title} className="grid grid-cols-[3.5rem_1fr] border-b border-line py-6 sm:grid-cols-[5rem_1fr] sm:py-7">
                    <span className="text-4xl leading-none font-semibold text-europe-700" aria-hidden="true">{index + 1}</span>
                    <div>
                      <h3 className="text-xl font-semibold">{t(step.title)}</h3>
                      <p className="mt-1.5 text-lg leading-relaxed text-ink-soft">{t(step.text)}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <a href={travellerChat} target="_blank" rel="noopener" className={`${ACTION} mt-8 bg-europe-900 text-white hover:bg-europe-700`}><MessageCircle size={20} aria-hidden="true" />{t("Confier mon suivi")}</a>
            </div>
          </div>
        </section>

        <section id="agences" data-space="agency" className="overflow-hidden bg-brand-900 py-16 text-white sm:py-24">
          <div className={WRAP}>
            <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
              <div>
                <h2 className={HEADING}>{rich(t("Agences : tous vos clients et leurs <n>rendez-vous</n> sur un seul écran."), nowrap)}</h2>
                <p className="mt-5 max-w-xl text-lg leading-relaxed text-brand-100">{t("Votre client demande où en est son dossier ? Vous ouvrez sa fiche et vous lui répondez tout de suite.")}</p>
                <Link href="/inscription" className={`${GOLD} mt-8 focus-visible:outline-white`}>{t("Créer un compte agence")}</Link>
              </div>
              <Image src={agencyPhoto} alt={t("Une conseillère de voyage montre une date sur un calendrier à deux clients.")} sizes="(min-width: 1024px) 600px, 100vw" className="h-auto w-full rounded-2xl" />
            </div>
            <figure className="mt-14 sm:mt-20">
              <Image src={AGENCY_SCREENS[locale].desktop} alt={t("Espace d'une agence : rendez-vous à confirmer, clients en attente et prochains rendez-vous.")} sizes="(min-width: 1280px) 1216px, 100vw" className="hidden h-auto w-full rounded-xl border border-brand-700 sm:block" />
              <Image src={AGENCY_SCREENS[locale].phone} alt={t("Espace d'une agence sur téléphone : rendez-vous à confirmer et prochains rendez-vous.")} sizes="350px" className="h-auto w-full rounded-xl border border-brand-700 sm:hidden" />
              <figcaption className="mt-3 text-sm text-brand-100">{t("Écran réel de RdvVisa, avec des clients fictifs.")}</figcaption>
            </figure>
            <dl className="mt-10 grid gap-x-12 gap-y-8 sm:grid-cols-2">
              {AGENCY_FEATURES.map((feature) => (
                <div key={feature.title}>
                  <dt className="text-xl font-semibold">{t(feature.title)}</dt>
                  <dd className="mt-1.5 max-w-lg leading-relaxed text-brand-100">{t(feature.text)}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section id="pays" className="bg-europe-100 py-16 sm:py-24">
          <div className={WRAP}>
            <div className="grid items-end gap-x-16 gap-y-4 lg:grid-cols-[1.4fr_1fr]">
              <h2 className={`${HEADING} text-europe-950`}>{t("Tout l'espace Schengen, 29 pays.")}</h2>
              <p className="max-w-lg text-lg leading-relaxed text-europe-900">{t("Où partez-vous ? Choisissez un pays : WhatsApp s'ouvre avec votre message déjà écrit.")}</p>
            </div>
            <ul className="mt-10 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              {DESTINATIONS.map(({ country, alt }) => (
                <li key={country}>
                  <a href={countryChat(country)} target="_blank" rel="noopener" className="group relative block overflow-hidden rounded-2xl bg-europe-950 text-white">
                    <Image src={PHOTOS[country]} alt={t(alt)} sizes="(min-width: 1024px) 300px, 50vw" className="aspect-[3/4] h-auto w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                    <span className="flex items-center justify-between gap-2 px-4 py-3.5 text-lg font-semibold sm:px-5">{t(country)}<ArrowRight size={20} aria-hidden="true" className="shrink-0 text-gold rtl:-scale-x-100" /></span>
                  </a>
                </li>
              ))}
            </ul>
            {/* 29 pays et un lien : 30 cases, des rangées pleines avec 2, 3 ou 5 colonnes. L'écart d'un pixel dessine les filets. */}
            <ul className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-europe-900/15 bg-europe-900/15 sm:grid-cols-3 lg:grid-cols-5">
              {SCHENGEN.map((country, index) => (
                <li key={country} className="grid">
                  <a href={countryChat(country)} target="_blank" rel="noopener"
                    className="flex items-center gap-3 bg-white px-3 py-4 font-semibold max-[359px]:gap-2 max-[359px]:px-2 max-[359px]:text-[0.8125rem] text-europe-950 transition-colors hover:bg-europe-900 hover:text-white focus-visible:-outline-offset-4 sm:gap-4 sm:px-5 sm:py-5 sm:text-lg">
                    <span aria-hidden="true" className="h-6 w-8 shrink-0 rounded-[3px] bg-[url(/vitrine/drapeaux.webp)] bg-[length:2900%_100%] shadow-[0_0_0_1px_rgb(7_26_82/0.14)] sm:h-[2.0625rem] sm:w-11"
                      style={{ backgroundPosition: `${(index / (SCHENGEN.length - 1)) * 100}% 0` }} />
                    {t(country)}
                  </a>
                </li>
              ))}
              <li className="grid">
                <a href={whatsapp(t("Bonjour, je prépare un voyage dans plusieurs pays Schengen et je voudrais faire suivre mon rendez-vous de visa."))} target="_blank" rel="noopener"
                  className="flex items-center justify-between gap-2 bg-gold px-3 py-4 font-semibold text-europe-950 transition-colors hover:bg-gold-strong focus-visible:-outline-offset-4 sm:px-5 sm:py-5 sm:text-lg">
                  {t("Plusieurs pays ?")}<ArrowRight size={20} aria-hidden="true" className="shrink-0 rtl:-scale-x-100" />
                </a>
              </li>
            </ul>
          </div>
        </section>

        <section id="questions" className={`${WRAP} grid gap-8 py-16 sm:py-24 lg:grid-cols-[1fr_1.4fr] lg:gap-16`}>
          <h2 className={HEADING}>{t("Questions fréquentes")}</h2>
          <div className="border-t border-line">
            {QUESTIONS.map((item) => (
              <details key={item.question} className="group border-b border-line">
                <summary className="flex list-none items-center justify-between gap-4 py-5 text-lg font-semibold [&::-webkit-details-marker]:hidden">
                  {t(item.question)}<ArrowRight size={20} aria-hidden="true" className="shrink-0 text-europe-700 transition-transform group-open:rotate-90 rtl:-scale-x-100 rtl:group-open:-rotate-90" />
                </summary>
                <p className="max-w-2xl pb-6 leading-relaxed text-ink-soft">{t(item.answer)}</p>
              </details>
            ))}
          </div>
        </section>

        <Image src={airport} alt={t("Un passeport tunisien et un drapeau européen sur une table, devant un avion à l'aéroport.")} sizes="100vw" className="h-[19rem] w-full object-cover object-[22%_45%] sm:h-[30rem] sm:object-center lg:h-[38rem]" />

        <section id="contact" className="bg-gold text-europe-950">
          <div className={`${WRAP} flex flex-wrap items-center justify-between gap-x-12 gap-y-7 py-14`}>
            <h2 className={`${HEADING} max-w-lg`}>{t("Parlons de votre voyage ou de votre agence.")}</h2>
            <div className="grid gap-3">
              <a href={whatsapp(t("Bonjour RdvVisa."))} target="_blank" rel="noopener" className={`${ACTION} bg-europe-950 text-white hover:bg-europe-700`}><MessageCircle size={20} aria-hidden="true" />WhatsApp {ltr(CONTACT.phone)}</a>
              <a href={`mailto:${CONTACT.email}`} className={`${ACTION} border border-europe-950/40 hover:bg-gold-strong max-[359px]:px-3 max-[359px]:text-sm`}><Mail size={20} aria-hidden="true" />{CONTACT.email}</a>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-europe-950 text-europe-100">
        <div className={`${WRAP} grid gap-10 py-12 md:grid-cols-[1.4fr_auto] md:items-start`}>
          <div>
            <Logo className="text-2xl text-white" />
            <p className="mt-4 max-w-xl leading-relaxed">{t("Service privé et indépendant, sans lien avec l'Union européenne, les consulats, TLScontact ou un autre centre de visa. L'attribution des rendez-vous et la décision sur le visa ne dépendent pas de nous.")}</p>
          </div>
          <a href="https://www.ramezitsolutions.tn" target="_blank" rel="noopener" className="group rounded focus-visible:outline-white">
            <span className="group-hover:text-white">{t("Un site réalisé avec RAMEZ IT Solutions")}</span>
            <Image src={ramezLogo} alt={t("RAMEZ IT Solutions, développement informatique et marketing digital")} sizes="240px" className="mt-3 h-auto w-60" />
          </a>
        </div>
      </footer>
    </div>
  );
}
