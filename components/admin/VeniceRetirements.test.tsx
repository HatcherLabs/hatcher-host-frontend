import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import VeniceRetirements from './VeniceRetirements';
it('shows the replacement, deadline and manual migration warning even after a failed poll', () => {
  const html = renderToStaticMarkup(
    <VeniceRetirements
      report={{
        checkedAt: new Date().toISOString(),
        failed: true,
        items: [
          {
            model: 'old',
            kind: 'text',
            removal: '2026-12-28T00:00:00.000Z',
            automatic: false,
            replacement: 'next',
          },
        ],
      }}
    />,
  );
  for (const text of [
    '2026-12-28 UTC',
    'Manual migration required',
    'old → next',
    'unavailable or overdue',
  ])
    expect(html).toContain(text);
});
it('distinguishes no data from an empty successful scan', () => {
  expect(renderToStaticMarkup(<VeniceRetirements report={null} />)).not.toContain(
    'No scheduled',
  );
  expect(
    renderToStaticMarkup(
      <VeniceRetirements
        report={{ checkedAt: new Date().toISOString(), failed: false, items: [] }}
      />,
    ),
  ).toContain('No scheduled');
});
