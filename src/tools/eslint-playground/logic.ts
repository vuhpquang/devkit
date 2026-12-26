import JSON5 from "json5";
import type { Preset, Rules } from "../../lib/code/engine";

export const PRESETS: { value: Preset; label: string; hint: string }[] = [
  { value: "recommended", label: "Recommended", hint: "eslint + typescript-eslint recommended" },
  { value: "strict", label: "Strict", hint: "typescript-eslint strict: recommended and more opinionated rules" },
  { value: "all", label: "All", hint: "Every typescript-eslint rule" },
  { value: "none", label: "Only mine", hint: "Only the rules written below" },
];

/** The rules box: `{ "rule": "warn" }`, comments and trailing commas allowed, or a whole config with `rules` in it. */
export function parseRules(text: string): { rules: Rules } | { error: string } {
  if (!text.trim()) return { rules: {} };
  try {
    const v = JSON5.parse(text) as unknown;
    if (!v || typeof v !== "object" || Array.isArray(v)) return { error: 'Rules are an object: { "no-var": "error" }' };
    const inner = (v as { rules?: unknown }).rules;
    return { rules: (inner && typeof inner === "object" && !Array.isArray(inner) ? inner : v) as Rules };
  } catch (e) {
    return { error: (e as Error).message.replace(/^JSON5: /, "Rules: ") };
  }
}

/** Where a rule is documented. */
export function ruleUrl(rule: string): string {
  const own = rule.replace(/^@typescript-eslint\//, "");
  return own === rule ? `https://eslint.org/docs/latest/rules/${rule}` : `https://typescript-eslint.io/rules/${own}`;
}

export const SAMPLE = `interface User {
  id: number;
  name: string;
}

async function loadUser(id: number): Promise<User> {
  const res = await fetch(\`/api/users/\${id}\`);
  return res.json();
}

function greet(user: any) {
  var message = "Hello " + user.name;
  if (user.id == 1) console.log(message);
}

loadUser(1);
`;

export const SAMPLE_RULES = `{
  // "off", "warn" or "error"
  "eqeqeq": "error",
  "prefer-template": "warn",
  "@typescript-eslint/no-explicit-any": "warn",
}
`;
