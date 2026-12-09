export interface ShowcaseDress {
  id: string;
  productId?: number | null;
  name: string;
  frontImage: string;
  backImage: string;
  price: number;
  salePrice?: number | null;
  compareAtPrice?: number | null;
  fabric: string;
  sizes: string[];
  description: string;
  isDefaultCenter?: boolean;
}

export const SHOWCASE_DRESSES: ShowcaseDress[] = [
  {
    id: 'kd-charcoal-sherwani-01',
    name: 'Nocturne Charcoal Tunic',
    frontImage: 'svg:garment:charcoal-front',
    backImage: 'svg:garment:charcoal-back',
    price: 16500,
    salePrice: 13800,
    compareAtPrice: 13800,
    fabric: 'Handwoven Wool-Blend Tweed',
    sizes: ['S', 'M', 'L', 'XL'],
    description:
      'Architectural high-collar evening tunic cut in brushed charcoal wool-silk with concealed horn buttons and deep side vents.',
  },
  {
    id: 'kd-espresso-waistcoat-02',
    name: 'Roast Espresso Layered Ensemble',
    frontImage: '/src/assets/images/dress_espresso_jacket_front_1796717378271.webp',
    backImage: 'svg:garment:espresso-back',
    price: 18900,
    salePrice: null,
    compareAtPrice: null,
    fabric: 'Pure Tropical Wool & Raw Cotton',
    sizes: ['S', 'M', 'L', 'XL'],
    description:
      'Tailored espresso waistcoat layered over an ecru mandarin-collar kurta, finished with hand-felled lapels and horn hardware.',
  },
  {
    id: 'kd-ivory-linen-03',
    name: 'Alabaster Washed Linen Kurta',
    frontImage: '/src/assets/images/dress_ivory_linen_front_1796717377202.webp',
    backImage: 'svg:garment:ivory-back',
    price: 9800,
    salePrice: 8200,
    compareAtPrice: 8200,
    fabric: '100% Washed European Flax Linen',
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    description:
      'Breathable long-line linen silhouette washed with studio enzymes for effortless drape through warm afternoons.',
  },
  {
    id: 'kd-champagne-silk-04',
    name: 'Zardozi Champagne Raw Silk Kurta',
    frontImage: '/src/assets/images/dress_champagne_silk_front_1796717376918.webp',
    backImage: '/src/assets/images/dress_champagne_silk_back_1796717376754.webp',
    price: 21500,
    salePrice: 18400,
    compareAtPrice: 18400,
    fabric: 'Pure Mulberry Raw Silk',
    sizes: ['XS', 'S', 'M', 'L'],
    description:
      'Luminous champagne raw silk embroidered along the collar and placket in fine tonal resham, tailored with a sculpted back keyhole.',
    isDefaultCenter: true,
  },
  {
    id: 'kd-olive-egyptian-05',
    name: 'Forest Olive Atelier Kurta',
    frontImage: '/src/assets/images/dress_olive_kurta_front_1796717377081.webp',
    backImage: 'svg:garment:olive-back',
    price: 11200,
    salePrice: null,
    compareAtPrice: null,
    fabric: 'Long-Staple Giza Egyptian Cotton',
    sizes: ['S', 'M', 'L', 'XL'],
    description:
      'Deep olive fine-count cotton featuring a clean V-notch band collar, matte stitchwork, and fluid knee-length tailoring.',
  },
  {
    id: 'kd-sandstone-kaftan-06',
    name: 'Dune Zari Organza Kaftan',
    frontImage: '/src/assets/images/dress_sandstone_kaftan_front_1796717378289.webp',
    backImage: 'svg:garment:sandstone-back',
    price: 17400,
    salePrice: 14900,
    compareAtPrice: 14900,
    fabric: 'Silk Organza with Tissue Lining',
    sizes: ['XS', 'S', 'M', 'L'],
    description:
      'Weightless sandstone organza kaftan trimmed with fine zari along the neckline, cuffs, and airy ankle-sweeping hem.',
  },
  {
    id: 'kd-slate-indigo-07',
    name: 'Indigo Loom Raw Cotton Dress',
    frontImage: 'svg:garment:slate-front',
    backImage: 'svg:garment:slate-back',
    price: 12400,
    salePrice: null,
    compareAtPrice: null,
    fabric: 'Hand-Spun Khaddar Cotton',
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    description:
      'Deep slate-indigo woven dress with pleated shoulder yoke, tonal topstitching, and relaxed drape designed for quiet evenings.',
  },
];
