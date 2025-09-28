module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/api/test'],
  testMatch: ['**/integration/**/*.test.js'],
  globalSetup: '<rootDir>/api/test/globalSetup.js',
  setupFilesAfterEnv: ['<rootDir>/api/test/jest.setup.js'],
  testTimeout: 30000,
  verbose: false,
  transform: {}
};