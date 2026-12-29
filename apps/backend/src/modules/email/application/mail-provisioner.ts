export interface ProvisionedDomainFacts {
  readonly name: string;
  readonly zoneId: string;
}

/**
 * Sets up mail domains in the one DNS zone Khizana is configured for; every call is idempotent.
 * Only routing rules Khizana created are ever changed: another product's rules are left alone.
 */
export interface MailDomainProvisioner {
  /**
   * Onboards a name one label under the zone. Refuses a name another product routes; clears
   * Khizana rules left from an earlier provision that no longer exists.
   */
  provision(name: string): Promise<ProvisionedDomainFacts>;
  /** Delivers one address of a provisioned domain to the inbound Worker. */
  routeAddress(address: string): Promise<void>;
  unrouteAddress(address: string): Promise<void>;
  /** Removes every Khizana rule for addresses on the domain. */
  unrouteDomain(name: string): Promise<void>;
}
