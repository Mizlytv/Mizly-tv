#!/bin/bash
# Signs the Samsung app with Samsung's own tools: ./samsung-sign.sh release/Mizly-samsung-(version).wgt makes …-store.wgt next to it.
# SAMSUNG_CERT is author.p12 in base64 and SAMSUNG_PASSWORD its password. Without them it takes a certificate made for this once, which only shows that signing works.
set -euo pipefail
FROM=$(realpath "$1") STUDIO=$HOME/tizen-studio DATA=$HOME/tizen-studio-data TIZEN=$HOME/tizen-studio/tools/ide/bin/tizen
OUT=${FROM%.wgt}$([ -n "${SAMSUNG_CERT:-}" ] && echo -store || echo -test).wgt
umask 077; T=$(mktemp -d); trap 'rm -rf "$T" "$DATA/profile" "$DATA/keystore/author"' EXIT
if ! [ -x "$TIZEN" ]; then
  curl -fsSL --retry 3 -o "$T/studio" https://download.tizen.org/sdk/Installer/tizen-studio_5.5/web-cli_Tizen_Studio_5.5_ubuntu-64.bin
  sha256sum -c --quiet <<< "ab67baff79907f08b374e86c7cedf38dff9cc91d73548cefe07f10eee5819ecf  $T/studio"   # the one this was tried with, because it gets to see the certificate
  chmod +x "$T/studio"; "$T/studio" --accept-license "$STUDIO" > "$T/log" 2>&1 || { tail -20 "$T/log"; exit 1; }
fi
if [ -n "${SAMSUNG_CERT:-}" ]; then base64 -d <<< "$SAMSUNG_CERT" > "$T/author.p12"
else SAMSUNG_PASSWORD=only-a-test; "$TIZEN" certificate -a Test -p "$SAMSUNG_PASSWORD" -f author -- "$T" > /dev/null; fi
openssl pkcs12 -in "$T/author.p12" -passin env:SAMSUNG_PASSWORD -nokeys -legacy 2> /dev/null | grep -q CERTIFICATE || { echo "::error::SAMSUNG_CERT and SAMSUNG_PASSWORD don't belong together"; exit 1; }
"$TIZEN" security-profiles add -n Mizly -a "$T/author.p12" -p "$SAMSUNG_PASSWORD" > /dev/null
# The tools keep passwords in a store that only a desktop has. They also take them as they are.
SAMSUNG_PASSWORD=$SAMSUNG_PASSWORD python3 -I - "$DATA/profile/profiles.xml" <<'PY'
import os, sys, xml.etree.ElementTree as X
f = X.parse(sys.argv[1])
for p in f.iter("profileitem"):
    if p.get("distributor") == "0": p.set("password", os.environ["SAMSUNG_PASSWORD"])
    elif p.get("distributor") == "1": p.set("password", "tizenpkcs12passfordsigner")   # the public one that comes with the tools, which the store expects
f.write(sys.argv[1], encoding="UTF-8", xml_declaration=True)
PY
mkdir "$T/app"; unzip -q "$FROM" -d "$T/app"
"$TIZEN" package -t wgt -s Mizly -- "$T/app" < /dev/null
unzip -l "$T/app/Mizly.wgt" | grep -q author-signature.xml && unzip -l "$T/app/Mizly.wgt" | grep -q signature1.xml || { echo "::error::The file has no signatures"; exit 1; }
install -m 644 "$T/app/Mizly.wgt" "$OUT"; echo "Signed: $OUT"
