"use server";

import { z } from "zod";
import { getI18n } from "@/i18n/server";
import { protectedAction } from "@/server/action";
import { forgetThisDevice, rememberThisDevice } from "@/server/auth/device";
import { UserError } from "@/server/errors";
import { markAlarmsSeen, sendTest } from "./alerts";
import { saveDevice } from "./service";

const key = z.string().min(10).max(200).regex(/^[\w-]+=*$/);

export const enableDeviceAction = protectedAction(
  "user",
  z.object({ endpoint: z.string().min(1).max(1000), p256dh: key, auth: key }),
  async (viewer, input) => {
    const { locale } = await getI18n();
    await rememberThisDevice(await saveDevice(viewer.userId, { ...input, locale }));
    return { message: "Notifications activées sur cet appareil." };
  },
);

export const disableDeviceAction = protectedAction("user", z.object({}), async () => {
  await forgetThisDevice();
  return { message: "Notifications désactivées sur cet appareil." };
});

export const sendTestAction = protectedAction("user", z.object({}), async (viewer) => {
  if (!(await sendTest(viewer.userId))) throw new UserError("L'envoi a échoué. Désactivez puis réactivez les notifications.");
  return { message: "Notification envoyée. Elle arrive dans quelques secondes." };
});

export const seeAlarmsAction = protectedAction("user", z.object({ "keys[]": z.array(z.string().max(100)).min(1).max(200) }), async (viewer, { "keys[]": keys }) => {
  await markAlarmsSeen(viewer, keys);
  return { message: "Alarme arrêtée." };
});
