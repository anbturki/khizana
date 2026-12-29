import { defineOperationSpec } from "@khizana/host-sdk";
import { z } from "zod";
import { GYM_LIMITS } from "./model";
import {
  exerciseTransferSchema,
  machineTransferSchema,
  planTransferSchema,
} from "./transfer-model";

const counts = z.object({
  created: z.number().int(),
  updated: z.number().int(),
  unchanged: z.number().int(),
});
const noInput = z.object({});

export const importMachinesSpec = defineOperationSpec({
  id: "import_machines",
  title: "Import machines",
  description:
    "Adds or updates machines by name from a file. Every item is checked first; nothing is stored if one is invalid.",
  access: "write",
  destructive: false,
  input: z.object({ items: z.array(machineTransferSchema).max(GYM_LIMITS.importMaxItems) }),
  output: counts,
  http: { method: "POST", path: "/imports/machines" },
});

export const exportMachinesSpec = defineOperationSpec({
  id: "export_machines",
  title: "Export machines",
  description: "Returns every machine in a form import_machines accepts.",
  access: "read",
  destructive: false,
  input: noInput,
  output: z.object({ items: z.array(machineTransferSchema) }),
  http: { method: "GET", path: "/exports/machines" },
});

export const importExercisesSpec = defineOperationSpec({
  id: "import_exercises",
  title: "Import exercises",
  description:
    "Adds or updates exercises by name from a file, creating the muscle groups and machines they name. Every item is checked first; nothing is stored if one is invalid.",
  access: "write",
  destructive: false,
  input: z.object({ items: z.array(exerciseTransferSchema).max(GYM_LIMITS.importMaxItems) }),
  output: counts,
  http: { method: "POST", path: "/imports/exercises" },
});

export const exportExercisesSpec = defineOperationSpec({
  id: "export_exercises",
  title: "Export exercises",
  description: "Returns every exercise in a form import_exercises accepts.",
  access: "read",
  destructive: false,
  input: noInput,
  output: z.object({ items: z.array(exerciseTransferSchema) }),
  http: { method: "GET", path: "/exports/exercises" },
});

export const importPlansSpec = defineOperationSpec({
  id: "import_plans",
  title: "Import plans",
  description:
    "Adds or replaces whole plans by name from a file: each plan's weekdays, sections and items, naming exercises by name. The exercises must exist; import them first. A plan's active state is not changed. Every plan is checked first; nothing is stored if one is invalid.",
  access: "write",
  destructive: false,
  input: z.object({ items: z.array(planTransferSchema).max(GYM_LIMITS.importMaxItems) }),
  output: counts,
  http: { method: "POST", path: "/imports/plans" },
});

export const exportPlansSpec = defineOperationSpec({
  id: "export_plans",
  title: "Export plans",
  description: "Returns every plan in a form import_plans accepts.",
  access: "read",
  destructive: false,
  input: noInput,
  output: z.object({ items: z.array(planTransferSchema) }),
  http: { method: "GET", path: "/exports/plans" },
});
