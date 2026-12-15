// Fake listings so you can try the whole bot before setting up any accounts.

const BASES = {
  'nintendo switch oled console': 265,
  'apple airpods pro 2nd generation': 150,
  'kitchenaid artisan stand mixer': 230,
};

const rand = (min, max) => min + Math.random() * (max - min);

export function demoSource() {
  return {
    name: 'Demo',
    async findCheap(entry) {
      const base = BASES[entry.query.toLowerCase()] ?? entry.maxBuyPrice * 1.6;
      const n = 3 + Math.floor(Math.random() * 4);
      return Array.from({ length: n }, (_, i) => {
        const price = Math.round(rand(base * 0.35, Math.min(entry.maxBuyPrice, base * 0.9)));
        return {
          id: `demo:${entry.query}:${Date.now()}:${i}`,
          source: 'Demo',
          title: `${entry.query}${Math.random() < 0.2 ? ' - for parts' : ''} (demo listing)`,
          price,
          shipping: Math.random() < 0.5 ? 0 : Math.round(rand(5, 15)),
          condition: 'Used',
          url: '#',
          image: '',
        };
      });
    },
    async comps(entry) {
      const base = BASES[entry.query.toLowerCase()] ?? entry.maxBuyPrice * 1.6;
      return Array.from({ length: 30 }, (_, i) => ({
        title: entry.query, price: Math.round(rand(base * 0.85, base * 1.2)) + (i === 0 ? 400 : 0),
      }));
    },
  };
}
