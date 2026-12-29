"use client";

import { AppFrame } from "@/components/app-frame/app-frame";
import "./practice.css";
import { PracticeApp } from "./practice-app";

export function PracticeFrame() {
  return (
    <AppFrame className="ccp-frame">
      <PracticeApp />
    </AppFrame>
  );
}
