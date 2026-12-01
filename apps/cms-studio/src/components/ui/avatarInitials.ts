/** The two letters shown when a picture is missing: never an "@" (logins are often passed with one). */
export function avatarInitials(login: string): string {
  return login.replace(/^@/, "").replace(/^mock-/, "").slice(0, 2).toUpperCase();
}
