import { validThroughDate } from "./dates";
import { JOB_PAY, JOB_TYPE, descriptionHtml } from "./description";
import { isDatedJobRef, nextSlug } from "./job-url";
import { compareJobs } from "./jobs";
import { newestDateAddedWeeks, priorityByDateAdded } from "./priority";
import { planForDate, type TitlePool } from "./schedule";
import { uniqueZips, type SheetRow } from "./sheet";
import type { Job } from "./types";

function contentFingerprint(job: Job): string {
  return [
    job.title,
    job.title_id,
    job.description_html,
    job.pay,
    job.city,
    job.state,
    job.postalcode,
  ].join("\0");
}

function findReusableJob(
  jobs: Job[],
  postalcode: string,
  wasOpen: ReadonlySet<string>,
): Job | undefined {
  const forZip = jobs.filter((job) => job.postalcode === postalcode);
  const slugged = forZip.filter((job) => job.slug);
  if (slugged.length > 0) {
    return (
      slugged.find((job) => wasOpen.has(job.referencenumber) || wasOpen.has(job.slug ?? "")) ??
      slugged[0]
    );
  }
  return forZip.find((job) => wasOpen.has(job.referencenumber));
}

/**
 * One open job per sheet ZIP. The public slug and feed referencenumber are the
 * same id, assigned once and reused while the ZIP stays on the sheet.
 * Titles stay with that slug. New ZIPs take the day's title once.
 * Only the five newest Date Added weeks stay open. A ZIP that leaves the sheet closes.
 */
export function syncSheetJobs(
  rows: SheetRow[],
  existing: Job[],
  today: string,
  titles: TitlePool,
): Job[] {
  const unique = uniqueZips(rows);
  const openWeeks = newestDateAddedWeeks(unique.map((place) => place.date_posted));
  const places = unique
    .filter((place) => openWeeks.has(place.date_posted))
    .sort((a, b) => a.postalcode.localeCompare(b.postalcode));
  const priorities = priorityByDateAdded(places.map((place) => place.date_posted));
  const plan = planForDate(today, titles);
  const wasOpen = new Set(
    existing
      .filter((job) => job.status === "open")
      .flatMap((job) => [job.referencenumber, job.slug].filter((id): id is string => Boolean(id))),
  );
  const jobs: Job[] = existing.map((job) => ({ ...job, status: "closed" as const }));
  const usedSlugs = new Set(jobs.map((job) => job.slug).filter((slug): slug is string => Boolean(slug)));
  for (const job of jobs) {
    if (!isDatedJobRef(job.referencenumber)) usedSlugs.add(job.referencenumber);
  }

  places.forEach((place, index) => {
    const stored = findReusableJob(jobs, place.postalcode, wasOpen);
    const title = stored?.slug
      ? { title: stored.title, title_id: stored.title_id }
      : plan.titleAt(index);
    const description_html = descriptionHtml(place.city, place.state, place.postalcode);
    const dateAdded = place.date_posted;
    const priority = priorities.get(place.date_posted) ?? 5;

    if (stored) {
      const before = contentFingerprint(stored);
      const assigningSlug = !stored.slug;
      stored.status = "open";
      stored.title = title.title;
      stored.title_id = title.title_id;
      stored.city = place.city;
      stored.state = place.state;
      stored.country = "US";
      stored.metro = place.metro;
      stored.pay = JOB_PAY;
      stored.jobtype = JOB_TYPE;
      stored.requisitionid = `REQ-${title.title_id.toUpperCase()}`;
      stored.description_html = description_html;
      stored.date_added = dateAdded;
      stored.priority = priority;
      if (assigningSlug) {
        stored.slug = nextSlug(place.postalcode, title.title_id, usedSlugs);
        usedSlugs.add(stored.slug);
        stored.date_posted = stored.date_added ?? dateAdded;
        stored.content_updated = stored.date_posted;
      }
      stored.referencenumber = stored.slug ?? stored.referencenumber;
      stored.valid_through = validThroughDate(stored.date_posted, today);
      if (assigningSlug) {
        stored.content_updated = stored.date_posted;
      } else if (contentFingerprint(stored) !== before) {
        stored.content_updated = today;
      } else if (
        !stored.content_updated ||
        (stored.content_updated === today && stored.date_posted !== today)
      ) {
        stored.content_updated = stored.date_posted;
      }
      return;
    }

    const slug = nextSlug(place.postalcode, title.title_id, usedSlugs);
    usedSlugs.add(slug);
    jobs.push({
      referencenumber: slug,
      slug,
      requisitionid: `REQ-${title.title_id.toUpperCase()}`,
      title: title.title,
      title_id: title.title_id,
      city: place.city,
      state: place.state,
      country: "US",
      postalcode: place.postalcode,
      metro: place.metro,
      pay: JOB_PAY,
      jobtype: JOB_TYPE,
      description_html,
      status: "open",
      date_posted: dateAdded,
      content_updated: dateAdded,
      date_added: dateAdded,
      priority,
      valid_through: validThroughDate(dateAdded, today),
    });
  });

  return jobs.sort(compareJobs);
}
