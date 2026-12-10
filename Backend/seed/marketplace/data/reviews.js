const titlesByRating = {
  5: [
    'Exactly what I hoped for',
    'Worth the wait',
    'A very good buy',
    'Better than expected',
    'Would order again',
    'Really pleased with this',
  ],
  4: [
    'Good, with one small caveat',
    'Happy with the purchase',
    'Solid everyday choice',
    'Nearly perfect',
    'Does the job well',
    'Recommended with a note',
  ],
  3: [
    'Fine, but not remarkable',
    'Mixed feelings',
    'Does what it says',
    'Okay for the price',
    'A few things to improve',
    'Acceptable, not special',
  ],
  2: [
    'Not quite as described',
    'Disappointing quality',
    'Needs improvement',
    'Expected more',
    'Would not reorder',
    'A frustrating experience',
  ],
  1: [
    'Would not recommend',
    'Arrived in poor condition',
    'Not worth it',
    'A bad first impression',
    'Missed the mark',
    'Save your money',
  ],
};

const openers = {
  5: [
    'This arrived well packed and looked even better in person.',
    'I have used it for a couple of weeks now and it has been excellent.',
    'The quality is obvious as soon as you open the box.',
    'I bought this after comparing a few options and I am glad I did.',
    'It has become the thing I reach for most often.',
    'The seller clearly takes care with packing and dispatch.',
  ],
  4: [
    'Overall this is a good purchase and I am keeping it.',
    'It does most of what I wanted, with one small compromise.',
    'The product feels well made for the price.',
    'Delivery was quick and the item matched the photos.',
    'I would recommend it, provided you check the size or specification first.',
    'A dependable choice if you are not chasing perfection.',
  ],
  3: [
    'It is fine. Nothing has gone wrong, but nothing stands out either.',
    'The product works as advertised, though the finish is ordinary.',
    'I have mixed feelings after using it for a few days.',
    'For the price it is acceptable, but I would not call it a favourite.',
    'Delivery was on time; the product itself is average.',
    'It does the basic job and that is about it.',
  ],
  2: [
    'I wanted to like this more than I did.',
    'The photos promised more than the product delivered.',
    'There are a few basic quality issues I could not ignore.',
    'It works, but only just, and I would hesitate to buy again.',
    'The product arrived on time but the condition was not what I expected.',
    'A disappointing buy for the money.',
  ],
  1: [
    'This did not work out and I have requested a return.',
    'The item arrived damaged and was not usable as received.',
    'Nothing about this matched the description closely enough.',
    'I would not recommend this to anyone at this price.',
    'The whole experience was frustrating from delivery to first use.',
    'I had to stop using it within a day.',
  ],
};

const closers = {
  5: [
    'I would happily order from this seller again.',
    'Five stars from me.',
    'This is staying in regular rotation.',
    'A small purchase that made a real difference.',
    'The packaging was thoughtful too.',
    'Exactly the kind of thing I hoped this marketplace would stock.',
  ],
  4: [
    'A small improvement would make it five stars.',
    'Still a good buy overall.',
    'I would recommend it to a friend with the caveat above.',
    'Happy enough to keep it.',
    'Good value for what I paid.',
    'I will consider this seller again.',
  ],
  3: [
    'Three stars feels fair.',
    'I will use it, but I am not excited about it.',
    'Consider it only if the price is right.',
    'Not bad, not great.',
    'The seller was responsive, at least.',
    'It is a compromise buy.',
  ],
  2: [
    'I expected better at this price.',
    'Two stars because it technically works.',
    'I would look at other options first.',
    'The seller could improve the quality check.',
    'It is going into the cupboard, not daily use.',
    'Not a purchase I would repeat.',
  ],
  1: [
    'I am waiting on the return to be completed.',
    'Please check the item before dispatch.',
    'One star is the honest rating here.',
    'I would avoid this listing for now.',
    'A refund is the only fair outcome.',
    'I hope the seller fixes this batch.',
  ],
};

