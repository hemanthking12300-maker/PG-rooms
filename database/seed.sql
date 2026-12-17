-- Default sharing tier pricing structure across 1-5 sharing types (PostgreSQL / Supabase)
-- PG rooms themselves are added dynamically by the Administrator via Manage Rooms.

INSERT INTO public.sharing_pricing (sharing_type, capacity, price_day, price_week, price_month, price_year)
VALUES
  ('1-Sharing', 1, 600.00, 3500.00, 12000.00, 130000.00),
  ('2-Sharing', 2, 450.00, 2500.00, 8500.00, 92000.00),
  ('3-Sharing', 3, 350.00, 2000.00, 7200.00, 78000.00),
  ('4-Sharing', 4, 300.00, 1700.00, 6500.00, 70000.00),
  ('5-Sharing', 5, 250.00, 1400.00, 5500.00, 60000.00)
ON CONFLICT (sharing_type) DO NOTHING;
