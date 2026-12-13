import { catalogs, type Catalog, regions } from '@common/locale';
import { messages, type Messages } from '@common/messages/index';
import { pages, pagePath } from '@common/entry-page';

export function translation(route?: string) {
  const [, code, name] = (route ?? '').split('/');
  const catalog = catalogs.find(value => value === code) ?? 'en';
  const page = pages.find(value => value === (code ? name : route)) ?? 'login';
  return {
    catalog,
    t: messages[catalog],
    dir: /^(ar|he)(-|$)/.test(catalog) ? 'rtl' : 'ltr',
    returnTo: page === 'open' ? '/' : pagePath(page),
  };
}

const lists = new Map<Catalog, { code: string; label: string }[]>();
export function regionOptions(catalog: Catalog) {
  let options = lists.get(catalog);
  if (!options) {
    const names = new Intl.DisplayNames(catalog, { type: 'region' });
    const collator = new Intl.Collator(catalog);
    options = regions.map(code => ({ code, label: names.of(code) ?? code })).sort((a, b) => collator.compare(a.label, b.label));
    lists.set(catalog, options);
  }
  return options;
}

const clientKeys = [
  'signin',
  'next',
  'wrongPassword',
  'failed',
  'limit',
  'loadFailed',
  'setupExpired',
  'passkeyFailed',
  'confirmRemove',
  'key',
  'remove',
  'enabled',
  'factorIntro',
  'empty',
  'met',
  'required',
  'requirements',
  'missing',
  'invalidEmail',
  'invalidOtp',
  'tooLong',
] as const;

export type ClientMessages = Pick<Messages, typeof clientKeys[number]>;

export function clientMessages(t: Messages) {
  return JSON.stringify(Object.fromEntries(clientKeys.map(key => [key, t[key]])));
}
