export const STATUS_LABELS = {
  available: 'Available', in_procedure: 'In Procedure', rented: 'Rented', sold: 'Sold', archived: 'Archived'
};
export const APPLICATION_LABELS = {
  submitted: 'Submitted', under_review: 'Under review', auction: 'Auction', approved: 'Approved', rejected: 'Rejected'
};
export const TYPE_LABELS = { rent: 'Rent', sale: 'Sale' };
export const DISTRICTS = ['Bankya', 'Vitosha', 'Vrabnitsa', 'Vazrazhdane', 'Izgrev', 'Ilinden', 'Iskar', 'Krasna Polyana', 'Krasno Selo', 'Kremikovtsi', 'Lozenets', 'Lyulin', 'Mladost', 'Nadezhda', 'Novi Iskar', 'Oborishte', 'Ovcha Kupel', 'Pancharevo', 'Poduyane', 'Serdika', 'Slatina', 'Sredets', 'Studentski', 'Triaditsa', 'City Center'];
export const priceLabel = p => new Intl.NumberFormat('en-IE', { style: 'currency', currency: p.currency || 'EUR', maximumFractionDigits: 2 }).format(p.price) + (p.type === 'rent' ? ' / month' : '');

export function districtFromSearch(params) {
  const values = params.getAll('district');
  return values.length === 1 && DISTRICTS.includes(values[0]) ? values[0] : '';
}
