import assert from 'node:assert/strict';
import { test } from '@jest/globals';
import { catalogs, languageCodes, regions, resolveLocale } from '@common/locale';
import { localeAliases } from '@common/locale-search';
import { messages } from '@common/messages/index';

test('locale search includes localized names and common aliases independently of the active language', () => {
  for (const language of languageCodes) assert.ok(localeAliases('language', language).length);
  for (const region of regions) assert.ok(localeAliases('region', region).length);
  const uk = localeAliases('region', 'GB');
  for (const name of ['UK', 'England', 'Великобритания', 'United Kingdom']) assert.ok(uk.includes(name));
  assert.ok(localeAliases('language', 'es').includes('castellano'));
  assert.ok(localeAliases('language', 'en').some(name => name.toLowerCase() === 'английский'));
});

function resolve(preferences, cookie) {
  return resolveLocale({ 'accept-language': preferences, cookie });
}

test('language negotiation skips invalid, unsupported and excluded ranges in preference order', () => {
  assert.equal(resolve().tag, 'en-US');
  assert.equal(resolve('de, *, ga;q=0').tag, 'en-US');
  assert.equal(resolve('ru').tag, 'ru-RU');
  assert.equal(resolve('en-IE').region, 'IE');
  assert.equal(resolve('ru', 'entrypact.locale=fr.auto').tag, 'fr-RU');
  assert.equal(resolve('de-DE, invalid_tag, es;q=0.3, uk-UA;q=0.8, ru;q=0.8').tag, 'uk-UA');
  assert.equal(resolve('sr-RS').tag, 'sr-Cyrl-RS');
  assert.equal(resolve('sr-Latn-RS').catalog, 'sr-Latn');
  for (const language of languageCodes) assert.equal(resolve(language).language, language);
});

test('stored language and region override the corresponding browser preference independently', () => {
  assert.equal(resolve('es-MX', 'entrypact.locale=he.auto').tag, 'he-MX');
  assert.equal(resolve('es-ES', 'x=1; entrypact.locale=auto.MX').catalog, 'es-MX');
  assert.equal(resolve('ar', 'entrypact.locale=en.IE').catalog, 'en-IE');
  assert.equal(resolve('fr', 'entrypact.locale=ar.SA').catalog, 'ar-SA');
  assert.equal(resolve('ru', 'entrypact.locale=es.419').catalog, 'es-419');
  assert.equal(resolve('en-IE', 'entrypact.locale=fr.IE.extra').tag, 'en-IE');
  assert.equal(resolve('en-GB', 'entrypact.locale=__proto__.ZZ').tag, 'en-GB');
});

test('every catalog has all messages and preserves interpolation parameters', () => {
  const parameters = text => text.match(/\{\w+\}/g) ?? [];
  for (const code of catalogs) {
    const copy = messages[code];
    assert.deepEqual(Object.keys(copy).sort(), Object.keys(messages.en).sort());
    for (const [key, value] of Object.entries(copy)) {
      assert.ok(value.trim(), code + '.' + key);
      assert.deepEqual(parameters(value), parameters(messages.en[key]), code + '.' + key);
    }
  }
  assert.notEqual(messages['en-US'].theme, messages['en-GB'].theme);
  assert.notEqual(messages['es-ES'].enterPassword, messages['es-MX'].enterPassword);
  assert.notEqual(messages['ar-EG'].password, messages['ar-SA'].password);
});

test('localized errors omit the final full stop', () => {
  const keys = [
    'badLogin',
    'unknown',
    'expired',
    'badInvite',
    'wrongPassword',
    'duplicateEmail',
    'inviteMismatch',
    'registrationDisabled',
    'invalidCode',
    'deniedIntro',
    'checkCode',
    'badSetup',
    'badRole',
    'inviteOnly',
    'failed',
    'loadFailed',
    'passkeyFailed',
    'limit',
    'requirements',
    'missing',
    'invalidEmail',
    'invalidOtp',
    'chooseRole',
    'tooLong',
  ];
  for (const code of catalogs) {
    for (const key of keys) assert.doesNotMatch(messages[code][key], /[.。۔]$/u, code + '.' + key);
  }
});
