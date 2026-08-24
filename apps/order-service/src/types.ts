export interface OrderEvent { event_id: string; symbol: string; transaction_type: "BUY" | "SELL"; quantity: number; }
export interface ProcessingSummary { totalRows: number; accepted: number; rejected: number; delivered: number; duplicates: number; permanentlyFailed: number; elapsedMs: number; }
