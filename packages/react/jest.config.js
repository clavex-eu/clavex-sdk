const path = require("node:path");
const reactRoot = path.dirname(require.resolve("react/package.json"));
const reactDOMRoot = path.dirname(require.resolve("react-dom/package.json"));
module.exports = {
  preset: "ts-jest/presets/default-esm",
  extensionsToTreatAsEsm: [".ts", ".tsx"],
  testEnvironment: "<rootDir>/test-dom.cjs",
  testEnvironmentOptions: {
    customExportConditions: ["node", "require", "default"],
  },
  setupFiles: ["<rootDir>/__tests__/setup.js"],
  testMatch: ["**/__tests__/**/*.test.ts", "**/__tests__/**/*.test.tsx"],
  // Keep the test renderer and JSX runtime on this package's peer version,
  // including when it is exercised inside a multi-version consumer workspace.
  moduleNameMapper: {
    "^react$": require.resolve("react"),
    "^react/(.*)$": path.join(reactRoot, "$1"),
    "^react-dom$": require.resolve("react-dom"),
    "^react-dom/(.*)$": path.join(reactDOMRoot, "$1"),
    "^(\\.{1,2}/.*)\\.js$": "$1"
  },
  transform: {
    "^.+\\.(ts|tsx)$": ["ts-jest", {
      useESM: true,
      tsconfig: {
        module: "ESNext",
        jsx: "react-jsx"
      }
    }]
  }
};
