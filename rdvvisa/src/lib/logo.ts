export const logoUrl = (agencyId: number, version: number | null) => (version ? `/api/logo/${agencyId}?v=${version}` : null);
