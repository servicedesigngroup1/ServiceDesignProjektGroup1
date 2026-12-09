"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), vm = require("node:vm"), path = require("node:path"), zlib = require("node:zlib");
const AI = require("../ai.js"), M = require("../model.js"), R = require("../report.js"), P = require("../parsers/import.js"), F = require("./synthetic.cjs");
// Synthetic credentials and invented cohorts only. No live requests or source exports.
const config = (provider = "openai") => ({ provider, apiKey: "synthetic-not-a-real-key", model: "synthetic-model" });
function source(count = 20, platform = "fb", partial = false) {
  const rows = Array.from({ length: count * 2 }, (_, index) => {
    const day = index < count ? index % 2 + 1 : index % 2 + 3;
    if (platform === "ig") return [`invented-${index}`, "private-account", "PRIVATE-CAPTION", `02/0${day}/2027 10:00`, "Gesamtlaufzeit", 18, 12, 3, 1, 2, 1, 1];
    return [`invented-${index}`, "private-page", `02/0${day}/2027 10:00`, 40, partial && index === count ? "" : index < count ? 4 : 12, "Fotos"];
  });
  const name = platform === "ig" ? "Instagram_PRIVATE-FILENAME.csv" : "Facebook_PRIVATE-FILENAME.csv";
  return { name, ...P.parseBytes(name, F.bytes([platform === "ig" ? F.igHeader : F.fbHeader, ...rows])) };
}
const result = (count = 20, partial = false) => M.analyze([source(count, "fb", partial)], {
  from: "2027-02-03", to: "2027-02-04", platforms: ["fb"], metrics: Object.keys(M.metrics)
});
const hint = (overrides = {}) => ({ platform: "fb", metric: "interactions", observation: "Synthetische Beobachtung aus Gruppenwerten.", suggestion: "Prüfe die Verteilung lokal.", caution: "Keine kausale Aussage oder geprüfter Benchmark.", ...overrides });
const envelope = hints => ({ status: "completed", output: [{ type: "message", role: "assistant", content: [{ type: "output_text", text: JSON.stringify({ hints }) }] }] });
const response = data => new Response(JSON.stringify(data), { headers: { "content-type": "application/json" } });
async function generate(r = result(), hints = [hint()]) {
  return AI.generate(AI.prepare(r, config()), { consented: true, fetcher: async () => response(envelope(hints)) });
}
function pdfText(bytes) {
  return [...Buffer.from(bytes).toString("latin1").matchAll(/<<(.*?)>>\s*stream\r?\n([\s\S]*?)\r?\nendstream/gs)].map(match => {
    const data = Buffer.from(match[2], "latin1");
    return new TextDecoder("windows-1252").decode(/\/FlateDecode/.test(match[1]) ? zlib.inflateSync(data) : data);
  }).join("\n");
}

