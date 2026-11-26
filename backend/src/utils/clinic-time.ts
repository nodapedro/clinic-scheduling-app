import {
  schedulingConfig,
} from "../config/scheduling.js";

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

const formatter = new Intl.DateTimeFormat(
  "en-GB",
  {
    timeZone: schedulingConfig.timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  },
);

function getLocalParts(instant: Date) {
  const parts = formatter.formatToParts(instant);

  const get = (type: string): string => {
    const part = parts.find(
      (item) => item.type === type,
    );

    if (!part) {
      throw new Error(
        `Missing datetime component: ${type}`,
      );
    }

    return part.value;
  };

  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
    second: get("second"),
  };
}

export function getClinicDate(
  instant: Date = new Date(),
): string {
  const { year, month, day } =
    getLocalParts(instant);

  return `${year}-${month}-${day}`;
}

export function addCalendarDays(
  date: string,
  days: number,
): string {
  const instant = new Date(
    `${date}T00:00:00.000Z`,
  );

  return new Date(
    instant.getTime() + days * DAY_MS,
  )
    .toISOString()
    .slice(0, 10);
}

export function getWeekday(date: string): number {
  return new Date(
    `${date}T00:00:00.000Z`,
  ).getUTCDay();
}

export function timeToMinutes(
  time: string,
): number {
  const [hours, minutes] = time
    .split(":")
    .map(Number);

  return hours * 60 + minutes;
}

export function minutesToTime(
  minutes: number,
): string {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;

  return (
    `${String(hours).padStart(2, "0")}:` +
    String(remainder).padStart(2, "0")
  );
}

export function clinicTimeToUtc(
  date: string,
  time: string,
): Date | null {
  const target = `${date}T${time}:00`;

  const nominalTimestamp = Date.parse(
    `${target}Z`,
  );

  const offsets = new Set<number>();

  for (const days of [-1, 0, 1]) {
    const sample = new Date(
      nominalTimestamp + days * DAY_MS,
    );

    const local = getLocalParts(sample);

    const localTimestamp = Date.parse(
      `${local.year}-${local.month}-${local.day}` +
        `T${local.hour}:${local.minute}:${local.second}Z`,
    );

    offsets.add(
      localTimestamp - sample.getTime(),
    );
  }

  const candidates = [...offsets]
    .map(
      (offset) =>
        new Date(nominalTimestamp - offset),
    )
    .filter((candidate) => {
      const local = getLocalParts(candidate);

      const representation =
        `${local.year}-${local.month}-${local.day}` +
        `T${local.hour}:${local.minute}:${local.second}`;

      return representation === target;
    })
    .sort(
      (a, b) => a.getTime() - b.getTime(),
    );

  return candidates[0] ?? null;
}

export function addMinutes(
  instant: Date,
  minutes: number,
): Date {
  return new Date(
    instant.getTime() + minutes * MINUTE_MS,
  );
}