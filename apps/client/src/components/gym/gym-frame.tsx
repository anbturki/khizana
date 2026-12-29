"use client";

import { AppFrame } from "@/components/app-frame/app-frame";
import { GymApp } from "./gym-app";

export function GymFrame() {
  return (
    <AppFrame>
      <GymApp />
    </AppFrame>
  );
}
