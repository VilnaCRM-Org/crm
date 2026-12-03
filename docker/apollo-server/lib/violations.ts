import { GraphQLError } from 'graphql';

const LOCAL_PART = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+$/;
const DOMAIN_LABEL = /^(?:[a-zA-Z0-9]|[a-zA-Z0-9][a-zA-Z0-9-]{0,61}[a-zA-Z0-9])$/;

export const MAX_EMAIL_LENGTH = 254;

const everySegmentMatches = (value: string, segment: RegExp): boolean =>
  value.split('.').every((part) => segment.test(part));

export const isValidEmail = (email: string): boolean => {
  const at = email.lastIndexOf('@');
  return (
    at !== -1 &&
    LOCAL_PART.test(email.slice(0, at)) &&
    everySegmentMatches(email.slice(at + 1), DOMAIN_LABEL)
  );
};

export const TAKEN_EMAIL_CODE = 'EMAIL_ALREADY_REGISTERED';

export const rejectFieldViolation = (property: string, reason: string, code?: string): never => {
  throw new GraphQLError(`${property}: ${reason}`, {
    extensions: {
      code: 'VALIDATION_FAILED',
      status: 422,
      violations: [{ path: property, message: reason, ...(code === undefined ? {} : { code }) }],
    },
  });
};
