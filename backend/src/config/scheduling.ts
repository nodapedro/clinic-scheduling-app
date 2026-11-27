export const schedulingConfig = {
  timezone: "America/Sao_Paulo",
  slotIntervalMinutes: 15,
  bookingHorizonDays: 60,
  maxActiveFutureAppointments: 2,
  closedWeekdays: [0] as readonly number[],
} as const;