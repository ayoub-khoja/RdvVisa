"use server";

import { z } from "zod";
import { APPOINTMENT_STATUS, keysOf } from "@/lib/constants";
import { protectedAction } from "@/server/action";
import { dateField, idField, optionalText, timeField } from "@/server/fields";
import { createAppointment, setAppointmentStatus } from "./service";

export const createAppointmentAction = protectedAction(
  "user",
  z.object({ clientId: idField, date: dateField, time: timeField, center: optionalText(100) }),
  (viewer, { clientId, ...slot }) => {
    createAppointment(viewer, clientId, slot);
    return { message: "Rendez-vous enregistré." };
  },
);

export const setAppointmentStatusAction = protectedAction(
  "user",
  z.object({ id: idField, status: z.enum(keysOf(APPOINTMENT_STATUS)) }),
  (viewer, { id, status }) => {
    setAppointmentStatus(viewer, id, status);
    return { message: `Rendez-vous : ${APPOINTMENT_STATUS[status].label.toLowerCase()}.` };
  },
);
