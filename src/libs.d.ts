declare module "jq-web" {
  const jq: Promise<{ raw: (json: string, filter: string, flags?: string[]) => string }>;
  export default jq;
}

declare module "html-minifier-terser/dist/htmlminifier.esm.bundle" {
  export { minify } from "html-minifier-terser";
}