const categoryDetails = {
  electronics: {
    positive: [
      'The battery held up through a full workday and the screen is bright without being harsh.',
      'Setup took minutes and everything from the charger to the documentation was in the box.',
      'It handles my daily apps and video calls without getting warm.',
      'The device feels solid, and the refurbished condition was better than I expected.',
    ],
    neutral: [
      'The performance is fine for browsing and calls, though heavier apps take a moment.',
      'It arrived with a small scuff on the body that was not obvious in the photos.',
      'The battery is adequate, not exceptional, and the charger is basic.',
      'It does the basics well but feels a generation behind newer models.',
    ],
    negative: [
      'The battery drains faster than described and the device gets warm during calls.',
      'The screen had a faint mark out of the box and the charger felt loose.',
      'It struggled with the apps I bought it for, which was disappointing.',
      'The condition did not match the listing and the seller’s first response was slow.',
    ],
  },
  'mobile-audio': {
    positive: [
      'Pairing was instant and the sound is clear for calls, podcasts and music.',
      'The build feels better than the price suggests, and the cable connections are snug.',
      'Battery life has been reliable and the case is easy to carry.',
      'It solved exactly the charging problem I bought it for.',
    ],
    neutral: [
      'The sound is fine for casual listening, though bass-heavy tracks get muddy.',
      'It works with my phone but the app support is limited.',
      'The cable is shorter than I expected and the finish attracts fingerprints.',
      'Good enough for a desk, less convincing on a commute.',
    ],
    negative: [
      'One earbud kept cutting out and the reset steps did not fix it.',
      'The charging case stopped connecting after a week.',
      'The fit is uncomfortable for longer sessions and the cable feels flimsy.',
      'It arrived with a scratched shell and the seller asked for too many photos before agreeing to a replacement.',
    ],
  },
  'home-living': {
    positive: [
      'The finish is lovely in person and the proportions work well in a small room.',
      'It feels solid, was packed carefully and needed almost no assembly.',
      'The material has a nice weight and the colour matches the listing.',
      'It has settled into daily use without any wobble or squeak.',
    ],
    neutral: [
      'The piece is attractive, though the finish has a few uneven patches.',
      'It is smaller than I imagined, so measure before ordering.',
      'Assembly was manageable but the instructions were thin.',
      'The colour is slightly warmer than the photo, which works in my room but may not in yours.',
    ],
    negative: [
      'It arrived with a chipped edge and the packaging had clearly been compressed.',
      'The joints felt loose within a week and the seller’s replacement process was slow.',
      'The finish marks easily and does not look like the listing.',
      'One part was missing, which turned a simple assembly into a long exchange.',
    ],
  },
  'kitchen-grocery': {
    positive: [
      'The pack arrived sealed and fresh, with a clear date printed on it.',
      'It has become part of my weekly cooking and the quality has been consistent.',
      'The tool feels sturdy in the hand and cleans up easily.',
      'Good quantity for the price and packed better than my local delivery.',
    ],
    neutral: [
      'The quality is fine but the pack was smaller than I expected.',
      'It works for basic cooking, though the finish is not premium.',
      'Delivery was quick; the product itself is ordinary.',
      'The item is useful but the packaging could be less wasteful.',
    ],
    negative: [
      'The pack was damaged and some of the contents had spilled.',
      'It did not taste or perform like the description suggested.',
      'The tool started wobbling after a few washes.',
      'I had to throw part of it away, which was frustrating.',
    ],
  },
  'beauty-fragrance': {
    positive: [
      'The texture is comfortable, absorbed quickly and did not irritate my skin.',
      'The fragrance settles nicely after a few minutes and lasts through the day.',
      'The shade looked close to the photos and applied evenly.',
      'The packaging was sealed and arrived without any leaks.',
    ],
    neutral: [
      'The product is pleasant, though the fragrance fades faster than I hoped.',
      'It works for everyday use but the finish is not quite my style.',
      'The texture is a little heavier than expected for my skin.',
      'Good enough, but I would not repurchase at full price.',
    ],
    negative: [
      'The pump was broken and product leaked inside the box.',
      'It irritated my skin after two uses, so I stopped.',
      'The shade was very different from the listing photos.',
      'The scent disappeared within an hour, which was disappointing for the price.',
    ],
  },
  'fashion-accessories': {
    positive: [
      'The fabric feels substantial and the fit was true to the size chart.',
      'The colour is close to the photos and the stitching is neat.',
      'It has already become a regular part of my week.',
      'The accessory feels well finished and the packaging protected it nicely.',
    ],
    neutral: [
      'The fit is slightly off from the chart, so size up if you are between sizes.',
      'The colour is a little different in daylight, though still wearable.',
      'The material is lighter than I expected for the price.',
      'It looks good but needs careful handling.',
    ],
    negative: [
      'The size was significantly smaller than the chart suggested.',
      'The stitching came loose after one wear and the fabric creased badly.',
      'The colour was much darker than the listing and the finish felt cheap.',
      'It arrived without tags and smelled strongly of storage.',
    ],
  },
  footwear: {
    positive: [
      'The fit was true to size and comfortable from the first walk.',
      'The sole has good grip and the upper has held its shape.',
      'They look better in person and the box arrived undamaged.',
      'A solid everyday pair with no break-in trouble.',
    ],
    neutral: [
      'The length is right but the width runs narrow, so consider sizing up.',
      'Comfortable for short walks, less so after a full day.',
      'The colour is slightly different from the photo but still usable.',
      'Good enough for the price, though the insole is basic.',
    ],
    negative: [
      'The pair arrived with scuffed soles and looked worn.',
      'The sizing was off by a full size and the return process took time.',
      'The sole started separating within two weeks.',
      'They were uncomfortable from the first wear and caused blisters.',
    ],
  },
  'sports-auto': {
    positive: [
      'The build quality is solid and it has handled regular weekend use well.',
      'It arrived as described, with the accessories and paperwork mentioned in the listing.',
      'The grip and finish are good, and the size is right for my needs.',
      'The seller answered my questions before dispatch and the packing was serious.',
    ],
    neutral: [
      'It does the job, though the finish is more utilitarian than the photos suggest.',
      'The item is heavier than expected and takes up more space than I planned.',
      'Performance is fine at the entry level, not competition grade.',
      'The documentation could be clearer for first-time use.',
    ],
    negative: [
      'It arrived with a damaged part and the replacement took too long.',
      'The condition did not match the inspection notes shared before purchase.',
      'The item felt unstable in use and I stopped using it.',
      'Communication after delivery was slow when I raised the issue.',
    ],
  },
};

