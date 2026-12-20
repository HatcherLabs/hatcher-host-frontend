type Grant = { credits: number; expiresAt: string };

export function CreditExpiry({ grants }: { grants?: Grant[] }) {
  if (!grants?.length) return null;
  const first = grants[0];
  return (
    <details className="max-h-44 overflow-y-auto py-2 text-sm text-[var(--text-primary)]">
      <summary className="cursor-pointer font-semibold">
        {first.credits.toLocaleString()} credits expire {new Date(first.expiresAt).toLocaleString()}
      </summary>
      <p className="my-2 text-[var(--text-secondary)]">Credits with the earliest expiry are used first.</p>
      {grants.map((grant, index) => (
        <div key={index} className="flex items-center justify-between gap-3 py-1 tabular-nums">
          <time dateTime={grant.expiresAt}>{new Date(grant.expiresAt).toLocaleString()}</time>
          <strong>{grant.credits.toLocaleString()}</strong>
        </div>
      ))}
    </details>
  );
}
