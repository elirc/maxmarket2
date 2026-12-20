// Trading guidance shown on the Learn page and in the listing forms.
//
// Export shapes (the forms import `units` and `guides`, keep them stable):
//   units[cropKey]  = [{name, kg}]  common trade measures and their APPROXIMATE weight in kg. Every figure is
//                     a rough average: always show it as "about", and weigh before agreeing a price per kg.
//   guides[cropKey] = {summary, season, grading:[], storage:[], packaging:[], transport:[], buyersLookFor:[]}
//                     summary is one sentence; season is a short phrase; the lists are short practical points.
//   harvestMonths[cropKey] = [1..12]  main harvest / market-supply months, generalised across Nigeria's zones.
//   gettingStarted, safety, faq [{id,q,a}], glossary [{term,def}] (alphabetical).
//
// Guidance is general. Seasons, measures and practice vary between zones, markets and buyers.

export const units = {
  tomatoes: [
    {name:'Large raffia basket', kg:40},
    {name:'Plastic crate', kg:25},
    {name:'Paint bucket', kg:3}
  ],
  maize: [
    {name:'100 kg bag (dry grain)', kg:100},
    {name:'50 kg bag (dry grain)', kg:50},
    {name:'Mudu (dry grain)', kg:1.3}
  ],
  cassava: [
    {name:'Pickup load (roots)', kg:1000},
    {name:'Large sack (roots)', kg:80}
  ],
  plantain: [
    {name:'Bunch', kg:12},
    {name:'Hand (cluster of fingers)', kg:2},
    {name:'Finger', kg:0.3}
  ],
  peppers: [
    {name:'Large raffia basket', kg:25},
    {name:'Bag (fresh)', kg:30},
    {name:'Paint bucket', kg:2}
  ],
  onions: [
    {name:'Large sack', kg:100},
    {name:'Mesh bag', kg:25},
    {name:'Paint bucket', kg:3}
  ],
  yam: [
    {name:'Tuber (medium)', kg:2.5},
    {name:'Hundred tubers (medium)', kg:250},
    {name:'Pickup load', kg:1000}
  ],
  rice: [
    {name:'50 kg bag (milled)', kg:50},
    {name:'25 kg bag (milled)', kg:25},
    {name:'Mudu (milled)', kg:1.5}
  ],
  watermelon: [
    {name:'Melon (medium)', kg:6},
    {name:'Hundred melons (medium)', kg:600},
    {name:'Pickup load', kg:1000}
  ],
  beans: [
    {name:'100 kg bag', kg:100},
    {name:'50 kg bag', kg:50},
    {name:'Mudu', kg:1.3}
  ],
  groundnut: [
    {name:'100 kg bag (shelled kernels)', kg:100},
    {name:'50 kg bag (shelled kernels)', kg:50},
    {name:'Mudu (shelled kernels)', kg:1.2}
  ],
  sorghum: [
    {name:'100 kg bag', kg:100},
    {name:'50 kg bag', kg:50},
    {name:'Mudu', kg:1.3}
  ],
  millet: [
    {name:'100 kg bag', kg:100},
    {name:'50 kg bag', kg:50},
    {name:'Mudu', kg:1.3}
  ],
  soybeans: [
    {name:'100 kg bag', kg:100},
    {name:'50 kg bag', kg:50},
    {name:'Mudu', kg:1.2}
  ],
  ginger: [
    {name:'Bag of dried split ginger', kg:50},
    {name:'Bag of fresh rhizomes', kg:60},
    {name:'Paint bucket (fresh)', kg:2.5}
  ],
  okra: [
    {name:'Raffia basket (fresh)', kg:20},
    {name:'Sack (fresh)', kg:35},
    {name:'Paint bucket (fresh)', kg:1.5}
  ],
  sweetpotato: [
    {name:'Large sack', kg:80},
    {name:'Basket', kg:25},
    {name:'Pickup load', kg:1000}
  ],
  pineapple: [
    {name:'Fruit (medium)', kg:1.5},
    {name:'Hundred fruits (medium)', kg:150},
    {name:'Pickup load', kg:1000}
  ]
}

export const unitNote = 'Measures are not standard. Basket, bag and bucket sizes differ between markets, and how full or heaped they are changes the weight. The figures are rough averages: weigh a few units on a scale before agreeing a price per kg.'

