# Frontend maintenance policy

HatcherLabs develops the frontend internally. We do not accept external pull requests. The public source remains available under the [MIT license](LICENSE).

The team tracks bug reports, accessibility barriers and product feedback in Issues. Please omit personal data and use the [private channel](SECURITY.md) for security reports.

## For HatcherLabs maintainers

Read [AGENTS.md](AGENTS.md) for the product constraints and [the README](README.md) for local setup. Use synthetic data when reproducing a bug.

## Local setup

Use Node.js 20 or newer. Install with `npm ci` and start the development server with `npm run dev`. The locked shared package is included under [vendor](vendor/README.md). Some routes require a local API and a test account. Keep environment overrides in your own untracked local file.

On Windows, preserve LF line endings for [the vendored integer helper](vendor/solana-layout-integers/index.cjs). Its test compares the checked-out source byte for byte with the packaged copy. If the lines look identical in a failing assertion, use the following command to compare index and working tree line endings.

~~~sh
git ls-files --eol vendor/solana-layout-integers/index.cjs
~~~

## Internal review checklist

- Use the existing API layer in [lib/api](lib/api) and preserve authentication and billing behavior. Explain any API contract change.
- For UI changes, check narrow and wide layouts, both themes, keyboard focus and the loading, empty and error states that apply. Include the affected route and sanitized screenshots where helpful.
- Run the checks below. Mention any unavailable backend, browser or test account in the PR. A documentation-only change can be checked by following its links and examples.

```sh
npm run lint
npm run type-check
npm test
npm run build
```

Use a conventional commit such as `fix(frontend): keep focus in the settings dialog`. Include the original symptom, the result after the change and any remaining limitations.

See the [MIT license](LICENSE), [code of conduct](CODE_OF_CONDUCT.md) and [accessibility guidance](ACCESSIBILITY.md). Report security issues [privately](SECURITY.md).
