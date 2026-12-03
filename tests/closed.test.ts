import assert from "node:assert/strict";
import { describe, it } from "node:test";

import closedRefs from "../data/closed-refs.json";
import { closedJobRewrite, closedReferencenumbers } from "../lib/closed";
import { loadJobs } from "../lib/jobs";

describe("closed job rewrite", () => {
  it("rewrites a closed or dated reference and leaves an open slug alone", () => {
    const closed = new Set(["HTL-03060-mystery-shopper"]);
    const routes = {
      openByZipTitle: { "35810|flexible-gig-shelf-auditor": "HTL-35810-flexible-gig-shelf-auditor" },
      openByZip: { "35810": "HTL-35810-flexible-gig-shelf-auditor" },
    };
    assert.equal(
      closedJobRewrite("/HTL-03060-mystery-shopper", "", closed),
      "/closed/HTL-03060-mystery-shopper?__closed=1",
    );
    assert.equal(
      closedJobRewrite("/HTL-03060-20261105-mystery-shopper-01", "", closed),
      "/closed/HTL-03060-20261105-mystery-shopper-01?__closed=1",
    );
    assert.equal(
      closedJobRewrite("/HTL-35810-20261122-in-store-auditor-01", "", closed, routes),
      null,
    );
    assert.equal(closedJobRewrite("/HTL-35810-flexible-gig-shelf-auditor", "", closed, routes), null);
    assert.equal(closedJobRewrite("/jobs", "", closed), null);
  });

  it("matches the closed jobs in jobs.json", () => {
    const jobs = loadJobs();
    assert.deepEqual(closedRefs, closedReferencenumbers(jobs));
    assert.ok(closedRefs.length > 0);
  });
});
