import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { startupProblem } from "@/server/modules/account/service";

export const metadata: Metadata = { title: "Configuration" };

export default async function ConfigurationPage() {
  await connection();
  const problem = await startupProblem();
  if (!problem) redirect("/connexion");
  return (
    <>
      <h1 className="text-4xl leading-tight font-semibold tracking-tight">Il reste un réglage à faire</h1>
      {problem.missing.length > 0 ? (
        <>
          <p className="mt-3">Ajoutez ces variables dans Vercel, dans <strong>Settings</strong> puis <strong>Environment Variables</strong> :</p>
          <ul className="my-4 grid gap-1 rounded-lg bg-canvas p-4 font-mono text-sm">{problem.missing.map((name) => <li key={name}>{name}</li>)}</ul>
        </>
      ) : <p className="mt-3 mb-4">La base de données ne répond pas, ou ses tables ne sont pas encore créées.</p>}
      <p>Ensuite, dans <strong>Deployments</strong>, ouvrez le menu du dernier déploiement et choisissez <strong>Redeploy</strong>. Le guide MISE-EN-LIGNE.md décrit chaque étape.</p>
    </>
  );
}
