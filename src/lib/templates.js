// Starting services for a new salon, by type. The salon edits them right after signing up.
export const SERVICE_TEMPLATES = {
  nails: [['Gel manicure', 45, 4500], ['Classic pedicure', 50, 4500], ['Gel mani + pedi', 90, 9000], ['Acrylic full set', 75, 6000]],
  hair: [['Women’s cut & style', 60, 6500], ['Blowout', 40, 4500], ['Root color', 90, 9500], ['Balayage', 180, 21500]],
  barber: [['Men’s cut', 30, 3000], ['Skin fade', 45, 3500], ['Beard trim', 20, 1800], ['Kids cut', 25, 2300]],
  skin: [['Signature facial', 60, 9500], ['Hydrafacial', 45, 15000], ['Brow wax', 15, 1800], ['Chemical peel', 45, 12500]],
  lash: [['Lash lift', 60, 8500], ['Classic lash set', 120, 16500], ['Brow lamination', 45, 7500], ['Lash fill', 60, 7500]],
  massage: [['Swedish massage', 60, 8500], ['Deep tissue massage', 60, 9500], ['Hot stone massage', 90, 13000], ['Prenatal massage', 60, 9000]],
};

// Mon–Sat 9 AM–7 PM to start with. 0 = Sunday.
export const DEFAULT_HOURS = [1, 2, 3, 4, 5, 6].map((d) => ({ weekday: d, opens: '09:00', closes: '19:00' }));

// Rough city centres until a real address lookup is added.
export const CITY_CENTRES = {
  Frisco: [33.1507, -96.8236],
  McKinney: [33.1976, -96.6153],
  Plano: [33.0198, -96.6989],
};

export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
