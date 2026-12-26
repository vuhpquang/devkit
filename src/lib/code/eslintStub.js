/* `eslint` for @typescript-eslint in a web view: the browser Linter, and names it only mentions (see vite.heavy.ts). */
const { Linter } = require("eslint/universal");
class Unavailable {}
module.exports = { Linter, ESLint: Unavailable, LegacyESLint: Unavailable, RuleTester: Unavailable, SourceCode: Unavailable };
