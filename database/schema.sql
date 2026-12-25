-- PostgreSQL design for an empty database. No application roles or seed data.
BEGIN;

CREATE DOMAIN usd_cents AS bigint CHECK (VALUE BETWEEN 0 AND 9007199254740991);
CREATE DOMAIN url_slug AS varchar(100) CHECK (VALUE ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
CREATE DOMAIN hex_color AS varchar(7) CHECK (VALUE ~ '^#[0-9A-Fa-f]{6}$');

CREATE TABLE users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    name varchar(120) NOT NULL CHECK (length(name) > 0),
    surname varchar(120) NOT NULL CHECK (length(surname) > 0),
    email varchar(254) NOT NULL CHECK (length(email) >= 3),
    password_hash text NOT NULL CHECK (length(password_hash) > 0),
    deleted_at timestamptz
);
CREATE UNIQUE INDEX users_email ON users (lower(email)) WHERE deleted_at IS NULL;

CREATE TABLE auth_sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE RESTRICT,
    access_hash varchar(64) NOT NULL UNIQUE,
    refresh_hash varchar(64) NOT NULL UNIQUE,
    access_expires_at timestamptz NOT NULL,
    refresh_expires_at timestamptz NOT NULL,
    CHECK (access_expires_at < refresh_expires_at)
);
CREATE INDEX auth_sessions_user_id_idx ON auth_sessions(user_id);

CREATE TABLE shops (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    owner_id uuid NOT NULL REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    title varchar(120) NOT NULL CHECK (length(title) > 0),
    description varchar(2000) NOT NULL DEFAULT '',
    slug url_slug NOT NULL,
    status text NOT NULL DEFAULT 'inactive' CHECK (status IN ('inactive','active','archived'))
);
CREATE UNIQUE INDEX shops_slug ON shops (slug) WHERE status <> 'archived';
CREATE INDEX shops_owner ON shops (owner_id, created_at DESC, id DESC);

CREATE TABLE shop_designs (
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    shop_id uuid PRIMARY KEY REFERENCES shops(id) ON UPDATE RESTRICT ON DELETE CASCADE,
    theme_type text NOT NULL DEFAULT 'light' CHECK (theme_type IN ('light','dark')),
    font_family varchar(100) NOT NULL DEFAULT 'Arial' CHECK (length(font_family) > 0),
    font_size smallint NOT NULL DEFAULT 16 CHECK (font_size BETWEEN 8 AND 72),
    primary_color hex_color NOT NULL DEFAULT '#2457DB',
    background_color hex_color NOT NULL DEFAULT '#FFFFFF',
    text_color hex_color NOT NULL DEFAULT '#182035',
    button_color hex_color NOT NULL DEFAULT '#2457DB',
    button_text_color hex_color NOT NULL DEFAULT '#FFFFFF',
    button_border_radius smallint NOT NULL DEFAULT 8 CHECK (button_border_radius BETWEEN 0 AND 64),
    card_background_color hex_color NOT NULL DEFAULT '#FFFFFF',
    card_border_radius smallint NOT NULL DEFAULT 8 CHECK (card_border_radius BETWEEN 0 AND 64)
);

CREATE TABLE categories (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    shop_id uuid NOT NULL REFERENCES shops(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    name varchar(120) NOT NULL CHECK (length(name) > 0),
    description varchar(2000) NOT NULL DEFAULT '',
    slug url_slug NOT NULL,
    UNIQUE (shop_id, slug),
    UNIQUE (shop_id, id)
);

CREATE TABLE products (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    shop_id uuid NOT NULL REFERENCES shops(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    title varchar(120) NOT NULL CHECK (length(title) > 0),
    description varchar(2000) NOT NULL DEFAULT '',
    slug url_slug NOT NULL,
    images text[] NOT NULL DEFAULT '{}' CHECK (cardinality(images) <= 10),
    status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','archived')),
    UNIQUE (shop_id, id)
);
CREATE UNIQUE INDEX products_slug ON products (shop_id, slug) WHERE status <> 'archived';
CREATE INDEX products_catalog ON products (shop_id, created_at DESC, id DESC);
CREATE INDEX published_products ON products (created_at DESC, id DESC) WHERE status = 'active';

CREATE TABLE product_categories (
    shop_id uuid NOT NULL,
    product_id uuid NOT NULL,
    category_id uuid NOT NULL,
    PRIMARY KEY (product_id, category_id),
    FOREIGN KEY (shop_id, product_id) REFERENCES products(shop_id, id) ON UPDATE RESTRICT ON DELETE CASCADE,
    FOREIGN KEY (shop_id, category_id) REFERENCES categories(shop_id, id) ON UPDATE RESTRICT ON DELETE RESTRICT
);
CREATE INDEX category_products ON product_categories (category_id, product_id);

CREATE TABLE product_variants (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    shop_id uuid NOT NULL,
    product_id uuid NOT NULL,
    sku varchar(80) NOT NULL CHECK (length(sku) > 0),
    attributes jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(attributes) = 'object'),
    price usd_cents NOT NULL,
    qty integer NOT NULL CHECK (qty BETWEEN 0 AND 999999),
    archived_at timestamptz,
    FOREIGN KEY (shop_id, product_id) REFERENCES products(shop_id, id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    UNIQUE (shop_id, product_id, id)
);
CREATE UNIQUE INDEX variant_sku ON product_variants (shop_id, sku) WHERE archived_at IS NULL;
CREATE UNIQUE INDEX variant_options ON product_variants (product_id, md5(attributes::text))
    WHERE archived_at IS NULL;
CREATE INDEX variants_product ON product_variants (product_id, price);

CREATE TABLE carts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    user_id uuid NOT NULL UNIQUE REFERENCES users(id) ON UPDATE RESTRICT ON DELETE CASCADE
);

CREATE TABLE cart_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    cart_id uuid NOT NULL REFERENCES carts(id) ON UPDATE RESTRICT ON DELETE CASCADE,
    variant_id uuid NOT NULL REFERENCES product_variants(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    qty smallint NOT NULL CHECK (qty BETWEEN 1 AND 999),
    UNIQUE (cart_id, variant_id)
);
CREATE INDEX cart_variant ON cart_items (variant_id);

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

CREATE TABLE purchase_replays (
    user_id uuid NOT NULL REFERENCES users(id) ON UPDATE RESTRICT ON DELETE CASCADE,
    target varchar(96) NOT NULL,
    request_key varchar(128) NOT NULL CHECK (length(request_key) > 0),
    payload text NOT NULL,
    result text NOT NULL,
    expires_at timestamptz NOT NULL,
    PRIMARY KEY (user_id, target, request_key)
);
CREATE INDEX purchase_replays_expiry ON purchase_replays(expires_at);

CREATE TABLE orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    user_id uuid NOT NULL REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    total_amount usd_cents NOT NULL,
    payment_status text NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid','paid')),
    UNIQUE (id, total_amount)
);
CREATE INDEX buyer_orders ON orders (user_id, created_at DESC, id DESC);

