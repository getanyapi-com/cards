import { describe, expect, it } from 'vitest';
import { normalizeDomain } from './domain';

describe('normalizeDomain', () => {
  it.each([
    ['stripe.com', 'stripe.com'],
    ['Stripe.com', 'stripe.com'],
    ['  STRIPE.COM  ', 'stripe.com'],
    ['https://www.stripe.com/pricing', 'stripe.com'],
    ['http://stripe.com', 'stripe.com'],
    ['stripe.com/', 'stripe.com'],
    ['www.stripe.com', 'stripe.com'],
    ['stripe.com.', 'stripe.com'],
    ['stripe.com?utm=x', 'stripe.com'],
    ['docs.stripe.com', 'docs.stripe.com'],
    ['xn--mnchen-3ya.de', 'xn--mnchen-3ya.de'],
    ['münchen.de', 'xn--mnchen-3ya.de'],
    ['sub.co.uk', 'sub.co.uk'],
  ])('%s -> %s', (input, expected) => {
    expect(normalizeDomain(input)).toBe(expected);
  });

  it.each([
    [''],
    ['   '],
    ['localhost'],
    ['stripe'],
    ['127.0.0.1'],
    ['1.2.3.4'],
    ['http://192.168.0.1/'],
    ['stripe.com:8080'],
    ['https://stripe.com:8080/x'],
    ['stri pe.com'],
    ['stripe .com'],
    ['user:pass@stripe.com'],
    ['me@stripe.com'],
    ['[::1]'],
    ['stripe..com'],
    ['-stripe.com'],
    ['stripe-.com'],
    ['stripe.c'],
    ['stripe.123'],
    ['<script>.com'],
  ])('rejects %s', (input) => {
    expect(normalizeDomain(input)).toBeNull();
  });
});
