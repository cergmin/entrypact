import { languageCodes, type Language } from '@common/locale';

const languageAliases: Record<Language, string[]> = {
  'en': ['eng', 'British English', 'American English', 'англ'],
  'ru': ['rus', 'russkiy', 'рус'],
  'sr-Latn': ['sr', 'srp', 'Serbian Latin', 'latinica', 'латиница'],
  'sr-Cyrl': ['sr', 'srp', 'Serbian Cyrillic', 'ćirilica', 'кириллица'],
  'be': ['bel', 'белорусский', 'беларускі'],
  'uk': ['ukr', 'укр'],
  'kk': ['kaz', 'qazaq', 'kazak'],
  'es': ['spa', 'esp', 'castellano', 'испанский'],
  'zh': ['zho', 'chi', 'Mandarin', 'zh-Hans', '简体中文', '普通话', '汉语'],
  'ar': ['ara', 'Modern Standard Arabic', 'MSA', 'الفصحى'],
  'ga': ['gle', 'Irish Gaelic', 'Gaelic'],
  'he': ['heb', 'iw', 'ivrit'],
  'fr': ['fra', 'fre', 'francais'],
  'pt': ['por', 'portugues'],
  'it': ['ita'],
};

const regionAliases: Record<string, string[]> = {
  GB: ['UK', 'GBR', 'Britain', 'Great Britain', 'England', 'Scotland', 'Wales', 'Northern Ireland', 'United Kingdom of Great Britain and Northern Ireland', 'Великобритания', 'Соединённое Королевство', 'Британия', 'Англия', 'Шотландия', 'Уэльс', 'Северная Ирландия'],
  US: ['USA', 'America', 'United States of America', 'США', 'Америка', 'Соединённые Штаты Америки'],
  RU: ['RUS', 'Russian Federation', 'Российская Федерация', 'РФ'],
  UA: ['UKR', 'Ukraina'],
  BY: ['BLR', 'Белоруссия', 'Республика Беларусь'],
  KZ: ['KAZ', 'Qazaqstan'],
  RS: ['SRB', 'Srbija'],
  ES: ['ESP', 'Espana'],
  CN: ['CHN', 'PRC', 'КНР', '中华人民共和国'],
  AE: ['ARE', 'UAE', 'ОАЭ', 'Emirates'],
  SA: ['SAU', 'KSA'],
  EG: ['EGY'],
  MA: ['MAR'],
  IE: ['IRL', 'Éire', 'Republic of Ireland'],
  IL: ['ISR'],
  FR: ['FRA'],
  PT: ['PRT'],
  IT: ['ITA'],
  DE: ['DEU', 'Deutschland', 'ФРГ'],
  NL: ['NLD', 'Holland', 'Голландия', 'Nederland'],
  AU: ['AUS'],
  CA: ['CAN'],
  BR: ['BRA', 'Brasil'],
  MX: ['MEX'],
  AR: ['ARG'],
  KR: ['KOR', 'Republic of Korea'],
  JP: ['JPN', '日本'],
  TR: ['TUR', 'Turkey'],
  419: ['LATAM', 'Latin America'],
};

const dictionaries = new Map<string, Intl.DisplayNames[]>();

export function localeAliases(type: 'language' | 'region', code: string) {
  let names = dictionaries.get(type);
  if (!names) {
    names = languageCodes.map(locale => new Intl.DisplayNames(locale, { type, fallback: 'none' }));
    dictionaries.set(type, names);
  }
  const aliases = type === 'region' ? regionAliases[code] : languageAliases[code as Language];
  const localized = names.map(name => name.of(code)).filter((name): name is string => !!name);
  return [...new Set([...localized, ...(aliases ?? [])])];
}
