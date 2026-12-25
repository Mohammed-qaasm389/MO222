-- تراجع عن 20261225123000_import_expenses.sql
-- يحذف الدالة المضافة فقط، دون المساس بجدول المصروفات أو بأي بيانات.

drop function if exists public.import_expenses(jsonb);
