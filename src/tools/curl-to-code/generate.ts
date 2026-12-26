import type { Lang } from "../../lib/ui";
import type { CurlRequest } from "./parse";

export const TARGETS = [
  { value: "fetch", label: "JavaScript · fetch", lang: "javascript" },
  { value: "axios", label: "JavaScript · axios", lang: "javascript" },
  { value: "kotlin", label: "Kotlin · OkHttp", lang: "kotlin" },
  { value: "ktor", label: "Kotlin · Ktor", lang: "kotlin" },
  { value: "swift", label: "Swift · URLSession", lang: "swift" },
  { value: "python", label: "Python · requests", lang: "python" },
  { value: "go", label: "Go · net/http", lang: "go" },
] as const satisfies readonly { value: string; label: string; lang: Lang }[];
export type Target = (typeof TARGETS)[number]["value"];

const js = (s: string) => JSON.stringify(s).replace(/[\u2028\u2029]/g, (c) => (c === "\u2028" ? "\\u2028" : "\\u2029"));
/** Kotlin strings also read `$name`. */
const kt = (s: string) => JSON.stringify(s).replace(/\$/g, "\\$");
/** Swift writes \u{…} where JSON writes \u…. */
const swift = (s: string) => JSON.stringify(s).replace(/\\u([0-9a-f]{4})/g, "\\u{$1}").replace(/\\b/g, "\\u{8}").replace(/\\f/g, "\\u{c}");
const indent = (s: string, by: string) => s.replace(/\n/g, `\n${by}`);

function jsonBody(r: CurlRequest): unknown | undefined {
  const type = r.headers.find(([k]) => k.toLowerCase() === "content-type")?.[1] ?? "";
  if (!r.body || !/\bjson\b/i.test(type)) return undefined;
  try {
    return JSON.parse(r.body) as unknown;
  } catch {
    return undefined;
  }
}
/** A number JavaScript can't hold exactly: the body stays text then. */
const exact = (v: unknown, text: string) => JSON.stringify(v).replace(/\s/g, "") === text.replace(/\s/g, "");

const headerName = (r: CurlRequest, name: string) => r.headers.find(([k]) => k.toLowerCase() === name)?.[1];
/** Multipart sets its own Content-Type with a boundary. */
const plainHeaders = (r: CurlRequest) => (r.form ? r.headers.filter(([k]) => k.toLowerCase() !== "content-type") : r.headers);
const fileName = (path: string) => path.split(/[\\/]/).pop() || "file";

function jsHeaders(r: CurlRequest, by: string): string[] {
  const h = plainHeaders(r).map(([k, v]) => `${by}  ${js(k)}: ${js(v)},`);
  return h.length ? [`${by}headers: {`, ...h, `${by}},`] : [];
}
function jsForm(r: CurlRequest): string[] {
  return r.form
    ? ["const form = new FormData();", ...r.form.map((p) => (p.file ? `form.append(${js(p.name)}, file, ${js(fileName(p.value))}); // ${p.value.replace(/[\r\n\u2028\u2029]+/g, " ")}` : `form.append(${js(p.name)}, ${js(p.value)});`)), ""]
    : [];
}

function toFetch(r: CurlRequest): string {
  const json = jsonBody(r);
  const lines = [...jsForm(r)];
  const opts: string[] = [];
  if (r.method !== "GET") opts.push(`  method: ${js(r.method)},`);
  const auth = r.auth ? [`    Authorization: "Basic " + btoa(${js(`${r.auth.user}:${r.auth.password}`)}),`] : [];
  const h = plainHeaders(r).map(([k, v]) => `    ${js(k)}: ${js(v)},`);
  if (h.length || auth.length) opts.push("  headers: {", ...auth, ...h, "  },");
  if (r.form) opts.push("  body: form,");
  else if (r.body !== undefined) opts.push(json !== undefined && exact(json, r.body) ? `  body: JSON.stringify(${indent(JSON.stringify(json, null, 2), "  ")}),` : `  body: ${js(r.body)},`);
  lines.push(opts.length ? `const response = await fetch(${js(r.url)}, {` : `const response = await fetch(${js(r.url)});`);
  if (opts.length) lines.push(...opts, "});");
  lines.push("if (!response.ok) throw new Error(`HTTP ${response.status}`);", /json/i.test(headerName(r, "accept") ?? "json") ? "const data = await response.json();" : "const data = await response.text();");
  return lines.join("\n");
}

function toAxios(r: CurlRequest): string {
  const json = jsonBody(r);
  const lines = [`import axios from "axios";`, "", ...jsForm(r), "const { data } = await axios({", `  method: ${js(r.method.toLowerCase())},`, `  url: ${js(r.url)},`, ...jsHeaders(r, "  ")];
  if (r.auth) lines.push(`  auth: { username: ${js(r.auth.user)}, password: ${js(r.auth.password)} },`);
  if (r.form) lines.push("  data: form,");
  else if (r.body !== undefined) lines.push(json !== undefined && exact(json, r.body) ? `  data: ${indent(JSON.stringify(json, null, 2), "  ")},` : `  data: ${js(r.body)},`);
  return [...lines, "});"].join("\n");
}

