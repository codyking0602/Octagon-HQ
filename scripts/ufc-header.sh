#!/usr/bin/env bash
# Preserve source photographs and native lettering. Coordinates belong only
# to this exact approved publisher original. Never apply them to another card.
set -euo pipefail
src=$1
out=$2
if command -v magick >/dev/null; then im=magick; else im=convert; fi
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
case "$(sha256sum "$src" | cut -d' ' -f1)" in
  a16e37fc7cbea4547a2ba0e1dee5fcc431142aaeadad2f6cd9289848410b22e4)
    # Split through the clear gap between the two profiles. Feather only
    # the blue margins. Keep the undercard faces inside the original cutout.
    panel() {
      "$im" "$src" -crop "$1" +repage \
        \( +clone -colorspace Gray -fill black -colorize 100 -fill white -draw "polygon $3" -blur "0x$5" \) \
        -alpha off -compose CopyOpacity -composite -resize "$2" "$work/$4.png"
    }
    panel 530x550+0+0 x1020 '0,0 403,0 409,132 456,216 487,295 460,410 437,490 0,490' left 20
    panel 530x550+550+0 x1020 '130,0 530,0 530,490 93,490 70,425 43,286 95,183 123,132' right 20
    panel 370x680+0+450 x575 '113,117 119,83 131,61 124,42 168,27 207,30 240,40 267,70 274,105 264,141 271,152 264,178 264,226 295,263 335,318 355,405 348,460 326,531 331,618 304,659 321,680 133,680 140,619 148,544 147,497 154,457 149,417 174,314 177,275 157,247 134,242 122,224 114,190 109,160 115,137' secondLeft 2
    panel 370x680+710+450 x575 '0,313 26,281 100,233 115,209 117,162 102,127 105,109 112,106 117,60 142,26 182,14 212,19 244,43 261,76 260,110 263,153 228,230 254,267 270,237 282,229 306,230 334,244 353,273 361,313 352,334 370,410 370,533 332,560 311,542 274,480 269,523 262,568 265,611 228,641 236,680 49,680 78,623 62,568 37,582 16,576 0,550' secondRight 2
    type_layer() {
      "$im" "$src" -crop "$1" +repage -colorspace Gray -level "$4",86% -resize "$2" "$work/$3.png"
    }
    type_layer 201x59+440+76 290 logo 66%
    type_layer 311x602+384+540 342 names 46%
    "$im" -size 1672x941 gradient:'#245a85-#0a1c33' \
      "$work/left.png" -geometry -436-144 -composite "$work/right.png" -geometry +1125-144 -composite \
      "$work/secondLeft.png" -geometry +327+538 -composite "$work/secondRight.png" -geometry +1028+538 -composite \
      -compose Screen "$work/logo.png" -geometry +691+60 -composite \
      "$work/names.png" -geometry +665+178 -composite -quality 94 "$out"
    ;;
  *) echo "No reviewed composition for this original" >&2; exit 2 ;;
esac
