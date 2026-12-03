import assert from "node:assert/strict";
import { describe, it } from "node:test";

import titlesFile from "../config/titles.json";
import sampleJobs from "../fixtures/sample-jobs.json";
import { openingLine } from "../lib/description";
import { loadJobs, parseJobs } from "../lib/jobs";
import { priorityByDateAdded } from "../lib/priority";
import { isDatedJobRef, isStableSlug } from "../lib/job-url";
import { parseTitlePool } from "../lib/schedule";
import { todayInNewYork } from "../lib/sheet";
import { validThroughDate } from "../lib/dates";

describe("production jobs.json", () => {
  it("gives each open ZIP a stable slug and honest dates", () => {
    const jobs = loadJobs();
    const open = jobs.filter((job) => job.status === "open");
    const today = todayInNewYork();
    parseTitlePool(titlesFile);
    assert.ok(open.length >= 100, `expected the sheet ZIPs to be open, found ${open.length}`);
    assert.equal(new Set(open.map((job) => job.postalcode)).size, open.length);
    assert.equal(new Set(open.map((job) => job.slug)).size, open.length);
    assert.equal(
      open.every(
        (job) =>
          Boolean(job.slug) &&
          isStableSlug(job.slug ?? "") &&
          !isDatedJobRef(job.slug ?? "") &&
          job.date_posted === (job.date_added ?? job.date_posted) &&
          job.valid_through === validThroughDate(job.date_posted, today) &&
          job.referencenumber === job.slug &&
          !isDatedJobRef(job.referencenumber),
      ),
      true,
    );
    const ranks = priorityByDateAdded(open.map((job) => job.date_added ?? ""));
    assert.equal(
      open.every((job) => job.date_added !== undefined && job.priority === ranks.get(job.date_added)),
      true,
    );
    assert.equal(open.every((job) => /^\d{5}$/.test(job.postalcode)), true);
    assert.equal(new Set(jobs.map((job) => job.referencenumber)).size, jobs.length);
    assert.equal(
      jobs.every(
        (job) =>
          job.pay === "$6 - $17 per audit" &&
          job.jobtype === "contract" &&
          !/contractor/i.test(job.description_html) &&
          job.description_html.startsWith(`<p>${openingLine(job.city, job.state, job.postalcode)}</p>`),
      ),
      true,
    );
    const fixtures = new Set(parseJobs(sampleJobs).map((job) => job.referencenumber));
    assert.equal(jobs.some((job) => fixtures.has(job.referencenumber)), false);
    const lastmods = new Set(open.map((job) => job.content_updated || job.date_posted));
    assert.ok(lastmods.size > 1, "sitemap lastmod values must not all be the same day");
    assert.equal(lastmods.has(today) && lastmods.size === 1, false);
  });
});
