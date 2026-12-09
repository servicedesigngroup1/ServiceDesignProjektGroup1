(function (root) {
  "use strict";
  const M = typeof module !== "undefined" && module.exports ? require("./model.js") : root.XamineModel;
  const providers = Object.freeze({
    openai: { name: "OpenAI", endpoint: "https://api.openai.com/v1/responses" },
    google: { name: "Google Gemini", endpoint: "https://generativelanguage.googleapis.com/v1beta/models/" }
  });
  const minimumGroup = 10, prepared = new WeakMap(), generated = new WeakMap();
  class AIError extends Error {}
  const rateIDs = { fb: "fb-views", ig: "ig-reach", li: "li-impressions" };
  const instructions = [
    "Du ergänzt einen deutschen Social-Media-Bericht mit höchstens acht kurzen, vorsichtigen KI-Hinweisen.",
    "Nutze ausschließlich die bereitgestellten, gerundeten Gruppenkennzahlen. Erfinde keine Messwerte, Branchenbenchmarks, Quellen, Personen, Konten oder Vergleiche.",
    "Die Daten sind deskriptiv, keine Signifikanztests. Beiträge sind Veröffentlichungskohorten mit kumulierten Werten; ältere Beiträge hatten mehr Zeit für Engagement.",
    "Fehlende Kennzahlen und fehlende Vorperioden sind unbekannt, nicht null. Kleine Gruppen wurden unterdrückt. Eine Rate hat einen plattformspezifischen Nenner.",
    "Keine Rangliste unterschiedlicher Plattformdefinitionen, keine Aussagen über Kausalität, beste Postingzeiten oder Netto-Followerwachstum.",
    "Beziehe jeden Hinweis nur auf ein vorhandenes Plattform/Kennzahl-Paar. Beschreibe Beobachtung, einen vorsichtigen Prüfhinweis und eine Grenze.",
    "Gib ausschließlich JSON nach dem vorgegebenen Schema zurück, ohne HTML, Links, Kontaktdaten oder Emojis. Nutze keine externen Werkzeuge."
  ].join(" ");

  function configuration(settings = {}) {
    const labels = { provider: "Anbieter (provider)", apiKey: "API-Schlüssel (apiKey)", model: "Modell (model)" };
    const missing = Object.keys(labels).filter(key => typeof settings?.[key] !== "string" || !settings[key].trim());
    if (missing.length) return { ready: false, message: `KI-Hinweise sind deaktiviert: In app/settings.js fehlen ${missing.map(key => labels[key]).join(", ")}. Ergänze die Einstellungen und lade die Anwendung neu.` };
    const provider = settings.provider.trim().toLowerCase(), model = settings.model.trim();
    if (!Object.hasOwn(providers, provider)) return { ready: false, message: "KI-Hinweise sind deaktiviert: Der Anbieter in app/settings.js wird nicht unterstützt. Erlaubt sind openai und google." };
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,119}$/.test(model) || model === settings.apiKey.trim()) return { ready: false, message: "KI-Hinweise sind deaktiviert: Prüfe die Modell-ID in app/settings.js (keine URL oder Zugangsdaten)." };
    if (settings.apiKey.trim().length > 512 || /[\s\x00-\x1f\x7f]/.test(settings.apiKey.trim())) return { ready: false, message: "KI-Hinweise sind deaktiviert: Der API-Schlüssel in app/settings.js hat ein ungültiges Format." };
    return { ready: true, provider, name: providers[provider].name, model, message: `${providers[provider].name} · ${model}. Nur nach Vorschau und ausdrücklicher Freigabe. API-Nutzung kann kostenpflichtig sein.` };
  }
  function bucket(count) {
    const lower = 10 ** Math.floor(Math.log10(count));
    const step = lower;
    return `${Math.floor(count / step) * step}–${(Math.floor(count / step) + 1) * step - 1}`;
  }
  function rounded(value) { return Number(value.toPrecision(2)); }
  function safeMetric(stats, metric, platform, count) {
    if (!stats || !Number.isSafeInteger(stats.known) || stats.known < minimumGroup ||
        !Number.isSafeInteger(stats.total) || stats.total !== count || stats.known !== stats.total || stats.partial ||
        !Number.isFinite(stats.value) || stats.value < 0) return null;
    if (metric === "posts") return { countRange: bucket(stats.known) };
    if (metric === "engagement") {
      if (stats.definitions?.length !== 1 || stats.definitions[0] !== rateIDs[platform]) return null;
      return { weightedPercent: rounded(stats.value), definition: M.rateDefinitions[rateIDs[platform]] };
    }
    return Number.isFinite(stats.mean) && stats.mean >= 0 ? { average: rounded(stats.mean) } : null;
  }
  function summary(result) {
    const groups = [];
    for (const platform of Object.keys(M.platforms)) {
      if (!result?.platforms?.includes(platform)) continue;
      const current = result.byPlatform?.[platform], prior = result.previous?.byPlatform?.[platform];
      if (!current || !Number.isSafeInteger(current.count) || current.count < minimumGroup || current.scope?.length !== 1 || !["post", "day"].includes(current.scope[0])) continue;
      // Do not export arbitrary warning strings (they can contain filenames).
      // Fail closed on missing/ambiguous provenance instead of giving the AI
      // apparently clean numbers while dropping their data-quality warning.
      if (current.quality?.conflictingSnapshots !== false || current.quality?.unresolvedOverlap !== false) continue;
      const metrics = [];
      for (const metric of Object.keys(M.metrics)) {
        if (!result.metrics.includes(metric)) continue;
        const values = safeMetric(current.metrics?.[metric], metric, platform, current.count);
        if (!values) continue;
        const baseline = prior?.eligible && prior.scope?.length === 1 && prior.scope[0] === current.scope[0] ? safeMetric(prior.metrics?.[metric], metric, platform, prior.count) : null;
        metrics.push({ metric, label: M.metrics[metric].label, ...values,
          ...(baseline ? { previousEqualLengthPeriod: { ...baseline, observationsRange: bucket(prior.metrics[metric].known) } } : {})
        });
      }
      if (metrics.length) groups.push({ platform, name: M.platforms[platform].name, unit: current.scope[0] === "day" ? "pro importiertem Tagesdatensatz" : "pro importiertem Beitrag", observationsRange: bucket(current.count), metrics });
    }
    return {
      version: 1,
      basis: "Gerundete Gruppenkennzahlen, keine Rohdaten. Zeitfenster und Identitäten werden nicht übermittelt. Fehlende Werte sind unbekannt.",
      privacy: "Mindestens 10 verfügbare Datensätze je Kennzahl, vollständige Abdeckung. Zwei signifikante Stellen; nur Größenklassen statt exakter Gruppenzahlen. Keine garantierte Anonymität.",
      groups
    };
  }
  function schema(payload) {
    return {
      type: "object", additionalProperties: false, required: ["hints"],
      properties: { hints: {
        type: "array", minItems: 1, maxItems: 8,
        items: {
          type: "object", additionalProperties: false,
          required: ["platform", "metric", "observation", "suggestion", "caution"],
          properties: {
            platform: { type: "string", enum: payload.groups.map(group => group.platform) },
            metric: { type: "string", enum: [...new Set(payload.groups.flatMap(group => group.metrics.map(metric => metric.metric)))] },
            observation: { type: "string" }, suggestion: { type: "string" }, caution: { type: "string" }
          }
        }
      } }
    };
  }
  function deepFreeze(value) {
    Object.values(value).forEach(item => { if (item && typeof item === "object") deepFreeze(item); });
    return Object.freeze(value);
  }
  function prepare(result, settings) {
    const config = configuration(settings);
    if (!config.ready) throw new AIError(config.message);
    const payload = summary(result);
    if (!payload.groups.length) throw new AIError("Keine freigabefähige KI-Zusammenfassung: Benötigt werden mindestens 10 Datensätze je Kennzahl mit vollständigen Werten. Kleine Gruppen und Teilwerte bleiben lokal. Der normale Bericht ist weiterhin verfügbar.");
    const input = JSON.stringify(payload);
    const body = config.provider === "openai" ? {
      model: config.model, instructions, input, store: false, max_output_tokens: 3000,
      text: { format: { type: "json_schema", name: "xamine_report_hints", strict: true, schema: schema(payload) } }
    } : {
      systemInstruction: { parts: [{ text: instructions }] },
      contents: [{ role: "user", parts: [{ text: input }] }],
      generationConfig: { maxOutputTokens: 3000, responseMimeType: "application/json", responseJsonSchema: schema(payload) }
    };
    const endpoint = config.provider === "openai" ? providers.openai.endpoint : `${providers.google.endpoint}${encodeURIComponent(config.model)}:generateContent`;
    const preview = deepFreeze({ provider: config.provider, name: config.name, model: config.model, endpoint, body });
    // The preview has no key. The only request allowed is this exact frozen body,
    // bound to its provider and credential snapshot, and consumed once.
    prepared.set(preview, { key: settings.apiKey.trim(), body: JSON.stringify(body), payload, result });
    return preview;
  }
  function validateHints(text, payload, key) {
    if (typeof text !== "string" || text.length > 20000 || text.includes(key)) throw new AIError("Die KI-Antwort konnte nicht sicher übernommen werden.");
    let response;
    try { response = JSON.parse(text); } catch { throw new AIError("Die KI-Antwort hat kein gültiges Berichtsformat. Der lokale Bericht bleibt verfügbar."); }
    if (!response || Object.keys(response).join() !== "hints" || !Array.isArray(response.hints) || !response.hints.length || response.hints.length > 8) throw new AIError("Die KI-Antwort hat kein gültiges Berichtsformat.");
    const allowed = new Set(payload.groups.flatMap(group => group.metrics.map(metric => `${group.platform}:${metric.metric}`)));
    return response.hints.map(item => {
      if (!item || Object.keys(item).sort().join() !== "caution,metric,observation,platform,suggestion" || !allowed.has(`${item.platform}:${item.metric}`)) throw new AIError("Die KI-Antwort bezieht sich auf nicht freigegebene Kennzahlen.");
      const hint = { platform: item.platform, metric: item.metric };
      for (const field of ["observation", "suggestion", "caution"]) {
        if (typeof item[field] === "string" && item[field].normalize("NFC").includes(key)) throw new AIError("Die KI-Antwort konnte nicht sicher übernommen werden.");
        if (typeof item[field] !== "string" || !item[field].trim() || item[field].length > 1000 ||
            /https?:|www\.|@|[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/i.test(item[field])) throw new AIError("Die KI-Antwort enthält ungültige Inhalte. Der lokale Bericht bleibt verfügbar.");
        hint[field] = item[field].normalize("NFC").trim();
      }
      return hint;
    });
  }
  async function responseJSON(response) {
    const maximum = 131072;
    if (Number(response.headers?.get("content-length")) > maximum) {
      await response.body?.cancel().catch(() => {});
      throw new AIError("Die KI-Antwort ist zu groß.");
    }
    if (!response.body?.getReader) {
      const text = await response.text();
      if (new TextEncoder().encode(text).length > maximum) throw new AIError("Die KI-Antwort ist zu groß.");
      try { return JSON.parse(text); } catch { throw new AIError("Der KI-Anbieter hat eine ungültige Antwort geliefert."); }
    }
    const reader = response.body.getReader(), chunks = [];
    let length = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.length;
        if (length > maximum) { await reader.cancel(); throw new AIError("Die KI-Antwort ist zu groß."); }
        chunks.push(value);
      }
    } finally { reader.releaseLock(); }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    try { return JSON.parse(new TextDecoder().decode(bytes)); } catch { throw new AIError("Der KI-Anbieter hat eine ungültige Antwort geliefert."); }
  }
  async function generate(preview, { consented = false, signal, fetcher = root.fetch } = {}) {
    const request = prepared.get(preview);
    if (!consented || !request) throw new AIError("Bitte prüfe zuerst die Vorschau und bestätige die externe Verarbeitung.");
    if (signal?.aborted) throw new AIError("Die KI-Anfrage wurde abgebrochen.");
    prepared.delete(preview);
    const controller = new AbortController(), abort = () => controller.abort();
    let timedOut = false;
    signal?.addEventListener("abort", abort, { once: true });
    const timer = setTimeout(() => { timedOut = true; controller.abort(); }, 60000);
    try {
      let response;
      try {
        response = await fetcher(preview.endpoint, {
          method: "POST", mode: "cors", credentials: "omit", cache: "no-store", redirect: "error", referrerPolicy: "no-referrer",
          headers: { "Content-Type": "application/json", ...(preview.provider === "openai" ? { Authorization: `Bearer ${request.key}` } : { "x-goog-api-key": request.key }) },
          body: request.body, signal: controller.signal
        });
      } catch {
        throw new AIError(timedOut ? "Die KI-Anfrage wurde nach 60 Sekunden beendet. Es erfolgt kein automatischer Neuversuch." : controller.signal.aborted ? "Die KI-Anfrage wurde abgebrochen." : "KI-Anbieter nicht erreichbar. Prüfe Internetverbindung und Browserfreigabe (CORS). Es wird kein unsicherer Proxy verwendet.");
      }
      if (!response.ok) {
        void response.body?.cancel().catch(() => {});
        throw new AIError(response.status === 401 || response.status === 403 ? "Der KI-Anbieter hat die Anmeldung abgelehnt. Prüfe API-Schlüssel und Berechtigungen." : response.status === 429 ? "KI-Limit oder Guthaben erreicht. Prüfe dein Anbieter-Konto; es erfolgt kein automatischer Neuversuch." : `KI-Anfrage fehlgeschlagen (HTTP ${response.status}). Prüfe Modell und Anbieter-Einstellungen.`);
      }
      const data = await responseJSON(response);
      if (controller.signal.aborted) throw new AIError(timedOut ? "Zeitlimit für die KI-Antwort erreicht." : "Die KI-Anfrage wurde abgebrochen.");
      let output;
      if (preview.provider === "openai") {
        if (data.status !== "completed" || !Array.isArray(data.output)) throw new AIError("Der KI-Anbieter hat keine vollständigen Hinweise geliefert.");
        output = data.output.filter(item => item.type === "message" && item.role === "assistant")
          .flatMap(item => item.content || []).filter(part => part.type === "output_text").map(part => part.text).join("\n");
      } else {
        const candidate = data.candidates?.[0];
        if (candidate?.finishReason !== "STOP") throw new AIError("Der KI-Anbieter hat die Antwort abgebrochen oder nicht vollständig geliefert.");
        output = (candidate.content?.parts || []).filter(part => typeof part.text === "string" && !part.thought).map(part => part.text).join("\n");
      }
      const result = deepFreeze({ provider: preview.name, model: preview.model, hints: validateHints(output, request.payload, request.key) });
      generated.set(result, request.result);
      return result;
    } catch (error) {
      if (error instanceof AIError) throw error;
      throw new AIError("Die KI-Antwort konnte nicht sicher gelesen werden. Der lokale Bericht bleibt verfügbar.");
    } finally { clearTimeout(timer); signal?.removeEventListener("abort", abort); }
  }
  const ai = { configuration, summary, prepare, generate, minimumGroup, isResultFor: (hints, result) => Boolean(hints && result && generated.get(hints) === result) };
  if (typeof module !== "undefined" && module.exports) module.exports = ai; else root.XamineAI = ai;
})(globalThis);
