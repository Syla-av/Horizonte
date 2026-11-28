-- Crear primero preview-a@correo.example en Authentication > Users y confirmar su correo.
-- Si usaste otra dirección ficticia de correo.example, cambia solo test_email.
begin;

do $admin$
declare
  test_email constant text := 'preview-a@correo.example';
  institution constant uuid := 'c017ef01-2027-4000-8000-000000000001';
  matching_users uuid[];
  admin_id uuid;
begin
  if test_email !~* '^[^@[:space:]]+@correo[.]example$' then
    raise exception 'Usa una dirección ficticia del dominio correo.example';
  end if;

  if not exists (select from horizonte.institutions where id=institution) then
    raise exception 'Falta Colegio Horizonte. Ejecuta primero 05-datos-horizonte.sql';
  end if;

  select array_agg(id) into matching_users
  from auth.users
  where lower(email)=lower(test_email) and email_confirmed_at is not null;

  if coalesce(cardinality(matching_users),0) <> 1 then
    raise exception 'Debe existir una única cuenta confirmada en Authentication > Users para %', test_email;
  end if;
  admin_id := matching_users[1];

  if exists (select from horizonte.memberships where user_id=admin_id and institution_id<>institution) then
    raise exception 'La cuenta ya tiene una membresía en otra institución. Revisa la cuenta elegida.';
  end if;

  insert into horizonte.profiles (id, display_name)
  values (admin_id, 'Administrador de prueba A')
  on conflict (id) do nothing;

  insert into horizonte.memberships (institution_id, user_id)
  values (institution, admin_id)
  on conflict (institution_id,user_id) do nothing;

  if not exists (select from horizonte.memberships where institution_id=institution and user_id=admin_id and active) then
    raise exception 'La membresía existente está inactiva. Revisa su estado antes de continuar.';
  end if;
end;
$admin$;

commit;

-- Consulta de verificación
select i.name as institution, p.display_name, m.role, m.active
from horizonte.memberships m
join horizonte.institutions i on i.id=m.institution_id
join horizonte.profiles p on p.id=m.user_id
where i.id='c017ef01-2027-4000-8000-000000000001'
order by m.active desc, p.display_name;
