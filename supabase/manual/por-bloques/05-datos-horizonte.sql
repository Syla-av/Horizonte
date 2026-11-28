-- Generado desde las migraciones originales. Regenerar con npm run prepare:preview-sql.
-- SEMILLA ORIGINAL · Colegio Horizonte.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';


do $verify$
begin
  if to_regprocedure('public.horizonte_export(uuid)') is null then
    raise exception 'Falta el bloque anterior. Ejecuta los archivos en el orden indicado.';
  end if;
end;
$verify$;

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

commit;


select i.id, i.name,
       (select count(*) from horizonte.families f where f.institution_id=i.id) as families,
       horizonte.totals(i.id)->>'cash' as cash,
       horizonte.project(i.id,horizonte.base_parameters())->>'end' as forecast_end
from horizonte.institutions i where i.id='c017ef01-2027-4000-8000-000000000001';
