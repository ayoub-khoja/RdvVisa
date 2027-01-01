import { connection } from "next/server";
import { redirect } from "next/navigation";
import { rich } from "@/i18n/rich";
import { getI18n, pageTitle } from "@/i18n/server";
import { startupProblem } from "@/server/modules/account/service";

export const generateMetadata = pageTitle("Configuration");

const bold = (content: string) => <strong dir="ltr">{content}</strong>;

export default async function ConfigurationPage() {
  const { t } = await getI18n();
  await connection();
  const problem = await startupProblem();
  if (!problem) redirect("/connexion");
  return (
    <>
      <h1 className="text-4xl leading-tight font-semibold tracking-tight">{t("Il reste un réglage à faire")}</h1>
      {problem.missing.length > 0 ? (
        <>
          <p className="mt-3">{rich(t("Ajoutez ces variables dans Vercel, dans <b>Settings</b> puis <b>Environment Variables</b> :"), { b: bold })}</p>
          <ul className="my-4 grid gap-1 rounded-lg bg-canvas p-4 font-mono text-sm">{problem.missing.map((name) => <li key={name}>{name}</li>)}</ul>
        </>
      ) : <p className="mt-3 mb-4">{t("La base de données ne répond pas, ou ses tables ne sont pas encore créées.")}</p>}
      <p>{rich(t("Ensuite, dans <b>Deployments</b>, ouvrez le menu du dernier déploiement et choisissez <b>Redeploy</b>. Le guide MISE-EN-LIGNE.md décrit chaque étape."), { b: bold })}</p>
    </>
  );
}
