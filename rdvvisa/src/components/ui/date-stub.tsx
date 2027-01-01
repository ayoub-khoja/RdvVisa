import { getI18n } from "@/i18n/server";

/** Talon de convocation : le jour se lit d'un coup d'œil dans une liste. */
export async function DateStub({ date, time }: { date: string; time: string }) {
  const { dateParts, formatLongDate } = await getI18n();
  const { day, month, weekday } = dateParts(date);
  return (
    <time dateTime={time ? `${date}T${time}` : date} title={formatLongDate(date)}
      className="flex w-[7.5rem] shrink-0 items-stretch overflow-hidden rounded-lg border border-line bg-surface">
      <span className="grid w-14 content-center justify-items-center bg-brand-800 py-1.5 leading-tight text-white">
        <span className="text-xl font-semibold">{day}</span>
        <span className="text-xs">{month}</span>
      </span>
      <span className="grid flex-1 content-center justify-items-center border-s border-dashed border-line leading-tight">
        <span className="text-xs text-ink-soft">{weekday}</span>
        <span className="font-semibold">{time || "--:--"}</span>
      </span>
    </time>
  );
}
