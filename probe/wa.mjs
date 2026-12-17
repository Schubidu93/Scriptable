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
globalThis.Location = { setAccuracyToHundredMeters() {}, current: async () => ({ latitude: 48.137, longitude: 11.575 }), reverseGeocode: async (la, lo) => [{ locality: Math.abs(la - 48.137) < 0.001 ? "München" : `Ort@${la.toFixed(3)},${lo.toFixed(3)}` }] };
globalThis.Timer = { schedule: (ms, rep, fn) => setTimeout(fn, ms) };
globalThis.WebView = class { async loadURL() {} async evaluateJavaScript() { return ""; } };
globalThis.config = { runsInApp: false, runsWithSiri: false };
globalThis.args = { plainTexts: [], shortcutParameter: null };
let done;
const finished = new Promise(r => done = r);
globalThis.Script = { setShortcutOutput: o => console.log("AUSGABE", JSON.stringify(o, null, 1)), complete: () => done() };
const code = readFileSync("Morgen_Nachricht.js", "utf8");
for (let run = 1; run <= 2; run++) {
  console.log(`##### Lauf ${run} (${new Date().toISOString()})`);
  done = null; let p = new Promise(r => done = r);
  new Function(code)();
  await p;
}
