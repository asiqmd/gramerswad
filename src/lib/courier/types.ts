export type BookingInput = {
  invoice: string; // our order number
  recipientName: string;
  recipientPhone: string;
  recipientAddress: string;
  codAmount: number; // whole taka, as couriers expect
  note?: string | null;
  weightKg?: number;
};

export type BookingResult = {
  consignmentId: string;
  trackingCode: string;
  rawStatus: string;
  payload: unknown;
};

export type FraudReport = {
  total: number;
  delivered: number;
  cancelled: number;
  raw: unknown;
};

export interface CourierProvider {
  name: string;
  book(input: BookingInput): Promise<BookingResult>;
  /** Several at once; providers without a bulk API fall back to one by one. */
  bookMany?(inputs: BookingInput[]): Promise<(BookingResult | { error: string; invoice: string })[]>;
  status(consignmentId: string): Promise<string>;
  balance?(): Promise<number | null>;
  fraudCheck?(phone: string): Promise<FraudReport | null>;
  trackingUrl(trackingCode: string): string;
}

export class CourierError extends Error {
  constructor(message: string, public payload?: unknown) {
    super(message);
    this.name = "CourierError";
  }
}
