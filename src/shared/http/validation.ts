import type { ZodError, ZodIssue } from 'zod';

export type FieldError = { pointer: string; code: string; message: string };

function pointer(path: PropertyKey[]) {
  return ('/' + path.map(key => String(key).replaceAll('~', '~0').replaceAll('/', '~1')).join('/')).slice(0, 250);
}

function missing(input: unknown, path: PropertyKey[]) {
  let value = input;
  for (const key of path) {
    if (!value || typeof value !== 'object' || !Object.hasOwn(value, key)) return true;
    value = (value as Record<PropertyKey, unknown>)[key];
  }
  return false;
}

const queryHints: Record<string, string> = {
  limit: 'Use an integer from 1 to 100.',
  cursor: 'Use the next_cursor from the previous page with the same filters.',
  is_available: 'Use true or false.',
  category_id: 'Use 1 to 50 distinct category UUIDs. Repeat category_id for multiple values.',
  min_price: 'Use a nonnegative integer in USD cents, at most 9007199254740991.',
  max_price: 'Use a nonnegative integer in USD cents, at most 9007199254740991.',
  created_from: 'Use an RFC 3339 timestamp with a time zone.',
  created_to: 'Use an RFC 3339 timestamp with a time zone.',
};

function message(issue: ZodIssue, query: boolean): string {
  const field = String(issue.path.at(-1));
  if (issue.code === 'custom') return issue.message === 'Invalid input' ? 'Supply at least one editable field.' : issue.message;
  if (query && Object.hasOwn(queryHints, field)) return queryHints[field]!;
  if (field === 'grant_type') return 'Use credentials or refresh_token.';
  if (issue.code === 'invalid_type') {
    const expected = issue.expected === 'int' ? 'integer' : issue.expected;
    return 'Expected ' + (/^[aeiou]/.test(expected) ? 'an ' : 'a ') + expected + '.';
  }
  if (issue.code === 'invalid_value') return 'Choose one of ' + issue.values.join(', ') + '.';
  if (issue.code === 'too_small' || issue.code === 'too_big') {
    const bound = issue.code === 'too_small' ? 'at least ' + issue.minimum : 'at most ' + issue.maximum;
    const singular = issue.code === 'too_small' ? issue.minimum === 1 : issue.maximum === 1;
    if (issue.origin === 'string') return 'Use ' + bound + (singular ? ' character.' : ' characters.');
    if (issue.origin === 'array') return 'Supply ' + bound + (singular ? ' item.' : ' items.');
    return 'Use a value of ' + bound + '.';
  }
  if (issue.code === 'invalid_key') return 'Use an attribute name of 1 to 80 characters.';
  if (issue.code === 'invalid_format') {
    if (issue.format === 'email') return 'Enter a valid email address.';
    if (issue.format === 'uuid') return 'Enter a valid UUID.';
    if (field === 'slug') return 'Use lowercase letters and digits separated by single hyphens.';
    if (field.endsWith('_color')) return 'Use a six-digit hex color such as #176B61.';
    if (issue.path.includes('images')) return 'Use a valid HTTPS image URL.';
    if (issue.format === 'regex') return 'Remove null characters.';
  }
  return 'Check the value and its format.';
}

export function fieldErrors(error: ZodError, input: unknown, query: boolean): FieldError[] {
  const fields: FieldError[] = [];
  for (const issue of error.issues) {
    const path = query ? ['query', ...issue.path] : issue.path;
    if (issue.code === 'unrecognized_keys') {
      for (const key of issue.keys.slice(0, 20)) {
        fields.push({ pointer: pointer([...path, key]), code: 'unknown-field',
          message: query ? 'Remove this unsupported query parameter.' : 'Remove this unknown or read-only field.' });
      }
    } else {
      const required = issue.path.length > 0 && missing(input, issue.path);
      fields.push({
        pointer: pointer(path), code: required ? 'required' : issue.code.replaceAll('_', '-'),
        message: required ? 'This field is required.' : message(issue, query),
      });
    }
    if (fields.length >= 20) break;
  }
  return fields.slice(0, 20);
}
