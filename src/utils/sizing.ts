export type SizingContext = { label: string; options: string[]; field: 'size' | 'chainLength' };

export function sizingFor(category: string): SizingContext {
  if (category === 'Ring') {
    return { label: 'Ring Size (US)', options: Array.from({ length: 17 }, (_, i) => (4 + i * 0.5).toFixed(1)), field: 'size' };
  }
  if (category === 'Pendant / Medallion') {
    return { label: 'Pendant Scale', options: ['Petite · 1.8cm', 'Classic · 2.5cm', 'Statement · 3.5cm'], field: 'size' };
  }
  if (category === 'Bracelet / Bangle') {
    return { label: 'Wrist Length', options: ['6.0"', '6.5"', '7.0"', '7.5"'], field: 'size' };
  }
  return { label: 'Chain Length', options: ['16"', '18"', '20"', '22"', '24"'], field: 'chainLength' };
}