test("empty, absent, malformed and partial settings give German disabled explanations without revealing values", () => {
  for (const value of [undefined, null, {}, { provider: "", apiKey: "", model: "" }]) {
    const c = AI.configuration(value);
    assert.equal(c.ready, false); assert.match(c.message, /app\/settings\.js fehlen/);
    for (const key of ["provider", "apiKey", "model"]) assert.ok(c.message.includes(key));
  }
  assert.match(AI.configuration({ provider: "openai", apiKey: "", model: "synthetic-model" }).message, /API-Schlüssel/);
  for (const settings of [config("unsupported"), { ...config(), model: "https://example.invalid/model" }, { ...config(), apiKey: "private key\n" }, { ...config(), model: config().apiKey }]) {
    const c = AI.configuration(settings); assert.equal(c.ready, false);
    assert.ok(!c.message.includes(settings.apiKey.trim()));
  }
  assert.equal(AI.configuration({ ...config(), provider: " OpenAI " }).ready, true);
  assert.equal(AI.configuration(config("google")).ready, true);
});
test("empty settings template is local, documented and the credential file is excluded from Git", () => {
  const base = path.resolve(__dirname, ".."), sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(base, "settings.example.js"), "utf8"), sandbox);
  assert.equal(JSON.stringify(sandbox.window.XamineSettings), '{"provider":"","apiKey":"","model":""}');
  assert.match(fs.readFileSync(path.join(base, "../.gitignore"), "utf8"), /^\/app\/settings\.js$/m);
  const html = fs.readFileSync(path.join(base, "index.html"), "utf8");
  assert.ok(html.indexOf('src="settings.js"') < html.indexOf('src="ai.js"'));
  assert.ok(html.indexOf('src="ai.js"') < html.indexOf('src="app.js"'));
});
test("outbound summary whitelists aggregates, buckets counts and excludes all source/profile/date/extreme values", () => {
  const r = result(23); r.name = "PRIVATE-NAME"; r.records = [{ id: "PRIVATE-ID", caption: "PRIVATE-CAPTION" }];
  const summary = AI.summary(r), text = JSON.stringify(summary);
  assert.equal(summary.groups[0].observationsRange, "20–29");
  for (const secret of ["PRIVATE-", "private-page", "invented-", "2027-", "mean", "median", '"min"', '"max"', '"sources"', "apiKey", "records", '"count":', "from", "to", "https://"]) {
    // Test field names, not accidental syllables in curated German explanations.
    if (["from", "to", "mean"].includes(secret)) assert.ok(!text.includes(`"${secret}"`));
    else assert.ok(!text.includes(secret), secret);
  }
  const metric = summary.groups[0].metrics.find(item => item.metric === "interactions");
  assert.equal(metric.average, 12); assert.equal(metric.previousEqualLengthPeriod.average, 4);
  assert.equal(summary.groups[0].metrics.find(item => item.metric === "engagement").definition, M.rateDefinitions["fb-views"]);
});
test("small cohorts, partial metrics and tiny prior cohorts are suppressed without differencing totals", () => {
  assert.deepEqual(AI.summary(result(9)).groups, []);
  assert.throws(() => AI.prepare(result(9), config()), /mindestens 10/);
  assert.equal(AI.summary(result(10)).groups.length, 1);
  const partial = AI.summary(result(20, true));
  assert.ok(!partial.groups[0].metrics.some(item => ["interactions", "engagement"].includes(item.metric)));
  assert.ok(partial.groups[0].metrics.some(item => item.metric === "posts"));
  const r = result(); r.previous.byPlatform.fb.metrics.interactions.known = 9;
  assert.ok(!AI.summary(r).groups[0].metrics.find(item => item.metric === "interactions").previousEqualLengthPeriod);
});
test("rounded means and weighted rates do not disclose precision or unsupported rate definitions", () => {
  const r = result(); r.byPlatform.fb.metrics.interactions.mean = 1234.567;
  r.byPlatform.fb.metrics.engagement.value = 12.34567;
  const metrics = AI.summary(r).groups[0].metrics;
  assert.equal(metrics.find(item => item.metric === "interactions").average, 1200);
  assert.equal(metrics.find(item => item.metric === "engagement").weightedPercent, 12);
  r.byPlatform.fb.metrics.engagement.definitions = ["private-unknown-definition"];
  assert.ok(!AI.summary(r).groups[0].metrics.some(item => item.metric === "engagement"));
  r.byPlatform.fb.count = NaN;
  assert.deepEqual(AI.summary(r).groups, []);
});
test("zero and missing values stay distinct and only selected metrics/platforms can leave", () => {
  const r = result(); r.byPlatform.fb.metrics.interactions.mean = 0; r.byPlatform.fb.metrics.interactions.value = 0;
  r.metrics = ["interactions", "reach"];
  const payload = AI.summary(r);
  assert.deepEqual(payload.groups[0].metrics.map(item => item.metric), ["interactions"]);
  assert.equal(payload.groups[0].metrics[0].average, 0);
  r.platforms = [];
  assert.deepEqual(AI.summary(r).groups, []);
});
test("preparing and reviewing a frozen request never calls a network API or exposes its key", () => {
  const request = AI.prepare(result(), config());
  assert.ok(Object.isFrozen(request)); assert.ok(Object.isFrozen(request.body));
  assert.ok(!JSON.stringify(request).includes(config().apiKey));
  assert.ok(!Object.hasOwn(request, "headers"));
  assert.equal(request.body.store, false); assert.equal(request.body.max_output_tokens, 3000);
  assert.ok(!Object.hasOwn(request.body, "tools"));
  assert.equal(request.endpoint, "https://api.openai.com/v1/responses");
});
test("no request is sent without consent, from a forged preview, or with a pre-aborted signal", async () => {
  let calls = 0; const fetcher = async () => { calls++; return response(envelope([hint()])); };
  const preview = AI.prepare(result(), config());
  await assert.rejects(() => AI.generate(preview, { fetcher }), /Vorschau/);
  await assert.rejects(() => AI.generate(JSON.parse(JSON.stringify(preview)), { consented: true, fetcher }), /Vorschau/);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(() => AI.generate(preview, { consented: true, signal: controller.signal, fetcher }), /abgebrochen/);
  assert.equal(calls, 0);
});
test("OpenAI sends the exact approved body once, without cookies, redirects or a referrer", async () => {
  const r = result(), settings = config(), preview = AI.prepare(r, settings), body = JSON.stringify(preview.body);
  settings.apiKey = "different-synthetic-key"; settings.provider = "google"; settings.model = "different-model";
  let calls = 0;
  const fetcher = async (url, options) => {
    calls++; assert.equal(url, preview.endpoint); assert.equal(options.body, body);
    assert.equal(options.headers.Authorization, `Bearer ${config().apiKey}`);
    for (const [key, value] of Object.entries({ credentials: "omit", redirect: "error", cache: "no-store", referrerPolicy: "no-referrer", method: "POST" })) assert.equal(options[key], value);
    return response(envelope([hint()]));
  };
  const generated = await AI.generate(preview, { consented: true, fetcher });
  assert.equal(calls, 1); assert.ok(AI.isResultFor(generated, r)); assert.ok(!AI.isResultFor(generated, result()));
  assert.ok(!JSON.stringify(generated).includes(config().apiKey));
  await assert.rejects(() => AI.generate(preview, { consented: true, fetcher }), /Vorschau/);
  assert.equal(calls, 1);
});
test("Google adapter authenticates only in a header and accepts only a complete non-thought candidate", async () => {
  const preview = AI.prepare(result(), config("google"));
  assert.equal(preview.endpoint, "https://generativelanguage.googleapis.com/v1beta/models/synthetic-model:generateContent");
  const generated = await AI.generate(preview, { consented: true, fetcher: async (url, options) => {
    assert.ok(!url.includes(config().apiKey)); assert.equal(options.headers["x-goog-api-key"], config().apiKey);
    assert.equal(preview.body.generationConfig.responseMimeType, "application/json");
    return response({ candidates: [{ finishReason: "STOP", content: { parts: [{ thought: true, text: "not an answer" }, { text: JSON.stringify({ hints: [hint()] }) }] } }] });
  } });
  assert.equal(generated.provider, "Google Gemini");
  await assert.rejects(() => AI.generate(AI.prepare(result(), config("google")), { consented: true, fetcher: async () => response({ candidates: [{ finishReason: "MAX_TOKENS" }] }) }), /nicht vollständig/);
});
test("HTTP errors never echo provider bodies, keys or source data, and never retry automatically", async () => {
  for (const status of [400, 401, 403, 429, 500]) {
    let calls = 0;
    await assert.rejects(() => AI.generate(AI.prepare(result(), config()), { consented: true, fetcher: async () => {
      calls++; return new Response(JSON.stringify({ error: config().apiKey + " PRIVATE-FILENAME" }), { status });
    } }), error => !error.message.includes(config().apiKey) && !error.message.includes("PRIVATE-FILENAME"));
    assert.equal(calls, 1);
  }
});
test("network/CORS failures and unexpected stream errors are sanitized without losing local analysis", async () => {
  const r = result(), before = JSON.stringify(r);
  for (const fetcher of [
    async () => { throw new Error(config().apiKey); },
    async () => ({ ok: true, headers: { get: () => null }, body: { getReader: () => ({ read: async () => { throw new Error(config().apiKey); }, releaseLock() {} }) } })
  ]) {
    await assert.rejects(() => AI.generate(AI.prepare(r, config()), { consented: true, fetcher }), error => !error.message.includes(config().apiKey));
  }
  assert.equal(JSON.stringify(r), before);
  assert.ok(R.createPdf(r).bytes.byteLength > 0);
});
test("cancellation during an in-flight call propagates abort and late responses cannot be accepted", async () => {
  const controller = new AbortController(); let release, requestSignal;
  const pending = AI.generate(AI.prepare(result(), config()), { consented: true, signal: controller.signal, fetcher: (url, options) => {
    requestSignal = options.signal; return new Promise(resolve => { release = resolve; });
  } });
  controller.abort();
  assert.ok(requestSignal.aborted);
  release(response(envelope([hint()])));
  await assert.rejects(() => pending, /abgebrochen/);
});
test("oversized responses are cancelled by header or streaming byte cap", async () => {
  for (const lengthHeader of [null, "999999"]) {
    let cancelled = false;
    const body = new ReadableStream({
      start(controller) { controller.enqueue(new Uint8Array(140000)); },
      cancel() { cancelled = true; }
    });
    await assert.rejects(() => AI.generate(AI.prepare(result(), config()), { consented: true, fetcher: async () => new Response(body, { headers: lengthHeader ? { "content-length": lengthHeader } : {} }) }), /zu groß/);
    assert.ok(cancelled);
  }
});
test("incomplete/refused/malformed output and key echoes never become report hints", async () => {
  for (const data of [
    { status: "incomplete", output: [] },
    { status: "completed", output: [{ type: "message", role: "assistant", content: [{ type: "refusal", refusal: "no" }] }] },
    { status: "completed", output: [{ type: "message", role: "assistant", content: [{ type: "output_text", text: "```json\\n{}\\n```" }] }] },
    envelope([hint({ observation: config().apiKey })]),
    envelope(Array.from({ length: 9 }, () => hint())),
    envelope([hint({ observation: "a".repeat(1001) })]),
    envelope([hint({ observation: "https://example.invalid/unsafe" })]),
    envelope([hint({ extra: "unexpected" })])
  ]) await assert.rejects(() => AI.generate(AI.prepare(result(), config()), { consented: true, fetcher: async () => response(data) }));
});
test("JSON-escaped credential echoes are rejected after decoding, before display or PDF export", async () => {
  const data = envelope([hint({ observation: config().apiKey })]);
  const encoded = [...config().apiKey].map(char => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`).join("");
  data.output[0].content[0].text = data.output[0].content[0].text.replace(config().apiKey, encoded);
  assert.ok(!data.output[0].content[0].text.includes(config().apiKey));
  await assert.rejects(() => AI.generate(AI.prepare(result(), config()), {
    consented: true, fetcher: async () => response(data)
  }), /sicher übernommen/);
});
test("ambiguous or conflicting source groups are withheld from AI, without suppressing a clean other platform", () => {
  const first = source(), second = source();
  second.records.at(-1).metrics.interactions++;
  const selection = { from: "2027-02-03", to: "2027-02-04", platforms: ["fb", "ig"], metrics: Object.keys(M.metrics) };
  const conflict = M.analyze([first, second, source(20, "ig")], selection);
  assert.deepEqual(AI.summary(conflict).groups.map(group => group.platform), ["ig"]);
  const name = "Facebook_PRIVATE-VIDEOS.csv";
  const rows = Array.from({ length: 40 }, (_, i) => [`invented-video-${i}`, "private-page", `02/0${i % 4 + 1}/2027 10:00`, 9, 2]);
  const videos = { name, ...P.parseBytes(name, F.bytes([F.videoHeader, ...rows])) };
  const overlap = M.analyze([first, videos, source(20, "ig")], selection);
  assert.deepEqual(AI.summary(overlap).groups.map(group => group.platform), ["ig"]);
});
test("response hints cannot name a suppressed metric or an unapproved platform/metric combination", async () => {
  const r = M.analyze([source(20), source(20, "ig")], { from: "2027-02-03", to: "2027-02-04", platforms: ["fb", "ig"], metrics: ["interactions", "reach"] });
  for (const h of [hint({ platform: "li" }), hint({ platform: "fb", metric: "reach" })]) {
    await assert.rejects(() => generate(r, [h]), /nicht freigegebene Kennzahlen/);
  }
});
test("AI annex is optional, bound to its exact result, and never alters calculated totals", async () => {
  const r = result(), original = JSON.stringify(r), hints = await generate(r);
  const local = R.buildContent(r), enriched = R.buildContent(r, new Date(), hints);
  assert.ok(!local.sections.some(section => section.title.startsWith("05 /")));
  const annex = enriched.sections.find(section => section.title.startsWith("05 /"));
  assert.match(annex.title, /ungeprüft/); assert.match(JSON.stringify(annex), /OpenAI/);
  assert.match(JSON.stringify(annex), /synthetic-model/);
  assert.match(JSON.stringify(annex), /Synthetische Beobachtung/);
  assert.deepEqual(local.sections[0].rows, enriched.sections[0].rows);
  assert.equal(JSON.stringify(r), original);
  assert.throws(() => R.buildContent(result(), new Date(), hints), /nicht zur aktuellen/);
  assert.throws(() => R.buildContent(r, new Date(), { ...hints }), /nicht zur aktuellen/);
});
test("AI text is escaped in the UI and unsupported Unicode cannot corrupt PDF text encoding", async () => {
  const r = result(), hints = await generate(r, [hint({ observation: '<img src=x onerror="bad"> Emoji 💡 und Vergleich → geprüft.' })]);
  const text = pdfText(R.createPdf(r, new Date(), hints).bytes);
  assert.match(text, /Emoji \? und Vergleich -> geprüft/);
  assert.match(text, /Interaktionen: 240/);
  const source = fs.readFileSync(path.resolve(__dirname, "../app.js"), "utf8");
  for (const field of ["observation", "suggestion", "caution"]) assert.ok(source.includes(`esc(hint.${field})`));
});
test("short AI hints stay together on a separate appendix page instead of orphaning their caution", async () => {
  const r = result(), hints = await generate(r);
  const raw = Buffer.from(R.createPdf(r, new Date(), hints).bytes).toString("latin1");
  const pages = [...raw.matchAll(/<<(.*?)>>\s*stream\r?\n([\s\S]*?)\r?\nendstream/gs)].map(match => {
    const data = Buffer.from(match[2], "latin1");
    return new TextDecoder("windows-1252").decode(/\/FlateDecode/.test(match[1]) ? zlib.inflateSync(data) : data);
  });
  const appendix = pages.find(page => page.includes("Anbieter: OpenAI."));
  for (const text of ["Zusätzliche KI-Hinweise", "Synthetische Beobachtung", "Prüfhinweis:", "Grenze:"]) assert.ok(appendix.includes(text), text);
  assert.ok(!appendix.includes("(Interaktionen: 240)"), "Measured tables and AI interpretation remain separate.");
});
