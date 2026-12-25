-- Replay records are independent of cart lines so deleting a line cannot repeat a purchase intent.
CREATE TABLE cart_additions (
    cart_id uuid NOT NULL REFERENCES carts(id) ON DELETE CASCADE ON UPDATE RESTRICT,
    request_key varchar(128) NOT NULL CHECK (length(request_key) > 0),
    variant_id uuid NOT NULL,
    qty smallint NOT NULL CHECK (qty BETWEEN 1 AND 999),
    result text NOT NULL,
    expires_at timestamptz NOT NULL DEFAULT (clock_timestamp() + interval '24 hours'),
    PRIMARY KEY (cart_id, request_key)
);
CREATE INDEX cart_additions_expiry ON cart_additions(expires_at);
