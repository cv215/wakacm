import { describe, expect, it } from 'vitest';
import { taxiLink } from './taxi';

describe('taxiLink', () => {
  it('met la destination et le départ dans le lien Ouimoon', () => {
    const url = new URL(taxiLink({ label: 'Akwa Palace Hotel, Akwa', point: { lat: 4.0511, lon: 9.6953 } }, { lat: 4.0435, lon: 9.6966 }));
    expect(url.origin).toBe('https://ouimoon.com');
    expect(url.searchParams.get('source')).toBe('mywakacm');
    expect(url.searchParams.get('dest_name')).toBe('Akwa Palace Hotel, Akwa');
    expect(url.searchParams.get('dest_lat')).toBe('4.051100');
    expect(url.searchParams.get('dest_lon')).toBe('9.695300');
    expect(url.searchParams.get('from_lat')).toBe('4.043500');
  });

  it('se passe du départ quand il est inconnu', () => {
    const url = new URL(taxiLink({ label: 'Marché Central', point: { lat: 3.86, lon: 11.51 } }));
    expect(url.searchParams.has('from_lat')).toBe(false);
  });
});
