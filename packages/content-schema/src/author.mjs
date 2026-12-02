// The author's picture for a post byline: the saved picture if it is an https link, else the GitHub
// picture of a valid username, else nothing (the byline shows initials). Shared by every portal.
const GITHUB_LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;
const SAFE_HTTPS = /^https:\/\/[^\s"'<>\\]+$/i;

/** @param {Record<string, unknown>} data post frontmatter */
export function authorPicture(data) {
  const login = typeof data?.authorUsername === "string" && GITHUB_LOGIN.test(data.authorUsername.trim()) ? data.authorUsername.trim() : "";
  const saved = typeof data?.authorAvatar === "string" && SAFE_HTTPS.test(data.authorAvatar.trim()) ? data.authorAvatar.trim() : "";
  const avatar = saved || (login ? `https://github.com/${login}.png` : "");
  return { ...(login ? { authorUsername: login } : {}), ...(avatar ? { authorAvatar: avatar } : {}) };
}
