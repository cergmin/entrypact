export const languages = {
  'en': 'English',
  'ru': 'Русский',
  'sr-Latn': 'Srpski (latinica)',
  'sr-Cyrl': 'Српски (ћирилица)',
  'be': 'Беларуская',
  'uk': 'Українська',
  'kk': 'Қазақша',
  'es': 'Español',
  'zh': '中文',
  'ar': 'العربية',
  'ga': 'Gaeilge',
  'he': 'עברית',
  'fr': 'Français',
  'pt': 'Português',
  'it': 'Italiano',
} as const;

export type Language = keyof typeof languages;
export const languageCodes = Object.keys(languages) as Language[];
export const regions = 'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW 419'.split(' ');

export const variants = ['en-US', 'es-ES', 'en-GB', 'en-IE', 'en-AU', 'en-CA', 'es-MX', 'es-AR', 'es-419', 'ar-EG', 'ar-SA', 'ar-AE', 'ar-MA'] as const;
export type Catalog = Language | typeof variants[number];
export const catalogs: Catalog[] = [...languageCodes, ...variants];
export const localeCookie = 'entrypact.locale';

export function validPreferences(language: string, region: string) {
  return (language === 'auto' || Object.hasOwn(languages, language)) && (region === 'auto' || regions.includes(region));
}

function browserLocale(header: string) {
  const ranges = header.split(',').map((item) => {
    const [tag, weight] = item.trim().split(/\s*;\s*q=/i);
    return { tag, weight: Number(weight ?? 1) };
  }).filter(item => item.weight > 0 && item.weight <= 1).sort((a, b) => b.weight - a.weight);
  for (const { tag } of ranges) {
    if (!tag || tag === '*') continue;
    try {
      const locale = new Intl.Locale(tag);
      const language = locale.language === 'sr' ? (locale.script === 'Latn' ? 'sr-Latn' : 'sr-Cyrl') : locale.language;
      if (Object.hasOwn(languages, language)) return { language: language as Language, region: locale.region };
    }
    catch {
      // Ignore malformed ranges and try the next preference.
    }
  }
  return { language: 'en' as const, region: undefined };
}

export function resolveLocale(headers: { 'cookie'?: string | undefined; 'accept-language'?: string | undefined }) {
  const browser = browserLocale(headers['accept-language'] ?? '');
  const pair = headers.cookie?.split(/; */).find(item => item.startsWith(localeCookie + '='));
  const [selected = '', country = '', extra] = pair?.slice(localeCookie.length + 1).split('.') ?? [];
  const saved = extra === undefined && validPreferences(selected, country);
  const language = saved && selected !== 'auto' ? selected as Language : browser.language;
  const detected = browser.region && regions.includes(browser.region) ? browser.region : new Intl.Locale(browser.language).maximize().region;
  const region = saved && country !== 'auto' ? country : detected ?? 'US';
  const tag = `${language}-${region}`;
  const catalog = variants.find(code => code === tag) ?? language;
  return { language, region, tag, catalog, selected: saved ? selected : 'auto', country: saved ? country : 'auto' };
}
