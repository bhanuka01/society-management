export const attendanceLinkPrefix = "#/attendance-link/";

export const contributionLinkPrefix = "#/contribution-link/";

// Restore only known event links after Google sign-in.
export function eventLinkReturnPath(attempt) {
  const prefix = [attendanceLinkPrefix, contributionLinkPrefix].find(value => attempt?.startsWith(value));
  if (!prefix) return null;
  const token = attempt.slice(prefix.length);
  return /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(token)
    ? `/${prefix}${token}`
    : null;
}

export function formatExpiration(value) {
  return new Date(value).toLocaleString(undefined, {
    dateStyle: "medium", timeStyle: "short",
  });
}
