export function compareSurgeryDiff(beforeSnap, afterSnap) {
  const files = [...new Set([...Object.keys(beforeSnap.entries || {}), ...Object.keys(afterSnap.entries || {})])].sort();
  const changes = [];
  let untouchedCount = 0;

  for (const file of files) {
    const b = beforeSnap.entries[file];
    const a = afterSnap.entries[file];
    const changed = (b?.sha256 ?? null) !== (a?.sha256 ?? null);
    if (!changed) {
      untouchedCount += 1;
      continue;
    }
    changes.push({
      file,
      beforeBytes: b?.content ? b.content.length : 0,
      afterBytes: a?.content ? a.content.length : 0,
      beforeHash: b?.sha256 || null,
      afterHash: a?.sha256 || null,
    });
  }

  return {
    totalTracked: files.length,
    changedCount: changes.length,
    untouchedCount,
    changes,
  };
}
