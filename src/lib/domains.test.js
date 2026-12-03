import { describe, expect, it } from 'vitest';
import { groupDomains, filterDomains, suggestSubdomain, DNS_RECORD, productDomains } from './domains';

describe('groupDomains', () => {
  const list = [
    { id: 'store', domain: 'bebe.mdstore.top', isActive: true, scope: 'store' },
    { id: 'store2', domain: 'dove.mdstore.top', isActive: true, scope: 'store' },
    { id: 'custom-ok', domain: 'bebe.com', isActive: true, scope: 'store' },
    { id: 'custom-wait', domain: 'shop.dz', isActive: false, scope: 'store' },
    { id: 'lp-sub', domain: 'promo.mdstore.top', isActive: true, scope: 'landing_page', builderPageId: 'p1' },
    { id: 'lp-custom', domain: 'offer.bebe.com', isActive: true, scope: 'landing_page', builderPageId: 'p2' },
  ];
  it('three tabs: store links, custom domains (pending first), landing-page links', () => {
    const g = groupDomains(list);
    expect(g.store.map((d) => d.id)).toEqual(['store', 'store2']);
    expect(g.custom.map((d) => d.id)).toEqual(['custom-wait', 'custom-ok']);
    expect(g.pages.map((d) => d.id)).toEqual(['lp-sub', 'lp-custom']);
  });
});

describe('DNS_RECORD', () => {
  it('has the four fields the registrar asks for', () => {
    expect(DNS_RECORD).toEqual([['type', 'CNAME'], ['host', '@'], ['value', 'mdstore.top'], ['ttl', 'Auto']]);
  });
});

describe('filterDomains', () => {
  const list = [
    { id: 'a', domain: 'b4.mdstore.top', builderPageId: 'p1' },
    { id: 'b', domain: 'coussin.mdstore.top' },
    { id: 'c', domain: 'bebe-shop.com' },
  ];
  const pages = [{ id: 'p1', name: 'وسادة الرضيع' }];
  it('matches the domain or its landing page name, ignoring case and spaces', () => {
    expect(filterDomains(list, ' COUSSIN ', pages).map((d) => d.id)).toEqual(['b']);
    expect(filterDomains(list, 'وسادة', pages).map((d) => d.id)).toEqual(['a']);
    expect(filterDomains(list, '', pages)).toBe(list);
  });
});

describe('suggestSubdomain', () => {
  it('completes a bare name or a partly typed ending with .mdstore.top', () => {
    expect(suggestSubdomain('promo')).toBe('promo.mdstore.top');
    expect(suggestSubdomain(' Promo Shop ')).toBe('promo-shop.mdstore.top');
    expect(suggestSubdomain('https://promo')).toBe('promo.mdstore.top');
    expect(suggestSubdomain('promo.')).toBe('promo.mdstore.top');
    expect(suggestSubdomain('promo.mdst')).toBe('promo.mdstore.top');
  });
  it('no suggestion for a full domain, a finished subdomain or an empty field', () => {
    expect(suggestSubdomain('bebe.com')).toBeNull();
    expect(suggestSubdomain('promo.mdstore.top')).toBeNull();
    expect(suggestSubdomain('')).toBeNull();
    expect(suggestSubdomain('---')).toBeNull();
  });
});

describe('groupDomains — A/B test domains have their own tab', () => {
  it('a domain running an A/B test goes to "tests", not "pages"', () => {
    const g = groupDomains([
      { id: 'lp', domain: 'promo.mdstore.top', isActive: true, scope: 'landing_page', builderPageId: 'p1' },
      { id: 'ab', domain: 'test.mdstore.top', isActive: true, scope: 'landing_page', builderPageId: null, splitTestId: 't1' },
    ]);
    expect(g.pages.map((d) => d.id)).toEqual(['lp']);
    expect(g.tests.map((d) => d.id)).toEqual(['ab']);
  });
});

describe('product domains', () => {
  const list = [
    { id: 'sub', domain: 'bebe.mdstore.top', isActive: true, scope: 'store' },
    { id: 'free', domain: 'shoes.com', isActive: true, scope: 'store' },
    { id: 'lp', domain: 'promo.com', isActive: true, scope: 'landing_page', builderPageId: 'p1' },
    { id: 'ab', domain: 'ab.com', isActive: true, scope: 'landing_page', splitTestId: 's1' },
    { id: 'mine', domain: 'sac.com', isActive: true, scope: 'product', productId: 'P1' },
    { id: 'other', domain: 'robe.com', isActive: true, scope: 'product', productId: 'P2' },
  ];
  it('a domain showing one product sits in the pages tab', () => {
    expect(groupDomains(list).pages.map((d) => d.id)).toEqual(['lp', 'mine', 'other']);
    expect(groupDomains(list).custom.map((d) => d.id)).toEqual(['free']);
  });
  it('for a product: its linked domain, and the domains still showing the store (free to link)', () => {
    expect(productDomains(list, 'P1')).toEqual({ linked: list[4], free: [list[0], list[1]] });
    expect(productDomains(list, 'P3').linked).toBeNull();
  });
  it('the primary domain (the one Google indexes) is never offered', () => {
    const withPrimary = list.map((d) => (d.id === 'free' ? { ...d, isCanonical: true } : d));
    expect(productDomains(withPrimary, 'P1').free.map((d) => d.id)).toEqual(['sub']);
  });
});
