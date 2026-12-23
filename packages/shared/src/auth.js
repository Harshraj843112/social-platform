import { z } from 'zod';
import { ROLES, MINIMUM_AGE_YEARS, HOST_RATE_BOUNDS } from './constants.js';
import { isAdult } from './age.js';

// A host's per-minute rate: an integer within bounds, or null to use the default.
const hostRateField = z
  .number()
  .int('A rate must be a whole number of paise.')
  .min(HOST_RATE_BOUNDS.minMinor, 'That rate is below the allowed minimum.')
  .max(HOST_RATE_BOUNDS.maxMinor, 'That rate is above the allowed maximum.')
  .nullable()
  .optional();

// Validation schemas shared by the API (request validation) and the web app
// (form validation) so a rule is defined once. Pure Zod — no native deps.

/** Password rules, surfaced to the UI so it can state them up front. */
export const PASSWORD_POLICY = Object.freeze({
  minLength: 8,
  message: 'Password must be at least 8 characters and include a letter and a number.',
});

export const passwordSchema = z
  .string()
  .min(PASSWORD_POLICY.minLength, PASSWORD_POLICY.message)
  .regex(/[A-Za-z]/, PASSWORD_POLICY.message)
  .regex(/[0-9]/, PASSWORD_POLICY.message);

/** Email normalized to lowercase so it is unique regardless of how it was typed. */
export const emailSchema = z
  .string()
  .trim()
  .email('Enter a valid email address.')
  .transform((value) => value.toLowerCase());

/**
 * Public signup. Role is limited to customer or host — admins are provisioned
 * internally, never through this endpoint. The adult age-gate is enforced here
 * with the same isAdult() rule the rest of the app uses.
 */
export const signupSchema = z
  .object({
    email: emailSchema,
    password: passwordSchema,
    displayName: z.string().trim().min(2, 'Name is too short.').max(40, 'Name is too long.'),
    dateOfBirth: z
      .coerce.date()
      .refine((date) => date.getTime() < Date.now(), 'Date of birth must be in the past.'),
    role: z.enum([ROLES.CUSTOMER, ROLES.HOST]),
    acceptedTerms: z.literal(true),
    referralCode: z.string().trim().max(32).optional(),
  })
  .refine((data) => isAdult(data.dateOfBirth), {
    message: `You must be at least ${MINIMUM_AGE_YEARS} to use this platform.`,
    path: ['dateOfBirth'],
  });

/** Login: validate the email shape but do not enforce the password policy on existing accounts. */
export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required.'),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(1, 'A refresh token is required.'),
});

/** Profile edit: every field optional; only length/shape is enforced here. */
export const profileUpdateSchema = z.object({
  bio: z.string().trim().max(500, 'Bio is too long.').optional(),
  gender: z.string().trim().max(40).optional(),
  city: z.string().trim().max(80).optional(),
  languages: z.array(z.string().trim().max(40)).max(20, 'Too many languages.').optional(),
  interests: z.array(z.string().trim().max(40)).max(30, 'Too many interests.').optional(),
  discoverable: z.boolean().optional(), // privacy: opt out of the discovery listing
  showOnlineStatus: z.boolean().optional(), // privacy: hide online / last-seen from others
  // A host's own per-minute rates (minor units). null clears it back to the
  // platform default; a number must be within HOST_RATE_BOUNDS.
  audioRatePerMinuteMinor: hostRateField,
  videoRatePerMinuteMinor: hostRateField,
});
