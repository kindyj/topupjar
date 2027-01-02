# Hosting

**The server's skeleton is deployed.** As of 2026-12-29 the domain is bought and attached, the web app is created, locked and configured, the first deploy and the first backup are done, and the mail domain is verified. A restore has been tried once, on the empty database. No Stripe setting or Google client is there yet. This page is the set-up that `scripts/deploy.sh`, `azure/origin-access.json` and `server/src/backups/` are written for. What is there is under [In place](#in-place), and everything else is what will be. Each part moves there with its date when it is done and checked.

**Every change to Azure or DNS needs the owner's approval in that conversation, and so does every deploy.** Only the owner, or an agent the owner asked in that conversation, runs a command on this page. Nothing scheduled deploys, and nothing in CI does.

The set-up is copied from Fork This Recipe, an earlier project of the same owner. The commands under [Creating it](#creating-it) are the record of how it is made; [In place](#in-place) says what has been done. The options of the others were looked up in the Azure CLI's source on GitHub on 2026-12-29.

## Planned

### The app and Cloudflare

- **The web app** is described under [In place](#in-place). It runs on the plan the owner's other apps share, so it shares that plan's CPU and memory.
- **The domain `topupjar.com`** was bought at Cloudflare on 2026-12-29. Its records are below and are in place.
- **https://topupjar.com** reaches the app through Cloudflare's proxy. Visitors get Cloudflare's certificate.

| Record | Name           | Points to                                                                      | Proxied |
| ------ | -------------- | ------------------------------------------------------------------------------ | ------- |
| TXT    | `asuid`        | the app's domain verification id, which proves ownership to Azure              | no      |
| CNAME  | `topupjar.com` | `topupjar.azurewebsites.net`                                                   | yes     |
| CNAME  | `www`          | `topupjar.com`; a redirect rule answers `https://www.*` with a 301 to the root | yes     |

- **Every answer under `/api` carries `Cache-Control: no-store`,** set in one place in `server/src/app.ts`. Never give Cloudflare a rule that caches `/api`.
- **Only Cloudflare can reach the app at its own address,** `topupjar.azurewebsites.net`. The access restrictions in `azure/origin-access.json` allow Cloudflare's published ranges and deny everything else. The deploy service has another address, `topupjar.scm.azurewebsites.net`, which is reached by signing in to Azure instead. Test the site through https://topupjar.com.
- **After any change to the app's networking**, this must print 403: `env -u MSYS_NO_PATHCONV curl -s -o /dev/null -w "%{http_code}\n" https://topupjar.azurewebsites.net/`. Without `env -u MSYS_NO_PATHCONV`, `curl` in Git Bash cannot open `/dev/null` while that variable is set, and ends with error 23.
- The ranges are those of cloudflare.com/ips as of 2026-12-22. **Compare the file with that page before applying it.** When Cloudflare changes its list, change the file and the list in `tooling/origin-access.test.js`, then apply it again as in step 2 of [Creating it](#creating-it).

### Not covered here

- **Mail:** sign-in links from `mail.topupjar.com` through Resend. The domain and a key are [in place](#in-place); the code that sends is not built.
- **Payments:** Stripe, in test mode until the owner decides otherwise.
- **Sign in with Google:** a web client of its own in Google Cloud.

Each adds its settings and records to this page when it is built.

### Settings

Configuration lives in the app's settings on Azure, not in the repository. `server/src/settings.ts` defines what the server reads.

`scripts/deploy.sh` refuses to run while one of these is wrong:

| Setting                          | Value                     | Why                                                                                                                                 |
| -------------------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `HOST`                           | `0.0.0.0`                 | The default accepts connections only from inside the container.                                                                     |
| `DATA_DIR`                       | `/home/data`              | The folder for everything the server writes. A deploy empties the app's own folder, `/home/site/wwwroot`, so it must be outside it. |
| `DATABASE_PATH`                  | `/home/data/topupjar.db`  | The database file.                                                                                                                  |
| `SCM_DO_BUILD_DURING_DEPLOYMENT` | `false`                   | The zip is already built.                                                                                                           |
| `PUBLIC_URL`                     | `https://topupjar.com`    | Where people open the site.                                                                                                         |
| `VISITOR_HEADER`                 | set, to one header's name | The header in which Cloudflare names the visitor's address. The script checks that it is set and has no space in it.                |

`scripts/deploy.sh` also refuses while this one's value does not start with `https://`, unless it is given `--before-backups`:

| Setting                | What it is                                                                                                                                                                    |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BACKUP_CONTAINER_URL` | `https://topupjarbackups.blob.core.windows.net/backups`, a public value. It turns the daily backup on; without it, there is none. See [Backing up](#backing-up-the-database). |

Azure sets `PORT` itself, and `IDENTITY_ENDPOINT` and `IDENTITY_HEADER` because the web app has a managed identity. Never set those by hand.

- **Never turn on SQLite's WAL mode here.** `/home` is a network disk, and WAL needs shared memory that a network disk cannot give. The server sets no journal mode, so SQLite uses its default, a rollback journal.
- **List setting names only, never values:** `az webapp config appsettings list -g topupjar -n topupjar --query "[].name"`
- **Pass `--output none` to `az webapp config appsettings set`,** so it never prints settings back.
- **Never pass a key on a command line.** It lands in shell history. Read it from a hidden prompt or a file outside any repository.

## Creating it

Once, from Git Bash at the root of a checkout of `main`, signed in to `az`. Run the steps in order, in one shell; in a new one, run the first three lines of step 1 again. Stop at the first step that prints something else than it should.

1. Create the resource group and the web app, on the plan Fork This Recipe runs on, with sign-in by password to the deploy and FTP services off. The last commands must print `topupjar.azurewebsites.net`, then `false` twice.

   ```sh
   export MSYS_NO_PATHCONV=1
   subscription="$(az account show --query id -o tsv | tr -d '\r')"
   plan="$(az webapp show -g forkthisrecipe -n forkthisrecipe --query appServicePlanId -o tsv | tr -d '\r')"
   az group create -n topupjar -l centralus --output none
   az webapp create -g topupjar -n topupjar --plan "$plan" --runtime NODE:22-lts --https-only true \
     --basic-auth Disabled --output none
   az webapp show -g topupjar -n topupjar --query defaultHostName -o tsv
   for service in scm ftp; do
     az resource show -g topupjar --namespace Microsoft.Web --parent sites/topupjar \
       --resource-type basicPublishingCredentialsPolicies --name "$service" --query properties.allow -o tsv
   done
   ```

2. Lock the app to Cloudflare. The `curl` must print 403; the rules can take a minute to apply.

   ```sh
   az rest --method patch --output none \
     --url "https://management.azure.com/subscriptions/$subscription/resourceGroups/topupjar/providers/Microsoft.Web/sites/topupjar/config/web?api-version=2023-12-01" \
     --body @azure/origin-access.json
   env -u MSYS_NO_PATHCONV curl -s -o /dev/null -w "%{http_code}\n" https://topupjar.azurewebsites.net/
   ```

3. Configure the app.

   ```sh
   az webapp config set -g topupjar -n topupjar --output none \
     --always-on true --http20-enabled true --min-tls-version 1.2 --ftps-state Disabled
   az webapp update -g topupjar -n topupjar --client-affinity-enabled false --output none
   az webapp config appsettings set -g topupjar -n topupjar --output none --settings \
     HOST=0.0.0.0 DATA_DIR=/home/data DATABASE_PATH=/home/data/topupjar.db \
     SCM_DO_BUILD_DURING_DEPLOYMENT=false PUBLIC_URL=https://topupjar.com \
     VISITOR_HEADER=cf-connecting-ip
   ```

4. Print the domain verification id, then add the DNS records in the table above at Cloudflare, with the zone's SSL/TLS mode the same as on forkthisrecipe.com.

   ```sh
   az webapp show -g topupjar -n topupjar --query customDomainVerificationId -o tsv
   ```

   Then attach the domain. The last command must list `topupjar.com`.

   ```sh
   az webapp config hostname add -g topupjar --webapp-name topupjar --hostname topupjar.com --output none
   az webapp show -g topupjar -n topupjar --query hostNames -o tsv
   ```

5. Wait 5 minutes after the last change, then [deploy](#deploying) with `bash scripts/deploy.sh --before-backups`.

6. Create the place for the backups and let the web app write there and the owner read there. The two roles are on that container only. A storage account's name is shared by everybody on Azure, so `topupjarbackups` may be taken: then choose another, here and in the rest of this page.

   ```sh
   principal="$(az webapp identity assign -g topupjar -n topupjar --query principalId -o tsv | tr -d '\r')"
   az storage account create -g topupjar -n topupjarbackups -l eastus2 --kind StorageV2 --sku Standard_LRS \
     --https-only true --min-tls-version TLS1_2 \
     --allow-blob-public-access false --allow-shared-key-access false --output none
   az storage account blob-service-properties update -g topupjar --account-name topupjarbackups \
     --enable-delete-retention true --delete-retention-days 30 \
     --enable-container-delete-retention true --container-delete-retention-days 30 --output none
   az storage account management-policy create -g topupjar --account-name topupjarbackups \
     --policy @azure/backup-retention.json --output none
   az storage container-rm create -g topupjar --storage-account topupjarbackups --name backups --output none
   container="/subscriptions/$subscription/resourceGroups/topupjar/providers/Microsoft.Storage/storageAccounts/topupjarbackups/blobServices/default/containers/backups"
   az role assignment create --role "Storage Blob Data Contributor" --scope "$container" \
     --assignee-object-id "$principal" --assignee-principal-type ServicePrincipal --output none
   owner="$(az ad signed-in-user show --query id -o tsv | tr -d '\r')"
   az role assignment create --role "Storage Blob Data Reader" --scope "$container" \
     --assignee-object-id "$owner" --assignee-principal-type User --output none
   ```

7. Turn the backup on, which restarts the server. It makes the first backup as it starts. A new role can take some minutes to work: until then the log says that the backup was not saved, and the server tries again an hour later. `az webapp restart -g topupjar -n topupjar` makes it try at once.

   ```sh
   az webapp config appsettings set -g topupjar -n topupjar --output none \
     --settings BACKUP_CONTAINER_URL=https://topupjarbackups.blob.core.windows.net/backups
   ```

8. See that [the backup arrived](#backing-up-the-database), and [try a restore](#restoring-a-backup).

## Deploying

`bash scripts/deploy.sh` from Git Bash on Windows, signed in to `az`. Add `--dry-run` for everything except the upload; it lists every reason a real deploy would be refused and exits non-zero if there is one. Add `--before-backups` while the daily backup is not set up yet. `--dry-run <branch>` does the same for another branch on GitHub, such as a pull request's, and always ends in a refusal because the branch is not `main`.

**What is uploaded is built from the commit that `refs/heads/main` of `https://github.com/kindyj/topupjar.git` is at.** The script fetches that commit from that address into a new temporary folder and builds only there. The checkout it is run from supplies the script and nothing else: its branch, its files, its commits and its `origin` play no part. Git runs without the settings of the shell, the user or the PC.

1. Fetches the commit and prints its id, date and subject. Refuses if its own file differs from `scripts/deploy.sh` in that commit.
2. Reads the subscription `az` is signed in to and names it in every later `az` call. Refuses unless the web app `topupjar` there has the address `topupjar.azurewebsites.net` and serves `topupjar.com`.
3. Refuses while the five-minute average `MemoryPercentage` of the web app's plan is 85% or more, a setting above is wrong, `BACKUP_CONTAINER_URL` is not set to an `https://` address and `--before-backups` is not given, the web app has a startup command, or the direct address does not answer 403.
4. In the temporary folder: `npm ci` without the packages' install scripts, then the three checks. Fails if a committed file has changed or a new file is not ignored. The folder is deleted when the script ends, except the zip of a finished dry run.
5. Builds the zip with `scripts/deploy-package.sh`, unpacks it, and starts the server from it on this PC. CI does this step too, on Linux, and uploads nothing.
6. Fetches `main` from GitHub again and refuses if it is no longer at that commit. Then it uploads the zip and waits for `https://topupjar.scm.azurewebsites.net/api/deployments` to report status 4, which is success.
7. Waits for https://topupjar.com/api/health to name the new build in `build_id`, which is the commit and the time it was packaged. Then checks that it says `ok` and that the direct address still answers 403.

**Do not deploy within 5 minutes of changing a setting.** The change restarts the app and its deploy service, which cuts off a deploy sent meanwhile.

### Why the zip is already built

The zip holds the server compiled to JavaScript, its production packages, and a file `build-id`. Azure unpacks it and runs `npm start`, which the zip's own `package.json` defines as `node server/src/index.js`, so the web app needs no startup command.

- Azure's build would run `npm install` for the whole workspace, development tools included, on a plan shared with other sites.
- npm links `shared/` into `node_modules`, and a zip cannot carry a link. The packaging puts a compiled copy there instead.
- What was started from the zip on this PC and in CI is what runs on the host. That holds only while every server package is plain JavaScript, so packaging fails on a compiled one.

A package the running server imports belongs in `dependencies` in `server/package.json` or `shared/package.json`. Anything else is left out of the zip.

## Backing up the database

While `BACKUP_CONTAINER_URL` is set, the server sends a copy of the whole database to that container once in each UTC day. The code is `server/src/backups/`. **It is switched on, and a restore is tried, before the first real purchase.**

- **Where:** the container `backups` in the storage account `topupjarbackups` (East US 2; the web app is in Central US). The server signs in with the web app's managed identity, which has a role on that container only. There is no key: shared-key access is off.
- **When:** the server checks as it starts and every hour after. It makes a backup unless `/home/data/last-backup.txt` holds a time in the same UTC day, so a restart does not skip a day. A second backup in one day is possible, and harmless: when that time could not be written, or when two copies of the server overlap during a restart. A failed backup is logged and tried again an hour later. To have one made at the next check, delete that file.
- **What:** the server first asks the container about the new backup's name, so a missing role or an unreachable account fails there. Then SQLite's `VACUUM INTO` writes a consistent snapshot to `/home/data`, in a file whose name starts with `backup-snapshot-` and is different for each start of the server. It is uploaded and deleted. A server that starts deletes any that an earlier one left. The server answers nothing while the snapshot is written.
- **Names:** `topupjar-2026-01-02T03-04-05-678Z.db`, with the UTC time. A backup never replaces another.
- **How long:** 90 days (`azure/backup-retention.json`), plus the 30 days for which the account can bring a deleted one back. A deleted container can be brought back for 30 days too. A privacy policy that says how long things are kept has to count these days.
- **Did it work:** the app's log says `The database was backed up as <name>.` or the error, and the container lists the backups. Listing and downloading need the reading role that step 6 of [Creating it](#creating-it) gives the owner; owning the subscription is not enough.

```sh
az storage blob list --account-name topupjarbackups --container-name backups --auth-mode login \
  --query "[].{name:name, bytes:properties.contentLength}" --output table
```

### Restoring a backup

**Only with the owner's approval: it replaces the live database.** Everything saved since the backup is lost, and what was deleted since comes back. Opening a restored snapshot is tested (`server/src/ports/file-snapshots.test.ts`). The steps were tried on this host on 2026-12-29 with the empty database, see [In place](#in-place).

**Try it once as soon as the first backup exists,** while nobody has a jar. Until the first migration the database has no tables, so that try proves only that a file can be put in place and the server starts from it. Try it again once there are test entries to compare, before the first real purchase.

1. Download the backup to a folder outside any repository, and check it. It must print `ok`:

   ```sh
   export MSYS_NO_PATHCONV=1
   az storage blob download --account-name topupjarbackups --container-name backups --auth-mode login \
     --name <backup> --file restore.db --output none
   node -e "const { DatabaseSync } = require('node:sqlite'); console.log(new DatabaseSync('restore.db').prepare('PRAGMA integrity_check').get().integrity_check)"
   ```

2. Stop the app: `az webapp stop -g topupjar -n topupjar`
3. Set the old database aside. In the app's Advanced Tools (Kudu, at `https://topupjar.scm.azurewebsites.net`), open a shell and rename `/home/data/topupjar.db` to `before-restore.db`. If there is a `topupjar.db-journal`, rename it to `before-restore.db-journal`: SQLite would otherwise apply the old database's journal to the restored one.

   The same service runs a command without the browser, and still answers while the app is stopped. Outside any repository, put this in a file `cmd.json`. It refuses when a `before-restore.db` is already there, takes the journal along, and lists the folder:

   ```json
   {
     "command": "bash -c \"cd /home/data && test ! -e before-restore.db && test ! -e before-restore.db-journal && mv topupjar.db before-restore.db && if [ -e topupjar.db-journal ]; then mv topupjar.db-journal before-restore.db-journal; fi && ls -la\"",
     "dir": "/home"
   }
   ```

   Then, from that folder:

   ```sh
   export MSYS_NO_PATHCONV=1
   az rest --method post --url https://topupjar.scm.azurewebsites.net/api/command \
     --resource https://management.azure.com/ --body @cmd.json --headers Content-Type=application/json \
     --query "{code:ExitCode, error:Error, output:Output}"
   ```

   **`az rest` succeeds even when the command failed.** Go on only if `code` is 0 and the listing shows `before-restore.db` and no `topupjar.db` or `topupjar.db-journal`. Otherwise the next step would overwrite the database that was to be set aside.

4. Put the backup at `DATABASE_PATH`. **`--clean false` matters:** cleaning would empty the folder the file goes to, which holds everything the server has written. `--track-status false` is there because the app is stopped: the command would otherwise wait for it to start. The first line is needed again in a new shell.

   ```sh
   export MSYS_NO_PATHCONV=1
   az webapp deploy -g topupjar -n topupjar --src-path restore.db --type static \
     --target-path /home/data/topupjar.db --clean false --restart false --track-status false
   ```

   If the upload is refused, delete any partial `topupjar.db`, rename `before-restore.db` back to `topupjar.db` (and its journal, if there was one), and start the app as in step 5. The site is then as it was.

5. Start the app: `az webapp start -g topupjar -n topupjar`. The server brings an older schema up to date as it starts.
6. Check https://topupjar.com/api/health. Then delete `restore.db` from the PC, and `before-restore.db` from the host once it is not needed: once people have jars, both hold personal data.
7. Write the date and what was checked under [In place](#in-place).

## In place

Read back on 2026-12-29:

- **Resource group `topupjar`** and in it the **web app `topupjar`**, on the plan the owner's other apps share. Node 22, HTTPS only, TLS 1.2, HTTP/2, always on, FTPS disabled, session affinity off, with a system-assigned identity.
- **The access rules** are applied, default deny: the 22 of `azure/origin-access.json` and the "Deny all" that Azure adds itself. `https://topupjar.azurewebsites.net/` answers 403.
- **Sign-in by password** to the deploy and FTP services is off.
- **The settings** `HOST`, `DATA_DIR`, `DATABASE_PATH`, `SCM_DO_BUILD_DURING_DEPLOYMENT`, `PUBLIC_URL`, `VISITOR_HEADER`, `BACKUP_CONTAINER_URL` and `RESEND_API_KEY` are set. The names were listed, not the values.
- **The three DNS records** of the table above are at Cloudflare, and `topupjar.com` is among the web app's host names. The zone's SSL/TLS mode is the same as on forkthisrecipe.com.
- **The `www` redirect** is Cloudflare's "Redirect from WWW to root" rule. `https://www.topupjar.com/a?b=1` answers 301 to `https://topupjar.com/a?b=1`.
- **Cloudflare's "Always Use HTTPS"** is on for the zone. `http://topupjar.com/` and `http://www.topupjar.com/` answer 301 to the same address on https, from Cloudflare.
- **The first deploy** was `bash scripts/deploy.sh` on 2026-12-29, of commit `e10759f`. https://topupjar.com/api/health answers `ok` through Cloudflare and names that build. `https://topupjar.com/` answers 404, since the skeleton has no page.
- **The first backup** arrived as the server started: one file of 4,096 bytes in the container, the empty database.
- **The mail domain `mail.topupjar.com`** is verified at Resend (us-east-1, sending only, open and click tracking off). Its four records are at Cloudflare, DNS only: a TXT at `resend._domainkey.mail`, an MX and a TXT at `send.mail`, and a CNAME at `rsend.mail`.
- **The setting `RESEND_API_KEY`** holds a Resend key that may only send, and only from `mail.topupjar.com`. No code reads it yet: sign-in by email link is not built.
- **Storage account `topupjarbackups`** (East US 2, `Standard_LRS`) with the container `backups`: no public access, no shared-key access, HTTPS only, TLS 1.2. A deleted backup and a deleted container can each be brought back for 30 days, and the rule of `azure/backup-retention.json` is on.
- **The two roles** are on that container only: the web app's identity may write there, and the owner may read there.

The place for the backups was made before the first deploy, which is another order than under [Creating it](#creating-it). So the first deploy needs no `--before-backups`, and makes the first backup as the server starts.

- **A restore was tried** on 2026-12-29 with that first backup, following [Restoring a backup](#restoring-a-backup): downloaded, `integrity_check` printed `ok`, the app stopped, the old file renamed through that service's command route (a plain `mv`, there being no journal), the backup uploaded, the app started. The file on the host had the same SHA-256 as the backup, and `/api/health` answered `ok` with the same build. The database has no tables yet, so this proves that a file can be put in place and the server starts from it, and nothing about entries. `before-restore.db` and the downloaded copy were deleted.

Not done yet:

- **A restore with entries to compare,** before the first real purchase.
- **The host's move from Node 22 to Node 26.** It is a step of its own and needs the owner's approval. The code is ready for it: CI runs every check on Node 26. While the host runs Node 22, CI also runs the tests and starts the server from the zip on Node 22. When the host has moved, change what this page says it runs and the runtime under [Creating it](#creating-it), and take Node 22 out of `engines` in `package.json`, `README.md`, `CLAUDE.md` and CI.
