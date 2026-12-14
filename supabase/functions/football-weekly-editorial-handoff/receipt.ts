// Pure canonical readback checks. Object property order is irrelevant; array order is not.
type RecordValue = Record<string, unknown>;
const record = (value: unknown): RecordValue | null =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value as RecordValue : null;
function same(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  if (Array.isArray(left) || Array.isArray(right)) {
    return Array.isArray(left) && Array.isArray(right) && left.length === right.length &&
      left.every((value, index) => same(value, right[index]));
  }
  const a = record(left);
  const b = record(right);
  if (!a || !b) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length &&
    keys.every(key => Object.prototype.hasOwnProperty.call(b, key) && same(a[key], b[key]));
}
const timestamp = (value: unknown) => typeof value === "string" && Number.isFinite(Date.parse(value));
export function verifyEditorialStaging(manifest: RecordValue, saved: RecordValue) {
  const sport = String(manifest.sport);
  const expected = record(manifest.candidates);
  const stored = record(record(saved.proposals)?.[sport]);
  if (saved.week_of !== manifest.week_of || !expected || !stored || !same(expected, stored) ||
      !Array.isArray(stored.players) || !Array.isArray(stored.games) || stored.players.length !== 5) {
    throw new Error("Canonical shortlist differs from exact manifest");
  }
  const selection = record(manifest.selection);
  let selected = false;
  if (selection) {
    const choice = record(record(saved.choices)?.[sport]);
    const player = stored.players.find(item => record(item)?.id === selection.player_id);
    const game = selection.game_id === null ? null : stored.games.find(item => record(item)?.id === selection.game_id);
    if (!choice || !player || game === undefined || !same(choice.player, player) || !same(choice.game, game) ||
        !timestamp(choice.selected_at)) {
      throw new Error("Canonical owner selection differs from exact manifest");
    }
    selected = true;
  }
  return { staged_players: stored.players.length, staged_games: stored.games.length, selection_recorded: selected };
}
export function verifyEditorialPreparation(manifest: RecordValue, saved: RecordValue) {
  const sport = String(manifest.sport);
  const prep = record(manifest.preparation);
  const selection = record(manifest.selection);
  const editorial = record(prep?.editorial);
  const production = record(record(saved.production)?.[sport]);
  if (saved.week_of !== manifest.week_of || !prep || !selection || !editorial || !production ||
      !timestamp(production.prepared_at) ||
      production.player_id !== selection.player_id || production.game_id !== selection.game_id ||
      !same(saved[sport+"_spotlight"], prep.spotlight) ||
      !same(saved[sport+"_game_of_week"], prep.game) ||
      !Object.entries(editorial).every(([key,value]) => same(production[key],value))) {
    throw new Error("Canonical preparation differs from exact manifest");
  }
  return true;
}
