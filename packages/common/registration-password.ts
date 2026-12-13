export const minPasswordLength = 12;
export const maxPasswordLength = 128;

export const passwordRules = [
  {
    id: 'length',
    mark: `${minPasswordLength}+`,
    patterns: [],
  },
  {
    id: 'case',
    mark: 'Aa',
    patterns: [/\p{Lu}/u, /\p{Ll}/u],
  },
  {
    id: 'digit',
    mark: '123',
    patterns: [/\p{Nd}/u],
  },
  {
    id: 'symbol',
    mark: '#!',
    patterns: [/[\p{P}\p{S}]/u],
  },
] as const;

type Rule = typeof passwordRules[number];

export function satisfiesRule(rule: Rule, value: string) {
  if (rule.id === 'length') return value.length >= minPasswordLength && value.length <= maxPasswordLength;
  return rule.patterns.every(pattern => pattern.test(value));
}

export function meetsPasswordRules(value: string) {
  return passwordRules.every(rule => satisfiesRule(rule, value));
}
