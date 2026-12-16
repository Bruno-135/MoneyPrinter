import { describe, expect, it } from 'vitest';
import { googleMapsUrl } from '@/lib/places/links';
import { cnpjDoLead, origemDoLead } from './origem';

describe('origemDoLead', () => {
  it('reconhece os leads da Base CNPJ e os do Google', () => {
    expect(origemDoLead('cnpj:12345678000199')).toBe('receita');
    expect(origemDoLead('ChIJN1t_tDeuEmsRUsoyG83frY4')).toBe('google');
    expect(origemDoLead(null)).toBe('google');
  });

  it('tira o CNPJ só dos leads da Receita', () => {
    expect(cnpjDoLead('cnpj:12345678000199')).toBe('12345678000199');
    expect(cnpjDoLead('ChIJN1t_tDeuEmsRUsoyG83frY4')).toBeNull();
  });
});

describe('googleMapsUrl com um lead da Receita', () => {
  it('não manda o cnpj como place id do Google', () => {
    const url = googleMapsUrl({ googlePlaceId: 'cnpj:12345678000199', name: 'Pet Feliz', address: 'Campinas - SP' });
    expect(url).not.toContain('query_place_id');
    expect(url).toContain('Pet+Feliz');
  });
});
