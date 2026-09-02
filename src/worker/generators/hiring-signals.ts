import type { CardGenerator, GeneratorContext } from './types';
import type { IndeedJobsOutput, LinkedInJobsOutput } from './shapes';
import { CallBudget } from './budget';
import { clamp, relativeAge, unique } from './text';
import { writeCard, type Candidate } from './prompts';

interface Role {
  title: string;
  url: string;
  where: string;
  company?: string;
  posted?: string;
}

// Both job SKUs bill per result, so every rung asks for a page small enough to
// read and no larger.
const LIMIT = 10;

async function linkedInRoles(budget: CallBudget, query: string, company?: string): Promise<Role[]> {
  const input: Record<string, unknown> = { query, limit: LIMIT, sortBy: 'date' };
  if (company) input.company = company;
  const out = await budget.run<LinkedInJobsOutput>('linkedin.jobs', input);
  return (out?.data?.items ?? [])
    .filter((job) => job.title && job.url)
    .map((job) => ({
      title: job.title,
      url: job.url,
      where: [job.location, job.workplaceType].filter(Boolean).join(', ') || 'location not stated',
      company: typeof job.company === 'object' ? job.company?.name : job.company,
      posted: job.createdUtc ? relativeAge(job.createdUtc) : undefined,
    }));
}

async function indeedRoles(budget: CallBudget, query: string): Promise<Role[]> {
  const out = await budget.run<IndeedJobsOutput>('indeed.jobs', { query, limit: LIMIT });
  return (out?.data?.items ?? [])
    .filter((job) => job.title && job.url)
    .map((job) => ({
      title: job.title,
      url: job.url,
      where: [job.city, job.state].filter(Boolean).join(', ') || 'location not stated',
      company: job.company,
      posted: job.datePublished?.slice(0, 10),
    }));
}

export const hiringSignalsGenerator: CardGenerator = {
  type: 'hiring_signals',
  tier: 'uncommon',
  applies: () => true,
  async generate(ctx: GeneratorContext) {
    const budget = new CallBudget(ctx.anyapi, 5, ctx.log);
    const rival = ctx.profile.competitors[0];

    const rungs: Array<{ subject: string; aboutRival: boolean; run: () => Promise<Role[]> }> = [];
    if (rival) {
      rungs.push({ subject: rival.name, aboutRival: true, run: () => linkedInRoles(budget, rival.name, rival.name) });
      rungs.push({ subject: rival.name, aboutRival: true, run: () => indeedRoles(budget, rival.name) });
    }
    rungs.push({
      subject: ctx.profile.category,
      aboutRival: false,
      run: () => linkedInRoles(budget, ctx.profile.category),
    });
    rungs.push({ subject: ctx.profile.category, aboutRival: false, run: () => indeedRoles(budget, ctx.profile.category) });

    for (const rung of rungs) {
      if (budget.remaining === 0) break;
      const roles = unique(await rung.run(), (r) => r.url).slice(0, 8);
      if (roles.length < 2) continue;

      const candidates: Candidate[] = roles.map((role) => ({
        title: clamp(role.title, 110),
        url: role.url,
        meta: clamp(role.where, 60),
        context: [role.company, role.posted ? `posted ${role.posted}` : undefined].filter(Boolean).join(', '),
      }));

      const written = await writeCard(ctx, {
        what: 'what a rival is hiring for, read as a statement of where they are spending next',
        finding: rung.aboutRival
          ? `${rung.subject} has these roles open. Read them together: the headline should say what the mix of roles tells you about their next move, and nothing more than the roles support.`
          : `We found no open roles at any named rival, so these are the roles open across "${rung.subject}". Say in the headline that this is the category hiring, not one company.`,
        candidates,
        minItems: 2,
        maxItems: 6,
      });
      return { ...written, sources: budget.sources };
    }
    throw new Error('No job board had open roles for these rivals or this category.');
  },
};
