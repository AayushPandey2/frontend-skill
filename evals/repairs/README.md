# Three repairs on isolated copies

These are deliberately edited counterexamples. No vote, benchmark score or generated source changed. [Rebuild the edits](../runners/repairs.py) from the archived originals. Each replay completed the same interaction probes at 320, 390, 768, 1024 and 1440 px. The [independent reviewer](../reports/independent.md) inspected the watch and reservation fixes. The desk repair has browser evidence only.

## Watch finishes at 768 px

|V02-F|V02-repair|
|---|---|
|![Watch caption clipped at right](watch-before.jpg)|![Watch frame contained and caption visible](watch-after.jpg)|

The figure used a minimum height and a preferred aspect ratio without a defined width. Its intrinsic size pushed the page 113 px beyond 768 and 51 px beyond 1024. Giving the figure the available width removed the excess. The light caption still has weak separation from the bracelet. [Replay archive](V02-repair.tar.gz).

## Shipment desk at 320 px

|D02-old2|D02-repair|
|---|---|
|![Short words break inside narrow cells](desk-before.jpg)|![More width for identifiers and city names](desk-after.jpg)|

Both pages fit the viewport. Seven short tokens split in the first view. Reducing inline padding and allowing normal word wrapping at the narrow breakpoint removed all seven flags. Retest real long values and translations before applying these rules to a product. [Replay archive](D02-repair.tar.gz).

## Workshop reservation

D01-old drew the correct price while the accessible name stayed fixed at Reserve. Removing a redundant aria-label exposed the native changing text. The reviewer observed Reserve £35 through Reserve £140. Screenshots alone cannot show this change. Compare the initial tree and interaction steps in the [original](../baselines/sites/D01-old.tar.gz) and [repair](D01-repair.tar.gz) logs.
