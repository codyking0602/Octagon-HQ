import baseline from "./ufc-ranking-baseline.json" with { type: "json" };

// Only the first sync imports the three verified projections. Later runs
// compare the exact live model against the last committed service snapshot.
export function snapshots({ last, sha, allTime, inputs, receipts, compareBoards }) {
  const cards = Object.entries(receipts).sort(([, a], [, b]) => b.date.localeCompare(a.date));
  const roster = new Map(inputs.fighters.map(f => [f.presentation.slug, f.facts.fights]));
  const live = allTime.map(({ slug, board, rank, ovr, rawScore }) => ({
    slug, board, rank, ovr, rawScore,
    events: cards.filter(([, card]) => roster.get(slug).some(f => f.id === card.fights[slug])).map(([key]) => key).sort(),
  }));
  const pending = [];
  let previous = last?.fighters;
  for (const snapshot of [...(last ? [] : baseline), { sha, fighters: live }]) {
    const seed = baseline.includes(snapshot);
    const evidence = {};
    let event;
    for (const [key, card] of cards) {
      for (const [slug, id] of Object.entries(card.fights)) {
        if (evidence[slug] || !snapshot.fighters.some(f => f.slug === slug && f.events.includes(key))
          || previous?.some(f => f.slug === slug && f.events.includes(key))) continue;
        const bout = roster.get(slug)?.find(f => f.id === id && f.date === card.date);
        if (!bout) continue;
        const title = key.replace(/^event\//, "").replaceAll("-", " ").toUpperCase();
        event ??= title;
        evidence[slug] = { event: title, result: `${bout.officialResult.toUpperCase()} vs ${bout.opponent}` };
      }
    }
    const label = event ?? "HQ rankings update";
    const changes = previous ? compareBoards(previous, snapshot.fighters, label, evidence) : [];
    if (!seed && !changes.length && previous?.length === live.length) continue;
    pending.push({ ...snapshot, changes, event: previous ? label : "HQ baseline",
      edition: !previous ? null : seed ? "ufc-335" : sha });
    previous = snapshot.fighters;
  }
  return pending;
}
