export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Lecture sûre des paramètres d'adresse : une valeur inconnue retombe sur le défaut. */
export async function readParams(searchParams: SearchParams) {
  const params = await searchParams;
  const text = (name: string) => {
    const value = params[name];
    return (Array.isArray(value) ? value[0] : value)?.trim() || undefined;
  };
  const integer = (name: string) => {
    const value = Number(text(name));
    return Number.isSafeInteger(value) && value > 0 ? value : undefined;
  };
  const oneOf = <T extends string>(name: string, allowed: readonly T[]) => allowed.find((item) => item === text(name));
  return { text, integer, oneOf, page: integer("page") ?? 1 };
}

export const readId = async (params: Promise<{ id: string }>) => {
  const id = Number((await params).id);
  return Number.isSafeInteger(id) && id > 0 ? id : 0;
};
