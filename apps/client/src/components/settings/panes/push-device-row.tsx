"use client";

import { Button } from "@anbase/components";
import { PUSH_SUBSCRIPTION_LIMITS } from "@khizana/shared/host";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import {
  usePushConfig,
  usePushSubscriptions,
  useRevokePush,
  useSubscribePush,
} from "@/features/push/hooks";
import { INSTALL_STATES, useInstallApp } from "@/features/pwa/install";
import {
  currentPushSubscription,
  PUSH_RESULTS,
  pushPermission,
  pushSupported,
  subscribeThisDevice,
  unsubscribeThisDevice,
  wireOf,
} from "@/features/pwa/push-subscription";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { RowText, SettingsRow } from "../settings-row";

const [, , IOS] = INSTALL_STATES;
const [SUBSCRIBED] = PUSH_RESULTS;
const DENIED_PERMISSION = "denied" satisfies NotificationPermission;

/** Turning Web Push on for this browser: the only place a device subscribes. */
export function PushDeviceRow() {
  const t = useTranslations("settings.notifications.push");
  const { workspace } = useWorkspace();
  const config = usePushConfig(workspace.id);
  const subscriptions = usePushSubscriptions(workspace.id);
  const subscribe = useSubscribePush(workspace.id);
  const revoke = useRevokePush(workspace.id);
  const install = useInstallApp();
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(pushPermission() === DENIED_PERMISSION);
  const [turningOn, setTurningOn] = useState(false);
  const [failed, setFailed] = useState(false);
  const stored = subscriptions.data?.data;

  useEffect(() => {
    void currentPushSubscription().then((current) => setEndpoint(current?.endpoint ?? null));
  }, []);

  if (config.data === undefined || !config.data.enabled) return null;
  const { publicKey } = config.data;
  const busy = turningOn || revoke.isPending;
  const here = stored?.find((item) => item.endpoint === endpoint);

  async function subscribeHere() {
    if (publicKey === null) return;
    const { result, subscription } = await subscribeThisDevice(publicKey);
    setBlocked(pushPermission() === DENIED_PERMISSION);
    if (result !== SUBSCRIBED || subscription === null) return;
    const wire = wireOf(subscription);
    if (wire === null) return;
    const userAgent = navigator.userAgent.slice(0, PUSH_SUBSCRIPTION_LIMITS.userAgentChars);
    await subscribe.mutateAsync({ ...wire, userAgent });
    setEndpoint(wire.endpoint);
  }

  async function turnOn() {
    setFailed(false);
    setTurningOn(true);
    try {
      await subscribeHere();
    } catch {
      setFailed(true);
    } finally {
      setTurningOn(false);
    }
  }

  async function turnOff() {
    const removed = await unsubscribeThisDevice();
    setEndpoint(null);
    const stale = stored?.find((item) => item.endpoint === removed);
    if (stale !== undefined) await revoke.mutateAsync(stale.id);
  }

  if (!pushSupported()) {
    const hint = install.state === IOS ? t("iosHint") : t("unsupported");
    return <SettingsRow label={<RowText detail={hint} title={t("title")} />} />;
  }
  if (blocked) {
    return <SettingsRow label={<RowText detail={t("blocked")} title={t("title")} />} />;
  }
  if (here !== undefined) {
    return (
      <SettingsRow
        control={
          <Button disabled={busy} onClick={turnOff} type="button" variant="ghost">
            {t("turnOff")}
          </Button>
        }
        label={<RowText detail={t("onDetail")} title={t("title")} />}
      />
    );
  }
  return (
    <SettingsRow
      control={
        <Button disabled={busy} onClick={turnOn} type="button">
          {turningOn ? t("turningOn") : t("turnOn")}
        </Button>
      }
      label={<RowText detail={failed ? t("failed") : t("offDetail")} title={t("title")} />}
    />
  );
}
