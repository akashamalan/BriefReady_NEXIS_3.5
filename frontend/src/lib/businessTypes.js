export const CLIENT_TYPES = [
  { label: 'Café or restaurant', backend: 'cafe' },
  { label: 'Shop or store', backend: 'store' },
  { label: 'Clinic or hospital', backend: 'clinic' },
  { label: 'Salon or spa', backend: 'salon' },
  { label: 'Gym or fitness', backend: 'gym' },
  { label: 'School or coaching', backend: 'school' },
  { label: 'Hotel or stay', backend: 'hotel' },
  { label: 'Real estate', backend: 'realestate' },
  { label: 'Company', backend: 'company' },
  { label: 'Startup', backend: 'company' },
  { label: 'NGO or community', backend: 'ngo' },
  { label: 'Individual or creator', backend: 'individual' },
  { label: 'Other', backend: 'other' },
]

export const PRESENCE = ['Offline only', 'Social media only', 'Has a website', 'Sells online', 'Shop and online']

export function backendType(label) {
  return CLIENT_TYPES.find((type) => type.label === label)?.backend
}

const MAPS_TYPE_RULES = [
  [/restaurant|cafe|coffee|bakery|bar$|food|meal|dessert|juice|tea_house/, 'Café or restaurant'],
  [/hospital|clinic|doctor|dentist|dental|pharmacy|physiotherap|medical|health/, 'Clinic or hospital'],
  [/salon|spa|barber|beauty|nail|makeup|tattoo|piercing/, 'Salon or spa'],
  [/gym|fitness|yoga|sports_club|sports_coaching/, 'Gym or fitness'],
  [/school|university|college|academy|coaching|tutor|preschool|library/, 'School or coaching'],
  [/lodging|hotel|resort|hostel|guest_house|motel|inn$|bed_and_breakfast/, 'Hotel or stay'],
  [/real_estate/, 'Real estate'],
  [/store|shop|market|mall|supermarket|wholesaler/, 'Shop or store'],
  [/non_profit|ngo|community|church|temple|mosque|place_of_worship/, 'NGO or community'],
  [/corporate_office|company|consultant|agency|lawyer|accounting|insurance/, 'Company'],
]

// Uses the Maps type id first, such as "tattoo_shop", then its display name, such as "Tattoo shop".
export function clientTypeFromMaps(primaryType, category = '') {
  for (const text of [primaryType, category.toLowerCase().replace(/\s+/g, '_')]) {
    if (!text) continue
    const rule = MAPS_TYPE_RULES.find(([pattern]) => pattern.test(text))
    if (rule) return rule[1]
  }
  return null
}
