import { describe, expect, it } from 'vitest';
import { numeroDoFormulario } from './whatsapp';

describe('numeroDoFormulario', () => {
  it('telemóveis de Portugal, com ou sem indicativo', () => {
    expect(numeroDoFormulario('912 345 678')).toBe('351912345678');
    expect(numeroDoFormulario('+351 936-111-222')).toBe('351936111222');
    expect(numeroDoFormulario('00351 961234567')).toBe('351961234567');
  });

  it('celulares do Brasil, com ou sem +55', () => {
    expect(numeroDoFormulario('(11) 91234-5678')).toBe('5511912345678');
    expect(numeroDoFormulario('+55 21 98765 4321')).toBe('5521987654321');
  });

  it('email, fixos e lixo não servem', () => {
    expect(numeroDoFormulario('ana@exemplo.pt')).toBeNull();
    expect(numeroDoFormulario('213 456 789')).toBeNull(); // fixo de Lisboa
    expect(numeroDoFormulario('(11) 3456-7890')).toBeNull(); // fixo de São Paulo
    expect(numeroDoFormulario('ligue-me')).toBeNull();
  });
});