const repliesByStyle = {
  warm: {
    positive: [
      'Thank you for the kind note — it means a lot to our small team. Enjoy {title}!',
      'We are so glad this worked out. Thank you for taking the time to write.',
      'This made our day. Do reach out if you need anything else from {store}.',
    ],
    negative: [
      'I am sorry this was not the experience you expected. We have messaged you with options and will make it right.',
      'Thank you for flagging this. We are checking the batch and have sent you a return or replacement option.',
      'That is not the standard we want. Please check your inbox — we would like to resolve this personally.',
    ],
  },
  precise: {
    positive: [
      'Thanks for the detailed feedback. We have noted it against the listing and are glad the unit is performing well.',
      'Appreciated. If you notice anything unusual during the warranty period, contact us with the order number.',
      'Thank you. We test every dispatch and your note helps us keep the checks honest.',
    ],
    negative: [
      'We have logged the issue and sent troubleshooting and replacement options to your email. Please reply there with the order number.',
      'Sorry about this. Our team will inspect the batch and arrange a resolution through the order page.',
      'This should not have passed dispatch. We have opened a case and will follow up with a concrete fix.',
    ],
  },
  practical: {
    positive: [
      'Thanks for the review. Glad it is earning its place in daily use.',
      'Good to hear. Keep the packaging for a few days in case anything needs a swap.',
      'Thank you — we will pass this on to the packing team.',
    ],
    negative: [
      'Sorry about the trouble. Message us through the order with a photo and we will sort out a replacement or refund.',
      'That is not acceptable. We have sent return instructions and will check the stock batch.',
      'Thanks for telling us. We are reviewing the packing process and will follow up on your order.',
    ],
  },
  stylist: {
    positive: [
      'Thank you! We are glad the fit and colour worked for you. Tag us if you style it — we love seeing pieces in the wild.',
      'Lovely to hear. We photograph everything in daylight, so this is good feedback for the team.',
      'Thanks for the note. If you need a size comparison for another piece, just ask.',
    ],
    negative: [
      'We are sorry the fit missed. We have sent size guidance and return options through your order.',
      'That is frustrating — please check your messages. We will help with an exchange or refund.',
      'Thank you for the honest note. We are reviewing the measurements on this listing.',
    ],
  },
  technical: {
    positive: [
      'Thanks for the detailed feedback. We have recorded it against the listing and are glad it is performing as expected.',
      'Appreciated. If you need the inspection or service notes for this unit, message us with the order number.',
      'Thank you. We will keep the dispatch check on this batch.',
    ],
    negative: [
      'Sorry about this. We have opened a case and sent the return or inspection steps to your email.',
      'That does not meet our dispatch standard. Our team will review the unit and follow up with a resolution.',
      'Thanks for flagging it. Please share the order number and photos through the order page so we can act quickly.',
    ],
  },
};

module.exports = {
  titlesByRating,
  openers,
  closers,
  categoryDetails,
  repliesByStyle,
};
