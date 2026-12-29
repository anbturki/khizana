import type { MeasurementUnit, SectionKind, Weekday } from "@khizana/mini-app-gym";

// Named members of the Gym package's closed sets, checked against them so they cannot drift.
export const UNIT = { reps: "reps", time: "time" } as const satisfies {
  [K in MeasurementUnit]: K;
};

export const SECTION = { warmup: "warmup", main: "main", cooldown: "cooldown" } as const satisfies {
  [K in SectionKind]: K;
};

export const WEEKDAY = {
  sunday: "sunday",
  monday: "monday",
  tuesday: "tuesday",
  wednesday: "wednesday",
  thursday: "thursday",
  friday: "friday",
  saturday: "saturday",
} as const satisfies { [K in Weekday]: K };
