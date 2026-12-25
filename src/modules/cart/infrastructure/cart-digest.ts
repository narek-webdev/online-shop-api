import { createHash } from 'node:crypto';
import type { CartVersion, VersionLine } from '../application/cart-version.js';

export class CartDigest implements CartVersion {
  calculate(cartId: string, items: readonly VersionLine[]) {
    const digest = createHash('sha256').update(cartId);
    for (const item of [...items].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0)) {
      digest.update(JSON.stringify([item.id, item.variantId, item.qty, item.unitPrice.toString(), item.isAvailable]));
    }
    return digest.digest('base64url');
  }
}
