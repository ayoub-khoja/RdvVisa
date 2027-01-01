"use server";

import { z } from "zod";
import { msg } from "@/i18n/translate";
import { PAYMENT_DELAY } from "@/lib/constants";
import { protectedAction } from "@/server/action";
import { setPaymentDelay } from "./service";

const invalid = msg("Choisissez un délai entre 15 minutes et 24 heures.");

export const setPaymentDelayAction = protectedAction(
  "admin",
  z.object({ minutes: z.coerce.number(invalid).int(invalid).min(PAYMENT_DELAY.min, invalid).max(PAYMENT_DELAY.max, invalid) }),
  async (_viewer, { minutes }) => {
    await setPaymentDelay(minutes);
    return { message: "Délai de paiement enregistré." };
  },
);
