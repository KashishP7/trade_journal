// Which of my rules a trade breaks. The rule list lives in config.

import { risk, rules, type RuleId } from "../config/trading";
import { checkSl } from "./calculations";

type Rule = (typeof rules)[number];
export type AutoRuleId = Extract<Rule, { check: "auto" }>["id"];
export type ManualRuleId = Extract<Rule, { check: "manual" }>["id"];

export type AutoRuleInput = { slPips: number; lot: number };

// One check per auto rule. TypeScript fails the build if config gains an auto rule without one.
const autoRuleBroken: Record<AutoRuleId, (input: AutoRuleInput) => boolean> = {
  // A warning is still a valid trade: only "broken" breaks the rule.
  sl_limit: ({ slPips }) => checkSl(slPips) === "broken",
  normal_size: ({ lot }) => lot > risk.normalLot,
};

export const manualRuleIds = rules.filter((r) => r.check === "manual").map((r) => r.id) as ManualRuleId[];

export function isAutoRuleBroken(id: AutoRuleId, input: AutoRuleInput): boolean {
  return autoRuleBroken[id](input);
}

export function getRuleLabel(id: string): string {
  return rules.find((r) => r.id === id)?.label ?? id;
}

/** Ids of the rules this trade breaks, in config order. Manual rules break when not ticked. */
export function getBrokenRules({
  slPips,
  lot,
  tickedRuleIds,
}: AutoRuleInput & { tickedRuleIds: readonly string[] }): RuleId[] {
  return rules
    .filter((rule) =>
      rule.check === "auto" ? isAutoRuleBroken(rule.id, { slPips, lot }) : !tickedRuleIds.includes(rule.id),
    )
    .map((rule) => rule.id);
}
