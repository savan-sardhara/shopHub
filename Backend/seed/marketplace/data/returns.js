const reasonsByCategory = {
  electronics: [
    { reason: 'Battery not as described', comment: 'The battery drops below 20% in under three hours of light use.' },
    { reason: 'Display issue', comment: 'There is a faint line near the edge of the screen that was not visible in the photos.' },
    { reason: 'Changed my mind', comment: 'I ordered the wrong storage variant and would prefer to return it unopened.' },
    { reason: 'Device runs hot', comment: 'It becomes uncomfortably warm during video calls.' },
  ],
  'mobile-audio': [
    { reason: 'One side not working', comment: 'The left earbud cuts out whenever I move.' },
    { reason: 'Charging fault', comment: 'The case charges the earbuds only when the cable is held at an angle.' },
    { reason: 'Not compatible', comment: 'It does not work reliably with my phone model as the listing suggested.' },
    { reason: 'Changed my mind', comment: 'I found a better fit for my desk setup and have not opened this.' },
  ],
  'home-living': [
    { reason: 'Arrived damaged', comment: 'One corner of the piece is chipped and the packaging was crushed.' },
    { reason: 'Missing part', comment: 'The assembly pack is short of two screws and one bracket.' },
    { reason: 'Colour differs from photos', comment: 'The finish is much warmer than the listing photo and does not suit the room.' },
    { reason: 'Changed my mind', comment: 'It is larger than I measured and will not fit the space.' },
  ],
  'kitchen-grocery': [
    { reason: 'Pack damaged in transit', comment: 'The seal was broken and some of the contents spilled into the box.' },
    { reason: 'Quality not as expected', comment: 'The produce was soft on arrival and not usable.' },
    { reason: 'Wrong item sent', comment: 'The pack I received is a different variant from the one ordered.' },
    { reason: 'Changed my mind', comment: 'I ordered more than I needed and the pack is unopened.' },
  ],
  'beauty-fragrance': [
    { reason: 'Leaked in transit', comment: 'The pump was loose and product had leaked inside the box.' },
    { reason: 'Skin irritation', comment: 'I patch-tested it and developed redness, so I stopped after two uses.' },
    { reason: 'Shade differs from photos', comment: 'The colour is much darker than the listing shows.' },
    { reason: 'Changed my mind', comment: 'The seal is intact but the fragrance is not for me.' },
  ],
  'fashion-accessories': [
    { reason: 'Size does not fit', comment: 'The measurements are smaller than the size chart by about two centimetres.' },
    { reason: 'Colour differs from photos', comment: 'The fabric is noticeably darker in daylight than the listing.' },
    { reason: 'Damaged stitching', comment: 'The seam on one side came loose after a single wear.' },
    { reason: 'Changed my mind', comment: 'The style is not right for me; tags are still attached.' },
  ],
  footwear: [
    { reason: 'Size does not fit', comment: 'The pair runs a full size small and is too tight at the toe.' },
    { reason: 'Arrived worn', comment: 'There are scuff marks on the soles and creases on the upper.' },
    { reason: 'Sole separation', comment: 'The sole started peeling away from the upper within two weeks.' },
    { reason: 'Changed my mind', comment: 'I ordered two sizes and am keeping the other pair.' },
  ],
  'sports-auto': [
    { reason: 'Arrived damaged', comment: 'The outer casing is cracked and the item cannot be used safely.' },
    { reason: 'Condition differs from listing', comment: 'The inspection notes did not mention the scratches visible on arrival.' },
    { reason: 'Missing accessory', comment: 'The pump or fitting listed in the box contents was not included.' },
    { reason: 'Changed my mind', comment: 'The item is heavier than I expected and I have not used it outdoors.' },
  ],
};

const sellerNotes = {
  approved: [
    'Inspection confirmed the issue. Return approved — please keep the original packaging for pickup.',
    'We have reviewed the photos and agree this should not have shipped. Approved for return.',
    'Approved. Our courier will collect the item and we will process the refund after the condition check.',
    'The issue is consistent with a transit fault. Return approved with our apologies.',
  ],
  rejected: [
    'The item shows signs of use beyond a normal inspection, so we cannot accept this return.',
    'The return window has passed for this order. We can still help with the manufacturer warranty.',
    'The photos do not show a fault covered by the return policy. Please contact us for troubleshooting.',
    'This was a sealed consumable and the seal is broken, so the return cannot be accepted.',
  ],
  refunded: [
    'Return received in the expected condition. Refund has been issued to the original payment method.',
    'Condition check complete. The refund has been processed and should reflect in 3–5 working days.',
    'We received the parcel and have released the refund. Thank you for your patience.',
    'Refund processed after inspection. We are sorry the product did not work out.',
  ],
};

const customerCancelReasons = [
  'Ordered the wrong variant by mistake.',
  'Found a better option locally and no longer need this.',
  'Delivery estimate changed and the order is now too late.',
  'I chose the wrong address and would rather reorder.',
  'Changed my mind before dispatch.',
];

module.exports = { reasonsByCategory, sellerNotes, customerCancelReasons };
