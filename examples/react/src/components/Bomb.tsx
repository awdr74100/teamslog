// Throws during render so the nearest <TeamsLoggerErrorBoundary> reports it automatically.
export function Bomb({ explode }: { explode: boolean }) {
  if (explode) {
    throw new Error(
      'Component render threw on purpose (caught by the teams-logger error boundary)',
    );
  }
  return <span className="bomb">💣 component mounted without exploding</span>;
}
