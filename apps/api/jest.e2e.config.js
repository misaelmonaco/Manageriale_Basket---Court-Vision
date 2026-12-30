/** @type {import("jest").Config} */
module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  rootDir: "test",
  setupFiles: ["reflect-metadata"],
  testRegex: ".*\\.e2e-spec\\.ts$",
  testTimeout: 30000,
};
