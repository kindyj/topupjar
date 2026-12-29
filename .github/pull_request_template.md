Closes #

## What changed

## Checks run

- [ ] `npm test`
- [ ] `npm run typecheck`
- [ ] `npm run lint`

## Review checklist

- [ ] **Correctness:** it does what the linked issue asks, including at the edges: empty, repeated, sent twice, at the same moment as another request, across midnight.
- [ ] **Money:** AI credits move only inside one transaction, no balance is stored, no entry is changed or deleted, and a request sent twice moves them once.
- [ ] **Security:** input is parsed at the boundary, every query on entries or holds is for one jar, reached from the signed-in person or the asking connection (`CLAUDE.md` names the three exceptions), and nothing secret or personal is in the change or in this text. A weakness goes to the private register, never here.
- [ ] **Architecture:** the code sits in its feature's folder, I/O goes through the ports, API shapes come from `shared/`, and names match `GLOSSARY.md`.
- [ ] **Testing:** the tests were written first and would fail without the change.
- [ ] **Debt:** no workaround, dead code or new dependency that `CLAUDE.md`, "Prohibited", does not allow. Follow-ups are filed as issues.
- [ ] **Second review:** needed if this touches entries, holds, purchases, transfers, refunds, grants, what is owed, sign-in, apps, connections, the admin gate, account deletion, `azure/` or `scripts/deploy*`. Say so here.
