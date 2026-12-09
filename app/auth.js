(function (root) {
  "use strict";

  // Deliberately NOT real authentication. The password field is a visual demo
  // only and is never read by this adapter, retained, or sent anywhere.
  const demoProvider = Object.freeze({
    id: "demo",
    async signIn({ usernameHint }) {
      return { displayName: usernameHint.trim() || "Demo-Nutzer" };
    },
    async authorize() { return true; },
    async signOut() {}
  });

  // Extension seam: a future identity provider owns its sign-in flow and must
  // explicitly authorize access (e.g. validated AD group membership). Do not
  // send the demo password form to AD or treat this browser gate as security.
  function createClient(provider = demoProvider) {
    if (!provider || typeof provider.id !== "string" || !provider.id.trim() ||
        ["signIn", "authorize", "signOut"].some(method => typeof provider[method] !== "function")) {
      throw new Error("Ein Anmeldeanbieter benötigt id, signIn, authorize und signOut.");
    }
    let session = null, generation = 0;
    function clear() { generation++; session = null; }
    async function signIn({ usernameHint = "" } = {}, { signal } = {}) {
      const current = ++generation;
      session = null;
      if (signal?.aborted) return null;
      try {
        // Whitelist the request instead of forwarding arbitrary form fields.
        const identity = await provider.signIn({
          usernameHint: typeof usernameHint === "string" ? usernameHint.slice(0, 120) : ""
        }, { signal });
        if (current !== generation || signal?.aborted) return null;
        if (!identity || typeof identity.displayName !== "string" || !identity.displayName.trim()) {
          throw new Error("Der Anmeldeanbieter hat kein gültiges Anzeigeprofil geliefert.");
        }
        const allowed = await provider.authorize(identity, { signal });
        if (current !== generation || signal?.aborted) return null;
        if (allowed !== true) throw new Error("Der Zugriff auf Xamine wurde nicht freigegeben.");
        // Only public display metadata survives. No credential, token, raw
        // provider response, or directory/group claims enter application state.
        session = Object.freeze({
          provider: provider.id,
          displayName: identity.displayName.trim().slice(0, 40)
        });
        return session;
      } catch (error) {
        if (current !== generation || signal?.aborted) return null;
        throw error;
      }
    }
    async function signOut() {
      clear(); // Local state is cleared even if a future provider fails.
      await provider.signOut();
    }
    return Object.freeze({ signIn, signOut, clear, getSession: () => session });
  }
  const auth = { createClient };
  if (typeof module !== "undefined" && module.exports) module.exports = auth;
  else root.XamineAuth = auth;
})(globalThis);
