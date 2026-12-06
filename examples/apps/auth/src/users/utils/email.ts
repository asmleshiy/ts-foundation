/**
 * @description An email as `users.email` keeps it: trimmed and lowercased, as the route's body parses it.
 */
export const normalEmailOf = (email: string): string => email
  .trim()
  .toLowerCase()
