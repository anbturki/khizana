import { describeRecurrenceContract } from "../core/recurrence.contract";
import { createCronerRecurrence } from "./croner-recurrence";

describeRecurrenceContract("croner", createCronerRecurrence());
