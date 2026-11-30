const pluralWord = (word: string): string => {
  const lower = word.toLowerCase();
  if (lower === 'ruby') return 'Rubies';
  if (lower === 'sapphire') return 'Sapphires';
  if (lower === 'emerald') return 'Emeralds';
  if (lower === 'diamond') return 'Diamonds';
  if (lower === 'moissanite') return 'Moissanites';
  if (lower === 'onyx') return 'Onyxes';
  if (lower.endsWith('y') && !/[aeiou]y$/i.test(word)) return `${word.slice(0, -1)}ies`;
  if (/s$/i.test(word)) return word;
  return `${word}s`;
};

/** Pluralise the last word of a stone name: "Pigeon Blood Ruby" → "Pigeon Blood Rubies". */
export const pluralizeStone = (name: string, count: number): string => {
  if (count === 1) return name;
  const parts = name.trim().split(/\s+/);
  const last = parts.pop() ?? name;
  return [...parts, pluralWord(last)].join(' ');
};
