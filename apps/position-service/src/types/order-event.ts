export type TransactionType = "BUY" | "SELL";

export interface OrderEvent {
  event_id: string;

  symbol: string;

  transaction_type: TransactionType;

  quantity: number;
}