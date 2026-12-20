import { day } from './shared.js'

// [crop, title, qty, price, town, state, method, days to deadline, business, notes, kind]
// Rows are matched to stored listings on kind + title + town, so keep that triple unique
// and never edit it for an existing row: databases seeded earlier are topped up by key.
export const samples = [
  ['tomatoes','Fresh Tomatoes',500,850,'Ikeja','Lagos','pickup',2,'Green Basket Foods','Firm, ripe tomatoes for a restaurant supplier. Pack in ventilated crates.','request'],
  ['maize','Yellow Maize',2000,520,'Zaria','Kaduna','delivery',5,'Arewa Grains','Fresh yellow maize on the cob. Please confirm delivery to our store.','request'],
  ['cassava','Cassava Roots',5000,180,'Abeokuta','Ogun','pickup',3,'Roots & Flour Co.','For garri processing. We can collect from the farm on harvest day.','request'],
  ['plantain','Unripe Plantain',800,650,'Ibadan','Oyo','pickup',7,'Bola Foods','Mature green bunches for plantain chips. No yellow fruit.','request'],
  ['peppers','Scotch Bonnet Peppers',250,1250,'Wuse','FCT','delivery',2,'Wuse Fresh Mart','Red ata rodo for retail. Deliver in baskets.','request'],
  ['rice','Long Grain Rice',3000,1400,'Ilorin','Kwara','pickup',8,'Unity Kitchens','Clean, milled rice in 50 kg bags.','request'],
  ['onions','Red Onions',1500,720,'Kano','Kano','pickup',4,'Nasara Trading','Medium to large dry onions in mesh bags.','request'],
  ['yam','White Yam',1200,950,'Makurdi','Benue','delivery',6,'Village Grocers','Whole tubers for resale, without bruising.','request'],
  ['watermelon','Watermelon',900,310,'Jos','Plateau','pickup',3,'Spring Juice','Sweet, ripe melons for juicing.','request'],
  ['tomatoes','Roma Tomatoes',1000,960,'Lekki','Lagos','delivery',5,'Palm Kitchens','Red tomatoes for sauces. We can take smaller quantities.','request'],
  ['maize','Fresh Maize',700,580,'Enugu','Enugu','pickup',6,'Eastside Foods','Freshly harvested maize for roasting.','request'],
  ['cassava','White Cassava',2500,210,'Akure','Ondo','delivery',9,'Sunrise Mills','Fresh roots for starch making.','request'],
  ['peppers','Red Peppers',200,1050,'Jos','Plateau','pickup',3,'Ladi Farms','Ready to harvest. Packed in baskets.','produce'],
  ['plantain','Green Plantain',600,550,'Benin City','Edo','delivery',4,'Edosa Growers','Mature green plantain. Can deliver locally.','produce'],
  ['yam','White Yam',1800,870,'Gboko','Benue','pickup',14,'Orchard Farm','Freshly harvested large tubers.','produce'],
  ['rice','Local Rice',2600,1250,'Abakaliki','Ebonyi','pickup',16,'Chima Farms','Stone-free rice, packed in 50 kg bags.','produce'],
  ['tomatoes','Fresh Tomatoes',450,750,'Kura','Kano','pickup',2,'Hassan Farms','Ripe tomatoes, ready for immediate collection.','produce'],
  ['onions','Red Onions',300,600,'Sokoto','Sokoto','delivery',10,'Sani & Sons','Dry red onions, delivery within Sokoto.','produce'],
  ['watermelon','Watermelon',800,250,'Minna','Niger','pickup',5,'Home Farm','Ready to harvest.','produce'],
  ['cassava','Fresh Cassava',4000,150,'Iseyin','Oyo','pickup',5,'Ola Growers','Harvesting to order.','produce'],
  ['maize','Yellow Maize',1600,490,'Zaria','Kaduna','delivery',7,'Northfield Farm','Fresh maize available this week.','produce'],
  // Added in v1.3: the nine new crops (a request and a harvest each) and more states.
  ['beans','Honey Beans (Oloyin)',600,1850,'Onitsha','Anambra','delivery',6,'Ochanja Provisions','Well-dried oloyin, free of weevils. 50 kg bags to our shop.','request'],
  ['beans','Brown Beans',1500,1650,'Maiduguri','Borno','pickup',9,'Sahel Pulse Farms','Sun-dried and cleaned. Collect from our store near Monday Market.','produce'],
  ['groundnut','Groundnut for Oil',2000,1550,'Gombe','Gombe','delivery',8,'Gombe Agro Oils','Shelled kernels for oil pressing. Dry, with no mouldy nuts.','request'],
  ['groundnut','Shelled Groundnut',900,1700,'Hadejia','Jigawa','pickup',6,'Hadejia Valley Farmers','Red-skin kernels, hand-sorted. Packed in 50 kg bags.','produce'],
  ['sorghum','Sorghum for Malting',6000,620,'Aba','Abia','delivery',12,'Eastern Malt Supplies','Clean red sorghum for malting. We test germination before payment.','request'],
  ['sorghum','White Sorghum',3000,560,'Bauchi','Bauchi','pickup',7,'Yelwa Grain Store','Threshed and winnowed guinea corn in 100 kg bags.','produce'],
  ['millet','Pearl Millet',800,700,'Port Harcourt','Rivers','delivery',6,'Garden City Kunu','For kunu drinks. Clean, dry grain without sand or stones.','request'],
  ['millet','Pearl Millet',2500,640,'Birnin Kebbi','Kebbi','pickup',8,'Gwandu Growers','New harvest, threshed and bagged.','produce'],
  ['soybeans','Soybeans for Feed',6000,870,'Ota','Ogun','delivery',10,'Prime Feeds','Clean, dry soybeans for poultry feed. Moisture checked on arrival.','request'],
  ['soybeans','Soybeans',4000,820,'Otukpo','Benue','pickup',9,'Apa Farmers Group','Dried and bagged. We can load trucks at our store.','produce'],
  ['ginger','Dried Split Ginger',1500,3100,'Apapa','Lagos','delivery',14,'Coastline Exports','Export grade, well dried and free of mould. Send a sample first.','request'],
  ['ginger','Fresh Ginger',1200,1100,'Kafanchan','Kaduna','pickup',4,'Kagoro Spice Farm','Freshly lifted and washed. We can split and dry on request.','produce'],
  ['okra','Fresh Okra',300,900,'Owerri','Imo','delivery',2,'Owerri Market Kitchens','Tender green pods for soup. Deliver early in the morning.','request'],
  ['okra','Fresh Okra',250,800,'Lokoja','Kogi','pickup',3,'Confluence Gardens','Picked young each morning. Packed in raffia baskets.','produce'],
  ['sweetpotato','Orange Sweet Potato',1000,420,'Asaba','Delta','delivery',7,'Delta Tuber Snacks','Orange-fleshed roots for chips. Medium size, no cuts.','request'],
  ['sweetpotato','Sweet Potatoes',2000,340,'Lafia','Nasarawa','pickup',6,'Lafia Root Farms','Firm white and orange roots, sorted by size.','produce'],
  ['pineapple','Ripe Pineapple',1500,420,'Uyo','Akwa Ibom','delivery',5,'Ibom Juice Works','Sweet, fully ripe fruit for juice. No bruised crowns.','request'],
  ['pineapple','Sugarloaf Pineapple',3000,360,'Ijebu Ode','Ogun','pickup',4,'Ijebu Fruit Growers','About 1.5 kg each. Harvested the day you collect.','produce'],
  ['yam','Puna Yam',1000,980,'Ado-Ekiti','Ekiti','delivery',6,'Ekiti Pounded Yam Spot','Large puna tubers for pounded yam. Weekly supply possible.','request'],
  ['rice','Paddy Rice',6000,600,'Wukari','Taraba','pickup',11,'Wukari Rice Growers','Dry paddy, ready for milling. Collect from the farm gate.','produce'],
  ['tomatoes','Roma Tomatoes',600,700,'Funtua','Katsina','delivery',3,'Funtua Fresh','Firm tomatoes in plastic crates. Delivery within Katsina.','produce'],
  ['peppers','Tatashe Peppers',300,1100,'Port Harcourt','Rivers','delivery',4,'Rivers Catering Co.','Deep red tatashe for stew. Deliver in baskets.','request'],
  ['onions','Dry Onions',2000,680,'Yenagoa','Bayelsa','delivery',8,'Creek Foods','Dry red onions in 100 kg bags for our shops.','request'],
  ['plantain','Ripe Plantain',700,600,'Calabar','Cross River','pickup',3,'Calabar Plantain Hub','Ripening bunches, ready for dodo in two days.','produce'],
  ['cassava','Cassava Roots',5000,170,'Iwo','Osun','pickup',5,'Iwo Garri Farmers','Twelve-month roots. We harvest within two days of an order.','produce'],
  ['watermelon','Watermelon',1000,330,'Garki','FCT','delivery',3,'Capital Fruit Stands','Large striped melons, 8 kg or more each.','request'],
  ['maize','White Maize',3000,530,'Yola','Adamawa','pickup',9,'Adamawa Feeds','Dry shelled white maize for feed. No mouldy grain.','request']
]

