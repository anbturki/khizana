"use client";

import { useSyncExternalStore } from "react";

export const INSTALL_STATES = ["installed", "promptable", "ios", "unsupported"] as const;
export type InstallState = (typeof INSTALL_STATES)[number];

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
}

interface StandaloneNavigator extends Navigator {
  readonly standalone?: boolean;
}

const IOS_DEVICE = /iphone|ipad|ipod/i;

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

function isInstalled(): boolean {
  const standalone = window.matchMedia("(display-mode: standalone)").matches;
  const navigatorStandalone = (navigator as StandaloneNavigator).standalone === true;
  return standalone || navigatorStandalone;
}

function isIosDevice(): boolean {
  const iPhoneOrPad = IOS_DEVICE.test(navigator.userAgent);
  const iPadDesktopMode = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  return iPhoneOrPad || iPadDesktopMode;
}

function installState(): InstallState {
  if (isInstalled()) return "installed";
  if (deferredPrompt !== null) return "promptable";
  if (isIosDevice()) return "ios";
  return "unsupported";
}

/** Keeps the browser's install offer, which it fires once and early, for the Settings row to use. */
export function captureInstallPrompt(): () => void {
  function onPrompt(event: Event) {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    notify();
  }
  function onInstalled() {
    deferredPrompt = null;
    notify();
  }
  window.addEventListener("beforeinstallprompt", onPrompt);
  window.addEventListener("appinstalled", onInstalled);
  return () => {
    window.removeEventListener("beforeinstallprompt", onPrompt);
    window.removeEventListener("appinstalled", onInstalled);
  };
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useInstallApp(): { readonly state: InstallState; readonly install: () => void } {
  const state = useSyncExternalStore(subscribe, installState, () => "unsupported" as const);
  function install() {
    const prompt = deferredPrompt;
    if (prompt === null) return;
    deferredPrompt = null;
    notify();
    void prompt.prompt();
  }
  return { state, install };
}
