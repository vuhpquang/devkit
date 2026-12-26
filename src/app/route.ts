import { getToolById } from "../tools/registry";

/** Web version: every tool has its own address, `/json-format`; `/` (and anything unknown) is All tools. */
export function toolIdFromPath(pathname: string): string | null {
  return getToolById(pathname.replace(/^\/+|\/+$|\.html$/g, ""))?.id ?? null;
}

export const pathFor = (id: string | null) => (id ? `/${id}` : "/");

export const titleFor = (id: string | null) => {
  const tool = id ? getToolById(id) : undefined;
  return tool ? `${tool.name} · DevKit` : "DevKit: developer tools that stay in your browser";
};
