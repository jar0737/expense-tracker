/** A session cookie per view: set after the first loading sequence of a view in this session. */
export const introCookie = (view: string) => `seen-${view}`;