CREATE TABLE shop_orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    order_id uuid NOT NULL REFERENCES orders(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    shop_id uuid NOT NULL REFERENCES shops(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','processing','shipped','delivered')),
    subtotal usd_cents NOT NULL,
    UNIQUE (order_id, shop_id),
    UNIQUE (shop_id, id)
);
CREATE INDEX merchant_orders ON shop_orders (shop_id, created_at DESC, id DESC);

CREATE TABLE order_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    shop_id uuid NOT NULL,
    shop_order_id uuid NOT NULL,
    product_id uuid NOT NULL,
    variant_id uuid NOT NULL,
    product_title varchar(120) NOT NULL CHECK (length(product_title) > 0),
    variant_attributes jsonb NOT NULL CHECK (jsonb_typeof(variant_attributes) = 'object'),
    qty smallint NOT NULL CHECK (qty BETWEEN 1 AND 999),
    unit_price usd_cents NOT NULL,
    total_amount usd_cents GENERATED ALWAYS AS (unit_price::numeric * qty) STORED NOT NULL,
    FOREIGN KEY (shop_id, shop_order_id) REFERENCES shop_orders(shop_id, id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    FOREIGN KEY (shop_id, product_id, variant_id) REFERENCES product_variants(shop_id, product_id, id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    UNIQUE (shop_order_id, variant_id)
);
CREATE INDEX ordered_variant ON order_items (variant_id);

CREATE TABLE payments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    order_id uuid NOT NULL,
    amount usd_cents NOT NULL,
    status text NOT NULL CHECK (status IN ('succeeded','failed')),
    FOREIGN KEY (order_id, amount) REFERENCES orders(id, total_amount) ON UPDATE RESTRICT ON DELETE RESTRICT
);
CREATE UNIQUE INDEX one_success_per_order ON payments (order_id) WHERE status = 'succeeded';
CREATE INDEX payment_history ON payments (order_id, created_at DESC, id DESC);

-- Prevent a payment from being recorded without a matching paid state at commit.
CREATE FUNCTION verify_paid_state() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    target uuid;
BEGIN
    IF TG_TABLE_NAME = 'payments' THEN
        target := NEW.order_id;
    ELSE
        target := NEW.id;
    END IF;
    IF EXISTS (
        SELECT 1 FROM orders o WHERE o.id = target
        AND (o.payment_status = 'paid') <> EXISTS (
            SELECT 1 FROM payments p WHERE p.order_id = target AND p.status = 'succeeded'
        )
    ) THEN
        RAISE EXCEPTION 'Payment state mismatch' USING ERRCODE = '23514';
    END IF;
    RETURN NULL;
END;
$$;
CREATE CONSTRAINT TRIGGER check_order_paid AFTER INSERT OR UPDATE ON orders
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION verify_paid_state();
CREATE CONSTRAINT TRIGGER check_payment_paid AFTER INSERT ON payments
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION verify_paid_state();

CREATE FUNCTION protect_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Immutable history: %', TG_TABLE_NAME USING ERRCODE = '23514';
END;
$$;
CREATE TRIGGER protect_items BEFORE UPDATE OR DELETE ON order_items
    FOR EACH ROW EXECUTE FUNCTION protect_history();
CREATE TRIGGER protect_payments BEFORE UPDATE OR DELETE ON payments
    FOR EACH ROW EXECUTE FUNCTION protect_history();

CREATE FUNCTION touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at := clock_timestamp();
    RETURN NEW;
END;
$$;
CREATE TRIGGER touch BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER touch BEFORE UPDATE ON shops FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER touch BEFORE UPDATE ON shop_designs FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER touch BEFORE UPDATE ON categories FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER touch BEFORE UPDATE ON products FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER touch BEFORE UPDATE ON product_variants FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER touch BEFORE UPDATE ON carts FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER touch BEFORE UPDATE ON cart_items FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER touch BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER touch BEFORE UPDATE ON shop_orders FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

COMMIT;
