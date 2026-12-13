export const pages = ['login', 'password', 'account', 'security', 'admin', 'register', 'add-passkey', 'add-2fa', 'recovery', 'verify', 'verify-recovery', 'denied', 'open'] as const;
export type Page = typeof pages[number];

export function pagePath(page: Page) {
  return page === 'login' ? '/' : `/${page}/`;
}

export function entryPage(path: string) {
  try {
    const name = decodeURIComponent(path).replace(/\/+$/, '').replace(/\/index(?:\.html)?$/, '');
    if (name.startsWith('/translations/')) return 'internal';
    return pages.find(page => pagePath(page) === name + '/');
  }
  catch {
    return undefined;
  }
}

export function staticPath(page: Page, catalog: string) {
  return (catalog === 'en' ? '' : '/translations/' + catalog) + pagePath(page);
}
