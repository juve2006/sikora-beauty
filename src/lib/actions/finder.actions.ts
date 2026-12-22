import 'server-only';

import config from '@payload-config';
import { getPayload } from 'payload';
import { cache } from 'react';

import type { Config } from '@/payload-types';
import type {
  Finder,
  FinderStep,
  SkinKey,
  SkinTerm,
  TypeRoutine,
} from '@/types';
import { getFacets } from '@/lib/actions/category.actions';
import {
  getListingProducts,
  getShelfProducts,
} from '@/lib/actions/product.actions';
import { routine, routineBySkinType } from '@/lib/finder';

// The storefront's reads of the care finder (GLOSSARY): the questionnaire in the page's language,
// and the routines, its answers' and each skin type's own — published products in stock only.

type Locale = Config['locale'];

const skinTerms = (
  terms:
    (number | { slug?: string | null; title: string })[] | null | undefined,
): SkinTerm[] =>
  (terms ?? []).flatMap((term) =>
    typeof term === 'object' && term.slug
      ? [{ slug: term.slug, title: term.title }]
      : [],
  );

const ids = (items: (number | { id: number })[]) =>
  items.map((item) => (typeof item === 'object' ? item.id : item));

// Whether the care finder is on: the header's menu offers it then. Cached per request.
export const isFinderOn = cache(async () => {
  const payload = await getPayload({ config });
  const { enabled } = await payload.findGlobal({
    slug: 'care-finder',
    depth: 0,
    overrideAccess: false,
    select: { enabled: true },
  });
  return Boolean(enabled);
});

// Cached per request: the page and its metadata read the same questionnaire.
export const getFinder = cache(async (locale: Locale): Promise<Finder> => {
  const payload = await getPayload({ config });
  const finder = await payload.findGlobal({
    slug: 'care-finder',
    locale,
    depth: 1,
    overrideAccess: false,
    populate: {
      'skin-types': { slug: true, title: true },
      'skin-conditions': { slug: true, title: true },
      'skin-concerns': { slug: true, title: true },
      categories: { slug: true },
    },
  });
  return {
    enabled: Boolean(finder.enabled),
    questions: (finder.questions ?? []).flatMap((question) =>
      question.id
        ? [
            {
              id: question.id,
              question: question.question,
              hint: question.hint ?? undefined,
              multiple: Boolean(question.multiple),
              answers: (question.answers ?? []).flatMap((answer) =>
                answer.id
                  ? [
                      {
                        id: answer.id,
                        label: answer.label,
                        terms: {
                          type: skinTerms(answer.skinTypes),
                          condition: skinTerms(answer.skinConditions),
                          concern: skinTerms(answer.skinConcerns),
                        },
                      },
                    ]
                  : [],
              ),
            },
          ]
        : [],
    ),
    steps: (finder.steps ?? []).flatMap((step) =>
      step.id
        ? [{ id: step.id, title: step.title, categories: ids(step.categories) }]
        : [],
    ),
  };
});

// What the steps choose from: the products of their categories in stock.
async function stepProducts(steps: FinderStep[], locale: Locale) {
  const categories = steps.flatMap((step) => step.categories);
  if (categories.length === 0) return [];
  return getListingProducts(
    {
      and: [
        { availability: { equals: 'in_stock' } },
        { categories: { in: categories } },
      ],
    },
    locale,
  );
}

// The routine for the answers' terms: per step, the closest products of its categories.
export async function getRoutine(
  steps: FinderStep[],
  terms: Record<SkinKey, SkinTerm[]>,
  locale: Locale,
) {
  const products = await stepProducts(steps, locale);
  const slugs = (key: SkinKey) => terms[key].map(({ slug }) => slug);
  return routine(
    steps,
    {
      type: slugs('type'),
      condition: slugs('condition'),
      concern: slugs('concern'),
    },
    products,
  );
}

// What the block «Тип шкіри» shows: each skin type's routine, in the admin's order of types, and whether
// the care finder is there to send a shopper to. The steps are the finder's even while it is off. Null
// when no type has a product.
export async function getSkinTypeRoutines(
  locale: Locale,
): Promise<{ finder: boolean; types: TypeRoutine[] } | null> {
  const [{ enabled, steps }, facets] = await Promise.all([
    getFinder(locale),
    getFacets(locale),
  ]);
  const types = routineBySkinType(
    facets.find(({ key }) => key === 'type')?.values ?? [],
    steps,
    await stepProducts(steps, locale),
  );
  if (types.length === 0) return null;
  const products = await getShelfProducts(
    types.flatMap((type) => type.steps.flatMap(({ products }) => products)),
  );
  const byId = new Map(products.map((product) => [product.id, product]));
  return {
    finder: enabled,
    types: types.map(({ slug, title, steps }) => ({
      slug,
      title,
      steps: steps.map(({ id, title, products: [product] }) => ({
        id,
        title,
        product: product && byId.get(product.id),
      })),
    })),
  };
}
