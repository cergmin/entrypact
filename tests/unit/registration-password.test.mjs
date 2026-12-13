import { expect, test } from '@jest/globals';
import { meetsPasswordRules, passwordRules, satisfiesRule } from '@common/registration-password';

test.each([
  ['Aa1!abcdefg', 'length'],
  ['Aa1!' + 'a'.repeat(125), 'length'],
  ['lowercaseonly1!', 'case'],
  ['UPPERCASEONLY1!', 'case'],
  ['MissingDigit!', 'digit'],
  ['MissingSymbol1', 'symbol'],
  ['Space Only 123', 'symbol'],
])('rejects missing registration requirement %#', (password, missing) => {
  expect(meetsPasswordRules(password)).toBe(false);
  expect(passwordRules.filter(rule => !satisfiesRule(rule, password)).map(rule => rule.id)).toEqual([missing]);
});

test.each([
  'Aa1!abcdefgh',
  'Aa1!' + 'a'.repeat(124),
  'Пример пароля 1!',
  'CaféDéjàVu_123',
])('accepts a complete password at the boundaries and in other languages %#', (password) => {
  expect(meetsPasswordRules(password)).toBe(true);
});
