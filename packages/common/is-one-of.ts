export function isOneOf<const T>(values: readonly T[], value: unknown): value is T {
  return values.some(item => item === value);
}
