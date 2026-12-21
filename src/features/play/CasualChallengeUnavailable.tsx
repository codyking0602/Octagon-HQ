export function CasualChallengeUnavailable({ loading, onBack }: { loading: boolean; onBack: () => void }) {
  return <main className="page"><section className="surface-card" aria-live="polite">
    <p className="eyebrow">PROFILE CHALLENGE</p>
    <h1>{loading ? "Loading challenge…" : "Challenge unavailable"}</h1>
    <p>{loading ? "Locking the exact game that was sent to you." : "The stored game could not be verified for this profile."}</p>
    <button type="button" onClick={onBack}>ALL GAMES</button>
  </section></main>;
}
