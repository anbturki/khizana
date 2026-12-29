import { z } from "zod";
import { domainOf } from "../application/send-rules";

const MATCHER_TYPE_LITERAL = "literal";
const MATCHER_FIELD_TO = "to";
const ACTION_TYPE_WORKER = "worker";
const RULE_NAME_PREFIX = "khizana ";
export const ROUTING_RULES_PER_DOMAIN = 200;

export const routingRuleSchema = z.object({
  id: z.string(),
  name: z.string().optional(),
  matchers: z
    .array(
      z.object({ type: z.string(), field: z.string().optional(), value: z.string().optional() }),
    )
    .default([]),
  actions: z
    .array(z.object({ type: z.string(), value: z.array(z.string()).optional() }))
    .default([]),
});
export type RoutingRule = z.infer<typeof routingRuleSchema>;
export type NewRoutingRule = Omit<RoutingRule, "id"> & { readonly enabled: boolean };

export function literalRecipients(rule: RoutingRule): string[] {
  const literals = rule.matchers.filter(
    (matcher) => matcher.type === MATCHER_TYPE_LITERAL && matcher.field === MATCHER_FIELD_TO,
  );
  return literals.flatMap((matcher) => (matcher.value ? [matcher.value.toLowerCase()] : []));
}

export function routesAddress(rule: RoutingRule, address: string): boolean {
  return literalRecipients(rule).includes(address);
}

export function routesDomain(rule: RoutingRule, domain: string): boolean {
  return literalRecipients(rule).some((recipient) => domainOf(recipient) === domain);
}

/** Only a rule Khizana named and pointed at its own Worker; any other is another product's. */
export function isKhizanaRule(rule: RoutingRule, workerName: string): boolean {
  const named = rule.name?.startsWith(RULE_NAME_PREFIX) ?? false;
  const toWorker = rule.actions.some(
    (action) => action.type === ACTION_TYPE_WORKER && action.value?.includes(workerName),
  );
  return named && toWorker;
}

export function newKhizanaRule(address: string, workerName: string): NewRoutingRule {
  return {
    name: `${RULE_NAME_PREFIX}${address}`,
    enabled: true,
    matchers: [{ type: MATCHER_TYPE_LITERAL, field: MATCHER_FIELD_TO, value: address }],
    actions: [{ type: ACTION_TYPE_WORKER, value: [workerName] }],
  };
}
