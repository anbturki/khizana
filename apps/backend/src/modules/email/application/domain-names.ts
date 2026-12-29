// A DNS name of lowercase labels (RFC 1035 2.3.1), at least two of them.
export const DOMAIN_NAME = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export function isSameOrUnder(name: string, parent: string): boolean {
  return name === parent || name.endsWith(`.${parent}`);
}

/** Exactly one label below `parent`: `a.zone` is, `zone` and `a.b.zone` are not. */
export function isOneLabelUnder(name: string, parent: string): boolean {
  const suffix = `.${parent}`;
  if (!name.endsWith(suffix)) return false;
  const label = name.slice(0, -suffix.length);
  return label !== "" && !label.includes(".");
}
