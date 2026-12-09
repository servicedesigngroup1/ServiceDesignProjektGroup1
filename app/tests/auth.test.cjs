"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const Auth = require("../auth.js");

const provider = overrides => ({
  id: "future-test-provider",
  async signIn({ usernameHint }) { return { displayName: usernameHint || "Synthetic user" }; },
  async authorize() { return true; },
  async signOut() {},
  ...overrides
});

test("demo sign-in accepts prefilled, arbitrary, whitespace-only and empty input without a password", async () => {
  for (const usernameHint of ["demo.user", "anything", "", "    ", undefined]) {
    const client = Auth.createClient();
    assert.equal(client.getSession(), null);
    const session = await client.signIn({ usernameHint, password: "synthetic-password-never-retained" });
    assert.equal(session.provider, "demo");
    assert.equal(session.displayName, usernameHint?.trim() || "Demo-Nutzer");
    assert.ok(Object.isFrozen(session));
    assert.ok(!JSON.stringify(session).includes("synthetic-password"));
    assert.equal(client.getSession(), session);
  }
});
test("only a bounded display identity is retained; clients do not share sessions", async () => {
  const a = Auth.createClient(), b = Auth.createClient();
  const session = await a.signIn({ usernameHint: "x".repeat(200) });
  assert.equal(session.displayName.length, 40);
  assert.deepEqual(Object.keys(session).sort(), ["displayName", "provider"]);
  assert.equal(b.getSession(), null);
});
test("future adapters receive only a username hint and signal, not arbitrary fields or passwords", async () => {
  let request, options, authorized;
  const identity = { displayName: "Synthetic AD display name", token: "secret-test-token", groups: ["test-group"], password: "secret-test-password" };
  const client = Auth.createClient(provider({
    async signIn(input, context) { request = input; options = context; return identity; },
    async authorize(profile) { authorized = profile; return true; }
  }));
  const controller = new AbortController();
  const session = await client.signIn({ usernameHint: "synthetic-user", password: "do-not-forward", extra: "do-not-forward" }, { signal: controller.signal });
  assert.deepEqual(request, { usernameHint: "synthetic-user" });
  assert.equal(options.signal, controller.signal);
  assert.equal(authorized, identity);
  assert.deepEqual(session, { provider: "future-test-provider", displayName: "Synthetic AD display name" });
});
test("extension providers must explicitly implement authorization and local sign-out", () => {
  for (const invalid of [null, {}, provider({ id: "" }), provider({ authorize: undefined }), provider({ signOut: undefined })]) {
    assert.throws(() => Auth.createClient(invalid), /Anmeldeanbieter/);
  }
});
test("future group authorization fails closed unless it returns the boolean true", async () => {
  for (const allowed of [false, undefined, "true", 1]) {
    const client = Auth.createClient(provider({ async authorize() { return allowed; } }));
    await assert.rejects(() => client.signIn(), /Zugriff/);
    assert.equal(client.getSession(), null);
  }
});
test("invalid identity profiles cannot create a session", async () => {
  for (const identity of [null, {}, { displayName: "" }, { displayName: " " }, { displayName: 42 }]) {
    const client = Auth.createClient(provider({ async signIn() { return identity; } }));
    await assert.rejects(() => client.signIn(), /Anzeigeprofil/);
    assert.equal(client.getSession(), null);
  }
});
test("pre-aborted sign-in never invokes a provider", async () => {
  let called = false;
  const controller = new AbortController(); controller.abort();
  const client = Auth.createClient(provider({ async signIn() { called = true; return { displayName: "Synthetic" }; } }));
  assert.equal(await client.signIn({}, { signal: controller.signal }), null);
  assert.equal(called, false);
});
test("sign-out immediately clears a session even if a future provider rejects sign-out", async () => {
  const client = Auth.createClient(provider({ async signOut() { throw new Error("Synthetic provider failure"); } }));
  await client.signIn();
  const pending = client.signOut();
  assert.equal(client.getSession(), null);
  await assert.rejects(() => pending, /Synthetic provider failure/);
});
test("clearing while sign-in is pending prevents a late identity from restoring the session", async () => {
  let release;
  const client = Auth.createClient(provider({ signIn() { return new Promise(resolve => { release = resolve; }); } }));
  const pending = client.signIn();
  client.clear();
  release({ displayName: "Late synthetic profile" });
  assert.equal(await pending, null);
  assert.equal(client.getSession(), null);
});
test("aborting or logging out during group authorization prevents late access", async () => {
  for (const operation of ["abort", "signOut"]) {
    let release, started;
    const ready = new Promise(resolve => { started = resolve; });
    const controller = new AbortController();
    const client = Auth.createClient(provider({ authorize() { started(); return new Promise(resolve => { release = resolve; }); } }));
    const pending = client.signIn({}, { signal: controller.signal });
    await ready;
    if (operation === "abort") controller.abort(); else await client.signOut();
    release(true);
    assert.equal(await pending, null);
    assert.equal(client.getSession(), null);
  }
});
test("a slower earlier sign-in cannot replace a newer session", async () => {
  let release;
  const client = Auth.createClient(provider({
    signIn({ usernameHint }) { return usernameHint === "first" ? new Promise(resolve => { release = resolve; }) : Promise.resolve({ displayName: "Second" }); }
  }));
  const first = client.signIn({ usernameHint: "first" });
  await client.signIn({ usernameHint: "second" });
  release({ displayName: "First" });
  assert.equal(await first, null);
  assert.equal(client.getSession().displayName, "Second");
});
test("login is explicitly a demo, accepts empty input, and is disconnected from network/storage", () => {
  const root = path.resolve(__dirname, "..");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8"), app = fs.readFileSync(path.join(root, "app.js"), "utf8"), auth = fs.readFileSync(path.join(root, "auth.js"), "utf8");
  assert.ok(html.indexOf('src="auth.js"') < html.indexOf('src="app.js"'));
  const form = app.match(/<form id="login-form"[\s\S]*?<\/form>/)?.[0];
  assert.ok(form);
  assert.match(form, /Noch nicht mit einer Datenbank oder einer Active-Directory-Gruppe verbunden/);
  assert.match(form, /auch leere Felder/);
  assert.match(form, /Bitte keine echten Zugangsdaten/);
  assert.match(form, /type="password" value="demo-passwort"/);
  assert.match(form, /value="demo.user"/);
  assert.match(form, /aria-controls="login-password"/);
  assert.ok(!/\brequired\b|\bminlength=|\bname=/.test(form));
  assert.ok(!/\b(?:fetch|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB|writeFile)\s*[.(]/.test(auth));
  assert.ok(!/console\./.test(auth));
  assert.ok(!app.includes('$("login-password").value;'));
  assert.match(app, /auth\.signIn\(\{ usernameHint \}/);
  assert.ok(app.includes('closest("button[data-route]")'), "Body route styling must not intercept every click as step navigation.");
});
