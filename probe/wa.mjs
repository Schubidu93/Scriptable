// Morgen-Nachricht in Node mit nachgebauter Scriptable-Umgebung ausführen (Standort Memmingen, ohne parkrun-IDs/Claude)
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
const dir = "/tmp/morgen"; mkdirSync(dir, { recursive: true });
globalThis.Request = class {
  constructor(url) { this.url = url; this.method = "GET"; this.headers = {}; this.timeoutInterval = 60; }
  async _go() {
    let t = Date.now();
    try {
      let r = await fetch(this.url, { method: this.method, headers: this.headers, body: this.body, signal: AbortSignal.timeout(this.timeoutInterval * 1000) });
      this.response = { statusCode: r.status };
      let text = await r.text();
      console.log(`  NETZ ${r.status} ${((Date.now() - t) / 1000).toFixed(1)}s ${this.url.slice(0, 90)}`);
      return text;
    } catch (e) { console.log(`  NETZ FEHLER ${((Date.now() - t) / 1000).toFixed(1)}s ${this.url.slice(0, 90)} ${e.message}`); throw e; }
  }
  async loadString() { return this._go(); }
  async loadJSON() { return JSON.parse(await this._go()); }
};
const fmObj = { cacheDirectory: () => dir, documentsDirectory: () => dir, joinPath: (a, b) => `${a}/${b}`, fileExists: p => existsSync(p), readString: p => readFileSync(p, "utf8"), writeString: (p, s) => writeFileSync(p, s) };
globalThis.FileManager = { local: () => fmObj, iCloud: () => fmObj };
globalThis.Keychain = { contains: () => false, get: () => "", set: () => {} };
globalThis.Location = { setAccuracyToHundredMeters() {}, current: async () => ({ latitude: 47.9837, longitude: 10.1810 }), reverseGeocode: async (la, lo) => [{ locality: `Ort@${la.toFixed(3)},${lo.toFixed(3)}` }] };
globalThis.Timer = { schedule: (ms, rep, fn) => setTimeout(fn, ms) };
globalThis.WebView = class { async loadURL() {} async evaluateJavaScript() { return ""; } };
globalThis.config = { runsInApp: false, runsWithSiri: false };
globalThis.args = { plainTexts: [], shortcutParameter: null };
let done;
const finished = new Promise(r => done = r);
globalThis.Script = { setShortcutOutput: o => console.log("AUSGABE", JSON.stringify(o, null, 1)), complete: () => done() };
const code = readFileSync("Morgen_Nachricht.js", "utf8");
const places = [["München", "48.137,11.575"], ["Memmingen", "47.984,10.181"], ["Garmisch", "47.492,11.095"]];
for (let run = 0; run < 9; run += 3) {
  let [pn, ll] = places[Math.floor(run / 3)];
  globalThis.args = { plainTexts: [ll], shortcutParameter: null };
  console.log(`##### ${pn} Lauf ${run % 3 + 1}`); let t0 = Date.now();
  done = null; let p = new Promise(r => done = r);
  new Function(code)();
  await p; console.log(`  Dauer ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
