module.exports = {
  preset: 'jest-expo',
  testMatch: ['<rootDir>/test/**/*.test.js'],
  globalSetup: '<rootDir>/test/global-setup.js',
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|react-navigation|@react-navigation/.*)',
  ],
  // regras de negócio, impressão e banco local (as telas têm só teste de fumaça)
  collectCoverageFrom: ['src/domain/**/*.js', 'src/print/**/*.js', 'src/data/**/*.js', '!src/data/sqlite.js'],
};
