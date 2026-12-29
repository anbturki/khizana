import { provisioningUnavailable } from "../application/email-errors";
import type { MailDomainProvisioner } from "../application/mail-provisioner";

/** Stands in when no provisioner is configured, so only the listed domains stay claimable. */
export function createUnavailableMailProvisioner(): MailDomainProvisioner {
  return {
    async provision() {
      throw provisioningUnavailable();
    },
    async routeAddress() {
      throw provisioningUnavailable();
    },
    async unrouteAddress() {
      throw provisioningUnavailable();
    },
    async unrouteDomain() {
      throw provisioningUnavailable();
    },
  };
}
