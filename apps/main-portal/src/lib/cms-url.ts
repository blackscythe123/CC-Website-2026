// CMS Studio location. The single source of truth is content/club/site.json.
import site from "../../../../content/club/site.json";

export const CMS_URL: string = site.cmsUrl;
export const CMS_ADMIN_URL = `${CMS_URL}/admin`;
