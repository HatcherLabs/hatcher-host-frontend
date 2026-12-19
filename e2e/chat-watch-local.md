# Chat watch local fixture

The fixture mounts the dashboard Chat page and NotificationCenter in Chromium. It bundles the components with esbuild, substitutes the signed-in identity, unrelated UI, and initial chat data, and intercepts all browser traffic. Fastify injects watch and notification requests into the real routes. The reader returns HTML from memory. Worker checks run manually with a simulated clock. No server listens for HTTP and no external page is visited.

Use Node 24, tsx, the API workspace dependencies including esbuild, and frontend Playwright with Chromium installed. Set A to the absolute API apps/api directory, F to the frontend root. Use only a disposable local PostgreSQL cluster on 127.0.0.1 port 15587. Never load a production env file. The script accepts only the database below. Prepare the previous API schema in the disposable cluster, apply the chat_watch migration SQL and run prisma generate against the current schema before testing. The partial unique index requires the migration SQL.

```sh
export A F NODE_ENV=test
export DATABASE_URL=postgresql://postgres@127.0.0.1:15587/postgres
tsx "$F/e2e/chat-watch-local.mts"
```

For release review, CHAT_WATCH_USER_ID on the API gates the routes and minute scheduler by immutable account ID. DIRECT_CHAT_ENABLED must also be true. The web client uses the authenticated account capability. Keep production credentials out of fixture tests. Deploy the schema before enabling either flag. Each answer supports one active rule. The account limit is ten. The page must be public HTTPS, standard port, static text or HTML. Two consecutive positive checks trigger a single in-app notification and close the rule. Deleting the conversation excludes the watch from future checks.
