export type ExtractedReceipt = {
  merchant?: string;
  date?: string;
  amountCents?: number;
  categorySuggestion?: string;
};

export type ReceiptExtractor = {
  extract(receipt: { bytes: Uint8Array; mimeType: string }): Promise<ExtractedReceipt | null>;
};

/** Text recognition is not part of the first version. A real one can replace this later. */
export const noopExtractor: ReceiptExtractor = {
  extract: async () => null,
};
