// Throws during render so the nearest <TeamsLoggerErrorBoundary> reports it automatically.
export function Bomb({ explode }: { explode: boolean }) {
  if (explode) {
    throw new Error(
      'Component render threw on purpose (caught by the teams-logger error boundary)',
    );
  }
  return <span className="text-sm text-gray-500">💣 component mounted without exploding</span>;
}
