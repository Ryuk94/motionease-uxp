/** Jest configuration for the MotionEase UXP panel. */
module.exports = {
  testEnvironment: 'jsdom',
  roots: ['<rootDir>/src', '<rootDir>/test'],
  setupFilesAfterEnv: ['<rootDir>/test/setup.js'],
  moduleNameMapper: {
    // UXP host modules don't exist outside Premiere — map to lightweight mocks.
    '^uxp$': '<rootDir>/test/mocks/uxp.js',
    '^ppro$': '<rootDir>/test/mocks/ppro.js',
    '\\.css$': 'identity-obj-proxy',
  },
  testMatch: ['**/*.test.{js,jsx}'],
  collectCoverageFrom: [
    'src/**/*.{js,jsx}',
    '!src/index.jsx',
    '!src/theme.js',
  ],
  coverageThreshold: {
    global: { statements: 60, branches: 50, functions: 55, lines: 60 },
  },
  clearMocks: true,
};
