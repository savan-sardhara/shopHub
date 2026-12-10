module.exports = {
  heroProductId: 12,
  hero: {
    eyebrow: 'The ShopHub marketplace · Winter edit',
    title: 'Good things, from people who know them.',
    description:
      'Electronics, home, kitchen, beauty, fashion and more from eight independent Indian sellers — with clear pricing, honest reviews and a checkout that keeps the details straight.',
    primaryLabel: 'Shop new arrivals',
    primaryHref: '/shop?sort=newest',
    secondaryLabel: 'Browse departments',
    secondaryHref: '/shop',
  },
  sections: [
    {
      type: 'categories',
      visible: true,
      eyebrow: 'Eight departments',
      title: 'Start with what you need',
      description: 'Every department is stocked by a specialist seller, not an anonymous warehouse.',
    },
    {
      type: 'featured',
      visible: true,
      eyebrow: 'The weekly edit',
      title: 'Pieces customers keep coming back to',
      description: 'A rotating shelf of well-reviewed products across the marketplace.',
      limit: 8,
    },
    {
      type: 'promo',
      visible: true,
      eyebrow: 'Marketplace, not mall',
      title: 'Eight specialist sellers. One considered checkout.',
      description:
        'Each order is fulfilled by the seller who knows the product. Browse their stores, compare reviews and buy with a return policy that is stated up front.',
      ctaLabel: 'Explore the collection',
      ctaHref: '/shop',
      tone: 'forest',
    },
  ],
};
