DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'favorites'
    ) THEN
        INSERT INTO "wishlists" ("id", "created_at", "updated_at", "name", "is_default", "user_id")
        SELECT
            CONCAT('default-wishlist-', source."user_id"),
            CURRENT_TIMESTAMP,
            CURRENT_TIMESTAMP,
            CASE
                WHEN EXISTS (
                    SELECT 1
                    FROM "wishlists" existing_named
                    WHERE existing_named."user_id" = source."user_id"
                      AND existing_named."name" = 'Favorites'
                )
                THEN 'Liked'
                ELSE 'Favorites'
            END,
            true,
            source."user_id"
        FROM (
            SELECT DISTINCT "user_id"
            FROM "favorites"
        ) source
        WHERE NOT EXISTS (
            SELECT 1
            FROM "wishlists" existing_default
            WHERE existing_default."user_id" = source."user_id"
              AND existing_default."is_default" = true
        );

        INSERT INTO "wishlist_items" ("id", "created_at", "wishlist_id", "product_id")
        SELECT
            CONCAT('migrated-favorite-', favorite."id"),
            favorite."created_at",
            default_wishlist."id",
            favorite."product_id"
        FROM "favorites" favorite
        INNER JOIN "wishlists" default_wishlist
            ON default_wishlist."user_id" = favorite."user_id"
           AND default_wishlist."is_default" = true
        LEFT JOIN "wishlist_items" existing_item
            ON existing_item."wishlist_id" = default_wishlist."id"
           AND existing_item."product_id" = favorite."product_id"
        WHERE existing_item."id" IS NULL;
    END IF;
END $$;

DROP TABLE IF EXISTS "favorites";
