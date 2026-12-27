export const STATUS_LABELS = {
  available: 'Available', in_procedure: 'In Procedure', rented: 'Rented', sold: 'Sold', archived: 'Archived'
};
export const TYPE_LABELS = { rent: 'Rent', sale: 'Sale' };
export const DISTRICTS = ['Bankya', 'Vitosha', 'Vrabnitsa', 'Vazrazhdane', 'Izgrev', 'Ilinden', 'Iskar', 'Krasna Polyana', 'Krasno Selo', 'Kremikovtsi', 'Lozenets', 'Lyulin', 'Mladost', 'Nadezhda', 'Novi Iskar', 'Oborishte', 'Ovcha Kupel', 'Pancharevo', 'Poduyane', 'Serdika', 'Slatina', 'Sredets', 'Studentski', 'Triaditsa', 'City Center'];
export const priceLabel = p => new Intl.NumberFormat('en-IE', { style: 'currency', currency: p.currency || 'EUR', maximumFractionDigits: 2 }).format(p.price) + (p.type === 'rent' ? ' / month' : '');