export const guides = {
  tomatoes: {
    summary: 'Tomatoes bruise and spoil within days in the heat, so agree the buyer before you harvest and move them quickly.',
    season: 'Main supply from northern dry-season farms, roughly January to April; scarcer and dearer in the rainy season.',
    grading: [
      'Sort by ripeness: green-mature or just turning for long trips, fully red for same-day sale or processing.',
      'Keep cracked, split, soft or insect-damaged fruit apart. One rotten tomato spreads quickly to the rest.',
      'Grade by size where your buyer asks for it, and keep each container to one grade.'
    ],
    storage: [
      'Harvest in the cool of the morning and keep the fruit in shade from the moment it is picked.',
      'Do not wash before storage or transport. Wet fruit rots faster.',
      'Fully ripe tomatoes last only a few days at normal temperatures. Sell them first.'
    ],
    packaging: [
      'Stackable, ventilated plastic crates cause far less crushing than deep raffia baskets.',
      'If you use baskets, do not overfill or press the fruit down, and line rough edges with leaves or paper.',
      'Pack only dry, sorted fruit, one grade per container.'
    ],
    transport: [
      'Travel at night or early morning where it is safe, to avoid the heat of the day.',
      'Load crates so the weight rests on the crate walls, not on the fruit below.',
      'Keep the load covered from direct sun but open to air flow. Do not seal it under tarpaulin.'
    ],
    buyersLookFor: [
      'Firm, evenly coloured fruit with no cracks or soft spots.',
      'The ripeness they asked for: processors and sauce makers often want full red, retailers travelling far want firmer fruit.',
      'An honest count of rejects, agreed before the load is weighed.'
    ]
  },
  maize: {
    summary: 'Dry grain stores and travels well if it is properly dried and kept clean; fresh cobs must be sold within days.',
    season: 'Fresh cobs from about June in the south; dry grain mainly from September to November in the north.',
    grading: [
      'Separate fresh (green) maize for roasting and boiling from dry grain. They are different markets.',
      'For grain, remove broken, mouldy, discoloured and insect-damaged kernels, cob pieces, stones and dust.',
      'Keep white and yellow maize apart. Many buyers want one colour only.'
    ],
    storage: [
      'Dry grain thoroughly before bagging. Well-dried kernels are hard and crack when bitten rather than dent. Buyers expect well-dried grain and may test its moisture.',
      'Store bags on pallets or planks, off the floor and away from walls, in a dry, shaded and ventilated store.',
      'Airtight (hermetic) storage bags help keep weevils and borers under control without chemicals.',
      'Mouldy grain can carry aflatoxin, which is harmful. Never mix it into a good lot.'
    ],
    packaging: [
      'Use clean, dry bags that have not held fertiliser or chemicals.',
      'Fill bags to a consistent weight and say how full they are. Buyers compare bag weights.',
      'Pack fresh cobs in their husks in open sacks or baskets so they stay cool.'
    ],
    transport: [
      'Cover grain bags against rain. Wet bags can start to heat and go mouldy within days.',
      'Fresh cobs lose sweetness quickly: move them on the day of harvest where possible.',
      'Agree whether the price includes loading and offloading labour.'
    ],
    buyersLookFor: [
      'Dry, clean grain with few broken kernels and no musty smell.',
      'A single colour and a consistent bag weight.',
      'Feed mills and processors may test moisture and reject or discount wet or mouldy grain.'
    ]
  },
  cassava: {
    summary: 'Cassava roots start to spoil within a day or two of harvest, so harvest only when the buyer or processor is ready.',
    season: 'Harvested all year round; roots can stay in the ground until needed.',
    grading: [
      'Separate whole, firm roots from broken, cut or bruised ones, which spoil first.',
      'Remove rotten roots and any with dark streaks in the flesh.',
      'Processors buying for garri, flour or starch may ask for roots of a certain age or size.'
    ],
    storage: [
      'Fresh roots keep only a short time after harvest. The cut ends darken and rot quickly.',
      'Leave roots in the ground until a buyer has confirmed collection. This is the best way to store them.',
      'If roots must wait, keep them in shade and cover them, and sell them as soon as possible.'
    ],
    packaging: [
      'Large sacks or loose loading are common. Handle roots gently to avoid breaking them.',
      'Leave a short piece of stem on the root where possible, as it can slow spoilage at the top.',
      'Do not pack roots wet.'
    ],
    transport: [
      'Plan the truck for the same day as harvest. Delays cost money because roots lose quality quickly.',
      'Roots are heavy for their value, so transport is a big share of the cost. Price the trip before agreeing.',
      'Agree beforehand who pays for loading and whether roots are weighed at the farm or at the mill.'
    ],
    buyersLookFor: [
      'Freshly harvested roots, ideally reaching them within a day of harvest.',
      'Few broken or bruised roots and little soil.',
      'Processors may judge roots by how much starch or garri they yield.'
    ]
  },
  plantain: {
    summary: 'Plantain is usually sold green and mature by the bunch; it ripens on the way, so time the harvest to the buyer.',
    season: 'Available all year, with supply varying by area and season.',
    grading: [
      'Harvest when the fingers are full and rounded but still green, unless the buyer wants ripe fruit.',
      'Grade bunches by size and finger count. Buyers pay more for large, well-filled bunches.',
      'Keep bruised, split or over-ripe fingers apart.'
    ],
    storage: [
      'Keep bunches in shade and away from ripe fruit, which speeds ripening.',
      'Green plantain keeps for some days; once it starts to yellow it ripens quickly.',
      'Do not leave cut bunches lying in the sun.'
    ],
    packaging: [
      'Carry bunches by the stalk, not the fingers.',
      'Stand bunches upright or lay them on a soft layer of leaves. Do not throw or drop them.',
      'For hands or fingers, use baskets or crates instead of sacks to avoid bruising.'
    ],
    transport: [
      'Pack bunches closely so they do not knock together, but do not pile them so high that the bottom ones are crushed.',
      'Pad the truck bed with leaves or straw.',
      'Travel in the cool hours where possible: heat speeds ripening.'
    ],
    buyersLookFor: [
      'Full, green, unbruised fingers, or the ripeness they asked for.',
      'Large bunches with many fingers, especially for chips and other processing.',
      'Fruit that is free of black, sunken spots.'
    ]
  },
  peppers: {
    summary: 'Fresh peppers wilt and rot quickly in heat; keep them dry and ventilated, or dry them properly for a longer-lasting product.',
    season: 'Supply varies by zone and by irrigation: rain-fed and irrigated crops come in at different times of year. Prices often rise in the rainy season.',
    grading: [
      'Keep each type apart: scotch bonnet (ata rodo), bell pepper (tatashe) and chilli (sombo) are sold separately.',
      'Remove soft, wrinkled, sunscalded or diseased fruit.',
      'Sort by colour when the buyer asks for red only.'
    ],
    storage: [
      'Harvest when the fruit is dry, never after rain or with dew still on it.',
      'Keep fresh peppers in shade and spread out. Heaped, warm peppers rot from the middle.',
      'To dry peppers, spread them on clean tarpaulins or raised mats, not on bare ground or roadsides, and cover them from rain and dust.'
    ],
    packaging: [
      'Use ventilated baskets or crates for fresh peppers. Avoid plastic bags that trap heat and moisture.',
      'Do not press peppers down to fit more in. Crushed fruit spoils the whole basket.',
      'Store dried peppers in clean, dry sacks away from damp.'
    ],
    transport: [
      'Move fresh peppers on the day of harvest where you can.',
      'Shade the load but keep air moving through it.',
      'Do not stack heavy goods on pepper baskets.'
    ],
    buyersLookFor: [
      'Firm, glossy, evenly coloured fruit with the stalk attached.',
      'No mould, rot or sand.',
      'For dried peppers: fully dry, clean and free of stones and dust.'
    ]
  },
  onions: {
    summary: 'Well-cured onions store for weeks or months; poorly dried onions sprout and rot, so curing is the key step.',
    season: 'Main harvest from northern dry-season farms, roughly February to May; prices often rise later in the year.',
    grading: [
      'Grade by size and colour. Keep red and white onions apart.',
      'Remove bulbs that are soft, sprouting, split, or have thick necks that have not dried.',
      'Keep damaged bulbs out of stored lots. They rot and spread disease.'
    ],
    storage: [
      'Cure onions after lifting: dry them in shade or partial sun until the necks are tight and the outer skins are papery.',
      'Store in a dry, shaded and well-ventilated place, on raised racks or in thin layers rather than deep heaps.',
      'Check stored onions often and remove any that start to soften or sprout.'
    ],
    packaging: [
      'Use mesh or other breathable sacks so air can move around the bulbs.',
      'Pack only fully cured, dry bulbs.',
      'Say clearly how large your sacks are. Onion sack sizes vary a lot between markets.'
    ],
    transport: [
      'Keep sacks dry and ventilated. Wet onions start to rot within days.',
      'Do not let sacks sit in the sun at loading points.',
      'Long trips south are common, so agree transport and handover terms before loading.'
    ],
    buyersLookFor: [
      'Firm, dry, well-cured bulbs with tight necks and intact skins.',
      'Even size and the colour they asked for.',
      'No sprouting, mould or soft rot.'
    ]
  },
  yam: {
    summary: 'Whole, unbruised yam tubers store for months in a cool, airy barn, but every cut or bruise becomes a place for rot to start.',
    season: 'New yam from about July or August in many areas; main harvest into December; stored yam sold through the dry season.',
    grading: [
      'Grade tubers by size. Buyers often price large, medium and small tubers differently.',
      'Separate cut, bruised or broken tubers and sell them first.',
      'Keep different yam types apart, for example white and water yam.'
    ],
    storage: [
      'Dig carefully to avoid cutting or bruising the tubers.',
      'Let fresh tubers cure in shade for some days before storage so small wounds heal.',
      'Store in a shaded, ventilated barn or on racks, not in wet heaps on the ground.',
      'Do not wash tubers before storage.'
    ],
    packaging: [
      'Handle tubers one at a time. Never throw or drop them.',
      'Separate layers with dry grass or leaves in the truck or store.',
      'Trade is often counted by tuber or by hundreds: agree the size grade along with the count.'
    ],
    transport: [
      'Pad the truck bed and pack tubers so they do not roll and knock against each other.',
      'Avoid stacking so high that the bottom layers are crushed.',
      'Keep the load dry and shaded.'
    ],
    buyersLookFor: [
      'Firm, whole tubers with no cuts, soft spots, rot or insect damage.',
      'Even size within a lot.',
      'Tubers that have not started to sprout.'
    ]
  },
  rice: {
    summary: 'Buyers pay for clean, stone-free, evenly milled rice, so drying the paddy well and milling carefully matter as much as the harvest.',
    season: 'Main harvest roughly October to December; irrigated dry-season crops come in earlier in the year in some areas.',
    grading: [
      'Say whether you are selling paddy (unmilled) or milled rice, and whether it is parboiled.',
      'For milled rice, remove stones, sand, husk and discoloured grains. Fewer broken grains fetch a better price.',
      'Do not mix different varieties or batches. Mixed grain cooks unevenly.'
    ],
    storage: [
      'Dry paddy well before storage and milling. Mills expect well-dried paddy and may test its moisture.',
      'Dry on tarpaulins or clean concrete, not on roadsides, to keep out stones and dirt.',
      'Store bags on pallets in a dry, ventilated store, away from walls.'
    ],
    packaging: [
      'Use clean bags of a standard size such as 25 kg or 50 kg, and fill them fully.',
      'Sew or tie bags securely.',
      'Label bags with the variety and whether the rice is parboiled.'
    ],
    transport: [
      'Keep bags dry. Wet rice discolours and can go mouldy.',
      'Do not let bags be dragged across the ground, which tears them and adds dirt.',
      'Agree who pays for loading and offloading.'
    ],
    buyersLookFor: [
      'Stone-free, clean rice with few broken grains.',
      'Even grain size and colour, and no musty smell.',
      'Correctly filled, honestly labelled bags.'
    ]
  },
  watermelon: {
    summary: 'Watermelon is heavy and cracks easily; harvest ripe fruit carefully and pad the truck well.',
    season: 'Mainly a dry-season crop, roughly December to April, much of it from the north.',
    grading: [
      'Grade by size. Large melons usually fetch more each.',
      'Keep cracked, bruised or sunburnt fruit apart and sell it locally first.',
      'Check ripeness: a creamy-yellow ground spot and a dried tendril near the stem are common signs.'
    ],
    storage: [
      'Watermelon does not ripen further after harvest. Pick only ripe fruit.',
      'Keep fruit in shade and off hot ground.',
      'Whole melons keep for a week or more if they are not damaged.'
    ],
    packaging: [
      'Load melons loose, packed closely so they do not roll, with straw or grass between layers.',
      'Do not drop or throw melons when loading: internal cracks may not show on the outside.',
      'Smaller melons can be sold in sacks or nets.'
    ],
    transport: [
      'Pad the truck bed well with straw.',
      'Do not stack so high that the bottom layer splits.',
      'Long trips are common, so price transport before agreeing.'
    ],
    buyersLookFor: [
      'Ripe, sweet fruit with no cracks or soft patches.',
      'Even size within a load.',
      'Juice makers may want very ripe fruit; retailers want firm fruit that will last.'
    ]
  },
  beans: {
    summary: 'Dry beans (cowpeas) keep well if they are dry and protected from weevils; clean, weevil-free beans fetch the best price.',
    season: 'Main harvest roughly September to November in the north.',
    grading: [
      'Keep varieties apart. Brown beans, including the sweet "oloyin" type, and white beans are priced differently.',
      'Remove shrivelled, broken and holed (weevil-damaged) beans, stones and pod pieces.',
      'Even seed size and colour within a bag is valued.'
    ],
    storage: [
      'Dry the beans well before storage.',
      'Weevils (bruchids) are the main threat. Airtight (hermetic) bags stop them without chemicals.',
      'If you use any storage chemical, use only products approved for stored food and follow the label exactly. Never use chemicals that are not meant for food.',
      'Store off the floor in a dry, cool place.'
    ],
    packaging: [
      'Use clean, dry bags of a standard size.',
      'Keep each variety in its own bags and label them.',
      'Do not reuse bags that held fertiliser or chemicals.'
    ],
    transport: [
      'Keep bags dry and covered.',
      'Check that bags are sewn and undamaged before loading.',
      'Agree the bag weight and how it will be checked at handover.'
    ],
    buyersLookFor: [
      'Clean, dry beans with no weevil holes or live insects.',
      'One variety, even colour and size.',
      'No chemical smell. Buyers may reject beans that smell of storage chemicals.'
    ]
  },
  groundnut: {
    summary: 'Groundnuts must be dried quickly and kept dry, because damp or damaged nuts can grow moulds that produce aflatoxin.',
    season: 'Main harvest roughly August to October, mostly in the north.',
    grading: [
      'Say whether you are selling pods (unshelled) or kernels (shelled).',
      'Remove mouldy, shrivelled, broken and discoloured kernels. These are the main aflatoxin risk.',
      'Grade kernels by size where the buyer asks. Larger, even kernels usually sell better.'
    ],
    storage: [
      'Dry pods soon after lifting, off the ground on mats or racks, and turn them so they dry evenly.',
      'Store only well-dried nuts, in clean, dry bags off the floor.',
      'Pods keep better than shelled kernels. Shell close to the time of sale where you can.'
    ],
    packaging: [
      'Use clean, breathable bags.',
      'Do not mix old and new crop, or pods and kernels.',
      'Label bags with the type and whether they are shelled.'
    ],
    transport: [
      'Keep the load dry. Damp nuts can turn mouldy on the way.',
      'Handle kernels gently to avoid splitting.',
      'Agree how the buyer will check quality before you load.'
    ],
    buyersLookFor: [
      'Dry, clean nuts with no mould, a fresh smell and few broken or shrivelled kernels.',
      'Oil processors and exporters may test for aflatoxin and reject lots that fail.',
      'Even kernel size and colour.'
    ]
  },
  sorghum: {
    summary: 'Sorghum is sold as clean, dry threshed grain; buyers often care which colour you have and how clean it is.',
    season: 'Main harvest roughly October to December in the north.',
    grading: [
      'Keep red and white sorghum apart. They often go to different uses and buyers.',
      'Remove chaff, stones, sand and broken or mouldy grain after threshing.',
      'Brewers, maltsters and feed mills may set their own quality rules: ask before you sell.'
    ],
    storage: [
      'Harvest heads when the grain is hard, and dry them fully before threshing.',
      'Store dry grain in clean bags on pallets, in a dry, ventilated store.',
      'Check regularly for insects and damp.'
    ],
    packaging: [
      'Use clean bags of a standard size and fill them consistently.',
      'Keep each colour or variety in separate, labelled bags.',
      'Do not reuse bags that held chemicals or fertiliser.'
    ],
    transport: [
      'Cover bags against rain.',
      'Check bags for tears before loading.',
      'Agree whether weights are checked at the farm or on arrival.'
    ],
    buyersLookFor: [
      'Dry, clean, well-threshed grain with little chaff or sand.',
      'The colour they asked for, without mixing.',
      'No mould, musty smell or live insects.'
    ]
  },
  millet: {
    summary: 'Pearl millet (gero) is one of the earliest grains harvested in the north; clean, sand-free grain sells best.',
    season: 'Early grain of the northern rainy season, harvested roughly August to October.',
    grading: [
      'Thresh and winnow well to remove chaff, sand and stones. Sand is a common complaint from buyers.',
      'Remove mouldy or discoloured grain.',
      'Keep different types apart, for example early and late millet.'
    ],
    storage: [
      'Dry heads fully before threshing and grain fully before bagging.',
      'Many farmers store millet on the head and thresh close to sale. Heads keep well when dry.',
      'Store off the ground, protected from rain, rodents and birds.'
    ],
    packaging: [
      'Use clean bags of a standard size and fill them consistently.',
      'Label bags with the type.',
      'Keep the bags dry.'
    ],
    transport: [
      'Cover bags against rain.',
      'Check bags for tears; small grains leak easily.',
      'Agree how the weight will be checked at handover.'
    ],
    buyersLookFor: [
      'Clean grain with no sand or grit.',
      'Dry, evenly coloured grain with no musty smell.',
      'Consistent bag weights.'
    ]
  },
  soybeans: {
    summary: 'Soybeans are mostly sold to processors and feed mills, which pay for dry, clean beans with few splits and little foreign matter.',
    season: 'Main harvest roughly October to November.',
    grading: [
      'Remove pod pieces, stems, stones, sand and weed seeds.',
      'Keep split, shrivelled, mouldy or discoloured beans out of the lot.',
      'Ask your buyer about their quality checks before harvest. Processors often have clear rules.'
    ],
    storage: [
      'Harvest promptly once pods are dry and most leaves have dropped: dry pods can split open and drop the beans.',
      'Dry the beans well and store them in clean bags off the floor.',
      'Keep the store dry and check it for damp and insects.'
    ],
    packaging: [
      'Use clean bags of a standard size.',
      'Fill bags to a consistent weight.',
      'Do not mix old and new crop.'
    ],
    transport: [
      'Keep bags dry and covered.',
      'Over-dry beans split easily: load and offload gently.',
      'Agree whether weight and quality are checked at the farm or at the mill.'
    ],
    buyersLookFor: [
      'Dry, clean beans with little foreign matter.',
      'Few split or damaged beans.',
      'A steady supply. Processors value sellers who can deliver the agreed quantity on time.'
    ]
  },
  ginger: {
    summary: 'Ginger is sold fresh or as dried split ginger; drying it cleanly and fully adds value and lets it keep for months.',
    season: 'Harvest from late in the year into the dry season; widely grown in southern Kaduna.',
    grading: [
      'Say whether you are selling fresh rhizomes or dried (split) ginger.',
      'Separate plump, firm rhizomes from small, broken or damaged ones.',
      'For dried ginger, remove mouldy pieces and anything that is not fully dry.'
    ],
    storage: [
      'Fresh ginger keeps for a short time in a cool, shaded, airy place. Do not let it sit wet.',
      'To dry: wash, split or slice the rhizomes, then dry them on clean raised mats or tarpaulins, not on bare ground.',
      'Store dried ginger in clean, dry bags away from damp. Damp dried ginger goes mouldy.'
    ],
    packaging: [
      'Use clean, breathable sacks.',
      'Do not mix fresh and dried ginger, or different qualities.',
      'Keep dried ginger away from strong smells, which it can pick up.'
    ],
    transport: [
      'Keep the load dry and covered.',
      'Handle fresh ginger gently to avoid breaking the rhizomes.',
      'Agree how the buyer will check dryness and quality.'
    ],
    buyersLookFor: [
      'For dried ginger: fully dry, clean and free of mould, sand and stones, with a strong aroma.',
      'For fresh ginger: plump, firm rhizomes with no rot or sprouting.',
      'Export buyers may have stricter quality checks than local markets.'
    ]
  },
  okra: {
    summary: 'Okra pods toughen within days of setting and wilt within hours of picking, so pick young and sell fast.',
    season: 'Mainly a rainy-season crop, roughly June to September; available more widely where it is irrigated.',
    grading: [
      'Pick young, tender pods. Old pods become tough and fibrous and are hard to sell fresh.',
      'Remove bruised, damaged or over-grown pods.',
      'Keep dried okra as a separate product with its own buyers.'
    ],
    storage: [
      'Pick in the cool of the morning and keep the pods in shade.',
      'Fresh okra lasts only a short time: sell it the same day or the next.',
      'To dry okra, slice it and dry it on clean raised mats, covered from dust and rain.'
    ],
    packaging: [
      'Use small, ventilated baskets or crates. Pods bruise and blacken when crushed.',
      'Do not pack okra wet.',
      'Store dried okra in clean, dry bags.'
    ],
    transport: [
      'Move fresh okra quickly and keep it shaded.',
      'Do not stack heavy loads on okra.',
      'Short trips to nearby markets suit fresh okra best.'
    ],
    buyersLookFor: [
      'Young, tender, bright green pods with no dark marks.',
      'Even size.',
      'For dried okra: fully dry, clean and free of mould.'
    ]
  },
  sweetpotato: {
    summary: 'Sweet potato skin is thin and damages easily; careful digging and handling decide how long the roots keep.',
    season: 'Harvested roughly August to November from the rainy season crop; also from dry-season farms on wetlands.',
    grading: [
      'Grade by size and keep each variety apart, for example orange-fleshed and white-fleshed types.',
      'Remove roots that are cut, cracked, bruised or damaged by weevils.',
      'Very large or odd-shaped roots may sell for less at retail.'
    ],
    storage: [
      'Dig carefully to avoid breaking or skinning the roots.',
      'Leave fresh roots in shade for a few days before packing so small skin wounds can heal.',
      'Store in a cool, shaded and airy place. Damaged roots rot quickly.'
    ],
    packaging: [
      'Use baskets or sacks that are not overfilled.',
      'Do not throw or drop sacks.',
      'Keep damaged roots out of the sacks.'
    ],
    transport: [
      'Keep roots shaded and ventilated on the way.',
      'Avoid stacking sacks so high that the bottom ones are crushed.',
      'Move them soon after harvest unless they have been cured and stored.'
    ],
    buyersLookFor: [
      'Firm, unbroken roots with smooth, undamaged skin.',
      'The variety and flesh colour they asked for.',
      'No weevil holes, rot or sprouting.'
    ]
  },
  pineapple: {
    summary: 'Pineapples do not get sweeter after harvest, so pick at the ripeness the buyer wants and handle them gently.',
    season: 'Can be harvested in most months where farmers time flowering; supply varies by zone and by irrigation, with peaks and dips that differ between areas.',
    grading: [
      'Grade by size and ripeness. Agree the ripeness stage before harvest.',
      'Keep the crown on unless the buyer asks otherwise.',
      'Remove bruised, cracked, sunburnt or soft fruit.'
    ],
    storage: [
      'Pineapples do not keep long once ripe: sell them within days.',
      'Keep the fruit in shade and off hot ground.',
      'Do not stack fruit in deep heaps.'
    ],
    packaging: [
      'Load fruit in layers with grass or straw between them, or in crates for short trips.',
      'Handle fruit by the body, not the crown.',
      'Do not throw fruit when loading.'
    ],
    transport: [
      'Pad the truck bed and do not pile the fruit too high.',
      'Shade the load and keep air moving.',
      'Travel in the cool hours where possible.'
    ],
    buyersLookFor: [
      'Firm, sweet-smelling fruit with a fresh green crown.',
      'Even size and ripeness within the load.',
      'Juice makers may take riper fruit than retailers.'
    ]
  }
}

