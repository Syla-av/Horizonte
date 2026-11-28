-- Después de aplicar migraciones y cargar la semilla.
-- Crear las cuentas ficticias en Authentication > Users, con email confirmado.
-- Con las dos direcciones indicadas en la guía, pegar y ejecutar el archivo completo.
-- Si usaste otras direcciones ficticias de correo.example, cambia solo email_a y email_b.
begin;

do $memberships$
declare
  email_a constant text := 'preview-a@correo.example';
  email_b constant text := 'preview-b@correo.example';
  matches_a uuid[];
  matches_b uuid[];
  user_a uuid;
  user_b uuid;
  institution_a uuid := 'c017ef01-2027-4000-8000-000000000001';
  institution_b uuid := 'c017ef01-2027-4000-8000-000000000002';
begin
  if lower(email_a) = lower(email_b)
     or email_a !~* '^[^@[:space:]]+@correo[.]example$'
     or email_b !~* '^[^@[:space:]]+@correo[.]example$' then
    raise exception 'Usa dos direcciones ficticias distintas del dominio correo.example';
  end if;

  select array_agg(id) filter (where lower(email)=lower(email_a)),
         array_agg(id) filter (where lower(email)=lower(email_b))
    into matches_a, matches_b
    from auth.users
    where lower(email) in (lower(email_a), lower(email_b)) and email_confirmed_at is not null;

  if coalesce(cardinality(matches_a),0) <> 1 then
    raise exception 'Debe existir una única cuenta confirmada en Authentication > Users para %', email_a;
  end if;
  if coalesce(cardinality(matches_b),0) <> 1 then
    raise exception 'Debe existir una única cuenta confirmada en Authentication > Users para %', email_b;
  end if;
  user_a := matches_a[1];
  user_b := matches_b[1];
  if (select count(*) from horizonte.institutions where id in (institution_a,institution_b)) <> 2 then
    raise exception 'Faltan instituciones de prueba. Ejecuta primero 04-datos-ficticios.sql';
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
