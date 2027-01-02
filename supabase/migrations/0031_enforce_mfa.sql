-- Migration 0031: Enforce verified MFA (AAL2) server-side for super_admin accounts
-- with at least one verified factor in auth.mfa_factors.
-- Keeps the exact signature, security definer, stable, and search_path = public.

create or replace function public.is_staff_with(roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.staff s
    where s.id = auth.uid()
      and s.disabled = false
      and s.role = any(roles)
      and (
        s.role <> 'super_admin'
        or not exists (
          select 1
          from auth.mfa_factors f
          where f.user_id = s.id
            and f.status = 'verified'
        )
        or coalesce(auth.jwt()->>'aal', '') = 'aal2'
      )
  );
$$;

revoke all on function public.is_staff_with(text[]) from public, anon;
grant execute on function public.is_staff_with(text[]) to authenticated;
