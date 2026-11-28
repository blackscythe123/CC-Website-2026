import type matter from "gray-matter";
export declare function hasUnsafeFrontmatterFence(text: unknown): boolean;
export declare function safeMatter(text: unknown): matter.GrayMatterFile<string>;
