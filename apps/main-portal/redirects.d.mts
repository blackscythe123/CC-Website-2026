export type Redirect = { source: string; destination: string; permanent: boolean };
export declare function buildRedirects(cmsUrl: string): Redirect[];
