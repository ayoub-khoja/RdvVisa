"use server";

import { z } from "zod";
import { TICKET_PRIORITY, TICKET_STATUS, keysOf } from "@/lib/constants";
import { protectedAction } from "@/server/action";
import { idField, optionalId, requiredText } from "@/server/fields";
import { createTicket, replyToTicket, setTicketStatus } from "./service";

export const createTicketAction = protectedAction(
  "user",
  z.object({
    agencyId: optionalId, subject: requiredText("Sujet"), priority: z.enum(keysOf(TICKET_PRIORITY)), body: requiredText("Message", 8000),
  }),
  async (viewer, { agencyId, ...input }) => {
    await createTicket(viewer, agencyId, input);
    return { message: "Ticket envoyé." };
  },
);

export const replyAction = protectedAction(
  "user",
  z.object({ id: idField, body: requiredText("Message", 8000) }),
  async (viewer, { id, body }) => {
    await replyToTicket(viewer, id, body);
    return { message: "Réponse envoyée." };
  },
);

export const setTicketStatusAction = protectedAction(
  "user",
  z.object({ id: idField, status: z.enum(keysOf(TICKET_STATUS)) }),
  async (viewer, { id, status }) => {
    await setTicketStatus(viewer, id, status);
    return { message: status === "closed" ? "Ticket résolu." : "Ticket mis à jour." };
  },
);
