export default {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/tests/unit/**/*.test.mjs'],
  extensionsToTreatAsEsm: ['.ts'],
  transform: { '^.+\\.ts$': '<rootDir>/tooling/jest-transform.mjs' },
  moduleNameMapper: {
    '^@backend/(.*)$': '<rootDir>/packages/backend/src/$1.ts',
    '^@common/(.*)$': '<rootDir>/packages/common/$1.ts',
  },
};
