# Epoch 2 Hard Gates and Efficiency Summary

|Run|Arm|Status|Changed|Sec|Input|Uncached|Output|KB|Perf|Flow|Net/Console|Init Ov|Zoom200 (1280@2x)|Text200 Ov (Scaled)|Motion|Focus|Serious Axe|
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
|D05-none|none|0|True|200.55|71883|15563|9336|14.2|1.00|5 completed probes|0|1024:+5|32|0 (scaled)|PASS|OK|color-contrast|
|D05-noprobe|noprobe|0|True|221.93|148598|31094|10159|15.2|1.00|5 review|0|0|0|0 (scaled)|PASS|OK|color-contrast|
|D05-old|old|0|True|299.6|215137|46433|13596|19.9|1.00|5 completed probes|0|0|0|0 (scaled)|PASS|OK|color-contrast, label-content-name-mismatch|
|D05-parity|parity|0|—|92.86|66098|17074|4122|12.0|1.00|5 review|0|0|0|0 (scaled)|PASS|OK|0|
|D05-probe|probe|0|True|287.86|184885|39605|13380|18.7|1.00|5 completed probes|0|0|0|0 (scaled)|PASS|OK|color-contrast|
|D08-none|none|0|True|96.71|69663|28575|4084|6.0|1.00|5 completed probes|0|0|0|0 (scaled)|PASS|OK|color-contrast|
|D08-noprobe|noprobe|0|True|112.11|147498|31146|4584|7.2|1.00|5 completed probes|0|0|0|0 (scaled)|PASS|OK|color-contrast|
|D08-old|old|0|True|157.96|196449|49761|6293|9.1|1.00|5 completed probes|0|0|0|0 (scaled)|PASS|OK|0|
|D08-parity|parity|0|—|71.79|66078|32798|3147|8.5|1.00|5 completed probes|0|0|0|62 (scaled)|PASS|OK|color-contrast|
|D08-probe|probe|0|True|117.84|151198|37790|4716|7.9|1.00|5 completed probes|0|0|0|0 (scaled)|PASS|OK|0|
|D14-none|none|0|True|123.92|96112|19824|5129|8.4|1.00|5 review|0|0|0|0 (scaled)|PASS|OK|0|
|D14-noprobe|noprobe|0|True|138.24|200809|32489|5791|9.0|1.00|5 review|0|0|0|0 (scaled)|PASS|OK|0|
|D14-old|old|0|True|164.41|201478|34566|7270|11.9|1.00|5 review|0|0|0|0 (scaled)|PASS|OK|0|
|D14-parity|parity|0|—|79.92|66131|10195|3325|9.8|1.00|5 review|0|0|0|22 (scaled)|PASS|OK|0|
|D14-probe|probe|0|True|141.58|192178|34610|6073|9.7|1.00|5 review|0|0|0|0 (scaled)|PASS|OK|0|

## Per-Arm Aggregates

|Arm|Runs|Gen OK|Flow OK|Net OK|Init Ov|Zoom200|Text200 (Scaled+0ov)|Motion OK|Focus OK|0 Serious Axe|Changed|Mean Sec|Mean Input|Mean Uncached|Mean Output|
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
|old|3|3/3|2/3|3/3|3/3|3/3|3/3|3/3|3/3|2/3|3/3|207.3|204355|43587|9053|
|probe|3|3/3|2/3|3/3|3/3|3/3|3/3|3/3|3/3|2/3|3/3|182.4|176087|37335|8056|
|noprobe|3|3/3|1/3|3/3|3/3|3/3|3/3|3/3|3/3|1/3|3/3|157.4|165635|31576|6845|
|parity|3|3/3|1/3|3/3|3/3|3/3|1/3|3/3|3/3|2/3|—|81.5|66102|20022|3531|
|none|3|3/3|2/3|3/3|2/3|2/3|3/3|3/3|3/3|1/3|3/3|140.4|79219|21321|6183|