// Main harvest / market-supply months (1 = January), generalised across Nigeria. Crops harvested
// all year list every month.
export const harvestMonths = {
  tomatoes: [1,2,3,4],
  maize: [7,8,9,10,11],
  cassava: [1,2,3,4,5,6,7,8,9,10,11,12],
  plantain: [1,2,3,4,5,6,7,8,9,10,11,12],
  peppers: [10,11,12,1,2,3],
  onions: [2,3,4,5],
  yam: [8,9,10,11,12],
  rice: [10,11,12],
  watermelon: [12,1,2,3,4],
  beans: [9,10,11],
  groundnut: [8,9,10],
  sorghum: [10,11,12],
  millet: [8,9,10],
  soybeans: [10,11],
  ginger: [11,12,1,2],
  okra: [6,7,8,9],
  sweetpotato: [8,9,10,11],
  pineapple: [1,2,3,4,5,6,7,8,9,10,11,12]
}
export const calendarNote = 'Months are general. The timing differs between the north and the south, between rain-fed and irrigated farms, and from year to year with the rains. Ask growers and buyers in your area.'

export const gettingStarted = {
  sellers: [
    {title:'Check what buyers want', text:'Open Buyer requests on the Marketplace and filter by your crop and state. The Prices page shows what buyers are offering per kg.'},
    {title:'Offer to supply', text:'Open a request and send an offer for all or part of the quantity, at your price. For seller delivery, enter your own transport cost to see what you would keep.'},
    {title:'Or list your produce', text:'Choose List produce to post what you have, how much, your price per kg and whether the buyer collects or you deliver.'},
    {title:'Agree, then confirm directly', text:'When an offer is accepted, both phone numbers are shared. Call to confirm quality, weighing, payment and transport before anything moves.'}
  ],
  buyers: [
    {title:'Post a buyer request', text:'Say which crop you need, how much, your price per kg, where, and by when. Farmers can offer to supply part or all of it.'},
    {title:'Or browse available produce', text:'Open Available produce on the Marketplace and send an offer on a harvest you want.'},
    {title:'Compare and respond', text:'Under Offers → Received you can accept an offer, decline it, or send a counter-offer at a different price.'},
    {title:'Inspect before you pay', text:'Acceptance shares phone numbers. Check the produce and the weight yourself before paying in full.'}
  ]
}

