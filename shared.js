export const crops = {
  tomatoes: 'Tomatoes', maize: 'Maize', cassava: 'Cassava', plantain: 'Plantain',
  peppers: 'Peppers', onions: 'Onions', yam: 'Yam', rice: 'Rice', watermelon: 'Watermelon',
  beans: 'Beans', groundnut: 'Groundnut', sorghum: 'Sorghum', millet: 'Millet', soybeans: 'Soybeans',
  ginger: 'Ginger', okra: 'Okra', sweetpotato: 'Sweet potato', pineapple: 'Pineapple'
}
// The first nine crops have photographs; the rest use illustrated tiles (public/crops/<key>.svg).
const photos = ['tomatoes','maize','cassava','plantain','peppers','onions','yam','rice','watermelon']
export const cropArt = crop => '/crops/'+crop+(photos.includes(crop)?'.webp':'.svg')
export const states = ['Abia','Adamawa','Akwa Ibom','Anambra','Bauchi','Bayelsa','Benue','Borno','Cross River','Delta','Ebonyi','Edo','Ekiti','Enugu','FCT','Gombe','Imo','Jigawa','Kaduna','Kano','Katsina','Kebbi','Kogi','Kwara','Lagos','Nasarawa','Niger','Ogun','Ondo','Osun','Oyo','Plateau','Rivers','Sokoto','Taraba','Yobe','Zamfara']
export const transport = {pickup:'Buyer pickup', delivery:'Seller delivery'}
export const day = (offset = 0) => new Date(Date.now() + 3600000 + offset * 86400000).toISOString().slice(0, 10)
export function proceeds(qty, price, method, cost) {
  const gross = qty * price
  const shipping = method === 'delivery' ? Number(cost) : 0
  return {gross, shipping, net: gross - shipping}
}
