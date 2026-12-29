import { ForbiddenError } from "@anbase/errors";
import type { HostPermission } from "@khizana/shared/host";

export const HOST_ERROR_CODES = {
  permissionNotGranted: "miniapp.permission_not_granted",
} as const;

export class PermissionNotGrantedError extends ForbiddenError {
  constructor(permission: HostPermission) {
    super(
      `This app is not allowed to do that in this workspace: the ${permission} permission is not granted. A workspace owner can grant it.`,
      { permission },
      HOST_ERROR_CODES.permissionNotGranted,
    );
  }
}
