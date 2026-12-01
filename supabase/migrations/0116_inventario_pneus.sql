-- ============================================================
-- 0116: Inventário de Pneus
--
-- Nova tela em Inventário de Caminhões → Inventário de Pneus. Guarda a
-- quantidade de pneus no pátio por SITUAÇÃO e MEDIDA (numeração), igual à
-- planilha "INVENTÁRIO DE PNEUS":
--   bom_liso        = Pneus bons / ressolados lisos
--   bom_borrachudo  = Pneus bons / ressolados borrachudo
--   ressolar        = Carcaças boas para ressolar
--   descarte        = Carcaças ruins para descarte
--
-- No fim, lança a contagem da planilha na LOCALIZA (só se a Localiza ainda não
-- tiver nenhuma linha — pode rodar de novo sem duplicar).
-- ============================================================

create table if not exists inventario_pneus (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id),
  situacao text not null check (situacao in ('bom_liso', 'bom_borrachudo', 'ressolar', 'descarte')),
  medida text not null,
  quantidade integer not null default 0 check (quantidade >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, situacao, medida)
);

create index if not exists idx_inventario_pneus_company on inventario_pneus (company_id);

-- company_id preenchido sozinho com a empresa ativa (mesma função das outras tabelas).
drop trigger if exists stamp_company_id_inventario_pneus on inventario_pneus;
create trigger stamp_company_id_inventario_pneus
  before insert on inventario_pneus
  for each row execute function stamp_company_id();

alter table inventario_pneus enable row level security;

drop policy if exists isolamento_empresa_inventario_pneus on inventario_pneus;
create policy isolamento_empresa_inventario_pneus on inventario_pneus
  for all
  using (company_id = current_company_id())
  with check (company_id = current_company_id());

do $$
begin
  alter publication supabase_realtime add table inventario_pneus;
exception when duplicate_object then null;
end $$;

-- Faz a API do Supabase enxergar a tabela nova na hora.
notify pgrst, 'reload schema';

-- ---------- Contagem da planilha (LOCALIZA) ----------
do $$
declare
  v_company uuid := '81775591-b128-476e-b630-bc88f068c6ae'; -- LOCALIZA
begin
  if exists (select 1 from inventario_pneus where company_id = v_company) then
    raise notice 'Localiza já tem inventário de pneus lançado — nada foi alterado.';
    return;
  end if;

  insert into inventario_pneus (company_id, situacao, medida, quantidade) values
    (v_company, 'bom_liso',       '295/80 R 22.5', 120),
    (v_company, 'bom_borrachudo', '295/80 R 22.5', 164),
    (v_company, 'ressolar',       '295/80 R 22.5',   4),
    (v_company, 'descarte',       '295/80 R 22.5',  47),
    (v_company, 'ressolar',       '215/75 R 17.5',  10),
    (v_company, 'descarte',       '215/75 R 17.5',   4),
    (v_company, 'descarte',       '12.000 R 24',     2),
    (v_company, 'descarte',       '710/70 R 38',     1);

  raise notice 'Inventário de pneus lançado: 352 pneus.';
end $$;
