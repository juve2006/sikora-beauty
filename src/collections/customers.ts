import {
  type CollectionBeforeOperationHook,
  type CollectionConfig,
  Forbidden,
} from 'payload';

import { customerEndpoints } from '@/collections/customer-endpoints';
import { isOwner, nobody, staffOrSelf } from '@/lib/access';
import { markAccessWrites } from '@/lib/auth-writes';
import { CUSTOMER_SESSION_SECONDS, LETTER_INTERVAL } from '@/lib/constants';
import { resetLetter, verifyLetter } from '@/lib/email';
import { phone } from '@/lib/validators';

// What the owner types in the admin, as sign-in looks it up: +380…, and empty is no number at all, or
// a second empty one would break the index. A write that does not carry the field stays `undefined`
// and keeps the number. Anything else goes on to `validate`.
export const storedPhone = (value: unknown) => {
  if (value === '') return null;
  const parsed = phone.safeParse(value);
  return parsed.success ? parsed.data : value;
};

// An account is made and a reset letter sent only by the server actions, behind Zod and Turnstile.
// `create: nobody` does not stop REST's first-register, which skips access and on an empty table
// makes an account already verified; forgot-password has no access rule at all; REST's reset-password
// would take a password Zod refuses; the store refreshes no session, and REST's refresh would write an
// old copy of them back. `verify` has no such hook, and stays: only the mailbox has its token.
// REST's login stays too, but not from another site's page: its form would sign a shopper into its
// author's account, and what they order would land there. A browser names that site in `Origin`; what
// is no browser's sends none.
export const onlyThroughActions: CollectionBeforeOperationHook = ({
  args,
  operation,
  req,
}) => {
  if (req.payloadAPI === 'local') return args;
  const origin = operation === 'login' && req.headers.get('origin');
  if (
    operation === 'create' ||
    operation === 'forgotPassword' ||
    operation === 'resetPassword' ||
    operation === 'refresh' ||
    (origin && !origin.endsWith(`//${req.headers.get('host')}`))
  )
    throw new Forbidden(req.t);
  return args;
};

// A shopper's account (adr-20261103-customer-accounts): a Payload session, so `src/lib/access.ts`
// keeps it from everything staff may do. They change their own data through `updateProfile`, never
// through this API; the owner deletes an account when asked, and the orders stay.
export const Customers: CollectionConfig = {
  slug: 'customers',
  labels: { singular: 'Покупець', plural: 'Покупці' },
  admin: {
    group: 'Продажі',
    useAsTitle: 'email',
    defaultColumns: ['email', 'firstName', 'lastName', 'phone', 'createdAt'],
  },
  defaultSort: '-createdAt',
  auth: {
    tokenExpiration: CUSTOMER_SESSION_SECONDS,
    // The session stays in its HttpOnly cookie: `/api/customers/me` does not hand it to a script.
    removeTokenFromResponses: true,
    cookies: { secure: process.env.NODE_ENV === 'production' },
    verify: {
      generateEmailSubject: ({ token, user }) =>
        verifyLetter(String(token), user?.locale).subject,
      generateEmailHTML: ({ token, user }) =>
        verifyLetter(String(token), user?.locale).html,
    },
    forgotPassword: {
      minRequestInterval: LETTER_INTERVAL,
      generateEmailSubject: (args) =>
        resetLetter(String(args?.token), args?.user?.locale).subject,
      generateEmailHTML: (args) =>
        resetLetter(String(args?.token), args?.user?.locale).html,
    },
  },
  access: {
    admin: nobody,
    read: staffOrSelf,
    create: nobody,
    update: isOwner,
    delete: isOwner,
    unlock: isOwner,
  },
  graphQL: { disableMutations: true },
  hooks: { beforeOperation: [onlyThroughActions, markAccessWrites] },
  endpoints: customerEndpoints,
  fields: [
    // Email added by default
    {
      type: 'row',
      fields: [
        // Optional: Google may give no name. The store's forms still ask for both.
        { name: 'firstName', type: 'text', label: "Ім'я" },
        { name: 'lastName', type: 'text', label: 'Прізвище' },
        // A way in, so one account's. Optional: accounts older than it and Google's have none. Nobody
        // proves a number; the owner clears one that someone took (adr-20261103-phone-sign-in).
        {
          name: 'phone',
          type: 'text',
          label: 'Телефон',
          unique: true,
          hooks: { beforeValidate: [({ value }) => storedPhone(value)] },
          validate: (value: unknown) =>
            !value ||
            phone.safeParse(value).success ||
            'Вкажіть український номер, наприклад 067 123 45 67',
        },
      ],
    },
    // Who this is at Google, as an address there can change (adr-20261104-google-sign-in).
    { name: 'googleId', type: 'text', unique: true, hidden: true },
    // When the last letter of confirmation went, `createdAt` until then: one per LETTER_INTERVAL.
    { name: 'verificationSentAt', type: 'date', hidden: true },
    // The language of their letters: the one they registered in.
    {
      name: 'locale',
      type: 'select',
      label: 'Мова',
      options: [
        { value: 'uk', label: 'Українська' },
        { value: 'en', label: 'Англійська' },
      ],
    },
  ],
};
