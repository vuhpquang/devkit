export interface Status {
  code: number;
  name: string;
  text: string;
  /** Not in the IANA registry. */
  unofficial?: string;
}

const s = (code: number, name: string, text: string, unofficial?: string): Status => ({ code, name, text, unofficial });

export const CLASSES: Record<number, string> = { 1: "Informational", 2: "Success", 3: "Redirection", 4: "Client error", 5: "Server error" };

export const STATUSES: Status[] = [
  s(100, "Continue", "The headers are fine; send the body."),
  s(101, "Switching Protocols", "The server changes protocol, as asked with Upgrade. WebSockets start this way."),
  s(102, "Processing", "Still working on it (WebDAV, rarely used)."),
  s(103, "Early Hints", "Link headers to preload while the real answer is prepared."),
  s(200, "OK", "It worked. The body holds the result."),
  s(201, "Created", "A new resource exists; Location says where."),
  s(202, "Accepted", "The request was taken and will be handled later."),
  s(203, "Non-Authoritative Information", "A proxy changed the answer of the origin server."),
  s(204, "No Content", "It worked and there is nothing to send back. Usual for DELETE."),
  s(205, "Reset Content", "It worked; clear the form that sent this."),
  s(206, "Partial Content", "The part asked for with Range: video seeking, resumed downloads."),
  s(207, "Multi-Status", "Several results in one body (WebDAV)."),
  s(208, "Already Reported", "Members listed before, not repeated (WebDAV)."),
  s(226, "IM Used", "The answer is a difference to an earlier version."),
  s(300, "Multiple Choices", "There are several versions to choose from."),
  s(301, "Moved Permanently", "The address changed for good. Browsers cache it, and may turn POST into GET."),
  s(302, "Found", "Somewhere else for now. Browsers may turn POST into GET; use 307 to keep the method."),
  s(303, "See Other", "Get the result at another address with GET, for example after a form."),
  s(304, "Not Modified", "The cached copy is still good (If-None-Match, If-Modified-Since). No body."),
  s(305, "Use Proxy", "No longer used."),
  s(307, "Temporary Redirect", "Somewhere else for now, with the same method and body."),
  s(308, "Permanent Redirect", "The address changed for good, with the same method and body."),
  s(400, "Bad Request", "The server can't read the request: broken JSON, a missing or wrong parameter."),
  s(401, "Unauthorized", "Not signed in, or the token is wrong or expired. WWW-Authenticate says how to sign in."),
  s(402, "Payment Required", "Reserved; some APIs use it for unpaid plans or failed payments."),
  s(403, "Forbidden", "The server knows who you are and still says no. Signing in again won't help."),
  s(404, "Not Found", "Nothing at this address, or the server won't say that it exists."),
  s(405, "Method Not Allowed", "The address exists, but not for this method. Allow lists the ones that work."),
  s(406, "Not Acceptable", "Nothing fits the Accept headers."),
  s(407, "Proxy Authentication Required", "The proxy wants you to sign in."),
  s(408, "Request Timeout", "The request took too long to arrive. It can be sent again."),
  s(409, "Conflict", "The request clashes with the current state: an edit conflict, a duplicate."),
  s(410, "Gone", "It was here and was removed for good. Search engines drop it faster than with 404."),
  s(411, "Length Required", "Content-Length is missing."),
  s(412, "Precondition Failed", "If-Match or If-Unmodified-Since doesn't hold: someone changed it first."),
  s(413, "Content Too Large", "The body is over the limit. In nginx: client_max_body_size."),
  s(414, "URI Too Long", "The address is too long; send the data in a body."),
  s(415, "Unsupported Media Type", "Content-Type is missing or not one the server takes."),
  s(416, "Range Not Satisfiable", "The Range lies outside the file."),
  s(417, "Expectation Failed", "The server can't do what Expect asks."),
  s(418, "I'm a teapot", "An April Fools' joke from 1998, kept reserved."),
  s(421, "Misdirected Request", "This server doesn't answer for that host. Seen with HTTP/2 connections shared between sites."),
  s(422, "Unprocessable Content", "Readable, but the values don't pass validation."),
  s(423, "Locked", "Someone holds a lock on it (WebDAV)."),
  s(424, "Failed Dependency", "An earlier request it relied on failed (WebDAV)."),
  s(425, "Too Early", "Sent as TLS early data, which could be replayed; send it again."),
  s(426, "Upgrade Required", "Use the protocol named in Upgrade."),
  s(428, "Precondition Required", "Send If-Match, so nobody's changes are overwritten."),
  s(429, "Too Many Requests", "Rate limited. Retry-After says how long to wait."),
  s(431, "Request Header Fields Too Large", "The headers are too large, often because of cookies."),
  s(451, "Unavailable For Legal Reasons", "Blocked by law. Named after Fahrenheit 451."),
  s(499, "Client Closed Request", "The client hung up before the answer was ready.", "nginx"),
  s(500, "Internal Server Error", "Something broke in the server's code. Look in its logs."),
  s(501, "Not Implemented", "The server doesn't know this method."),
  s(502, "Bad Gateway", "The proxy got a broken answer from the server behind it, or none: it may be down."),
  s(503, "Service Unavailable", "Overloaded or in maintenance. Retry-After may say for how long."),
  s(504, "Gateway Timeout", "The server behind the proxy took too long."),
  s(505, "HTTP Version Not Supported", "The server doesn't speak this HTTP version."),
  s(506, "Variant Also Negotiates", "The server's content negotiation is misconfigured."),
  s(507, "Insufficient Storage", "No room to store the result (WebDAV)."),
  s(508, "Loop Detected", "The server found an endless loop (WebDAV)."),
  s(510, "Not Extended", "More extensions are needed; obsolete."),
  s(511, "Network Authentication Required", "Sign in to the network first: hotel and airport Wi-Fi."),
  s(520, "Web Server Returned an Unknown Error", "The origin answered with something Cloudflare couldn't read.", "Cloudflare"),
  s(521, "Web Server Is Down", "The origin refused the connection.", "Cloudflare"),
  s(522, "Connection Timed Out", "The origin didn't accept the connection in time.", "Cloudflare"),
  s(523, "Origin Is Unreachable", "No route to the origin; check its DNS record.", "Cloudflare"),
  s(524, "A Timeout Occurred", "Connected, but the origin didn't answer in time.", "Cloudflare"),
  s(525, "SSL Handshake Failed", "TLS between Cloudflare and the origin failed.", "Cloudflare"),
  s(526, "Invalid SSL Certificate", "The origin's certificate isn't valid.", "Cloudflare"),
];

export function findStatus(query: string): Status[] {
  const q = query.trim().toLowerCase();
  if (!q) return STATUSES;
  if (/^\d(xx|\d{0,2})$/.test(q)) return STATUSES.filter((x) => String(x.code).startsWith(q.replace(/x+$/, "")));
  const words = q.split(/\s+/);
  return STATUSES.filter((x) => words.every((w) => `${x.code} ${x.name} ${x.text} ${x.unofficial ?? ""}`.toLowerCase().includes(w)));
}
