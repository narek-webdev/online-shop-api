export type VersionLine = {
  id: string; variantId: string; qty: number; unitPrice: bigint; isAvailable: boolean;
};

export interface CartVersion {
  calculate(cartId: string, items: readonly VersionLine[]): string;
}
