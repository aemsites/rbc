module.exports = {
  testEnvironment: 'jest-environment-jsdom',
  setupFiles: ['<rootDir>/jest.setup.js'],
  transform: { '^.+\\.js$': '@swc/jest' },
  testPathIgnorePatterns: ['/node_modules/', '/.claude/', '/helix-importer-ui/', '/pzn-worker/'],
  modulePathIgnorePatterns: ['/.claude/'],
  moduleNameMapper: {
    '(^|/)aem\\.js$': '<rootDir>/test/__mocks__/scripts/aem.js',
    '(^|/)ecommerce-analytics\\.js$': '<rootDir>/test/__mocks__/scripts/ecommerce-analytics.js',
    'scripts/config\\.js': '<rootDir>/test/__mocks__/scripts/config.js',
    'utils/placeholders\\.js': '<rootDir>/test/__mocks__/utils/placeholders.js',
  },
};
