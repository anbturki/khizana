"use client";

import { useEffect } from "react";
import { captureInstallPrompt } from "@/features/pwa/install";

export function InstallPromptCapture() {
  useEffect(() => captureInstallPrompt(), []);
  return null;
}
