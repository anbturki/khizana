import { AddAppsOverlay } from "./add-apps-overlay";
import { DeleteDataOverlay } from "./delete-data-overlay";
import { NewSpaceOverlay, SpaceSettingsOverlay, TrashOverlay } from "./pages-overlays";
import { ReviewAccessOverlay } from "./review-access-overlay";
import { SettingsOverlay } from "./settings-overlay";
import { SpotlightOverlay } from "./spotlight-overlay";

/** Every dialog the URL can open over a workspace page, in stacking order. */
export function WorkspaceOverlays() {
  return (
    <>
      <SettingsOverlay />
      <TrashOverlay />
      <SpaceSettingsOverlay />
      <NewSpaceOverlay />
      <AddAppsOverlay />
      <SpotlightOverlay />
      <ReviewAccessOverlay />
      <DeleteDataOverlay />
    </>
  );
}
