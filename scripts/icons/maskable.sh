#!/bin/sh
# Maskable icons of NavIn (Corban, 12/12/2026): Android draws an icon whose
# purpose is only "any" small, on a white square. A maskable icon fills the
# whole shape of the launcher instead. Each icon of public/icons is shrunk to
# 84 % around its centre, so that the NavIn logo stays inside the safe zone
# (a circle of 40 % of the width, any launcher mask keeps it), and its edges
# are stretched to the borders: the background runs to the edges.
#
# Needs ImageMagick. Run from the root of the repository:
#   sh scripts/icons/maskable.sh
set -eu
cd public/icons
for src in *-512.png; do
  case "$src" in *-maskable-512.png) continue ;; esac
  id=${src%-512.png}
  convert "$src" -filter Lanczos -resize 430x430 \
    -virtual-pixel edge -set option:distort:viewport 512x512-41-41 \
    -distort SRT 0 +repage -strip "$id-maskable-512.png"
  convert "$id-maskable-512.png" -filter Lanczos -resize 192x192 \
    -strip "$id-maskable-192.png"
done
