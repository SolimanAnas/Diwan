import { isArabicLetter, letterClass } from '@workspace/arabic';
import type { DuelRules } from './types';

export const RULE_LIMITS = {
  turnSeconds: { min: 30, max: 180 },
  reviewSeconds: { min: 20, max: 120 },
  strikesToLose: { min: 1, max: 5 },
  maxTurns: { min: 4, max: 100 },
} as const;

export const DEFAULT_RULES: DuelRules = {
  mode: 'last_letter',
  letter: null,
  turnSeconds: 60,
  reviewSeconds: 45,
  strikesToLose: 3,
  maxTurns: 30,
};

export type RuleProblem =
  'letter_required' | 'letter_not_allowed' | 'letter_invalid' | keyof typeof RULE_LIMITS;

/** Problems with a rule set, or an empty list when it can be played. */
export function checkRules(rules: DuelRules): RuleProblem[] {
  const problems: RuleProblem[] = [];
  if (rules.mode === 'same_letter') {
    if (rules.letter === null) problems.push('letter_required');
    else if ([...rules.letter].length !== 1 || !isArabicLetter(rules.letter)) {
      problems.push('letter_invalid');
    } else if (letterClass(rules.letter) !== rules.letter) {
      // Store the comparison class (ا not أ) so equality checks stay simple.
      problems.push('letter_invalid');
    }
  } else if (rules.letter !== null) {
    problems.push('letter_not_allowed');
  }
  for (const key of Object.keys(RULE_LIMITS) as (keyof typeof RULE_LIMITS)[]) {
    const value = rules[key];
    const { min, max } = RULE_LIMITS[key];
    if (!Number.isInteger(value) || value < min || value > max) problems.push(key);
  }
  return problems;
}
