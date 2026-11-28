// The GitHub repository the Studio reads and writes. The single source of truth is content/club/site.json.
import site from "../../../../content/club/site.json";

export const OWNER: string = site.repo.owner;
export const REPO: string = site.repo.name;
export const MAIN_BRANCH: string = site.repo.branch;
export const FULL_NAME = `${OWNER}/${REPO}`;
