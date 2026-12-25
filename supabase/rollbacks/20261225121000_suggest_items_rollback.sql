-- تراجع عن 20261225121000_suggest_items.sql
-- لا يمس أي بيانات؛ يحذف الدالة القرائية المضافة فقط.

drop function if exists public.suggest_items(text, integer);
