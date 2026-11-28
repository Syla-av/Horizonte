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
