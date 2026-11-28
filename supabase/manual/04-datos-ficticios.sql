-- Generado desde las migraciones originales. Regenerar con npm run prepare:preview-sql.
-- SEMILLA. Ejecutar después de aplicar y verificar los cuatro bloques.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $$
declare demo uuid := 'c017ef01-2027-4000-8000-000000000001';
begin
  insert into horizonte.institutions(id,name,as_of) values(demo,'Colegio Horizonte','2027-02-18')
  on conflict (id) do nothing;
  if found then
    perform horizonte.load_v2(demo,horizonte.demo_data());
    perform horizonte.check_ledger(demo);
  end if;
end;
$$;


do $seed$
declare target uuid := 'c017ef01-2027-4000-8000-000000000002';
begin
  insert into horizonte.institutions(id, name, as_of)
  values (target, 'Colegio Horizonte B · Pruebas', '2027-02-18') on conflict (id) do nothing;
  if found then perform horizonte.load_v2(target, horizonte.demo_data()); end if;
end;
$seed$;


do $verify$
declare target uuid;
begin
  foreach target in array array['c017ef01-2027-4000-8000-000000000001'::uuid, 'c017ef01-2027-4000-8000-000000000002'::uuid] loop
    perform horizonte.check_ledger(target);
    if (select count(*) from horizonte.families where institution_id=target) <> 300 then
      raise exception 'La institución % no tiene las 300 familias de prueba esperadas', target;
    end if;
  end loop;
end;
$verify$;

commit;


select i.id, i.name,
       (select count(*) from horizonte.families f where f.institution_id=i.id) as families,
       horizonte.totals(i.id)->>'cash' as cash,
       horizonte.project(i.id,horizonte.base_parameters())->>'end' as forecast_end
from horizonte.institutions i
where i.id=any(array['c017ef01-2027-4000-8000-000000000001'::uuid, 'c017ef01-2027-4000-8000-000000000002'::uuid])
order by i.id;
