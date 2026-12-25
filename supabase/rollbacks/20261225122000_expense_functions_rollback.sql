-- تراجع عن 20261225122000_expense_functions.sql
-- يحذف الدالتين المضافتين فقط، دون المساس بجدول المصروفات أو بأي بيانات.

drop function if exists public.save_expense(bigint, date, text, text, bigint);
drop function if exists public.delete_expense(bigint);
