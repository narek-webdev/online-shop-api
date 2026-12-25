# Swagger UI walkthrough

[Setup](../../README.md) · [API reference](../api/Online-Shop-API-Design-Review.md) · [Purchase flow](../architecture/Technical-Design.md)

Use the [local server](http://127.0.0.1:3000/) with migrations applied. All paths below are relative to `/api/v1`. For a complete purchase, keep two browser tabs open. Register the seller in one and a buyer with a different email in the other. Each tab keeps its own authorization until reload.

| Stage | Who | Keep for the next step |
|---|---|---|
| [Sign in](#sign-in-with-swagger-ui) | Both | The current token pair for each account |
| [Activate a shop](#manage-a-shop-in-swagger-ui) | Seller | Shop ID and management ETag |
| [Publish a product](#manage-products-in-swagger) | Seller | Product ID and an in-stock variant ID |
| [Fill the cart](#manage-your-cart-in-swagger) | Buyer | Cart item IDs and the latest cart version |
| [Checkout and pay](#checkout-payment-and-fulfillment-in-swagger) | Buyer | Order ID and payment status |
| [Fulfill the sale](#checkout-payment-and-fulfillment-in-swagger) | Seller | Shop order ID and a fresh ETag after each step |

Category links, extra variants and profile edits are optional. Save deletion and archival steps for after delivery. To buy from multiple shops, repeat shop and product creation with different slugs and add one variant from each shop.

## Register an account

Open [Swagger UI](http://127.0.0.1:3000/) and try **Authentication → POST /users → Try it out → Execute** with disposable test data. A new account gets 201, repeating the email gets 409. Passwords are hashed with Argon2id.

## Sign in with Swagger UI

1. Open **Authentication → POST /auth/tokens** and choose the credentials example. Enter the registered email and password. The response contains an access token valid for 15 minutes and a refresh token valid for 30 days.
2. Swagger automatically authorizes this tab after login. To override it, use **Authorize** with just the access token. Run **GET /users/me** to read your profile.
3. To renew the session, choose the refresh example in **POST /auth/tokens** and supply the refresh token. Both old tokens expire immediately. Swagger replaces the access token automatically. Keep the new refresh token for the next renewal.
4. Run **DELETE /auth/tokens/current** to sign out of this session. The response is 204. Swagger clears the current authorization. Other sessions remain active. Clearing Swagger authorization alone only removes the token from the UI.

## Read API errors in Swagger UI

Open an operation and find its **Responses** section. Select an example for a status to see the expected problem details. After **Execute**, look at **Server response** for the actual result. Errors use `application/problem+json`. Use `code` for client logic and `detail` for the explanation. Up to 20 field errors appear in `errors`. For example, `/initial_variant/price` points to a nested body field and `/query/limit` points to a query parameter.

| Status | What to check |
| --- | --- |
| 400 | JSON syntax, required body, path IDs, query parameters, request headers or an invalid login grant |
| 401 | Sign in again or replace the bearer token |
| 403 / 404 | Check ownership and resource IDs. Private resources can appear missing to other users |
| 405 / 406 | Use a method in `Allow` and accept `application/vnd.online-shop.v1+json` |
| 409 | Check the conflict code. Retry a pending request with the same key. Use a fresh key for a changed request |
| 428 / 400 / 412 | Supply the missing If-Match header, fix its syntax or fetch a fresh ETag, respectively |
| 413 / 415 | Keep JSON within 16 KiB and use the documented Content-Type |
| 422 | Correct the body fields identified by `errors[].pointer` |
| 429 / 503 | Wait for the interval in `Retry-After`. Each write operation allows 15 requests per minute per IP |
| 500 | An unexpected server error occurred. Check the server logs |

## Edit your profile in Swagger UI

While signed in, run **GET /users/me**. Copy the response **ETag** including its quotes into **If-Match** on **PATCH /users/me**. Send only the fields you want to change using `application/merge-patch+json`, for example `{"name":"Ani"}`. Keep the ETag from the successful response for your next edit. If another client saved changes first, a 412 response means you should read the latest profile and review your changes before retrying.

## Manage a shop in Swagger UI

1. Sign in, then use **POST /shops** with a unique lowercase slug. The 201 response includes the inactive shop, its management URL in Location and its ETag. Copy `data.id` for the shopId field.
2. Use **GET /users/me/shops** to list your shops. Use **GET /shops/{shopId}** with `view=manage` to read the owner representation. An inactive shop returns 404 in the public view.
3. Send `{"status":"active"}` using **PATCH /shops/{shopId}** with the quoted management ETag in If-Match. The public list supports q, limit, cursor and sort. The owner list accepts status instead of q. Follow the next link without changing the filters. Cursors expire on restart unless CURSOR_SECRET is configured.
4. Read **GET /shops/{shopId}/design** with `view=manage`. Copy its own ETag for a partial PATCH or a complete PUT. Use the newest ETag for every subsequent change.
5. **DELETE /shops/{shopId}** archives the shop permanently using the shop management ETag. Outstanding sales block archival. Archived shops stay in the owner list and their slugs become reusable.

## Manage categories in Swagger

Sign in as the owner and use a shop that has not been archived. Open [Categories](http://127.0.0.1:3000/#/Categories). Paths below use the API base `/api/v1`.

1. **POST /shops/{shopId}/categories** with `{"name":"Books","slug":"books"}`. Expect 201 and save `data.id`. The description defaults to an empty string. Reusing the slug in this shop returns 409.
2. **GET /shops/{shopId}/categories** with `view=manage`. Try `q=books`, `sort=name` and `limit=1`. Follow the next link when present. Public reads require an active shop.
3. **GET /categories/{categoryId}** with `view=manage`. Copy the quoted ETag. **PATCH /categories/{categoryId}** with that If-Match and `{"name":"New books"}` using `application/merge-patch+json`. Save the returned ETag. A stale value returns 412 and an omitted header returns 428.
4. **GET /categories/{categoryId}/products** returns an empty page for a new category. To check assignments, use an existing product from the same shop. Use the product ID from the creation response below.
5. **PUT /products/{productId}/categories/{categoryId}** twice without a body or If-Match. Both calls return 204. Check both **GET /products/{productId}/categories** and **GET /categories/{categoryId}/products** with `view=manage`. Public views require an active product and shop.
6. **DELETE /categories/{categoryId}** with the latest management ETag returns 409 while linked. **DELETE /products/{productId}/categories/{categoryId}** removes only the link and returns 204 even if repeated.
7. **DELETE /categories/{categoryId}** with the current management ETag returns 204 once no products remain assigned. A subsequent category GET returns 404.

## Manage products in Swagger

Sign in as a shop owner and open [Products](http://127.0.0.1:3000/#/Products). Use a non-archived shop.

1. **POST /shops/{shopId}/products** creates a draft with its first variant. Save the product ID and quoted ETag from the 201 response. The example price is USD 25.00.

   ```json
   {
     "title": "Classic T-Shirt",
     "slug": "classic-t-shirt",
     "initial_variant": {
       "sku": "SHIRT-BLK-XL",
       "attributes": { "color": "black", "size": "XL" },
       "price": 2500,
       "qty": 10
     }
   }
   ```

2. **GET /shops/{shopId}/products** with `view=manage&status=draft` lists drafts. **GET /products/{productId}** with `view=manage` supplies the current management ETag. The same draft returns 404 without the management view.
3. **PATCH /products/{productId}** with the quoted If-Match and `{"status":"active"}` publishes the product when its shop is active. Save the new ETag. Use the category assignment operation above to link a category. Try the variant operations below before archiving the product.
4. **GET /products** lists active products in active shops. Try `shop_id`, repeated `category_id`, `q`, `min_price`, `max_price`, `is_available` and `sort=min_price`. Price filters use integer USD cents. Follow the next link without changing filters.
5. **DELETE /products/{productId}** with the latest management ETag archives the product and returns 204. Public GET now returns 404. Owners can still read it with `view=manage`.

## Manage product variants in Swagger

Open [Product Variants](http://127.0.0.1:3000/#/Product%20Variants) as the owner. Use the T-shirt product above before archiving it.

1. **GET /products/{productId}/variants** with `view=manage` returns the initial variant and its SKU and quantity. Try `is_available`, `sort=created_at` and `limit=1`. A public request omits SKU and quantity and requires an active product in an active shop.
2. **POST /products/{productId}/variants** with `{"sku":"SHIRT-BLU-M","attributes":{"color":"blue","size":"M"},"price":2700,"qty":8}`. Expect 201. Reusing this SKU in the shop or this attribute combination on the same product returns 409.
3. **GET /variants/{variantId}** with `view=manage` returns the variant management ETag. Use the variant ID from step 2 and copy the ETag including its quotes.
4. **PATCH /variants/{variantId}** with that If-Match and `{"price":2600,"qty":5}` using `application/merge-patch+json`. Changes to attributes merge by key. Save the new ETag. A stale ETag returns 412 and a missing one returns 428.
5. **DELETE /variants/{variantId}** with the new If-Match archives the variant and returns 204. Public GET returns 404. The archived variant remains visible without edit actions in the management view. An active product must retain at least one non-archived variant.

## Manage your cart in Swagger

Apply pending migrations with `npm run db:deploy` before using the cart. Sign in and open [Cart](http://127.0.0.1:3000/#/Cart). Choose an in-stock variant from an active product in an active shop. Use the variant ID from **GET /products/{productId}/variants**.

1. **GET /users/me/cart** shows the quantity sum, total in USD cents and checkout version. An empty cart has zero units and zero total.
2. **POST /users/me/cart/items** with a fresh `Idempotency-Key` and `{"variant_id":"<variant UUID>","qty":1}` returns 201. Save the line ID and ETag. Repeating the request with the same key replays the result for 24 hours. A different quantity with that key or the same variant with a new key returns 409.
3. **GET /users/me/cart/items** lists current prices and availability. Use `limit`, `sort` and the next cursor for pagination. Unavailable items remain in the provisional total.
4. **GET /users/me/cart/items/{itemId}** returns the current item ETag. Copy it including quotes.
5. **PATCH /users/me/cart/items/{itemId}** with that If-Match and `{"qty":2}` sets the absolute quantity when stock permits. Use `application/merge-patch+json`. Save the new ETag. A stale value returns 412 and an omitted one returns 428.
6. **DELETE /users/me/cart/items/{itemId}** with the new If-Match returns 204. Use a fresh key to add the same variant again. Stock is unchanged throughout.

## Checkout, payment and fulfillment in Swagger

Run `npm run db:deploy` on an existing installation to add purchase replay storage. Use [Swagger UI](http://127.0.0.1:3000/) for the following manual workflow.

1. **As the buyer**, add available variants to your cart. Copy `data.version` from **GET /users/me/cart** and the selected line IDs from **GET /users/me/cart/items**. Choose lines from two shops to see the split. Leave another line unselected to see it stay in the cart.
2. **POST /orders** with a fresh `Idempotency-Key` and the body below. Replace the placeholders with your current values. Save the returned order ID.

   ```json
   {
     "cart_version": "<cart version>",
     "item_ids": ["<first cart item UUID>", "<second cart item UUID>"]
   }
   ```

3. **GET /orders** lists your purchases. **GET /orders/{orderId}** initially shows `pending` and `unpaid`. **GET /orders/{orderId}/shop-orders** lists each shop subtotal. **GET /shop-orders/{shopOrderId}/items** shows the saved purchase details. Checkout does not reduce stock.
4. **POST /orders/{orderId}/payments** with a new `Idempotency-Key` and no body. The local simulator uses the original order amount. A successful attempt returns 201 and marks the order paid. Replaying this key returns the same payment ID. A different key after success returns 409. **GET /orders/{orderId}/payments** lists attempts. **GET /payments/{paymentId}** returns one attempt.
5. **As the shop owner**, use **GET /shops/{shopId}/orders** to find the sale. After payment, copy the quoted ETag from **GET /shop-orders/{shopOrderId}**. Send **PATCH /shop-orders/{shopOrderId}** with that If-Match and `{"status":"confirmed"}` using `application/merge-patch+json`. Continue with `processing`, `shipped` and `delivered`, using the latest ETag each time. The buyer sees `completed` once all shops deliver.
6. Order, shop order and payment lists accept `status`, inclusive `created_from`, exclusive `created_to`, `sort`, `limit` and `cursor`. Item history accepts pagination and sort only.

For a local decline, set `PAYMENT_SIMULATION=failed` in the server environment and restart the API. The attempt is recorded with status `failed`, the order stays unpaid and stock stays unchanged. Restore `PAYMENT_SIMULATION=succeeded` and restart before retrying with a fresh key. The API never takes payment card data or processes real charges.

Checkout results are replayable for 24 hours and payment results for seven days. Retry an in-flight request after the indicated delay. Use a new key after correcting a stale cart or an availability conflict.

## Close an account

**DELETE /users/me** closes the signed-in account on every device. Use **DELETE /auth/tokens/current** for a single logout. Active shops and unresolved purchases or sales block closure. To close a disposable account in Swagger, copy the latest quoted ETag from **GET /users/me** into **If-Match** and send no body. A 204 response means the account is closed. The user row and order history remain. A new registration with the same email creates a separate account.
