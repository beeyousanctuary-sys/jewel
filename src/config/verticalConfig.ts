export type VerticalOption = { value: string; label: string; description?: string };

export const jwlrVerticalConfig = {
  pieceTypes: [
    { value: 'Engagement Ring', label: 'Engagement Ring' },
    { value: 'Wedding / Eternity Band', label: 'Wedding / Eternity Band' },
    { value: 'Custom Pendant / Necklace', label: 'Custom Pendant / Necklace' },
    { value: 'Custom Earrings', label: 'Custom Earrings' },
    { value: "Signet / Men's Band", label: "Signet / Men's Band" },
    { value: 'Heirloom Redesign', label: 'Heirloom Redesign' },
  ] satisfies VerticalOption[],
  settingStyles: [
    'Classic Solitaire', 'Cathedral', 'Hidden Halo', 'Full Halo', 'Three-Stone (Trilogy)',
    'Bezel-Set Modern', 'Vintage Milgrain / Art Deco', 'East-West Orientation', 'Twisted / Split Shank',
  ],
  metalAlloys: [
    '14K Yellow Gold', '14K White Gold (Rhodium-Plated)', '14K Rose Gold', '18K Yellow Gold',
    '18K White Gold', '18K Rose Gold', '950 Platinum', 'Recycled BC / Canadian Gold (+5%)',
  ],
  bandWidths: ['Delicate (1.5mm)', 'Classic (2.0mm)', 'Substantial (2.5mm+)', 'Wide / Signet (4.0mm+)'],
  finishes: ['High-Polish', 'Satin Brushed', 'Hammered'],
  stoneTypes: [
    'Canadian Natural Diamond (GIA / IGI)', 'Lab-Grown Diamond (IGI / GCAL)',
    'Montana / Australian Sapphire', 'Emerald', 'Ruby', 'Moissanite', 'No Center Stone (Band Only)',
  ],
  stoneShapes: ['Round Brilliant', 'Oval', 'Emerald Cut', 'Cushion', 'Pear', 'Marquise', 'Radiant', 'Princess', 'Asscher'],
  caratWeights: ['0.50 ct', '0.75 ct', '1.00 ct', '1.25 ct', '1.50 ct', '2.00 ct', '2.50 ct', '3.00+ ct'],
  sideStones: [
    { value: 'none', label: 'None — Smooth Plain Band' },
    { value: 'pave-half-band', label: 'Pavé Half-Band' },
    { value: 'pave-full-eternity', label: 'Pavé Full Eternity' },
    { value: 'baguette-pair', label: 'Tapered Baguette Pair (2 stones)' },
    { value: 'pear-pair', label: 'Pear Side Pair (2 stones)' },
    { value: 'hidden-halo', label: 'Hidden Under-Gallery Halo Only' },
  ] satisfies VerticalOption[],
  budgetTiers: [
    { value: 'essential', label: 'Under $2,500 CAD', min: 0, max: 2499 },
    { value: 'signature', label: '$2,500–$5,499 CAD', min: 2500, max: 5499 },
    { value: 'heirloom', label: '$5,500–$11,999 CAD', min: 5500, max: 11999 },
    { value: 'haute', label: '$12,000+ CAD', min: 12000, max: 100000 },
  ],
  municipalities: [
    'Greater Victoria / Saanich / Westshore', 'Nanaimo / Central Island', 'Courtenay / Comox',
    'Vancouver / Westside', 'North & West Vancouver', 'Burnaby / Tri-Cities', 'Richmond',
    'Surrey / Langley', 'Kelowna / Okanagan',
  ],
  timelines: ['Flexible (6–8+ weeks)', 'Specific Proposal / Event Date (4–6 weeks)', 'Rush (under 4 weeks)'],
} as const;

export type BudgetTierKey = (typeof jwlrVerticalConfig.budgetTiers)[number]['value'];
