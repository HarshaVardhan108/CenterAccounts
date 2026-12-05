export interface CategoryMeta {
  name: string;
  shortLabel: string;
  billRequired: 'Yes' | 'No' | 'Optional';
  color: string;
  bgTint: string;
  iconKey:
    | 'vegetables'
    | 'flowers'
    | 'auto'
    | 'milk'
    | 'grocery'
    | 'fuel'
    | 'gas'
    | 'fruits'
    | 'rent'
    | 'maintenance'
    | 'prasadam'
    | 'electricity'
    | 'cook'
    | 'bus'
    | 'water'
    | 'stationary'
    | 'other';
  quickNotes: string[];
}

export const EXPENSE_CATEGORIES: CategoryMeta[] = [
  {
    name: 'Adhoc Grocery',
    shortLabel: 'Adhoc Grocery',
    billRequired: 'Yes',
    color: '#F97316',
    bgTint: 'rgba(249, 115, 22, 0.22)',
    iconKey: 'grocery',
    quickNotes: ['ramdev', 'more supermarket', 'vim soaps & cleaning'],
  },
  {
    name: 'Auto Charges',
    shortLabel: 'Auto Charges',
    billRequired: 'No',
    color: '#3B82F6',
    bgTint: 'rgba(59, 130, 246, 0.22)',
    iconKey: 'auto',
    quickNotes: ['rapido auto - temple to centre', 'prasadam transport', 'center travel'],
  },
  {
    name: 'Bus Charges',
    shortLabel: 'Bus Charges',
    billRequired: 'Yes',
    color: '#06B6D4',
    bgTint: 'rgba(6, 182, 212, 0.22)',
    iconKey: 'bus',
    quickNotes: ['bus ticket', 'temple shuttle'],
  },
  {
    name: 'Cook Salary',
    shortLabel: 'Cook Salary',
    billRequired: 'Yes',
    color: '#14B8A6',
    bgTint: 'rgba(20, 184, 166, 0.22)',
    iconKey: 'cook',
    quickNotes: ['monthly kitchen stipend', 'special feast cook'],
  },
  {
    name: 'Electricity Bill',
    shortLabel: 'Electricity Bill',
    billRequired: 'Yes',
    color: '#EAB308',
    bgTint: 'rgba(234, 179, 8, 0.22)',
    iconKey: 'electricity',
    quickNotes: ['monthly EB bill', 'online payment receipt'],
  },
  {
    name: 'Flowers for the Deity',
    shortLabel: 'Flowers for the Deity',
    billRequired: 'No',
    color: '#EC4899',
    bgTint: 'rgba(236, 72, 153, 0.22)',
    iconKey: 'flowers',
    quickNotes: ['garland & loose flowers', 'tulsi & lotus', 'festival flowers'],
  },
  {
    name: 'Followup Prasadam',
    shortLabel: 'Followup Prasadam',
    billRequired: 'No',
    color: '#A855F7',
    bgTint: 'rgba(168, 85, 247, 0.22)',
    iconKey: 'prasadam',
    quickNotes: ['college outreach prasadam', 'sunday session snacks'],
  },
  {
    name: 'Fruits',
    shortLabel: 'Fruits',
    billRequired: 'No',
    color: '#FB923C',
    bgTint: 'rgba(251, 146, 60, 0.22)',
    iconKey: 'fruits',
    quickNotes: ['deity offering fruits', 'bananas & apples'],
  },
  {
    name: 'Fuel for 2 wheelers',
    shortLabel: 'Fuel for 2 wheelers',
    billRequired: 'Yes',
    color: '#F59E0B',
    bgTint: 'rgba(245, 158, 11, 0.22)',
    iconKey: 'fuel',
    quickNotes: ['petrol bill attached', 'bill not submitted', 'outreach travel'],
  },
  {
    name: 'Gas Cylinder',
    shortLabel: 'Gas Cylinder',
    billRequired: 'Yes',
    color: '#EF4444',
    bgTint: 'rgba(239, 68, 68, 0.22)',
    iconKey: 'gas',
    quickNotes: ['HP/Indane refill', 'commercial cylinder'],
  },
  {
    name: 'Milk & Curd',
    shortLabel: 'Milk & Curd',
    billRequired: 'No',
    color: '#38BDF8',
    bgTint: 'rgba(56, 189, 248, 0.22)',
    iconKey: 'milk',
    quickNotes: ['curd & milk', 'milk packets', 'sunday feast curd'],
  },
  {
    name: 'Other',
    shortLabel: 'Other',
    billRequired: 'No',
    color: '#94A3B8',
    bgTint: 'rgba(148, 163, 184, 0.22)',
    iconKey: 'other',
    quickNotes: ['wicks & agarbattis', 'batteries', 'spoons for session'],
  },
  {
    name: 'Rent',
    shortLabel: 'Rent',
    billRequired: 'Yes',
    color: '#8B5CF6',
    bgTint: 'rgba(139, 92, 246, 0.22)',
    iconKey: 'rent',
    quickNotes: ['monthly center rent', 'maintenance rent'],
  },
  {
    name: 'Water Cans',
    shortLabel: 'Water Cans',
    billRequired: 'No',
    color: '#0EA5E9',
    bgTint: 'rgba(14, 165, 233, 0.22)',
    iconKey: 'water',
    quickNotes: ['20L water cans', 'drinking water'],
  },
  {
    name: 'Stationary (Xerox)',
    shortLabel: 'Stationary (Xerox)',
    billRequired: 'Yes',
    color: '#64748B',
    bgTint: 'rgba(100, 116, 139, 0.22)',
    iconKey: 'stationary',
    quickNotes: ['flyers & printouts', 'registers & pens'],
  },
  {
    name: 'Two Wheeler Maintainance',
    shortLabel: 'Two Wheeler Maintainance',
    billRequired: 'Yes',
    color: '#6366F1',
    bgTint: 'rgba(99, 102, 241, 0.22)',
    iconKey: 'maintenance',
    quickNotes: ['bike service', 'puncture / oil change', 'bill not submitted'],
  },
  {
    name: 'Vegetables',
    shortLabel: 'Vegetables',
    billRequired: 'Yes',
    color: '#22C55E',
    bgTint: 'rgba(34, 197, 94, 0.22)',
    iconKey: 'vegetables',
    quickNotes: ['vegetables list', 'lemons', 'weekly market'],
  },
];

export const DEFAULT_DEVOTEES = [
  'Harsha Pr',
  'Madhav Pr',
  'Sai Krishna pr',
  'Narendra pr',
  'Sivakasi pr',
  'Charan pr',
  'Gautam pr',
  'Ys Jyoteesh',
  'Yaswanth Pr',
  'Umesh Pr',
  'Avinash pr',
  'Koshik Pr',
  'Vinod Pr',
  'Other Devotee',
];

export const SPREADSHEET_URL =
  'https://docs.google.com/spreadsheets/d/1-HgtV_s4eJoDm_1sklS4DrNFPv6IRyp_LwHdIX6CoWA/edit?gid=783841183#gid=783841183';

export function getCategoryMeta(categoryName: string): CategoryMeta {
  const lower = categoryName.trim().toLowerCase();
  return (
    EXPENSE_CATEGORIES.find((c) => c.name.toLowerCase() === lower) ||
    EXPENSE_CATEGORIES[EXPENSE_CATEGORIES.length - 1]
  );
}

export function formatINR(amount: number): string {
  const abs = Math.abs(amount);
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(abs);
  return `${amount < 0 ? '-' : ''}₹${formatted}`;
}
