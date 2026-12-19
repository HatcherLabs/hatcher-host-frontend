'use client';

export function keyAccessLabel(scopes?: string[]) {
  if (!scopes) return 'Access unknown';
  if (!scopes.length || scopes.includes('*')) return 'Full access';
  if (scopes.length === 1 && scopes[0] === 'read') return 'Read only';
  if (scopes.length === 2 && scopes.includes('read') && scopes.includes('write')) return 'Read and write';
  return scopes.join(', ');
}

export function KeyAccess({ value, onChange }: { value: string; onChange: (access: string) => void }) {
  return (
    <div className="mb-3">
      <label className="flex items-center gap-3 text-sm">
        Access
        <select className="input h-10 px-2 text-sm" value={value}
          onChange={event => onChange(event.target.value)}>
          <option value="read">Read only</option>
          <option value="read,write">Read and write</option>
          <option value="*">Full access</option>
        </select>
      </label>
      <p className="text-xs text-[var(--text-muted)] mt-2">
        {value === '*' ? 'Includes billing and API key management. Only use with trusted services.'
          : value === 'read' ? 'Can read private account and agent data. Choose read and write to send messages or run agent tasks.'
          : 'Can change agent data and run tasks that may use credits. Excludes key management and billing operations.'}
      </p>
    </div>
  );
}
