import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { closedJobRewrite, datedJobRedirect } from "../lib/closed";
import { addUtcDays, validThroughDate } from "../lib/dates";
import {
  buildJobRoutes,
  isDatedJobRef,
  isStableSlug,
  nextSlug,
  parseDatedJobRef,
  stableSlugForDatedRef,
} from "../lib/job-url";
import type { Job } from "../lib/types";

describe("stable public slugs", () => {
  it("omits the date and adds a counter only on a ZIP+role collision", () => {
    const used = new Set<string>();
    assert.equal(nextSlug("07086", "in-store-auditor", used), "HTL-07086-in-store-auditor");
    used.add("HTL-07086-in-store-auditor");
    assert.equal(nextSlug("07086", "in-store-auditor", used), "HTL-07086-in-store-auditor-2");
    assert.equal(isStableSlug("HTL-07086-in-store-auditor"), true);
    assert.equal(isStableSlug("HTL-07086-in-store-auditor-2"), true);
    assert.equal(isDatedJobRef("HTL-07086-in-store-auditor"), false);
    assert.equal(isDatedJobRef("HTL-07086-20261129-in-store-auditor-01"), true);
    assert.equal(isStableSlug("HTL-07086-20261129-in-store-auditor-01"), false);
  });

  it("maps a dated URL to the open ZIP job even when the role differs", () => {
    const dated = "HTL-07086-20261129-in-store-auditor-01";
    const parsed = parseDatedJobRef(dated);
    assert.deepEqual(parsed, {
      postalcode: "07086",
      yyyymmdd: "20261129",
      title_id: "in-store-auditor",
      sequence: "01",
    });
    const routes = {
      openByZipTitle: { "07086|shelf-auditor-fast-cash": "HTL-07086-shelf-auditor-fast-cash" },
      openByZip: { "07086": "HTL-07086-shelf-auditor-fast-cash" },
    };
    assert.equal(stableSlugForDatedRef(dated, routes), "HTL-07086-shelf-auditor-fast-cash");
    assert.equal(datedJobRedirect(`/${dated}`, routes), "/HTL-07086-shelf-auditor-fast-cash");
    assert.equal(closedJobRewrite(`/${dated}`, "", new Set([dated]), routes), null);
    assert.equal(
      closedJobRewrite("/HTL-99999-20261128-flexible-gig-shelf-auditor-01", "", new Set(), routes),
      "/closed/HTL-99999-20261128-flexible-gig-shelf-auditor-01?__closed=1",
    );
  });

  it("builds the ZIP and ZIP+role maps from open jobs", () => {
    const jobs = [
      {
        status: "open",
        slug: "HTL-90241-shelf-auditor-fast-cash",
        postalcode: "90241",
        title_id: "shelf-auditor-fast-cash",
      },
      {
        status: "closed",
        slug: "HTL-02139-store-auditor",
        postalcode: "02139",
        title_id: "store-auditor",
      },
    ] as Job[];
    assert.deepEqual(buildJobRoutes(jobs), {
      openByZipTitle: { "90241|shelf-auditor-fast-cash": "HTL-90241-shelf-auditor-fast-cash" },
      openByZip: { "90241": "HTL-90241-shelf-auditor-fast-cash" },
    });
  });
});

describe("validThrough window", () => {
  it("is datePosted plus 30 days, then rolls forward from the sync date", () => {
    assert.equal(addUtcDays("2026-11-02", 30), "2026-12-02");
    assert.equal(validThroughDate("2026-11-02", "2026-12-01"), "2026-12-02");
    assert.equal(validThroughDate("2026-10-12", "2026-12-01"), "2026-12-31");
    assert.equal(validThroughDate("2026-11-20", "2026-12-01"), "2026-12-20");
  });
});
