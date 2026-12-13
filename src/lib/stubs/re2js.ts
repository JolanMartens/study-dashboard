/*
 * Stand-in for the "re2js" package (about 150 KB) that Firestore bundles for its Pipelines query
 * functions (LIKE / regex matching evaluated in the browser). This app never builds those queries,
 * so the real engine is left out of the bundle. Firestore calls it inside try/catch: if it ever
 * did run, that one expression would evaluate to an error instead of crashing anything.
 * Set up in next.config.ts (turbopack.resolveAlias).
 */
export const RE2JS = {
  compile(): never {
    throw new Error("Regex matching in Firestore Pipelines is not included in this build.");
  },
};
export default RE2JS;
