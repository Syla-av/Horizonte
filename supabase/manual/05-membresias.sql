-- Después de aplicar migraciones y cargar la semilla.
-- Crear las cuentas ficticias en Authentication > Users, con email confirmado.
-- Cambiar únicamente los valores de las dos variables text. Usar UUID de Auth, nunca contraseñas.
begin;

do $memberships$
declare
  user_a_text text := 'UUID_DE_AUTH_A';
  user_b_text text := 'UUID_DE_AUTH_B';
  user_a uuid;
  user_b uuid;
  institution_a uuid := 'c017ef01-2027-4000-8000-000000000001';
  institution_b uuid := 'c017ef01-2027-4000-8000-000000000002';
begin
  if user_a_text !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
     or user_b_text !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
    raise exception 'Completa ambas variables con los UUID de usuarios ficticios de Auth';
  end if;
  user_a := user_a_text::uuid;
  user_b := user_b_text::uuid;
  if user_a = user_b or (select count(*) from auth.users
      where id in (user_a,user_b) and email_confirmed_at is not null
      and split_part(lower(email), '@', 2) = 'correo.example') <> 2 then
    raise exception 'Se requieren dos usuarios ficticios distintos y confirmados con dominio correo.example';
  end if;
  if exists (select from horizonte.memberships
             where (user_id=user_a and institution_id<>institution_a)
                or (user_id=user_b and institution_id<>institution_b)) then
    raise exception 'Ya existe una membresía en otra institución. Revisar antes de continuar.';
  end if;

  insert into horizonte.profiles (id, display_name)
  values (user_a,'Administrador de prueba A'), (user_b,'Administrador de prueba B')
  on conflict (id) do nothing;

  insert into horizonte.memberships (institution_id, user_id)
  values (institution_a,user_a), (institution_b,user_b)
  on conflict (institution_id,user_id) do nothing;

  if (select count(*) from horizonte.memberships where active
      and ((user_id=user_a and institution_id=institution_a) or
           (user_id=user_b and institution_id=institution_b))) <> 2 then
    raise exception 'Las membresías no quedaron activas. Consultar su estado antes de continuar.';
  end if;
end;
$memberships$;

commit;

select i.name as institution, count(*) filter (where m.active) as active_members,
       count(m.user_id) as total_members
from horizonte.institutions i
left join horizonte.memberships m on m.institution_id=i.id
where i.id in ('c017ef01-2027-4000-8000-000000000001','c017ef01-2027-4000-8000-000000000002')
group by i.id,i.name
order by i.id;
