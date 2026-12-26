/** ESLint and typescript-eslint expect a few of Node's globals while they load. Must be the worker's first import. */
(globalThis as { process?: unknown }).process ??= {
  env: {},
  argv: [],
  versions: {},
  platform: "browser",
  cwd: () => "/",
  emitWarning: () => {},
  nextTick: (f: () => void) => queueMicrotask(f),
  stderr: {},
  stdout: {},
};
Object.assign(globalThis, { __filename: "/index.js", __dirname: "/" });
export {};
