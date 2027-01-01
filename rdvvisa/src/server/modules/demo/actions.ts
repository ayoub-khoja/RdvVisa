"use server";

import { z } from "zod";
import { protectedAction } from "@/server/action";
import { removeDemo } from "./service";

export const removeDemoAction = protectedAction("admin", z.object({}), async () => {
  await removeDemo();
  return { message: "Données d'exemple supprimées." };
});
