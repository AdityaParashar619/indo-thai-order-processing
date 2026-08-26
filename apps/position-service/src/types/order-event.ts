export type TransactionType = "BUY" | "SELL";

export interface OrderEvent {
  event_id: string;

  symbol: string;

  transaction_type: TransactionType;

  quantity: number;
}
export type ProcessingResult =
  | {
      status: "accepted";
      event_id: string;
      symbol: string;
      position: number;
    }
  | {
      status: "duplicate";
      event_id: string;
    };
