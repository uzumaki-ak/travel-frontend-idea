/**
 * Admin names shared by the proxy, the auth code and the admin UI. Not secret,
 * and free of server-only imports so `src/proxy.ts` and client components can use it.
 */

/** Name of the admin session cookie (its value is the secret, not the name). */
export const ADMIN_SESSION_COOKIE = "kajaawa_admin_session";

export const ADMIN_PATHS = {
  home: "/admin/",
  login: "/admin/login/",
  account: "/admin/account/",
  enquiries: "/admin/enquiries/",
  cabEnquiries: "/admin/cab-enquiries/",
  experiences: "/admin/experiences/",
  staff: "/admin/staff/",
  activity: "/admin/activity/",
} as const;