const NO_BODY = new Set(["GET", "HEAD"]);

function toOkHttp(r: CurlRequest): string {
  const lines = ["import okhttp3.*", "import okhttp3.MediaType.Companion.toMediaType", "import okhttp3.RequestBody.Companion.toRequestBody", ...(r.form?.some((p) => p.file) ? ["import okhttp3.RequestBody.Companion.asRequestBody", "import java.io.File"] : []), "", "val client = OkHttpClient()", ""];
  let body = "null";
  if (r.form) {
    lines.push("val body = MultipartBody.Builder()", "    .setType(MultipartBody.FORM)");
    for (const p of r.form) lines.push(p.file ? `    .addFormDataPart(${kt(p.name)}, ${kt(fileName(p.value))}, File(${kt(p.value)}).asRequestBody("application/octet-stream".toMediaType()))` : `    .addFormDataPart(${kt(p.name)}, ${kt(p.value)})`);
    lines.push("    .build()", "");
    body = "body";
  } else if (r.body !== undefined) {
    lines.push(`val body = ${kt(r.body)}`, `    .toRequestBody(${kt(headerName(r, "content-type") ?? "text/plain")}.toMediaType())`, "");
    body = "body";
  } else if (!NO_BODY.has(r.method) && r.method !== "DELETE") body = '"".toRequestBody()';
  lines.push("val request = Request.Builder()", `    .url(${kt(r.url)})`);
  if (r.method !== "GET" || body !== "null") lines.push(`    .method(${kt(r.method)}, ${body})`);
  if (r.auth) lines.push(`    .header("Authorization", Credentials.basic(${kt(r.auth.user)}, ${kt(r.auth.password)}))`);
  for (const [k, v] of plainHeaders(r)) lines.push(`    .addHeader(${kt(k)}, ${kt(v)})`);
  lines.push("    .build()", "", "client.newCall(request).execute().use { response ->", '    check(response.isSuccessful) { "HTTP ${response.code}" }', "    println(response.body?.string())", "}");
  return lines.join("\n");
}

function toKtor(r: CurlRequest): string {
  const lines = ["import io.ktor.client.*", "import io.ktor.client.request.*", ...(r.form ? ["import io.ktor.client.request.forms.*"] : []), "import io.ktor.client.statement.*", "import io.ktor.http.*", ...(r.form?.some((p) => p.file) ? ["import java.io.File"] : []), "", "val client = HttpClient()", "", `val response = client.request(${kt(r.url)}) {`];
  lines.push(`    method = HttpMethod(${kt(r.method)})`);
  if (r.auth) lines.push(`    basicAuth(${kt(r.auth.user)}, ${kt(r.auth.password)})`);
  for (const [k, v] of plainHeaders(r)) lines.push(k.toLowerCase() === "content-type" ? `    contentType(ContentType.parse(${kt(v)}))` : `    header(${kt(k)}, ${kt(v)})`);
  if (r.form) {
    lines.push("    setBody(MultiPartFormDataContent(formData {");
    for (const p of r.form)
      lines.push(
        ...(p.file
          ? [`        append(${kt(p.name)}, File(${kt(p.value)}).readBytes(), Headers.build {`, `            append(HttpHeaders.ContentDisposition, ${kt(`filename="${fileName(p.value)}"`)})`, "        })"]
          : [`        append(${kt(p.name)}, ${kt(p.value)})`]),
      );
    lines.push("    }))");
  } else if (r.body !== undefined) lines.push(`    setBody(${kt(r.body)})`);
  lines.push("}", "println(response.bodyAsText())");
  return lines.join("\n");
}

function toSwift(r: CurlRequest): string {
  const lines = ["import Foundation", "", `var request = URLRequest(url: URL(string: ${swift(r.url)})!)`];
  if (r.method !== "GET") lines.push(`request.httpMethod = ${swift(r.method)}`);
  if (r.auth) lines.push(`let credentials = Data(${swift(`${r.auth.user}:${r.auth.password}`)}.utf8).base64EncodedString()`, 'request.setValue("Basic \\(credentials)", forHTTPHeaderField: "Authorization")');
  for (const [k, v] of plainHeaders(r)) lines.push(`request.setValue(${swift(v)}, forHTTPHeaderField: ${swift(k)})`);
  if (r.form) {
    lines.push("", "let boundary = UUID().uuidString", 'request.setValue("multipart/form-data; boundary=\\(boundary)", forHTTPHeaderField: "Content-Type")', "var body = Data()");
    for (const p of r.form) {
      const disposition = `form-data; name="${p.name}"${p.file ? `; filename="${fileName(p.value)}"` : ""}`;
      lines.push(`body.append(Data("--\\(boundary)\\r\\nContent-Disposition: ${swift(disposition).slice(1, -1)}\\r\\n\\r\\n".utf8))`);
      lines.push(p.file ? `body.append(try Data(contentsOf: URL(fileURLWithPath: ${swift(p.value)})))` : `body.append(Data(${swift(p.value)}.utf8))`);
      lines.push('body.append(Data("\\r\\n".utf8))');
    }
    lines.push('body.append(Data("--\\(boundary)--\\r\\n".utf8))', "request.httpBody = body");
  } else if (r.body !== undefined) lines.push(`request.httpBody = Data(${swift(r.body)}.utf8)`);
  lines.push("", "let (data, response) = try await URLSession.shared.data(for: request)", "guard (response as? HTTPURLResponse).map({ 200..<300 ~= $0.statusCode }) == true else {", "    throw URLError(.badServerResponse)", "}", "print(String(decoding: data, as: UTF8.self))");
  return lines.join("\n");
}

