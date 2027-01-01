"use server";

import { z } from "zod";
import { APPOINTMENT_STATUS, keysOf } from "@/lib/constants";
import { protectedAction } from "@/server/action";
import { dateField, idField, optionalText, timeField } from "@/server/fields";
import { createAppointment, setAppointmentStatus, setSlotPaid } from "./service";

export const createAppointmentAction = protectedAction(
  "user",
  z.object({ clientId: idField, date: dateField, time: timeField, center: optionalText(100), toPay: z.literal("on").optional() }),
  async (viewer, { clientId, toPay, ...slot }) => {
    await createAppointment(viewer, clientId, slot, toPay === "on");
    return { message: "Rendez-vous enregistré." };
  },
);

export const setAppointmentStatusAction = protectedAction(
  "user",
  z.object({ id: idField, status: z.enum(keysOf(APPOINTMENT_STATUS)) }),
  async (viewer, { id, status }) => {
    await setAppointmentStatus(viewer, id, status);
    return { message: "Rendez-vous : {status}.", params: { status: { text: APPOINTMENT_STATUS[status].label } } };
  },
);

export const setSlotPaidAction = protectedAction(
  "user",
  z.object({ id: idField, paid: z.enum(["true", "false"]) }),
  async (viewer, { id, paid }) => {
    await setSlotPaid(viewer, id, paid === "true");
    return { message: paid === "true" ? "Payé. Le rendez-vous est confirmé." : "Le rendez-vous est de nouveau à payer." };
  },
);
