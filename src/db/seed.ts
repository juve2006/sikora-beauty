// npm run seed:catalog — creates what is missing, by slug, and changes nothing that exists, so the
// cosmetologist's edits and deletions stay. Run once per database, after its migrations:
//   local:  npm run seed:catalog
//   Neon:   docs/deploy.md, "Build it from nothing"
// The npm script sets NODE_ENV=production: otherwise Payload pushes its dev schema into the
// database and marks it, and the next `payload migrate` on Vercel skips its migrations.
import { getPayload } from 'payload';

import {
  brands,
  finderQuestions,
  finderSteps,
  pages,
  skinConcerns,
  skinConditions,
  skinTypes,
  synonyms,
  zones,
} from './seed-data';
import config from '@/payload.config';

const payload = await getPayload({ config });
// Revalidation throws outside a Next request (src/collections/revalidate.ts).
const context = { disableRevalidate: true };
let created = 0;
// The ids of what exists, by collection and slug: the care finder's answers and steps point at them.
const ids = new Map<string, number>();

type Seeded =
  | 'brands'
  | 'categories'
  | 'skin-types'
  | 'skin-conditions'
  | 'skin-concerns'
  | 'pages';

async function ensure(
  collection: Seeded,
  slug: string,
  uk: object,
  // Or made from the created document, when it must carry its rows' ids.
  en?: object | ((doc: object) => object),
): Promise<number> {
  const { docs } = await payload.find({
    collection,
    where: { slug: { equals: slug } },
    limit: 1,
    depth: 0,
    context,
  });
  if (docs[0]) {
    ids.set(`${collection}:${slug}`, docs[0].id);
    return docs[0].id;
  }
  const doc = await payload.create({
    collection,
    locale: 'uk',
    data: { ...uk, slug } as never,
    context,
  });
  if (en)
    await payload.update({
      collection,
      id: doc.id,
      locale: 'en',
      data: (typeof en === 'function' ? en(doc) : en) as never,
      context,
    });
  created++;
  ids.set(`${collection}:${slug}`, doc.id);
  return doc.id;
}

for (const zone of zones) {
  const parent = await ensure(
    'categories',
    zone.slug,
    { title: zone.uk },
    { title: zone.en },
  );
  for (const category of zone.categories) {
    await ensure(
      'categories',
      category.slug,
      { title: category.uk, parent },
      { title: category.en },
    );
  }
}
for (const [collection, terms] of [
  ['skin-types', skinTypes],
  ['skin-conditions', skinConditions],
  ['skin-concerns', skinConcerns],
] as const) {
  for (const term of terms)
    await ensure(collection, term.slug, { title: term.uk }, { title: term.en });
}
for (const brand of brands)
  await ensure('brands', brand.slug, { name: brand.name });
// The English blocks carry the created ones' ids and fields: without the ids Payload would replace
// the blocks, and the Ukrainian texts with them (RULES.md).
for (const page of pages)
  await ensure(
    'pages',
    page.slug,
    {
      title: page.uk,
      blocks: page.blocks.map(({ uk }) => ({
        ...uk,
        ...('category' in uk && {
          category: ids.get(`categories:${uk.category}`),
        }),
        ...('brand' in uk && { brand: ids.get(`brands:${uk.brand}`) }),
      })),
    },
    (doc) => ({
      title: page.en,
      blocks: ((doc as { blocks: object[] }).blocks ?? []).map(
        (block, index) => ({ ...block, ...page.blocks[index].en }),
      ),
    }),
  );

// Synonyms have no slug: they go only into an empty collection, so what the owner keeps stays.
const { totalDocs } = await payload.count({
  collection: 'search-synonyms',
  context,
});
if (totalDocs === 0)
  for (const group of synonyms) {
    await payload.create({
      collection: 'search-synonyms',
      data: { spellings: group.join('\n') },
      context,
    });
    created++;
  }

// The care finder's draft goes only into a questionnaire with neither questions nor steps, off:
// what the cosmetologist wrote stays, and the store shows the questionnaire once it is turned on in
// the admin. The English texts go onto the created rows by their ids, as the pages' blocks do.
const finder = await payload.findGlobal({
  slug: 'care-finder',
  depth: 0,
  context,
});
if (!finder.questions?.length && !finder.steps?.length) {
  const terms = (collection: string, slugs: string[] = []) =>
    slugs.flatMap((slug) => ids.get(`${collection}:${slug}`) ?? []);
  const draft = await payload.updateGlobal({
    slug: 'care-finder',
    locale: 'uk',
    depth: 0,
    data: {
      enabled: false,
      questions: finderQuestions.map((question) => ({
        question: question.uk,
        hint: question.hint?.uk,
        multiple: question.multiple,
        answers: question.answers.map((answer) => ({
          label: answer.uk,
          skinTypes: terms('skin-types', answer.types),
          skinConditions: terms('skin-conditions', answer.conditions),
          skinConcerns: terms('skin-concerns', answer.concerns),
        })),
      })),
      steps: finderSteps.map((step) => ({
        title: step.uk,
        categories: terms('categories', [step.category]),
      })),
    },
    context,
  });
  await payload.updateGlobal({
    slug: 'care-finder',
    locale: 'en',
    depth: 0,
    data: {
      questions: (draft.questions ?? []).map((question, q) => ({
        ...question,
        question: finderQuestions[q].en,
        hint: finderQuestions[q].hint?.en,
        answers: (question.answers ?? []).map((answer, a) => ({
          ...answer,
          label: finderQuestions[q].answers[a].en,
        })),
      })),
      steps: (draft.steps ?? []).map((step, index) => ({
        ...step,
        title: finderSteps[index].en,
      })),
    },
    context,
  });
  created++;
}

payload.logger.info(`seed:catalog: ${created} created`);
