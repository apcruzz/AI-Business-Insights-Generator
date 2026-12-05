// Public product anchors never mount the workspace, discover models, or load a dataset.
// Other hashes retain the existing workspace/legacy deep-link behavior.
const landingAnchors = new Set(["", "#home", "#product", "#how-it-works", "#ai-privacy", "#faq", "#sign-in", "#create-account"]);
export const isLandingRoute = (hash = "") => landingAnchors.has(hash);
