import { readFileSync } from "node:fs";
import { defineConfig } from "vite";

// Phones allow motion sensors only over HTTPS. `npm run phone` makes the certificate.
const https = { key: readFileSync(".phone-cert/key.pem"), cert: readFileSync(".phone-cert/cert.pem") };

export default defineConfig({ preview: { host: true, port: 4443, strictPort: true, https } });
