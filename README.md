# Top Up Jar

A jar of AI credits. A person buys AI credits once and spends them in any app connected to their jar, instead of paying a subscription in each one.

It serves the owner's apps: [Snap and Log](https://github.com/kindyj/snapandlog) first, then [Fork This Recipe](https://github.com/kindyj/forkthisrecipe) and [PlannedPlates](https://github.com/kindyj/plannedplates).

## Status

Not live. The server's skeleton is built: settings, the migration runner, a health route, a daily backup, the deploy scripts and the checks. Accounts, the jar itself, buying, connecting an app and the website are on the [board](https://github.com/users/kindyj/projects).

## How it works

- One AI credit is one US cent. AI credits never expire.
- An app connects to a jar with the person's approval, and from then on can read the balance, hold AI credits for one use of AI, and charge or give back that hold.
- Each app keeps its own free allowance and spends that first.

The decisions are in [`docs/decisions/0002-the-jar.md`](docs/decisions/0002-the-jar.md). A later decision that changes one has its own numbered file beside it.

## Running it

Needs Node 26. Node 22.13 or later in the 22 line works too, for as long as the host runs it.

```
npm ci
npm start
```

`npm ci` installs what `package-lock.json` names and sets up the commit hook, which needs [gitleaks](https://github.com/gitleaks/gitleaks#installing) on your PATH. No dependency runs an install script, and npm does not add to the lockfile a version published in the last seven days. The install-script list needs the npm of Node 26.3 or later. On an older Node (26.0 to 26.2, and 22, whose npm reads neither setting), run `npm ci --ignore-scripts`, then `npm run prepare` for the commit hook.

The server listens on http://127.0.0.1:3000 and answers `GET /api/health`. `.env.example` lists every setting.

```
npm test
npm run typecheck
npm run lint
```

## License

[AGPL-3.0](LICENSE).

## Contributions and issues

Pull requests from outside are not taken. To report a bug, open an [issue](https://github.com/kindyj/topupjar/issues). Please do not describe a security problem in a public issue.
