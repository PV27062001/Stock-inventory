import {
  Briefcase,
  Bus,
  Carrot,
  CircleEllipsis,
  Droplets,
  Flame,
  Fuel,
  Gift,
  GraduationCap,
  Hospital,
  House,
  Landmark,
  Milk,
  Moon,
  Percent,
  Pill,
  PartyPopper,
  Receipt,
  School,
  ShieldCheck,
  Shirt,
  ShoppingBasket,
  Smartphone,
  Store,
  Sun,
  Sunrise,
  Sunset,
  Tv,
  Users,
  Wifi,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { MoneyType } from '@/firebase/apps/household';

/**
 * English + Tamil names and icons for the Medicines, Milk and Money apps. The English name is what
 * is stored, so these only change how it is shown; an unknown stored name still shows, in English.
 */
export type Label = { en: string; ta: string; icon: LucideIcon };

const label = (en: string, ta: string, icon: LucideIcon): Label => ({ en, ta, icon });

// Most used first, so the common ones sit at the top of the grid.
export const MONEY_CATEGORIES: Record<MoneyType, Label[]> = {
  expense: [
    label('Groceries', 'மளிகை', ShoppingBasket),
    label('Vegetables', 'காய்கறி', Carrot),
    label('Milk', 'பால்', Milk),
    label('Medicine', 'மருந்து', Pill),
    label('Hospital', 'மருத்துவமனை', Hospital),
    label('Travel', 'பயணம்', Bus),
    label('Petrol', 'பெட்ரோல்', Fuel),
    label('School', 'பள்ளி', School),
    label('Clothes', 'துணி', Shirt),
    label('Function', 'விசேஷம்', PartyPopper),
    label('Shop', 'கடை', Store),
    label('Other', 'மற்றவை', CircleEllipsis),
  ],
  income: [
    label('Salary', 'சம்பளம்', Briefcase),
    label('Shop sales', 'கடை விற்பனை', Store),
    label('Rent received', 'வாடகை வரவு', House),
    label('Pension', 'ஓய்வூதியம்', Landmark),
    label('Interest', 'வட்டி', Percent),
    label('Gift', 'பரிசு', Gift),
    label('Other', 'மற்றவை', CircleEllipsis),
  ],
};

export const BILL_CATEGORIES: Label[] = [
  label('Electricity (EB)', 'மின்சாரம்', Zap),
  label('Water', 'தண்ணீர்', Droplets),
  label('Gas', 'எரிவாயு', Flame),
  label('Phone', 'போன்', Smartphone),
  label('Internet', 'இணையம்', Wifi),
  label('TV / DTH', 'டிவி', Tv),
  label('Rent', 'வாடகை', House),
  label('School fees', 'பள்ளி கட்டணம்', GraduationCap),
  label('Insurance', 'காப்பீடு', ShieldCheck),
  label('Loan EMI', 'கடன் தவணை', Landmark),
  label('Chit fund', 'சீட்டு', Users),
  label('Other', 'மற்றவை', Receipt),
];

const find = (list: Label[], name: string, fallback: LucideIcon): Label =>
  list.find((l) => l.en === name) ?? list.find((l) => name.toLowerCase().startsWith(l.en.split(' ')[0].toLowerCase())) ?? { en: name, ta: '', icon: fallback };

export const moneyLabel = (type: MoneyType, category: string) => find(MONEY_CATEGORIES[type], category, CircleEllipsis);
export const billLabel = (category: string) => find(BILL_CATEGORIES, category, Receipt);

/** "09:00" → Morning / காலை, used to group and name medicine doses. */
export const partOfDay = (hhmm: string): Label => {
  const h = Number(hhmm.split(':')[0]);
  if (Number.isNaN(h)) return label('Any time', 'எப்போதும்', Sun);
  if (h < 12) return label('Morning', 'காலை', Sunrise);
  if (h < 16) return label('Afternoon', 'மதியம்', Sun);
  if (h < 19) return label('Evening', 'மாலை', Sunset);
  return label('Night', 'இரவு', Moon);
};
