#!/bin/sh
# Remakes the scan code on /download/ (public/assets/download-qr-20261127.svg).
# It points to the two-store chooser at https://biblebedtime.uk/download/?ct=site_download_qr
# so both iPhone and Android cameras reach the matching store while keeping the
# site_download_qr App Store attribution token. Needs qrencode.
set -eu
url='https://biblebedtime.uk/download/?ct=site_download_qr'
qrencode -t SVG -l M -m 2 --foreground=071426 --background=F3E7D3 --svg-path --rle \
  -o "$(dirname "$0")/../public/assets/download-qr-20261127.svg" "$url"
