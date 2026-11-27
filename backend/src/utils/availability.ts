import { schedulingConfig } from "../config/scheduling.js";

import {
  addMinutes,
  clinicTimeToUtc,
  minutesToTime,
  timeToMinutes,
} from "./clinic-time.js";

export interface TimeInterval {
  startsAt: Date;
  endsAt: Date;
}

export interface OperatingPeriod {
  opensAt: string;
  closesAt: string;
}

export interface AvailabilityInput {
  date: string;
  durationMinutes: number;
  operatingPeriods: OperatingPeriod[];
  unavailablePeriods: TimeInterval[];
  now: Date;
  firstOnly?: boolean;
}

export function intervalsOverlap(
  first: TimeInterval,
  second: TimeInterval,
): boolean {
  return (
    first.startsAt.getTime() < second.endsAt.getTime() &&
    first.endsAt.getTime() > second.startsAt.getTime()
  );
}

export function mergeIntervals(intervals: TimeInterval[]): TimeInterval[] {
  const sorted = [...intervals].sort(
    (a, b) => a.startsAt.getTime() - b.startsAt.getTime(),
  );

  const merged: TimeInterval[] = [];

  for (const interval of sorted) {
    const previous = merged.at(-1);

    if (previous && interval.startsAt.getTime() <= previous.endsAt.getTime()) {
      if (interval.endsAt.getTime() > previous.endsAt.getTime()) {
        previous.endsAt = interval.endsAt;
      }

      continue;
    }

    merged.push({
      startsAt: interval.startsAt,
      endsAt: interval.endsAt,
    });
  }

  return merged;
}

export function calculateAvailableSlots(
  input: AvailabilityInput,
): TimeInterval[] {
  const { date, durationMinutes, operatingPeriods, unavailablePeriods, now } =
    input;

  if (!Number.isInteger(durationMinutes) || durationMinutes <= 0) {
    throw new Error("Service duration must be a positive integer.");
  }

  const operatingIntervals: TimeInterval[] = [];
  const openingMinutes: { opens: number; closes: number }[] = [];

  for (const period of operatingPeriods) {
    const startsAt = clinicTimeToUtc(
      date,
      minutesToTime(timeToMinutes(period.opensAt)),
    );

    const endsAt = clinicTimeToUtc(
      date,
      minutesToTime(timeToMinutes(period.closesAt)),
    );

    if (!startsAt || !endsAt || startsAt.getTime() >= endsAt.getTime()) {
      continue;
    }

    openingMinutes.push({ opens: timeToMinutes(period.opensAt), closes: timeToMinutes(period.closesAt) });
    operatingIntervals.push({
      startsAt,
      endsAt,
    });
  }

  const operating = mergeIntervals(operatingIntervals);

  if (operating.length === 0) {
    return [];
  }

  const unavailable = mergeIntervals(unavailablePeriods);

  const slots: TimeInterval[] = [];

  for (
    let minute = 0;
    minute < 1440;
    minute += schedulingConfig.slotIntervalMinutes
  ) {
    if (!openingMinutes.some(period => minute >= period.opens && minute < period.closes)) continue;
    const startsAt = clinicTimeToUtc(date, minutesToTime(minute));

    if (!startsAt || startsAt.getTime() <= now.getTime()) {
      continue;
    }

    const endsAt = addMinutes(startsAt, durationMinutes);

    const slot = {
      startsAt,
      endsAt,
    };

    const fitsOperatingHours = operating.some(
      (period) =>
        startsAt.getTime() >= period.startsAt.getTime() &&
        endsAt.getTime() <= period.endsAt.getTime(),
    );

    if (!fitsOperatingHours) {
      continue;
    }

    const isUnavailable = unavailable.some((period) =>
      intervalsOverlap(slot, period),
    );

    if (!isUnavailable) {
      slots.push(slot);
      if (input.firstOnly) return slots;
    }
  }

  return slots.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}
