/* What ESLint and friends get instead of Node's modules (see vite.heavy.ts). They never read a real file. */
const clean = (p) => p.replace(/\/+/g, "/");
const nothing = () => undefined;
const path = {
  sep: "/",
  delimiter: ":",
  join: (...a) => clean(a.filter(Boolean).join("/")),
  resolve: (...a) => clean(a.reduce((x, y) => (y.startsWith("/") ? y : `${x}/${y}`), "/")),
  dirname: (p) => p.replace(/\/[^/]*$/, "") || "/",
  basename: (p, e) => {
    const b = p.split("/").pop();
    return e && b.endsWith(e) ? b.slice(0, -e.length) : b;
  },
  extname: (p) => (/\.[^./]*$/.exec(p) || [""])[0],
  isAbsolute: (p) => p.startsWith("/"),
  relative: (a, b) => (b.startsWith(a) ? b.slice(a.length).replace(/^\//, "") : b),
  normalize: clean,
  toNamespacedPath: (p) => p,
  parse: (p) => ({ root: p.startsWith("/") ? "/" : "", dir: path.dirname(p), base: path.basename(p), ext: path.extname(p), name: path.basename(p, path.extname(p)) }),
};
class Nothing {
  on() {}
  emit() {}
}
const stub = Object.assign(path, {
  existsSync: () => false,
  readFileSync: () => "",
  statSync: nothing,
  lstatSync: nothing,
  readdirSync: () => [],
  realpathSync: Object.assign((x) => x, { native: (x) => x }),
  promises: {},
  inspect: Object.assign((x) => String(x), { custom: Symbol("inspect") }),
  format: (...a) => a.join(" "),
  formatWithOptions: (_o, ...a) => a.join(" "),
  inherits: nothing,
  stripVTControlCharacters: (x) => x,
  styleText: (_s, x) => x,
  promisify: (f) => f,
  deprecate: (f) => f,
  debuglog: () => nothing,
  isatty: () => false,
  fileURLToPath: (x) => String(x).replace(/^file:\/\//, ""),
  pathToFileURL: (x) => new URL(`file://${x}`),
  platform: () => "browser",
  tmpdir: () => "/tmp",
  homedir: () => "/",
  cpus: () => [],
  availableParallelism: () => 1,
  release: () => "",
  EOL: "\n",
  createRequire: () => () => ({}),
  performance: globalThis.performance,
  EventEmitter: Nothing,
  Readable: Nothing,
  Writable: Nothing,
  Transform: Nothing,
  Stream: Nothing,
  Worker: Nothing,
  AsyncLocalStorage: Nothing,
  createHash: () => ({ update: () => ({ digest: () => "" }) }),
});
path.posix = path;
path.win32 = path;
stub.default = stub;
module.exports = stub;