export const sampleKind = i => samples[i][10]
export const sampleKey = s => s[10]+'|'+s[1]+'|'+s[4]

// Adds every sample that is not stored yet (matched on kind + title + town), so a
// database seeded with an older, shorter list is topped up. A sample that exists
// but was closed or filled is left alone; its owner only gets a join date if it
// has none (seeded before v1.3). Returns how many were added.
export function seed(db, now=Date.now()) {
  const stored = new Set(db.prepare('SELECT kind,title,town FROM listings WHERE demo=1').all().map(l => l.kind+'|'+l.title+'|'+l.town))
  const owner = db.prepare('INSERT INTO users(name,created) VALUES (?,?)')
  const insert = db.prepare('INSERT INTO listings (owner,kind,crop,title,qty,price,town,state,method,deadline,notes,created,demo) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,1)')
  const backfill = db.prepare('UPDATE users SET created=? WHERE created IS NULL AND id IN (SELECT owner FROM listings WHERE demo=1 AND kind=? AND title=? AND town=?)')
  let added = 0
  samples.forEach(([crop,title,qty,price,town,state,method,days,name,notes,kind],i) => {
    // Sample businesses joined between about 6 weeks and 17 months ago.
    const joined = now-(40+(i*97)%480)*86400000
    if (stored.has(sampleKey(samples[i]))) return backfill.run(joined,kind,title,town)
    insert.run(owner.run(name,joined).lastInsertRowid,kind,crop,title,qty,price,town,state,method,day(days),notes,now-(i+1)*2700000)
    added++
  })
  return added
}
