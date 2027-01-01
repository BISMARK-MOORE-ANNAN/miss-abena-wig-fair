/* Fallback catalogue for static previews. The Node server uses data/products.json. */
window.WIG_PRODUCTS = [
  { id: 'straight-hair', name: 'Straight Hair', category: 'Wigs', type: 'Straight Styles', price: 350, image: 'images/products/catalogue-placeholder.svg', alt: 'Product photo coming soon for Straight Hair', description: 'A sleek straight wig style.', options: [], featured: true },
  {
    id: 'bounce-hair', name: 'Bounce Hair', category: 'Wigs', type: 'Bounce Styles', price: 350,
    image: 'images/products/bounce-hair-073334.jpeg',
    images: [
      { src: 'images/products/bounce-hair-073334.jpeg', label: 'Blonde wigs on mannequins', alt: 'Two long blonde wigs displayed on mannequins' },
      { src: 'images/products/bounce-hair-073335.jpeg', label: 'Customer-supplied wig collage', alt: 'Customer-supplied collage showing several long wig styles' },
      { src: 'images/products/bounce-hair-073336.jpeg', label: 'Blonde wig display', alt: 'Long blonde wig displayed on a mannequin' }
    ],
    alt: 'Two long blonde wigs displayed on mannequins',
    description: 'A bouncy wig style with movement.', options: [], featured: true
  },
  { id: 'bone-straight-bulb', name: 'Bone Straight Bulb', category: 'Wigs', type: 'Straight Styles', price: 300, image: 'images/products/catalogue-placeholder.svg', alt: 'Product photo coming soon for Bone Straight Bulb', description: 'A bone-straight wig style.', options: [], featured: true },
  { id: 'frontal-pony-combo', name: 'Frontal Pony Combo', category: 'Wigs', type: 'Frontal & Ponytail Styles', price: 350, image: 'images/products/catalogue-placeholder.svg', alt: 'Product photo coming soon for Frontal Pony Combo', description: 'A frontal and ponytail combination style.', options: [], featured: true },
  { id: 'wet-curl-full-frontal', name: 'Wet Curl Full Frontal', category: 'Wigs', type: 'Curly Frontal Styles', price: 400, image: 'images/products/catalogue-placeholder.svg', alt: 'Product photo coming soon for Wet Curl Full Frontal', description: 'A wet-curl style with a full frontal.', options: [], featured: true },
  { id: 'wet-curls-closure', name: 'Wet Curls Closure', category: 'Wigs', type: 'Curly Closure Styles', price: 350, image: 'images/products/catalogue-placeholder.svg', alt: 'Product photo coming soon for Wet Curls Closure', description: 'A wet-curl style with a closure.', options: [], featured: true },
  { id: 'odowgu-bounce', name: 'Odowgu Bounce', category: 'Wigs', type: 'Bounce Styles', price: 350, image: 'images/products/catalogue-placeholder.svg', alt: 'Product photo coming soon for Odowgu Bounce', description: 'An Odowgu bounce wig style.', options: [], featured: true },
  { id: 'pixie-cut-human-hair', name: 'Pixie Cut Human Hair', category: 'Wigs', type: 'Pixie Styles', price: 350, image: 'images/products/catalogue-placeholder.svg', alt: 'Product photo coming soon for Pixie Cut Human Hair', description: 'A short pixie-cut wig style. Listed as human hair.', options: [], featured: true },
  { id: 'chioma', name: 'Chioma', category: 'Wigs', type: 'Other Styles', price: 250, image: 'images/products/catalogue-placeholder.svg', alt: 'Product photo coming soon for Chioma', description: 'Chioma wig style.', options: [], featured: true },
  {
    id: 'deep-wave', name: 'Deep Wave', category: 'Wigs',
    type: 'Curly Frontal Styles', types: ['Curly Frontal Styles', 'Curly Closure Styles'], price: 250,
    image: 'images/products/deep-wave-black-mannequin.jpg',
    images: [
      { src: 'images/products/deep-wave-black-mannequin.jpg', label: 'Black wig on mannequin', alt: 'Black deep-wave wig displayed on a mannequin' },
      { src: 'images/products/deep-wave-black-texture.jpg', label: 'Black wave texture', alt: 'Close-up of the black deep-wave hair texture' },
      { src: 'images/products/deep-wave-burgundy-copper.jpg', label: 'Burgundy and copper colors', alt: 'Burgundy and copper deep-wave wigs shown together' }
    ],
    alt: 'Black deep-wave wig displayed on a mannequin',
    description: 'A long, glossy deep-wave style. The supplied photos show black, burgundy, and copper colors; please confirm color availability before ordering.',
    options: ['Color options shown: black, burgundy, and copper'],
    details: { color: 'Black, burgundy, and copper' }, featured: true
  }
];
