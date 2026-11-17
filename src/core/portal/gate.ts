// The portal's one public-page rule: a logged-out GET or HEAD of exactly "/"
// is answered by the static landing, rewritten to LANDING_PATH by the proxy.
// Methods arrive upper-case from Next and are not normalised here.
export const LANDING_PATH = "/landing";

export function landingRewrite(
  pathname: string,
  method: string,
  signedIn: boolean,
): boolean {
  return !signedIn && pathname === "/" && (method === "GET" || method === "HEAD");
}
