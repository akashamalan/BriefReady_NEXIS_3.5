// Free fallback search (OpenStreetMap / Nominatim). Used only when Google Maps refuses a search.
export async function searchOpenStreetMap(query) {
  const params = new URLSearchParams({ format: 'jsonv2', q: query, limit: '6' })
  const response = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
    headers: { Accept: 'application/json', 'Accept-Language': 'en' },
  })
  if (!response.ok) throw new Error('OpenStreetMap search failed')
  const rows = await response.json()
  return rows.map((row) => ({
    id: `osm-${row.osm_type}-${row.osm_id}`,
    name: row.name || row.display_name.split(',')[0],
    address: row.display_name,
    category: row.type ? row.type.replace(/_/g, ' ') : '',
    primaryType: '',
    website: '',
    phone: '',
    mapsUrl: `https://www.openstreetmap.org/${row.osm_type}/${row.osm_id}`,
    location: row.lat && row.lon ? { lat: Number(row.lat), lng: Number(row.lon) } : null,
  }))
}