export const safety = {
  intro: 'FarmLink helps buyers and sellers find each other. You agree the deal, the payment and the transport directly with the other person, so take the same care you would with any new trading partner.',
  buyers: [
    'Call the seller before you travel or pay anything. Confirm the crop, quantity, grade, location and collection date.',
    'Where you can, visit the farm or store, or send someone you trust to inspect the produce.',
    'Inspect the produce at handover: open a few bags or containers from different parts of the load, not just the top.',
    'Weigh on a scale you both agree on. Counts of bags or baskets are not a reliable weight.',
    'Pay in stages for large or first-time deals: a part payment once you have inspected the produce, the balance after weighing and loading.',
    'Prefer bank transfers to a named account over cash, so there is a record. Check the account name matches the person you are dealing with.',
    'Be careful with anyone who pushes you to pay in full before you have seen the produce, or who suddenly changes the account details.'
  ],
  sellers: [
    'Call the buyer before you harvest. Confirm the price per kg, quantity, grade, collection date and how they will pay.',
    'Do not release the produce until payment has actually arrived in your account. A screenshot or text message is not proof of payment.',
    'Agree in advance how the produce will be weighed and how rejects will be counted.',
    'For buyer pickup, agree who pays for loading. For seller delivery, agree the delivery point and who pays to offload.',
    'Be careful with buyers who offer a price far above the market, or who send a "payment" and ask for part of it back.',
    'Do not harvest perishable crops until collection is confirmed for a specific day.'
  ],
  both: [
    'Write down what you agreed (price, quantity, grade, dates, transport) and send it to the other person by text or WhatsApp so you both have a record.',
    'At handover, write down the final weight, the number of bags or containers, and the amount paid.',
    'Agree who bears the loss if produce is damaged in transit before the truck leaves.',
    'Meet in a safe, public place where possible, and bring someone with you when collecting or paying large sums.',
    'If a listing looks false or misleading, use Report on the listing.'
  ],
  farmlink: [
    'FarmLink does not handle payments or hold money in escrow.',
    'FarmLink does not inspect, grade or weigh produce.',
    'FarmLink does not arrange or insure transport.',
    'FarmLink does not verify identities, phone numbers or business details.',
    'An accepted offer is an agreement between you and the other person. FarmLink does not guarantee payment, delivery or collection.'
  ]
}