/** A JSON value written as Python. */
function py(v: unknown, by = ""): string {
  if (v === null) return "None";
  if (typeof v === "boolean") return v ? "True" : "False";
  if (typeof v !== "object") return JSON.stringify(v);
  const inner = `${by}    `;
  const items = Array.isArray(v) ? v.map((x) => inner + py(x, inner)) : Object.entries(v).map(([k, x]) => `${inner}${JSON.stringify(k)}: ${py(x, inner)}`);
  const [a, b] = Array.isArray(v) ? "[]" : "{}";
  return items.length ? `${a}\n${items.join(",\n")},\n${by}${b}` : a + b;
}

function toPython(r: CurlRequest): string {
  const json = jsonBody(r);
  const useJson = json !== undefined && exact(json, r.body!);
  const lines = ["import requests", "", "response = requests.request(", `    ${js(r.method)},`, `    ${js(r.url)},`];
  const h = plainHeaders(r);
  if (h.length) lines.push("    headers={", ...h.map(([k, v]) => `        ${js(k)}: ${js(v)},`), "    },");
  if (r.auth) lines.push(`    auth=(${js(r.auth.user)}, ${js(r.auth.password)}),`);
  if (r.form) {
    lines.push("    files=[");
    for (const p of r.form) lines.push(p.file ? `        (${js(p.name)}, open(${js(p.value)}, "rb")),` : `        (${js(p.name)}, (None, ${js(p.value)})),`);
    lines.push("    ],");
  } else if (r.body !== undefined) lines.push(useJson ? `    json=${py(json, "    ")},` : `    data=${js(r.body)}.encode(),`);
  if (r.insecure) lines.push("    verify=False,");
  return [...lines, ")", "response.raise_for_status()", "print(response.text)"].join("\n");
}

function toGo(r: CurlRequest): string {
  const files = r.form?.some((p) => p.file);
  const imports = ["fmt", "io", "log", "net/http", ...(r.form ? ["bytes", "mime/multipart"] : r.body !== undefined ? ["strings"] : []), ...(files ? ["os"] : [])].sort();
  const lines = ["package main", "", "import (", ...imports.map((i) => `\t"${i}"`), ")", "", "func main() {"];
  let body = "nil";
  if (r.form) {
    lines.push("\tvar body bytes.Buffer", "\tform := multipart.NewWriter(&body)");
    r.form.forEach((p, i) => {
      if (!p.file) return lines.push(`\tform.WriteField(${js(p.name)}, ${js(p.value)})`);
      lines.push(`\tfile${i}, err := os.ReadFile(${js(p.value)})`, "\tif err != nil {", "\t\tlog.Fatal(err)", "\t}", `\tpart${i}, _ := form.CreateFormFile(${js(p.name)}, ${js(fileName(p.value))})`, `\tpart${i}.Write(file${i})`);
    });
    lines.push("\tform.Close()", "");
    body = "&body";
  } else if (r.body !== undefined) body = `strings.NewReader(${js(r.body)})`;
  lines.push(`\treq, err := http.NewRequest(${js(r.method)}, ${js(r.url)}, ${body})`, "\tif err != nil {", "\t\tlog.Fatal(err)", "\t}");
  if (r.form) lines.push('\treq.Header.Set("Content-Type", form.FormDataContentType())');
  if (r.auth) lines.push(`\treq.SetBasicAuth(${js(r.auth.user)}, ${js(r.auth.password)})`);
  for (const [k, v] of plainHeaders(r)) lines.push(`\treq.Header.Set(${js(k)}, ${js(v)})`);
  lines.push("", "\tres, err := http.DefaultClient.Do(req)", "\tif err != nil {", "\t\tlog.Fatal(err)", "\t}", "\tdefer res.Body.Close()", "\ttext, _ := io.ReadAll(res.Body)", "\tfmt.Println(res.Status, string(text))", "}");
  return lines.join("\n");
}

const GENERATORS: Record<Target, (r: CurlRequest) => string> = { fetch: toFetch, axios: toAxios, kotlin: toOkHttp, ktor: toKtor, swift: toSwift, python: toPython, go: toGo };

export const generate = (r: CurlRequest, target: Target): string => `${GENERATORS[target](r)}\n`;
