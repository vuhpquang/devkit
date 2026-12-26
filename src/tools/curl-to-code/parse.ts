/** Reads a `curl` command the way a shell and curl would, for the options people copy from browsers and API docs. */

export interface FormPart {
  name: string;
  value: string;
  file: boolean;
}
export interface CurlRequest {
  method: string;
  url: string;
  headers: [string, string][];
  body?: string;
  form?: FormPart[];
  /** user:password from -u. */
  auth?: { user: string; password: string };
  insecure: boolean;
  /** Options that were read but don't change the code. */
  ignored: string[];
}
export type CurlResult = { ok: true; request: CurlRequest } | { ok: false; error: string };

const ANSI: Record<string, string> = { n: "\n", t: "\t", r: "\r", "\\": "\\", "'": "'", '"': '"', "0": "\0", a: "\x07", b: "\b", f: "\f", v: "\v", e: "\x1b" };

/** Shell words: quotes, `$'…'`, backslashes and line continuations (also `^` from Windows' cmd). */
export function shellWords(input: string): string[] {
  const s = input.replace(/\^\r?\n/g, " ");
  const out: string[] = [];
  let word: string | null = null;
  let i = 0;
  const add = (c: string) => (word = (word ?? "") + c);
  while (i < s.length) {
    const c = s[i];
    if (c === "\\") {
      if (s[i + 1] === "\n") i += 2;
      else if (s[i + 1] === "\r" && s[i + 2] === "\n") i += 3;
      else {
        add(s[i + 1] ?? "");
        i += 2;
      }
    } else if (c === "'") {
      const end = s.indexOf("'", i + 1);
      if (end < 0) throw new Error("A single quote isn't closed.");
      add(s.slice(i + 1, end));
      i = end + 1;
    } else if (c === "$" && s[i + 1] === "'") {
      add("");
      i += 2;
      for (; ; i++) {
        if (i >= s.length) throw new Error("A $'…' quote isn't closed.");
        if (s[i] === "'") break;
        if (s[i] !== "\\") {
          add(s[i]);
          continue;
        }
        i++;
        const hex = /^(?:u([0-9a-fA-F]{1,4})|x([0-9a-fA-F]{1,2}))/.exec(s.slice(i, i + 5));
        if (hex) {
          add(String.fromCharCode(parseInt(hex[1] ?? hex[2], 16)));
          i += hex[0].length - 1;
        } else add(ANSI[s[i]] ?? `\\${s[i]}`);
      }
      i++;
    } else if (c === '"') {
      add("");
      for (i++; ; i++) {
        if (i >= s.length) throw new Error("A double quote isn't closed.");
        if (s[i] === '"') break;
        if (s[i] === "\\" && s[i + 1] === "\n") i++;
        else if (s[i] === "\\" && '"\\$`'.includes(s[i + 1])) add(s[++i]);
        else add(s[i]);
      }
      i++;
    } else if (/\s/.test(c)) {
      if (word !== null) out.push(word);
      word = null;
      i++;
    } else if (word === null && (c === "|" || c === ";" || c === ">" || c === "&")) {
      break; // the rest is for another program
    } else {
      add(c);
      i++;
    }
  }
  if (word !== null) out.push(word);
  return out;
}

const SHORT_WITH_VALUE = "XHdFuAebomKxTwUEcCDrtYyzhPQ";
const LONG: Record<string, string> = {
  "--request": "X", "--header": "H", "--data": "d", "--data-raw": "raw", "--data-binary": "d", "--data-ascii": "d", "--data-urlencode": "urlencode", "--json": "json",
  "--form": "F", "--form-string": "formstring", "--user": "u", "--user-agent": "A", "--referer": "e", "--cookie": "b", "--url": "url",
  "--get": "G", "--head": "I", "--insecure": "k", "--compressed": "", "--location": "", "--silent": "", "--show-error": "", "--include": "", "--verbose": "", "--fail": "", "--globoff": "",
  "--oauth2-bearer": "bearer",
};
const LONG_IGNORED_VALUE = new Set(["--output", "--max-time", "--connect-timeout", "--proxy", "--cacert", "--cert", "--key", "--retry", "--write-out", "--cookie-jar", "--resolve", "--interface", "--limit-rate", "--max-redirs"]);

