export type AppTab = 'painel' | 'stock' | 'fiados' | 'relatorios' | 'criador';

export type PaymentMethod = 'cash' | 'mcx' | 'fiado';
export type PaidMethod = 'cash' | 'mcx';
export type SaleMode = 'unit' | 'box' | 'mixed';

export interface Product {
  id: string;
  name: string;
  saleMethod?: SaleMode;
  unitPrice: number;
  boxPrice: number;
  unitsPerBox: number;
  unitCostReal: number;
  stockUnits: number;
  lowStockThreshold: number;
  lastTransportCost?: number;
  createdAt: string;
  updatedAt: string;
}

export interface Sale {
  id: string;
  productId: string;
  productName: string;
  quantityUnits: number;
  saleMode: SaleMode;
  boxesSold: number;
  extraUnitsSold: number;
  totalAmount: number;
  capitalReturn: number;
  profitAmount: number;
  paymentMethod: PaymentMethod;
  fiadoId?: string;
  date: string; // YYYY-MM-DD local device date
  createdAt: string; // ISO timestamp
}

export type FiadoStatus = 'pending' | 'overdue' | 'paid';

export interface Fiado {
  id: string;
  saleId?: string;
  customerName: string;
  customerPhone?: string;
  productNameSummary: string;
  quantityUnits: number;
  totalAmount: number;
  capitalPortion: number;
  profitPortion: number;
  dueDate: string; // YYYY-MM-DD
  status: 'pending' | 'paid';
  paymentMethodPaid?: PaidMethod;
  date: string; // YYYY-MM-DD sale date
  createdAt: string;
  paidDate?: string; // YYYY-MM-DD when received
  paidAt?: string;
}

export interface Expense {
  id: string;
  description: string;
  category: string;
  amount: number;
  paymentMethod: PaidMethod;
  date: string; // YYYY-MM-DD
  createdAt: string;
}

export interface StockPurchase {
  id: string;
  productId: string;
  productName: string;
  quantityUnits: number;
  boxesAdded: number;
  extraUnitsAdded: number;
  purchaseCost: number;
  transportCost: number;
  totalCost: number;
  unitCostCalculated: number;
  deductFromCapital: boolean;
  date: string; // YYYY-MM-DD
  createdAt: string;
}

export interface CapitalAdjustment {
  id: string;
  previousAmount: number;
  newAmount: number;
  delta: number;
  reason: string;
  date: string;
  createdAt: string;
}

export interface ArchivedMonth {
  id: string;
  monthKey: string; // YYYY-MM
  monthLabel: string;
  totalSales: number;
  totalCashIn: number;
  totalMcxIn: number;
  totalExpenses: number;
  totalStockPurchases: number;
  grossProfit: number;
  netProfit: number;
  archivedAt: string;
}

export interface PastMonthsOperation {
  id: string;
  type: 'expense' | 'withdrawal';
  description: string;
  category: string;
  amount: number;
  date: string; // YYYY-MM-DD
  createdAt: string;
}

export interface CaixaStockData {
  version: number;
  products: Product[];
  sales: Sale[];
  fiados: Fiado[];
  expenses: Expense[];
  stockPurchases: StockPurchase[];
  capitalLiquid: number;
  capitalAdjustments: CapitalAdjustment[];
  reportsPin: string;
  archivedMonths: ArchivedMonth[];
  pastMonthsOperations: PastMonthsOperation[];
  resetAt?: string;
  lastUpdated: string;
}

export type SyncState = 'offline' | 'pending' | 'syncing' | 'synced' | 'local';

export interface PendingSyncOp {
  id: string;
  type: string;
  createdAt: string;
}

export type SubscriptionStatus = 'none' | 'pending' | 'active' | 'expired';

export interface UserAccount {
  uid: string;
  email: string;
  displayName: string;
  subscriptionStatus: SubscriptionStatus;
  planMonths: 0 | 6 | 12;
  activatedAt: string;
  expiresAt: string;
  activeKeyCode: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SubscriptionConfig {
  price6MonthsKz: number;
  price12MonthsKz: number;
  iban: string;
  bankName: string;
  bankHolderName: string;
  supportWhatsapp: string;
  updatedBy: string;
  updatedAt?: string;
}

export type ActivationRequestStatus = 'pending' | 'approved' | 'rejected';

export interface ActivationRequest {
  id: string;
  uid: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  planMonths: 6 | 12;
  amountKz: number;
  receiptDataUrl: string;
  receiptFileName: string;
  receiptMimeType: string;
  status: ActivationRequestStatus;
  issuedKeyCode: string;
  createdAt: string;
  updatedAt: string;
}

export type ActivationKeyStatus = 'unused' | 'used' | 'revoked';

export interface ActivationKey {
  code: string;
  planMonths: 6 | 12;
  assignedEmail: string;
  requestId: string;
  status: ActivationKeyStatus;
  usedByUid: string;
  usedByEmail: string;
  usedAt: string;
  createdByEmail: string;
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionEarning {
  id: string;
  requestId: string;
  uid: string;
  customerName: string;
  customerEmail: string;
  planMonths: 6 | 12;
  amountKz: number;
  activationType: 'key' | 'direct';
  keyCode: string;
  createdByEmail: string;
  createdAt: string;
}
