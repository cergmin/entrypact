const name = '[a-z][a-zA-Z0-9]*';
const bem = `^${name}(?:__${name})?(?:_${name}(?:_${name})?)?$`;

export default {
  overrides: [{ files: ['**/*.astro'], customSyntax: 'postcss-html' }],
  rules: {
    'selector-class-pattern': [bem, { resolveNestedSelectors: true }],
  },
};
