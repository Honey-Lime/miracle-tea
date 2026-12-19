const axios = require("axios");
const https = require("node:https");
const tls = require("node:tls");
const fs = require("node:fs");
const path = require("node:path");

// https://gu-st.ru/content/lending/russian_trusted_root_ca_pem.crt
// Scope the additional trust anchor to the acquiring API only.
const root = fs.readFileSync(path.join(__dirname, "russian_trusted_root_ca.pem"));
const bank = axios.create({
  baseURL: "https://securepay.tinkoff.ru/v2/",
  httpsAgent: new https.Agent({ ca: [...tls.rootCertificates, root] }),
  maxRedirects: 0,
  proxy: false,
  timeout: 30000,
  responseType: "json",
  transitional: { silentJSONParsing: false },
  validateStatus: () => true,
});

async function requestTBank(method, data) {
  if (!["Init", "GetState", "Cancel"].includes(method)) throw new Error("Unknown T-Bank method");
  const { status, data: result } = await bank.post(method, data);
  if (typeof result?.Success !== "boolean") throw new Error(`Invalid T-Bank response (HTTP ${status})`);
  return { ok: status >= 200 && status < 300, result };
}

module.exports = { requestTBank };
