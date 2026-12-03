import { JobsDataError } from "./config";
import type { Job } from "./types";

/** Legacy public id: HTL-{ZIP}-{YYYYMMDD}-{title_id}-{NN}. */
export const DATED_REF_PATTERN = /^HTL-(\d{5})-(\d{8})-([a-z0-9]+(?:-[a-z0-9]+)*)-(\d{2})$/;

/** Public job id: HTL-{ZIP}-{title_id} or HTL-{ZIP}-{title_id}-{n} when a ZIP+role collides. */
export const STABLE_SLUG_PATTERN = /^HTL-\d{5}-[a-z0-9]+(?:-[a-z0-9]+)*(?:-[2-9]|-[1-9]\d)?$/;

export type DatedJobRef = {
  postalcode: string;
  yyyymmdd: string;
  title_id: string;
  sequence: string;
};

export function isDatedJobRef(value: string): boolean {
  return DATED_REF_PATTERN.test(value);
}

export function isStableSlug(value: string): boolean {
  return STABLE_SLUG_PATTERN.test(value) && !isDatedJobRef(value);
}

export function parseDatedJobRef(value: string): DatedJobRef | undefined {
  const match = value.match(DATED_REF_PATTERN);
  if (!match) return undefined;
  return {
    postalcode: match[1] ?? "",
    yyyymmdd: match[2] ?? "",
    title_id: match[3] ?? "",
    sequence: match[4] ?? "",
  };
}

export function zipTitleKey(postalcode: string, titleId: string): string {
  return `${postalcode}|${titleId}`;
}

export function jobPublicId(job: Pick<Job, "slug" | "referencenumber">): string {
  return job.slug || job.referencenumber;
}

export function nextSlug(postalcode: string, titleId: string, used: Set<string>): string {
  const base = `HTL-${postalcode}-${titleId}`;
  if (!used.has(base)) return base;
  for (let number = 2; number <= 99; number += 1) {
    const candidate = `${base}-${number}`;
    if (!used.has(candidate)) return candidate;
  }
  throw new JobsDataError(`No unused public slug remains for ${base}.`);
}

export type JobRoutes = {
  openByZipTitle: Record<string, string>;
  openByZip: Record<string, string>;
};

export function buildJobRoutes(jobs: Job[]): JobRoutes {
  const openByZipTitle: Record<string, string> = {};
  const openByZip: Record<string, string> = {};
  for (const job of jobs) {
    if (job.status !== "open" || !job.slug) continue;
    openByZipTitle[zipTitleKey(job.postalcode, job.title_id)] = job.slug;
    openByZip[job.postalcode] = job.slug;
  }
  return { openByZipTitle, openByZip };
}

export function emptyJobRoutes(): JobRoutes {
  return { openByZipTitle: {}, openByZip: {} };
}

export function asJobRoutes(value: unknown): JobRoutes {
  if (!value || typeof value !== "object") return emptyJobRoutes();
  const record = value as Partial<JobRoutes>;
  return {
    openByZipTitle: record.openByZipTitle ?? {},
    openByZip: record.openByZip ?? {},
  };
}

/** Prefer ZIP+role, then any open job in that ZIP. */
export function stableSlugForDatedRef(ref: string, routes: JobRoutes): string | undefined {
  const dated = parseDatedJobRef(ref);
  if (!dated) return undefined;
  return routes.openByZipTitle[zipTitleKey(dated.postalcode, dated.title_id)] ?? routes.openByZip[dated.postalcode];
}
