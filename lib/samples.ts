import { emptyWorkspace, type Product, type Workspace } from './workspace';
const common: Omit<
  Product,
  | 'id'
  | 'name'
  | 'brand'
  | 'category'
  | 'features'
  | 'specifications'
  | 'dimensions'
  | 'uses'
  | 'benefits'
  | 'audience'
  | 'needs'
  | 'differentiators'
  | 'price'
  | 'existing'
  | 'limitations'
  | 'fulfilment'
  | 'returns'
  | 'type'
> = {
  currency: 'USD',
  markets: ['Etsy', 'Amazon', 'Shopify'],
  voice: 'Warm',
  language: 'English',
  evidence: '',
};
const physical: Product = {
  ...common,
  id: '4699e1b1-4d52-423d-b62a-da42a46414d0',
  name: 'Linen weekly planner',
  brand: 'Juniper Paper',
  category: 'Undated weekly planner',
  type: 'Physical',
  features: 'Open week spread\nUndated pages\nLay-flat binding\nLinen cover\nNotes area',
  specifications: 'Linen cover\n120 gsm paper',
  dimensions: 'A5 · 148 × 210 mm',
  uses: 'Weekly planning\nProject planning',
  benefits: 'Start on any week\nSee a week at a glance\nKeep notes beside appointments',
  audience: 'Desk-based planners',
  needs: 'A weekly overview with space for notes',
  differentiators: 'Undated layout with a separate notes area',
  price: '18.00',
  limitations: 'Printed in English',
  fulfilment: 'Ships in a protective mailer. Check the checkout estimate.',
  returns: 'Contact the seller to confirm the applicable return steps.',
  existing:
    'Best organiser ever\nGuaranteed to double productivity.\nLinen cover and undated weekly pages.',
};
const digital: Product = {
  ...common,
  id: '7202d6c2-8ac9-4dd2-b38e-302c026ca742',
  name: 'Studio inventory spreadsheet',
  brand: 'Juniper Paper',
  category: 'Inventory template',
  type: 'Digital',
  features:
    'Stock and reorder sheets\nEditable category list\nSample rows\nInstructions tab\nPrint-friendly stock view',
  specifications: 'XLSX spreadsheet\nRequires software that opens XLSX',
  dimensions: 'Single workbook',
  uses: 'Track stock\nPrepare reorder reviews',
  benefits: 'Group items by category\nRecord stock counts and reorder notes',
  audience: 'Independent craft sellers',
  needs: 'One place to record small-batch inventory',
  differentiators: 'Stock and reorder review in the same workbook',
  price: '12.00',
  limitations: 'Macros and marketplace sync are unavailable',
  fulfilment: 'Download the XLSX file after payment.',
  returns: 'Review the seller’s digital download terms before purchase.',
  existing:
    'Inventory spreadsheet\nEco-friendly and guaranteed to prevent stockouts.\nEditable category list.',
};
export const demoWorkspace: Workspace = { ...emptyWorkspace, products: [physical, digital] };
