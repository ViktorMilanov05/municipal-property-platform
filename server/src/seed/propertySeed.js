import Category from '../models/Category.js';
import Property from '../models/Property.js';
import { legacyCategories, legacyProperties, legacyDistricts } from './legacySeedData.js';

export const demoCategories = [
  { name: 'Residential', description: 'Apartments and municipal housing' },
  { name: 'Commercial', description: 'Shops, kiosks and commercial premises' },
  { name: 'Office', description: 'Administrative and business premises' },
  { name: 'Land', description: 'Undeveloped municipal land' },
  { name: 'Garage', description: 'Garages and parking spaces' },
  { name: 'Warehouse', description: 'Warehouse and industrial premises' }
];
// Entirely synthetic educational listings. Coordinates are illustrative district-level locations.
const records = [
  ['City Center', 42.6977, 23.3219, 'Office', 'Administrative Space', 82, 'rent', 410],
  ['Oborishte', 42.6998, 23.3404, 'Residential', 'One-Bedroom Apartment', 68, 'rent', 270],
  ['Lozenets', 42.6747, 23.3242, 'Commercial', 'Ground-Floor Shop', 54, 'rent', 390],
  ['Triaditsa', 42.6732, 23.3097, 'Garage', 'Private Garage', 21, 'sale', 14500],
  ['Mladost', 42.6507, 23.3801, 'Office', 'Office Space', 104, 'rent', 560],
  ['Lyulin', 42.7169, 23.2568, 'Residential', 'Two-Bedroom Apartment', 86, 'rent', 320],
  ['Vitosha', 42.6228, 23.2929, 'Land', 'Undeveloped Land', 755, 'sale', 68000],
  ['Slatina', 42.6819, 23.3742, 'Warehouse', 'Storage Space', 160, 'rent', 480],
  ['Izgrev', 42.6656, 23.3494, 'Office', 'Small Office', 45, 'rent', 235],
  ['Krasno Selo', 42.6758, 23.2886, 'Commercial', 'Commercial Kiosk', 30, 'rent', 180],
  ['Nadezhda', 42.7367, 23.2941, 'Garage', 'Garage with Separate Entrance', 19, 'sale', 9800],
  ['Ilinden', 42.7074, 23.2853, 'Residential', 'Studio Apartment', 42, 'rent', 190],
  ['Vrabnitsa', 42.7460, 23.2634, 'Land', 'Regulated Land Plot', 1150, 'sale', 82000],
  ['Poduyane', 42.7058, 23.3656, 'Warehouse', 'Large Warehouse', 240, 'rent', 640],
  ['Serdika', 42.7195, 23.3294, 'Commercial', 'Service Premises', 74, 'rent', 360],
  ['Iskar', 42.6637, 23.4119, 'Warehouse', 'Warehouse Facility', 310, 'sale', 96000],
  ['Studentski', 42.6516, 23.3499, 'Residential', 'One-Bedroom Apartment', 60, 'rent', 255],
  ['Pancharevo', 42.6048, 23.4094, 'Land', 'Vacant Land Plot', 980, 'sale', 56000],
  ['Bankya', 42.7094, 23.1488, 'Land', 'Building Plot', 650, 'sale', 46000],
  ['Ovcha Kupel', 42.6873, 23.2545, 'Residential', 'Family Home', 92, 'rent', 335],
  ['Mladost', 42.6429, 23.3729, 'Garage', 'Parking Space', 16, 'rent', 55],
  ['Lyulin', 42.7212, 23.2707, 'Commercial', 'Small Shop', 38, 'rent', 210],
  ['Lozenets', 42.6688, 23.3186, 'Residential', 'One-Bedroom Apartment with Balcony', 73, 'sale', 93000],
  ['City Center', 42.6929, 23.3305, 'Commercial', 'Corner Shop', 95, 'rent', 780],
  ['Slatina', 42.6876, 23.3680, 'Garage', 'Enclosed Garage', 24, 'rent', 85],
  ['Nadezhda', 42.7294, 23.3019, 'Residential', 'Compact Home', 48, 'rent', 200],
  ['Vitosha', 42.6342, 23.2719, 'Land', 'Municipal Land', 1600, 'sale', 112000],
  ['Poduyane', 42.7132, 23.3557, 'Office', 'Workspace', 66, 'rent', 300],
  ['Ovcha Kupel', 42.6790, 23.2669, 'Warehouse', 'Small Warehouse', 110, 'rent', 290],
  ['Krasno Selo', 42.6861, 23.2969, 'Residential', 'Spacious Apartment', 108, 'sale', 118000]
];
export const demoProperties = records.map(([district, lat, lng, categoryName, title, area, type, price], index) => ({
  title, district, address: `Sofia, ${district} district, sample address no. ${index + 1}`,
  coordinates: { lat, lng }, categoryName, area, type, price, currency: 'EUR', status: 'available',
  actNumber: `DEMO-${String(index + 1).padStart(3, '0')}`,
  description: 'Fictional sample property. The address, price and location are illustrative.'
}));

export async function seedProperties() {
  await Category.init();
  await Property.init();

  const ids = new Map();
  let translatedCategories = 0;
  let translatedProperties = 0;
  let translatedDistricts = 0;

  // Rename the original seed categories in place, keeping their IDs and property references.
  for (const [index, data] of demoCategories.entries()) {
    const normalizedName = data.name.toLowerCase();
    const legacy = legacyCategories[index];
    const old = await Category.findOne({ normalizedName: legacy.name.toLowerCase() });
    let entry = await Category.findOne({ normalizedName });

    if (old && !entry) {
      const changes = { name: data.name, normalizedName };
      if (old.description === legacy.description) changes.description = data.description;
      entry = await Category.findOneAndUpdate(
        { _id: old._id }, { $set: changes }, { new: true, runValidators: true }
      );
      translatedCategories++;
    } else if (old && entry) {
      // Do not merge or delete categories if both names already exist.
      console.warn('Both category names already exist. Existing references were preserved for:', data.name);
    }

    if (!entry) {
      entry = await Category.create(data);
    }
    ids.set(data.name, entry._id);
  }

  // District values are known names, so their English spellings can be updated safely.
  for (const [oldName, englishName] of Object.entries(legacyDistricts)) {
    const result = await Property.updateMany({ district: oldName }, { $set: { district: englishName } }, { runValidators: true });
    translatedDistricts += result.modifiedCount;
  }

  let inserted = 0;
  const legacyByAct = new Map(legacyProperties.map(p => [p.actNumber, p]));
  for (const { categoryName, ...data } of demoProperties) {
    const existing = await Property.findOne({ actNumber: data.actNumber });
    if (existing) {
      const old = legacyByAct.get(data.actNumber);
      const changes = {};
      // Translate only fields that still contain the original sample text.
      // Prices, statuses, files, dates, locations and user-entered text are not overwritten.
      for (const field of ['title', 'address', 'description']) {
        if (existing[field] === old[field]) changes[field] = data[field];
      }
      if (Object.keys(changes).length) {
        await Property.updateOne({ _id: existing._id }, { $set: changes }, { runValidators: true });
        translatedProperties++;
      }
    } else {
      await Property.create({ ...data, category: ids.get(categoryName) });
      inserted++;
    }
  }

  return { categories: ids.size, properties: demoProperties.length, inserted, translatedCategories, translatedProperties, translatedDistricts };
}
