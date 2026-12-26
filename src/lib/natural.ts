const collator = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });
/** Ordre naturel : « page 2 » avant « page 10 ». */
export const naturally = (a: string, b: string) => collator.compare(a, b);
