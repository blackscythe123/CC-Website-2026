export const verticalCategories={
 'ai-ml':'AI / ML',
 'ar-vr-game-dev':'AR / VR',
 'competitive-programming':'CP',
 cybersecurity:'Cybersecurity',
 'design-ui-ux':'Design',
 'full-stack':'Full Stack',
 'open-source':'Open Source',
 ssnhacks:'SSN Hacks',
} as const;
export type VerticalSlug=keyof typeof verticalCategories;
