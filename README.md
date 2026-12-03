# Hetal Retail job feed

Public job pages and job feeds for Hetal Retail store audits. The app is mounted at `/jobs` on `https://www.hetalretail.com`. Indeed reads `/jobs/feed.xml`, Adzuna reads `/jobs/adzuna.xml`, and ZipRecruiter reads `/jobs/ziprecruiter.xml`. All three read `data/jobs.json`. A Hetalite who clicks a listing lands on `https://www.hetalretail.com/jobs/{slug}` and can download the Hetal app.

Closed jobs stay out of every feed, and their pages return HTTP 410.

## Run locally

```bash
npm install
npm run dev
```

Open [http://127.0.0.1:43123/jobs](http://127.0.0.1:43123/jobs). The feed is [http://127.0.0.1:43123/jobs/feed.xml](http://127.0.0.1:43123/jobs/feed.xml).

Copy `.env.example` to `.env.local` to override the download link, contact email, or company name. The app runs without that file and uses the defaults below.

## Validate the feed

With the dev server running:

```bash
npm run validate-feed
```

The script checks `/jobs/feed.xml`, `/jobs/adzuna.xml`, and `/jobs/ziprecruiter.xml`. It confirms that:

- each feed is well formed XML and lists every open job
- closed jobs and the sample fixtures are absent
- ZIP codes are 5 digits, including leading zeros, and reference numbers are unique
- every feed URL returns 200 and the title, pay, city, state, ZIP, and description match
- the download button uses that feed's `pid`, keeps `c=xml-feed-hetal-website`, and adds `af_adset`, `af_sub1`, and `af_sub2`
- a page opened with no channel keeps `pid=xml-hetal`
- every job URL in the feed is `/jobs/{slug}` with no `channel` or `source`
- each job has `<priority>` from 1 to 5, with the newest Date Added week at 1

Set `VALIDATE_BASE_URL` if the app is not on port 43123. Leave `SITE_URL` unset while validating locally so the feed URLs use the same host.

## jobs.json

One object per visit:

| Field | Notes |
| --- | --- |
| `referencenumber` | Same as `slug`. This is the Indeed id and the public URL. It never changes while the job is open. |
| `slug` | Public URL id `HTL-{ZIP}-{title_id}`, or `HTL-{ZIP}-{title_id}-{n}` when two open jobs would collide. No date. Assigned the first time the ZIP is synced and reused until that ZIP leaves the sheet. |
| `requisitionid` | Shared id. The same visit in several cities can share one requisition id. |
| `title` | Job title only. Do not put the city, pay, or schedule in the title. |
| `title_id` | Slug sent as the OneLink ad set (`af_adset`). Example: `store-auditor`. |
| `city`, `state`, `country` | `state` is the two-letter abbreviation. `country` is `US`. |
| `postalcode` | Text, not a number, so leading zeros stay. `"03060"` is valid. Shorter digit strings are padded to 5. |
| `pay` | Indeed salary text. The sample is `$6 - $17 per audit`. |
| `jobtype` | `contract` for this gig. `part-time` and `full-time` remain available for a different visit. |
| `description_html` | HTML using `p`, `h2`, `ul`, `li`, `strong`, and `em`. Use real characters, not `&amp;` or `&lt;`. |
| `status` | `open` or `closed`. Only `open` jobs are in the feed. |
| `date_posted` | Sheet Date Added (`YYYY-MM-DD`), kept for as long as the job stays open. This is Google `datePosted`. |
| `content_updated` | Last day the title, copy, pay, or location changed. Sitemap `lastmod`. |
| `valid_through` | `date_posted` plus 30 days, rolled forward 30 days from the sync date if that window has already passed. |

`fixtures/sample-jobs.json` keeps the original sample visits for tests, including the closed Cambridge visit. They are not part of `data/jobs.json`.

## Import the weekly sheet

The live visits come from the Hetal Google Sheet (City, Zip, Metro, Date Added):

[https://docs.google.com/spreadsheets/d/1jRI2rzi_JONSOLvSaBebV54QUV8wJe57tfV74zPcDwM/edit](https://docs.google.com/spreadsheets/d/1jRI2rzi_JONSOLvSaBebV54QUV8wJe57tfV74zPcDwM/edit)

```bash
npm run sync-jobs
```

That downloads the published CSV. No Google sign-in is required. To use a local export instead:

```bash
npm run sync-jobs -- path/to/jobs.csv
```

Every unique valid 5-digit ZIP on the sheet can become a job. If a ZIP appears more than once, the latest Date Added is kept. Only the five newest Date Added weeks stay open. A sixth week on the sheet closes every ZIP from the oldest week automatically. Metro is stored for reporting and is left out of the pages and feeds. A ZIP that leaves the sheet is closed and dropped from the feed and sitemap. Its stable URL returns 410. Re-adding the ZIP reopens the same slug, title, and Date Added. Running the sync again keeps that identity.

Priority is recalculated on every sync. Distinct Date Added dates among the open weeks are the weeks. The newest date is `<priority>1</priority>`. Each older open date is 2, then 3, then 4, then 5. A new week on the sheet becomes 1, moves the previous weeks down, and drops the week that would have been 6. Priority does not create a second job for a ZIP.

Pay is `$6 - $17 per audit`. The feed contact email is `marketing@hetalretail.com`.

The same sync runs before every production build. A GitHub Action also runs it at least every six hours, commits `data/jobs.json` and `data/title-history.json` when they change, and pushes so Webflow Cloud deploys the update. A ZIP added to the sheet shows up after that run. No approval step is required.

## Title pool

`config/titles.json` is the only file to edit for titles. Each entry has the exact title text, a `title_id` slug, `active`, and `weight` (default 1). Set `active` to false to pause a title. A weight above 1 keeps that title for that many days in a row.

America/New_York decides the date. A new ZIP gets that day's title from the pool. An existing ZIP keeps the title that was stored with its slug, so Google sees one URL and one title for as long as the job is on the sheet. `start_date` is day zero for new ZIPs. The feed always has one open job per sheet ZIP. `data/title-history.json` stores one row per day with the date, title, and `title_id`.

The page title, every feed, and the OneLink `af_adset` value use the job's stored title. `af_sub2` is the stable slug. `c` stays `xml-feed-hetal-website`. A dated URL `HTL-{ZIP}-{YYYYMMDD}-{title_id}-{NN}` 301s to that ZIP's open job (matching role if one exists, otherwise the ZIP's current open job). It returns 410 only when that ZIP has no open job.

## What a job page does

The page is server rendered. It shows the title, pay, city, state, ZIP, and the same HTML description Indeed receives. One button, **Download the Hetal app**, links to the OneLink. With no board on the request, the button starts from this base and then adds `af_adset`, `af_sub1`, and `af_sub2`:

`https://hetalretail.onelink.me/sfUI?af_xp=custom&pid=xml-hetal&c=xml-feed-hetal-website&af_web_dp=https%3A%2F%2Fwww.hetalretail.com%2Fbecome-a-hetalite`

`af_xp=custom`, `c=xml-feed-hetal-website`, and `af_web_dp=https://www.hetalretail.com/become-a-hetalite` stay as written. The title goes in `af_adset`, the ZIP in `af_sub1`, and the reference number in `af_sub2`. The page does not add `c={title_id}`, `c=indeed_launch`, or a second `c` or `pid`.

A page with no `channel` or `source` keeps `pid=xml-hetal`. The feed does not add those parameters. If a board later tags the link, for example `?channel=adzuna&source=Adzuna`, the button replaces `pid` with that board name. Known channels use Indeed, Adzuna, and ZipRecruiter. Any other safe short slug or name from the query is used as the `pid`. An unsafe value is ignored and the base `pid` stays. Set `ONELINK_BASE_URL` in Webflow, and in Vercel if it is still set, to the full base URL above. An older Indeed value in that host variable overrides this default until it is replaced.

The page also includes JobPosting JSON-LD for Google for Jobs. There is no apply form and no sign-in. Candidates apply in the app.

The public canonical URL is `https://www.hetalretail.com/jobs/{slug}` with no `channel` or `source` query. Feed `<url>` and `<referencenumber>` use that same id. Feed `<date>` is the sheet Date Added. A board may add a query later, and the page still points Google at the permanent URL. The old `/jobs/jobs/{id}` path redirects to the app URL. `/jobs/sitemap.xml` lists the home page and the open jobs only, always on `https://www.hetalretail.com`, with `lastmod` from `content_updated`.

A closed job shows "This job is no longer available", returns 410, and does not include JobPosting markup. An unknown reference number returns 404.

## Google for Jobs

Google requires `datePosted`, `description`, `hiringOrganization`, `jobLocation.address.addressCountry`, and `title`. Each one matches the visible page: the title, the full HTML description, Hetal Retail, the city, state, ZIP, and country, and the posted date. A visit with `valid_through` also sends `validThrough` as the end of that day in America/New_York, and the page says "Open through" that date. `directApply` is false because the button leaves this site. Pay stays `$6 - $17 per audit` on the page and in the XML feeds. It is not copied into `baseSalary`, because Google only accepts `HOUR`, `DAY`, `WEEK`, `MONTH`, and `YEAR`.

```bash
npm run validate-structured-data
```

With the dev server running, that checks the JSON-LD, the canonical URL, the visible text, and `/sitemap.xml`.

Manual checks, after the public host is live:

1. Open [Google's Rich Results Test](https://search.google.com/test/rich-results) and enter one canonical job URL, such as `https://www.hetalretail.com/jobs/HTL-03060-in-store-auditor`. Confirm the detected type is JobPosting and the required properties match the page.
2. In Search Console, use URL Inspection on that same URL. The inspected URL must be the permanent `/jobs/{slug}` address, not a feed URL with `channel`.
3. Inspect a closed job URL and confirm Google sees HTTP 410 and no JobPosting.

To tell Google when a job is published, updated, or closed:

```bash
npm run notify-google -- --dry-run
npm run notify-google
```

The first run lists every open job as published. Later runs send `URL_UPDATED` when the page content changes and `URL_DELETED` when a previously sent job is closed or removed. `URL_DELETED` is sent only after the page returns 410. One visit can be sent on its own:

```bash
npm run notify-google -- --reference HTL-03060-20261102-store-auditor-01 --action published
```

`SITE_URL` must be the public `https` origin. Set `GOOGLE_INDEXING_CLIENT_EMAIL` and `GOOGLE_INDEXING_PRIVATE_KEY` in `.env.local`. Enable the Indexing API on the Google Cloud project, and add the service account as an owner of the Search Console property. Do not commit the key. The default quota is 200 publish requests a day.

## Feed

Each feed returns `Content-Type: application/xml` and lists only open jobs. Text fields are CDATA. Each job URL is `https://www.hetalretail.com/jobs/{slug}` with no query string. Each job also has `<priority>` from 1 to 5. Boards that do not use priority can ignore that element.

| Feed | Path |
| --- | --- |
| Shared XML | `/jobs/feed.xml` |
| Adzuna | `/jobs/adzuna.xml` |
| ZipRecruiter | `/jobs/ziprecruiter.xml` |

`https://www.hetalretail.com/feed.xml` is the Webflow site, not this app, so it returns Webflow’s 404. The footer link uses `/jobs/feed.xml`. To make the root address open the same file, add a Webflow 301 from `/feed.xml` to `/jobs/feed.xml`.

Production feeds and the sitemap use `https://www.hetalretail.com`. They do not use localhost or a `vercel.app` host. Job links are `https://www.hetalretail.com/jobs/{slug}`.

## Environment

| Variable | Purpose |
| --- | --- |
| `ONELINK_BASE_URL` | Download link base. Default `https://hetalretail.onelink.me/sfUI?af_xp=custom&pid=xml-hetal&c=xml-feed-hetal-website&af_web_dp=https%3A%2F%2Fwww.hetalretail.com%2Fbecome-a-hetalite`. Set this full URL in Webflow, and in Vercel if that project still has the variable. An older Indeed value there wins until it is replaced. |
| `FEED_CONTACT_EMAIL` | Email on every job in the feed. Default `marketing@hetalretail.com`. |
| `COMPANY_NAME` | Publisher and company. Default `Hetal Retail`. |
| `SITE_URL` | Public origin for feeds and the sitemap. Production defaults to `https://www.hetalretail.com`. Leave it unset locally. |
| `NEXT_PUBLIC_BASE_PATH` | Mount path. Default `/jobs`, matching the Webflow Cloud mount. |
| `JOBS_CSV_URL` | Published sheet CSV. Default includes `gid=0` for the Hetal ZIP sheet. |
| `JOBS_CSV_PATH` | Optional local CSV export. Used instead of the URL when set. |
| `GOOGLE_INDEXING_CLIENT_EMAIL` | Service account that owns the Search Console property. Used only by `npm run notify-google`. |
| `GOOGLE_INDEXING_PRIVATE_KEY` | PEM private key for that service account. Store it in `.env.local`. |

## Deploy

Webflow Cloud hosts this app at `https://www.hetalretail.com/jobs`. The mount path is `/jobs`. Webflow sets the Next.js base path from that mount during the build, and `next.config.ts` uses the same `/jobs` path so local URLs match. Each deploy runs `npm run sync-jobs` before the build.

Set `SITE_URL=https://www.hetalretail.com` in the Webflow environment if you want it explicit. When it is unset, production still publishes that origin.

The scheduled refresh is `.github/workflows/sync-jobs.yml`. It fetches the sheet, updates `data/jobs.json` and `data/title-history.json`, and pushes to `main` so Webflow deploys. You can also run it by hand from the Actions tab.

## Not in this version

No Google user sign-in, no apply form, no accounts, and no performance reporting. `npm run notify-google` uses a service account when you choose to run it. Titles come from `config/titles.json` and do not need an approval file.
