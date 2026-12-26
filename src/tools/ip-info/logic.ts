import { fetch } from "../../lib/http";
import { isWeb } from "../../lib/platform";

export interface IpInfo {
  ip: string;
  country: string;
  countryCode: string;
  region: string;
  city: string;
  lat: number;
  lon: number;
  org: string;
  as: string;
  isp: string;
  timezone: string;
  query: string;
}

interface IpApiResponse {
  status: string;
  message?: string;
  country?: string;
  countryCode?: string;
  region?: string;
  regionName?: string;
  city?: string;
  lat?: number;
  lon?: number;
  isp?: string;
  org?: string;
  as?: string;
  query?: string;
  timezone?: string;
}

interface IpWhoIsResponse {
  success?: boolean;
  message?: string;
  ip?: string;
  country?: string;
  country_code?: string;
  region?: string;
  city?: string;
  latitude?: number;
  longitude?: number;
  connection?: { asn?: number; org?: string; isp?: string };
  timezone?: { id?: string };
}

/** The web version: ip-api.com's free API is http only, which an https page can't call, so it uses ipwho.is. */
export async function ipLookupWeb(ipOrEmpty: string): Promise<IpInfo> {
  const q = ipOrEmpty.trim();
  const self = ["", "my", "me"].includes(q.toLowerCase());
  let res: Response;
  try {
    res = await fetch(`https://ipwho.is/${self ? "" : encodeURIComponent(q)}`);
  } catch (e) {
    throw new Error(`Network error while contacting ipwho.is: ${(e as Error).message}`);
  }
  if (res.status === 429) throw new Error("ipwho.is is rate-limiting requests. Try again later.");
  const j = (await res.json().catch(() => null)) as IpWhoIsResponse | null;
  if (!j?.success) throw new Error(j?.message || `ipwho.is returned HTTP ${res.status}`);
  const asn = j.connection?.asn;
  return {
    ip: j.ip ?? "",
    country: j.country ?? "",
    countryCode: j.country_code ?? "",
    region: j.region ?? "",
    city: j.city ?? "",
    lat: j.latitude ?? 0,
    lon: j.longitude ?? 0,
    org: j.connection?.org ?? "",
    as: asn ? `AS${asn} ${j.connection?.org ?? ""}`.trim() : "",
    isp: j.connection?.isp ?? "",
    timezone: j.timezone?.id ?? "",
    query: j.ip ?? "",
  };
}

const FIELDS =
  "status,message,country,countryCode,region,regionName,city,lat,lon,isp,org,as,query,timezone";

export async function ipLookup(ipOrEmpty: string): Promise<IpInfo> {
  if (isWeb) return ipLookupWeb(ipOrEmpty);
  const trimmed = ipOrEmpty.trim().toLowerCase();
  const isSelf = trimmed === "" || trimmed === "my" || trimmed === "me";

  const url = isSelf
    ? `http://ip-api.com/json?fields=${FIELDS}`
    : `http://ip-api.com/json/${encodeURIComponent(ipOrEmpty.trim())}?fields=${FIELDS}`;

  let response: Response;
  try {
    response = await fetch(url, { method: "GET" });
  } catch (e) {
    throw new Error(
      `Network error while contacting ip-api.com: ${(e as Error).message}`
    );
  }

  if (!response.ok) {
    throw new Error(`ip-api.com returned HTTP ${response.status}`);
  }

  let json: IpApiResponse;
  try {
    json = (await response.json()) as IpApiResponse;
  } catch (e) {
    throw new Error(
      `Failed to parse response from ip-api.com: ${(e as Error).message}`
    );
  }

  if (json.status !== "success") {
    throw new Error(json.message || "Lookup failed");
  }

  return {
    ip: json.query ?? "",
    country: json.country ?? "",
    countryCode: json.countryCode ?? "",
    region: json.regionName ?? "",
    city: json.city ?? "",
    lat: json.lat ?? 0,
    lon: json.lon ?? 0,
    org: json.org ?? "",
    as: json.as ?? "",
    isp: json.isp ?? "",
    timezone: json.timezone ?? "",
    query: json.query ?? "",
  };
}