export const faq = [
  {id:'what-is', q:'What is FarmLink?', a:'A marketplace where farmers and buyers in Nigeria find each other. Buyers post requests for crops they need; farmers list produce they have. Either side can send an offer, and once an offer is accepted both phone numbers are shared so you can arrange the rest directly.'},
  {id:'cost', q:'Does it cost anything to use?', a:'No fee is charged in this pilot. FarmLink does not take a commission on deals.'},
  {id:'account', q:'Do I need an account?', a:'You can browse, filter, save listings and send practice offers on sample listings without one. To publish a listing or send a real offer you create an account with your name, a Nigerian mobile number and a password.'},
  {id:'request-vs-produce', q:'What is the difference between a buyer request and available produce?', a:'A buyer request is a buyer saying what they need: crop, quantity, price per kg, place and deadline. Available produce is a farmer listing a harvest for sale. Farmers make offers on buyer requests; buyers make offers on available produce.'},
  {id:'offer', q:'How do offers work?', a:'Open a listing and send an offer with the quantity, your price per kg and an optional note. You can offer to supply or buy part of the quantity. You can only have one pending offer on a listing at a time; withdraw it to send a different one. The listing owner can accept, decline or send a counter-offer.'},
  {id:'counter', q:'What is a counter-offer?', a:'If you own a listing and an offer\'s price does not suit you, choose Counter and propose a new price per kg. The other person can accept your counter or withdraw. If you change the counter while they are deciding, they are shown the new price and asked to check it, so nobody is bound to a price they did not see.'},
  {id:'accepted', q:'What happens when an offer is accepted?', a:'Both phone numbers are shared on the Offers page, the agreed quantity is taken off the listing, and the offer is marked Accepted. Other pending offers that ask for more than the quantity still open are marked Outbid. You then call each other to confirm quality, weighing, payment and transport.'},
  {id:'payment', q:'Does FarmLink handle payment or hold money?', a:'No. FarmLink does not process payments, hold money in escrow or guarantee a sale. Agree how and when payment is made directly with the other person, and see Safe trading for ways to protect yourself.'},
  {id:'phone', q:'Who can see my phone number?', a:'Your number is shared only with the other person when an offer between you is accepted. It is not shown on your listings.'},
  {id:'practice', q:'What are sample listings and practice offers?', a:'When the sample market is switched on, some listings are examples with fictional buyers, prices and quantities. Offers you send on them are practice only: no one receives them. To see only real posts, choose Filters → Hide sample listings on the Marketplace.'},
  {id:'edit', q:'Can I change my listing after posting it?', a:'Yes, while it is open. You can always change the price, quantity, deadline, title and notes. Once someone has a pending or accepted offer on it, the crop, place and transport are locked because that offer relies on them. To change those, close the listing and post a new one.'},
  {id:'repost', q:'My listing expired or was filled. Can I post it again?', a:'Yes. Open the listing from My listings and choose Post again. The form opens with the same details and a new deadline, ready for you to check and publish.'},
  {id:'transport', q:'What do buyer pickup and seller delivery mean?', a:'Buyer pickup means the buyer arranges collection from the seller\'s location. Seller delivery means the seller brings the produce to the buyer. When you offer to supply a request with seller delivery, enter your own transport cost to see what you keep after transport. That estimate is private to you.'},
  {id:'ratings', q:'How do ratings work?', a:'Once an offer is accepted, either person can rate the other from 1 to 5 stars and add a comment if they like. You see the other person\'s rating and comment only after you have rated that deal too, and a rating counts toward someone\'s public average once both of you have rated or after 14 days. You can edit your rating later. Practice deals on sample listings cannot be rated. The trust line on a profile counts the different people someone has had an accepted deal with. Ratings help you judge who you are dealing with, but they are not a guarantee, so still follow the safe-trading checklist.'},
  {id:'report', q:'How do I report a suspicious listing?', a:'Open the listing and choose Report. Pick a reason (spam, misleading, duplicate or other) and add details if you like. Reports are checked by the people who run this FarmLink service. Where they have switched it on, a listing reported by several established accounts shows Under review and is hidden from the market until it has been checked. You can still withdraw or decline offers on a listing under review. You cannot report your own listing.'},
  {id:'limits', q:'Are there limits on listings and offers?', a:'Yes. A listing can have a price of up to ₦100,000 per kg and a quantity of up to 1,000,000 kg. To keep the market free of spam, each account can post up to 10 new listings and send up to 30 offers an hour. If you reach a limit, wait a while and try again.'},
  {id:'prices', q:'Where do the market prices come from?', a:'The Prices page and the price guide in the forms are worked out from open listings on FarmLink: the prices buyers are offering and sellers are asking per kg. They are not completed sale prices, and sample listings are labelled as such.'},
  {id:'units', q:'Why is everything priced per kilogram?', a:'Bags, baskets and buckets differ in size from market to market, so a price per bag is hard to compare. Prices and quantities on FarmLink are whole kilograms and naira. The Weights and measures section gives rough weights for common measures, but weigh to be sure.'},
  {id:'notifications', q:'How do I know when someone responds?', a:'The bell at the top shows new offers, counter-offers and decisions. Open pages refresh about every 30 seconds and when you come back to the tab. There are no SMS or email alerts in this pilot.'},
  {id:'account-changes', q:'Can I change my name or password?', a:'Yes. Open the account menu (top right) to change your display name or password. Changing your password signs you out on your other devices.'}
]

