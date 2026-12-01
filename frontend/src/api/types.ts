export type TransactionType = "expense" | "income";

export interface TransactionInput {
  type: TransactionType;
  amount: string;
  date: string;
  description: string;
  category: string;
}

export interface Transaction extends TransactionInput {
  id: string;
  source: "manual" | "ai";
  created_at: string;
  updated_at: string;
}

export type Categories = Record<TransactionType, string[]>;

export interface TransactionFilters {
  q: string;
  type: TransactionType | "";
  category: string;
  date_from: string;
  date_to: string;
}

export interface TransactionPage {
  items: Transaction[];
  page: number;
  limit: number;
  total: number;
  total_pages: number;
  total_income: string;
  total_expenses: string;
}
