import { HttpErrorResponse } from '@angular/common/http';
import { apiErrorMessage } from './api-error-message';

describe('apiErrorMessage', () => {
  it('uses the API message and falls back for non-HTTP errors', () => {
    expect(
      apiErrorMessage(
        new HttpErrorResponse({ error: { message: 'SKU already exists' } }),
        'Failed',
      ),
    ).toBe('SKU already exists');
    expect(apiErrorMessage(new Error('offline'), 'Failed')).toBe('Failed');
  });

  it('formats array and field-level validation messages', () => {
    expect(
      apiErrorMessage(
        new HttpErrorResponse({ error: ['Name is required', 'Invalid email'] }),
        'Failed',
      ),
    ).toBe('Name is required; Invalid email');
    expect(
      apiErrorMessage(
        new HttpErrorResponse({ error: { errors: { email: ['Invalid email'] } } }),
        'Failed',
      ),
    ).toBe('email: Invalid email');
  });
});