export const glossary = [
  {term:'Aflatoxin', def:'A poison produced by certain moulds that can grow on damp or damaged groundnuts, maize and other grains. Buyers and processors may test for it and reject lots that fail.'},
  {term:'Aggregator', def:'A trader or business that buys small quantities from many farmers and combines them into larger lots for big buyers.'},
  {term:'Buyer pickup', def:'The buyer arranges and pays for collecting the produce from the seller\'s location.'},
  {term:'Counter-offer', def:'A reply to an offer that proposes a different price. On FarmLink only the listing owner can counter.'},
  {term:'Curing', def:'A short rest after harvest that lets crops like onions, yam and sweet potato dry their skins or heal small wounds, so they store longer.'},
  {term:'Farm-gate price', def:'The price paid for produce at the farm, before transport, loading and market costs are added.'},
  {term:'Foreign matter', def:'Anything in a lot that is not the crop itself: stones, sand, chaff, stems, husks or other seeds.'},
  {term:'Glut', def:'A period when much more of a crop reaches the market than buyers need, usually at the peak of harvest, which pushes prices down.'},
  {term:'Grading', def:'Sorting produce by quality, size, colour or ripeness so that each lot is even and can be priced fairly.'},
  {term:'Hermetic storage', def:'Airtight bags or containers that cut off air, so insects in stored grain or beans cannot survive. It avoids storage chemicals.'},
  {term:'Lot', def:'A batch of produce sold together, usually of one crop and one grade.'},
  {term:'Moisture content', def:'How much water is in grain or dried produce, given as a percentage of its weight. Grain that is too wet can go mouldy in storage, and buyers may discount it.'},
  {term:'Mudu', def:'A measuring bowl used in many Nigerian markets for grains and beans. Sizes differ between markets, so its weight is only approximate.'},
  {term:'Off-taker', def:'A buyer, often a processor or large company, that agrees to buy a farmer\'s or group\'s produce, sometimes before the harvest.'},
  {term:'Outbid', def:'On FarmLink, an offer that can no longer be met because the quantity still open on the listing fell below what the offer asks for.'},
  {term:'Paddy', def:'Rice grain still in its husk, before milling.'},
  {term:'Parboiling', def:'Soaking and steaming paddy before drying and milling. It hardens the grain so fewer grains break during milling.'},
  {term:'Part payment', def:'Paying part of the agreed amount at one stage of a deal, for example on inspection, and the balance later, for example after weighing.'},
  {term:'Post-harvest loss', def:'Produce lost or damaged between harvest and sale, through rot, bruising, pests, spillage or delays.'},
  {term:'Seller delivery', def:'The seller arranges and pays for bringing the produce to the buyer. The seller\'s transport cost comes out of the sale value.'},
  {term:'Tare', def:'The weight of the empty bag, basket or crate. It is subtracted from the gross weight to give the net weight of the produce.'},
  {term:'Threshing', def:'Separating grain from the heads, ears or pods, by beating or by machine.'},
  {term:'Winnowing', def:'Removing chaff and light dirt from threshed grain, usually by letting the wind or a fan blow it away.'}
]
