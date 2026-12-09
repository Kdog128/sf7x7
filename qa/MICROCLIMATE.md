# Phase 6: microclimates

Karl the fog used to be weather only: a random fog day covered the whole city the same way. Now every place has its own fog frequency, it changes what land is worth and who is happy there, it decides whether a festival gets fogged out, and the visual fog bank follows it through the day.

## The field (`js/climate.js`)

From every 64 m city cell, the field marches west (toward the Pacific) and west-northwest (toward the Golden Gate) until it reaches ocean water west of the bridge. Fog fades with that distance (`exp(-d / 3.6 km)`) and with the highest ridge crossed on the way (no shelter below 35 m of rise, full shelter by 230 m; both scale with the map's height scale). It is computed at boot (110–240 ms), not saved, and is the same on all three map sizes.

| Place | Fog (0 sunny, 1 foggiest) |
|---|---|
| Outer Sunset | 0.64 |
| Richmond | 0.55 |
| Marina (through the Golden Gate) | 0.44 |
| Haight | 0.20 |
| Downtown | 0.10 |
| Mission, Potrero Hill, Dogpatch | 0.06 |
| Noe Valley (behind Twin Peaks) | 0.02 |

## What it does

| Effect | Size |
|---|---|
| Land value | −0.06 × fog |
| Satisfaction of apartment and mixed-use residents | up to −0.05 × fog, by their share of the cell |
| Shops (cafés, rooftop bars: zones 3, 4, 10) in the sun | up to +0.05 land value |
| Venue crowds | ±6% (sunny corners draw more) |
| Festivals and the Grand Prix | roll for bad weather at `0.06 + 0.5 × fog × (0.5 + season)`, capped at 70%. A fogged-out (or, in winter, rained-out) event draws 40% fewer visitors, and Karl posts about it. Sunny events (fog under 0.25) draw 10% more. With automatic weather, the city's weather turns foggy or rainy for it. |
| Overlay | **Microclimate**, sunny gold to foggy blue, with a legend |
| Fog bank | With automatic weather, a marine layer follows the field: low reach at night (fog wherever the field allows), burns off from 8 to 11:30, clear inland until 3pm, rolls back in from the coast by 8pm. Strongest in summer (0.9), weakest in winter (0.3). When the camera is in it, the haze thickens. |

Manual weather (the weather menu, and every QA capture before this phase) turns the marine layer off, so the Phase 9 comparison matrix is unaffected.

## Evidence

All four are summer, automatic weather, with no random fog or rain.

- [The Microclimate overlay, before and after](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/31f1475c-bbac-4653-b1ac-1e3c1233bc48)
- [One Sunset street at 8am, 1pm and 6pm](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/543daccc-4570-4003-a1e8-bb6c0f13fe5a)
- [6pm in the Sunset, before and after](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/5d976c29-0b20-44a0-ae49-94f86f7fc5f0)
- [The Sunset and the Mission at the same moment](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/a3954b23-cf57-4feb-af40-bfe68d37e587)

Reproduce with `node qa/climate-shots.mjs --before <phase 5 server> --after <this branch>`.

## Cost

The same 6pm Sunset street, SwiftShader, median of 30 frames, two runs:

| | Draw calls | Frame (ms) |
|---|---|---|
| Before (no fog unless the weather rolls it) | 76 | 583, 586 |
| After (the marine layer is in) | 81 | 633, 631 |

The 5 calls and about 8% are the fog planes, the same ones a foggy weather day already drew. They are hidden whenever the marine layer and the weather fog are both near zero (midday inland, and all day with manual weather or fog switched off in the settings).

## Limits

- The field is static: it doesn't respond to tall buildings (real fog does pile up behind downtown).
- The fog bank is a set of flat planes, so it can't flow around hills. The shader fades it by the field, which reads as fog stopping at Twin Peaks, but it can't spill over a saddle.
- Effects are small on purpose: in the Outer Sunset fog takes about 0.04 off a land value on a 0–1 scale. I haven't measured whether that changes where a city grows over 20 years.
- Not saved: the field is rebuilt from the terrain each time, so old saves load unchanged (still v3).
