#!/bin/sh
# Serves the built app over HTTPS on this Wi-Fi only, for trying it on a phone.
set -e
cd "$(dirname "$0")"
ip=$(ipconfig getifaddr en0 || ipconfig getifaddr en1)
mkdir -p .phone-cert
openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj "/CN=Maze Ball test" \
  -addext "subjectAltName=IP:$ip,DNS:localhost" -addext "extendedKeyUsage=serverAuth" \
  -keyout .phone-cert/key.pem -out .phone-cert/cert.pem 2>/dev/null
npm run build
echo "On your phone, open: https://$ip:4443/"
exec npx vite preview --config vite.phone.config.ts