export function parseCurl(input: string): CurlResult {
  let words: string[];
  try {
    words = shellWords(input.trim().replace(/^\$\s+/, ""));
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  if (!/(^|\/)curl(\.exe)?$/.test(words[0] ?? "")) return { ok: false, error: "This doesn't start with curl." };

  const headers: [string, string][] = [];
  const data: string[] = [];
  const form: FormPart[] = [];
  const ignored: string[] = [];
  let method = "";
  let url = "";
  let get = false;
  let head = false;
  let json = false;
  let insecure = false;
  let auth: CurlRequest["auth"];

  const apply = (key: string, v: string) => {
    switch (key) {
      case "X":
        method = v.toUpperCase();
        break;
      case "H": {
        const m = /^([^:;]+)(?::\s*(.*)|;)$/s.exec(v);
        if (m) headers.push([m[1].trim(), m[2] ?? ""]);
        break;
      }
      case "json":
        json = true;
        data.push(v);
        break;
      case "d":
      case "raw":
        // -d reads @files and drops their newlines; there is no file here, so the name stays visible.
        data.push(v);
        break;
      case "urlencode": {
        const at = v.indexOf("=");
        data.push(at < 0 ? encodeURIComponent(v) : at === 0 ? encodeURIComponent(v.slice(1)) : `${v.slice(0, at)}=${encodeURIComponent(v.slice(at + 1))}`);
        break;
      }
      case "F":
      case "formstring": {
        const at = v.indexOf("=");
        const value = v.slice(at + 1);
        const file = key === "F" && /^[@<]/.test(value);
        form.push({ name: v.slice(0, at), value: file ? value.slice(1).replace(/;(type|filename)=.*$/, "").replace(/^"|"$/g, "") : value, file });
        break;
      }
      case "u": {
        const at = v.indexOf(":");
        auth = at < 0 ? { user: v, password: "" } : { user: v.slice(0, at), password: v.slice(at + 1) };
        break;
      }
      case "A":
        headers.push(["User-Agent", v]);
        break;
      case "e":
        headers.push(["Referer", v]);
        break;
      case "b":
        headers.push(["Cookie", v]);
        break;
      case "bearer":
        headers.push(["Authorization", `Bearer ${v}`]);
        break;
      case "url":
        url ||= v;
        break;
    }
  };

  for (let i = 1; i < words.length; i++) {
    const w = words[i];
    if (w.startsWith("--")) {
      const eq = w.indexOf("=");
      const name = eq > 0 ? w.slice(0, eq) : w;
      const key = LONG[name];
      if (key === "G") get = true;
      else if (key === "I") head = true;
      else if (key === "k") insecure = true;
      else if (key) apply(key, eq > 0 ? w.slice(eq + 1) : (words[++i] ?? ""));
      else if (key === undefined) {
        ignored.push(name);
        if (LONG_IGNORED_VALUE.has(name) && eq < 0) i++;
      }
    } else if (/^-[A-Za-z#]/.test(w)) {
      for (let j = 1; j < w.length; j++) {
        const c = w[j];
        if (c === "G") get = true;
        else if (c === "I") head = true;
        else if (c === "k") insecure = true;
        else if (SHORT_WITH_VALUE.includes(c)) {
          const v = w.slice(j + 1) || (words[++i] ?? "");
          if ("XHdFuAeb".includes(c)) apply(c, v);
          else ignored.push(`-${c}`);
          break;
        }
      }
    } else url ||= w;
  }
  if (!url) return { ok: false, error: "There is no URL in this command." };
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) url = `http://${url}`;

  const has = (name: string) => headers.some(([k]) => k.toLowerCase() === name);
  let body = data.length ? data.join(json ? "" : "&") : undefined;
  if (get && body !== undefined) {
    url += (url.includes("?") ? "&" : "?") + body;
    body = undefined;
  }
  if (json) {
    if (!has("content-type")) headers.push(["Content-Type", "application/json"]);
    if (!has("accept")) headers.push(["Accept", "application/json"]);
  } else if (body !== undefined && !has("content-type")) headers.push(["Content-Type", "application/x-www-form-urlencoded"]);
  return {
    ok: true,
    request: {
      method: method || (head ? "HEAD" : body !== undefined || form.length ? "POST" : "GET"),
      url,
      headers,
      ...(body !== undefined ? { body } : {}),
      ...(form.length ? { form } : {}),
      ...(auth ? { auth } : {}),
      insecure,
      ignored,
    },
  };
}
