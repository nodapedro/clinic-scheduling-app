import assert from "node:assert/strict";
import { addCalendarDays, getClinicDate, getWeekday } from "../../utils/clinic-time.js";
import { calculateAvailableSlots, intervalsOverlap, mergeIntervals } from "../../utils/availability.js";
import { utc, interval } from "./helpers.js";

export function checkAlgorithm(): void {
  const date = "2030-12-10";

  const now = utc(date, "00:00");

  // 1. Timezone conversion.

  assert.equal(
    utc("2026-12-10", "08:00").toISOString(),
    "2026-12-10T11:00:00.000Z",
  );

  console.log("PASS: Clinic local time converted to UTC.");

  // 2. Local calendar dates.

  assert.equal(getClinicDate(new Date("2026-12-11T02:00:00Z")), "2026-12-10");

  assert.equal(getWeekday("2026-12-10"), 4);

  assert.equal(addCalendarDays("2026-12-31", 1), "2027-01-01");

  console.log("PASS: Local calendar dates and weekdays calculated correctly.");

  // 3. Half-open intervals.

  assert.equal(
    intervalsOverlap(
      interval(date, "08:00", "09:00"),
      interval(date, "09:00", "10:00"),
    ),
    false,
  );

  assert.equal(
    intervalsOverlap(
      interval(date, "08:00", "10:00"),
      interval(date, "09:00", "11:00"),
    ),
    true,
  );

  console.log("PASS: Interval boundaries and overlaps handled correctly.");

  // 4. Interval merging.

  const merged = mergeIntervals([
    interval(date, "10:00", "12:00"),
    interval(date, "08:00", "10:00"),
    interval(date, "09:00", "11:00"),
    interval(date, "13:00", "18:00"),
  ]);

  assert.deepEqual(merged, [
    interval(date, "08:00", "12:00"),
    interval(date, "13:00", "18:00"),
  ]);

  console.log("PASS: Overlapping and consecutive intervals merged.");

  // 5. Consecutive operating periods and slot alignment.

  const alignedSlots = calculateAvailableSlots({
    date,
    durationMinutes: 60,
    operatingPeriods: [
      {
        opensAt: "08:10",
        closesAt: "09:00",
      },
      {
        opensAt: "09:00",
        closesAt: "10:00",
      },
    ],
    unavailablePeriods: [],
    now,
  });

  assert.deepEqual(alignedSlots, [
    interval(date, "08:15", "09:15"),
    interval(date, "08:30", "09:30"),
    interval(date, "08:45", "09:45"),
    interval(date, "09:00", "10:00"),
  ]);

  console.log("PASS: Slots aligned and consecutive business hours combined.");

  // 6. Unavailability and past slots.

  const filteredSlots = calculateAvailableSlots({
    date,
    durationMinutes: 60,
    operatingPeriods: [
      {
        opensAt: "08:00",
        closesAt: "12:00",
      },
    ],
    unavailablePeriods: [
      interval(date, "09:00", "10:00"),
      interval(date, "09:30", "10:30"),
    ],
    now: utc(date, "08:00"),
  });

  assert.deepEqual(filteredSlots, [
    interval(date, "10:30", "11:30"),
    interval(date, "10:45", "11:45"),
    interval(date, "11:00", "12:00"),
  ]);

  console.log("PASS: Past slots and overlapping unavailable periods excluded.");

  // 7. Closed days and insufficient operating time.

  assert.deepEqual(
    calculateAvailableSlots({
      date,
      durationMinutes: 60,
      operatingPeriods: [],
      unavailablePeriods: [],
      now,
    }),
    [],
  );

  assert.deepEqual(
    calculateAvailableSlots({
      date,
      durationMinutes: 90,
      operatingPeriods: [
        {
          opensAt: "08:00",
          closesAt: "09:00",
        },
      ],
      unavailablePeriods: [],
      now,
    }),
    [],
  );

  console.log(
    "PASS: Closed days and insufficient operating time return no slots.",
  );

  // 8. Multi-day unavailability.

  const previousDay = addCalendarDays(date, -1);

  const multiDaySlots = calculateAvailableSlots({
    date,
    durationMinutes: 60,
    operatingPeriods: [
      {
        opensAt: "08:00",
        closesAt: "12:00",
      },
    ],
    unavailablePeriods: [
      {
        startsAt: utc(previousDay, "18:00"),
        endsAt: utc(date, "10:00"),
      },
    ],
    now,
  });

  assert.equal(
    multiDaySlots[0]?.startsAt.getTime(),
    utc(date, "10:00").getTime(),
  );

  console.log("PASS: Multi-day unavailable periods handled correctly.");
}
