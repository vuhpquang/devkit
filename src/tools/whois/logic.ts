import { invoke } from "@tauri-apps/api/core";
import { isWeb } from "../../lib/platform";

/** Browsers can't speak WHOIS (TCP port 43): the web version asks its own Worker (`web/worker.ts`). */
async function whoisFromWorker(domain: string): Promise<string> {
  let res: Response;
  try {
    res = await window.fetch(`/api/whois?domain=${encodeURIComponent(domain)}`);
  } catch {
    throw new Error("Couldn't reach DevKit's WHOIS service. Check your connection.");
  }
  const text = await res.text();
  if (!res.ok) throw new Error(text || `The WHOIS service answered ${res.status}.`);
  return text;
}

export async function whoisLookup(domain: string): Promise<string> {
  const trimmed = domain.trim();
  if (!trimmed) {
    throw new Error("Domain is required");
  }
  if (isWeb) return whoisFromWorker(trimmed);
  try {
    return await invoke<string>("whois_lookup", { domain: trimmed });
  } catch (e) {
    throw new Error(e as string);
  }
}
