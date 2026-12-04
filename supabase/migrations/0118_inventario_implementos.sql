-- ============================================================
-- 0118: Inventário de Implementos (só LOCALIZA)
--
-- Nova tela em Inventário de Caminhões → Inventário de Implementos.
-- Um registro por implemento (cesto aéreo, baú, furgão...), com os dados da
-- planilha "Inventário implemento 04.12". Entrada/saída do pátio ficam no
-- histórico (inventario_implementos_movimentos) e mudam o status do implemento.
--
-- No fim, lança a planilha na LOCALIZA (só se ela ainda não tiver nenhum —
-- pode rodar de novo sem duplicar).
-- ============================================================

create table if not exists inventario_implementos (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id),
  plaqueta text,
  placa_origem text,
  modelo_veiculo text,
  marca text,
  implemento text not null,
  valor numeric(12,2),
  fotos_url text,
  canal_venda text,
  tipo_patio text,
  local_atual text,
  cidade text,
  data_movimentacao date,
  status text not null default 'no_patio' check (status in ('no_patio', 'saiu')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists inventario_implementos_movimentos (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id),
  implemento_id uuid not null references inventario_implementos (id) on delete cascade,
  tipo text not null check (tipo in ('entrada', 'saida')),
  data date not null default current_date,
  local text,
  observacao text,
  usuario_email text,
  created_at timestamptz not null default now()
);

create index if not exists idx_inventario_implementos_company on inventario_implementos (company_id);
create index if not exists idx_inventario_implementos_mov_impl on inventario_implementos_movimentos (implemento_id);

-- company_id preenchido sozinho com a empresa ativa (mesma função das outras tabelas).
drop trigger if exists stamp_company_id_inventario_implementos on inventario_implementos;
create trigger stamp_company_id_inventario_implementos
  before insert on inventario_implementos
  for each row execute function stamp_company_id();
drop trigger if exists stamp_company_id_inventario_implementos_mov on inventario_implementos_movimentos;
create trigger stamp_company_id_inventario_implementos_mov
  before insert on inventario_implementos_movimentos
  for each row execute function stamp_company_id();

alter table inventario_implementos enable row level security;
alter table inventario_implementos_movimentos enable row level security;

drop policy if exists isolamento_empresa_inventario_implementos on inventario_implementos;
create policy isolamento_empresa_inventario_implementos on inventario_implementos
  for all using (company_id = current_company_id()) with check (company_id = current_company_id());
drop policy if exists isolamento_empresa_inventario_implementos_mov on inventario_implementos_movimentos;
create policy isolamento_empresa_inventario_implementos_mov on inventario_implementos_movimentos
  for all using (company_id = current_company_id()) with check (company_id = current_company_id());

do $$
begin
  alter publication supabase_realtime add table inventario_implementos;
exception when duplicate_object then null;
end $$;

notify pgrst, 'reload schema';

-- ---------- Planilha "Inventário implemento 04.12" (LOCALIZA) ----------
do $$
declare
  v_company uuid := '81775591-b128-476e-b630-bc88f068c6ae'; -- LOCALIZA
begin
  if exists (select 1 from inventario_implementos where company_id = v_company) then
    raise notice 'Localiza já tem implementos lançados — nada foi alterado.';
    return;
  end if;

  insert into inventario_implementos
    (company_id, plaqueta, placa_origem, modelo_veiculo, marca, implemento, valor, fotos_url, canal_venda, tipo_patio, local_atual, cidade, data_movimentacao)
  values
    (v_company, '9535H5TB5LR035928', 'QXK7430', 'VW 9.170 Delivery MT 4x2 3.8 2P', 'AXION', 'IMP SC CESTO AÉREO AXION', 103900, 'https://pdf-vist.vexsoft.com.br/pdf-2026-06/LOC786/LOC786_R035928_unknown2903-8223_A.pdf', 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'Cordeirópolis', '2026-05-25'),
    (v_company, 'RS3N11612L08192', 'RGC7A43', 'VW 9.170 Delivery MT 4x2 3.8 2P', 'TKA', 'IMP SC CESTO AÉREO 13,5 SIMPLES TKA', 93400, 'https://pdf-vist.vexsoft.com.br/pdf-2026-05/LOC786/LOC786_L08192_unknown1853-3063_A.pdf', 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'Cordeirópolis', '2026-05-25'),
    (v_company, 'RS3N11612L08798', 'RFR3F85', 'VW 9.170 Delivery MT 4x2 3.8 2P', 'TKA', 'IMP SC CESTO AÉREO 13,5 SIMPLES TKA', 93400, 'https://pdf-vist.vexsoft.com.br/pdf-2026-05/LOC786/LOC786_L08798_unknown5636-5324_A.pdf', 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'Cordeirópolis', '2026-05-25'),
    (v_company, 'RS3N11612L08786', 'RFR3F87', 'VW 9.170 Delivery MT 4x2 3.8 2P', 'TKA', 'IMP SC CESTO AÉREO 13,5 SIMPLES TKA', 93400, 'https://pdf-vist.vexsoft.com.br/pdf-2026-05/LOC786/LOC786_L08786_unknown0020-8032_A.pdf', 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'Cordeirópolis', '2026-05-25'),
    (v_company, 'RS3N11612L08803', 'RFR3F83', 'VW 9.170 Delivery MT 4x2 3.8 2P', 'TKA', 'IMP SC CESTO AÉREO 13,5 SIMPLES TKA', 93400, 'https://pdf-vist.vexsoft.com.br/pdf-2026-05/LOC786/LOC786_L08803_unknown0349-3035_A.pdf', 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'Cordeirópolis', '2026-05-25'),
    (v_company, 'RS3N11612L07848', 'RFR3F62', 'VW 9.170 Delivery MT 4x2 3.8 2P', 'TKA', 'IMP SC CESTO AÉREO 13,5 SIMPLES TKA', 93400, 'https://pdf-vist.vexsoft.com.br/pdf-2026-05/LOC786/LOC786_L07848_unknown0750-6949_A.pdf', 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'Cordeirópolis', '2026-05-25'),
    (v_company, '9535H5TB0LR035870', 'QXM7097', 'VW 9.170 Delivery MT 4x2 3.8 2P', 'AXION', 'IMP SC CESTO AÉREO AXION', 103900, 'https://pdf-vist.vexsoft.com.br/pdf-2026-05/LOC786/LOC786_R035870_unknown1133-9979_A.pdf', 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'Cordeirópolis', '2026-05-25'),
    (v_company, 'RS3N11612L07789', 'RFR3F79', 'VW 9.170 Delivery MT 4x2 3.8 2P', 'TKA', 'IMP SC CESTO AÉREO 13,5 SIMPLES TKA', 93400, 'https://pdf-vist.vexsoft.com.br/pdf-2026-05/LOC786/LOC786_L07789_unknown1622-5141_A.pdf', 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'Cordeirópolis', '2026-05-25'),
    (v_company, 'RS3N11612L08800', 'RMI7E55', 'VW 9.170 Delivery MT 4x2 3.8 2P', 'TKA', 'IMP SC CESTO AÉREO 13,5 SIMPLES TKA', 93400, 'https://pdf-vist.vexsoft.com.br/pdf-2026-05/LOC786/LOC786_L08800_unknown1939-9668_A.pdf', 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'Cordeirópolis', '2026-05-25'),
    (v_company, 'RS3N11612L07790', 'RFR3F74', 'VW 9.170 Delivery MT 4x2 3.8 2P', 'TKA', 'IMP SC CESTO AÉREO 13,5 SIMPLES TKA', 93400, 'https://pdf-vist.vexsoft.com.br/pdf-2026-05/LOC786/LOC786_L07790_unknown2254-7704_A.pdf', 'Venda SN', 'Pátio Terceiro - Apoio', 'Oficina Truck Center', 'São Bernardo do Campo', '2026-11-11'),
    (v_company, '9535H5TB5LR035864', 'QXK7433', 'VW 9.170 Delivery MT 4x2 3.8 2P', 'AXION', 'IMP SC CESTO AÉREO AXION', 103900, 'https://pdf-vist.vexsoft.com.br/pdf-2026-05/LOC786/LOC786_R035864_unknown5212-7744_A.pdf', 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'Cordeirópolis', '2026-05-25'),
    (v_company, '976799', 'RCJ1D45', 'Master Chassi L2H1 2.3 2P', 'FABRICAR', 'IMP SC BAÚ CARGA SECA ALUMÍNIO 3,3 x 1,9 x 1,8 m', 30059.8, 'https://pdf-vist.vexsoft.com.br/pdf-2026-05/LOC786/LOC786_976799_unknown0035-8566_A.pdf', 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'Cordeirópolis', '2026-05-25'),
    (v_company, 'PRCPA14370N00190', 'RUU4I72', 'Scania G 450 B AT 6x4 Off-Road 12.7 2P', 'PASTRE', 'IMP SC FLORESTAL 4 FUEIROS PASTRE', 62161.94, 'https://pdf-vist.vexsoft.com.br/pdf-2026-05/LOC786/LOC786_N00190_unknown0540-2449_A.pdf', 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'Cordeirópolis', '2026-05-25'),
    (v_company, 'PRCPA14370N00045', 'RUT3B20', 'Scania G 450 B AT 6x4 Off-Road 12.7 2P', 'PASTRE', 'IMP SC FLORESTAL 4 FUEIROS PASTRE', 62161.94, 'https://pdf-vist.vexsoft.com.br/pdf-2026-05/LOC786/LOC786_N00045_unknown3113-4286_A.pdf', 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'Cordeirópolis', '2026-05-25'),
    (v_company, 'PRCPA14370N00018', 'RUS7B32', 'Scania G 450 B AT 6x4 Off-Road 12.7 2P', 'PASTRE', 'IMP SC FLORESTAL 4 FUEIROS PASTRE', 62161.94, 'https://pdf-vist.vexsoft.com.br/pdf-2026-05/LOC786/LOC786_N00018_unknown3639-7698_A.pdf', 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'Cordeirópolis', '2026-05-25'),
    (v_company, 'PRCPA14370N00017', 'RUK8J72', 'Scania G 450 B AT 6x4 Off-Road 12.7 2P', 'PASTRE', 'IMP SC FLORESTAL 4 FUEIROS PASTRE', 62161.94, 'https://pdf-vist.vexsoft.com.br/pdf-2026-05/LOC786/LOC786_N00017_unknown4032-1284_A.pdf', 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'Cordeirópolis', '2026-05-25'),
    (v_company, 'PRCPA14370N00019', 'RUT3B19', 'Scania G 450 B AT 6x4 Off-Road 12.7 2P', 'PASTRE', 'IMP SC FLORESTAL 4 FUEIROS PASTRE', 62161.94, 'https://pdf-vist.vexsoft.com.br/pdf-2026-05/LOC786/LOC786_N00019_unknown1711-6690_A.pdf', 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'Cordeirópolis', '2026-05-25'),
    (v_company, 'PRCPA14370N00051', 'RUK8J77', 'Scania G 450 B AT 6x4 Off-Road 12.7 2P', 'PASTRE', 'IMP SC FLORESTAL 4 FUEIROS PASTRE', 62161.94, 'https://pdf-vist.vexsoft.com.br/pdf-2026-05/LOC786/LOC786_ON00051_28_05_2026_14_38_36_NOVO_VEX.pdf', 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'Cordeirópolis', '2026-05-25'),
    (v_company, 'PRCPA14370N00187', 'RUS7B24', 'Scania G 450 B AT 6x4 Off-Road 12.7 2P', 'PASTRE', 'IMP SC FLORESTAL 4 FUEIROS PASTRE', 62161.94, 'https://pdf-vist.vexsoft.com.br/pdf-2026-05/LOC786/LOC786_ON00187_28_05_2026_14_44_34_NOVO_VEX.pdf', 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'Cordeirópolis', '2026-05-25'),
    (v_company, 'PRCPA14370N00192', 'RUS7B30', 'Scania G 450 B AT 6x4 Off-Road 12.7 2P', 'PASTRE', 'IMP SC FLORESTAL 4 FUEIROS PASTRE', 62161.94, 'https://pdf-vist.vexsoft.com.br/pdf-2026-05/LOC786/LOC786_ON00192_28_05_2026_14_21_52_NOVO_VEX.pdf', 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'Cordeirópolis', '2026-05-25'),
    (v_company, 'PRCPA14370N00043', 'RUK8J74', 'Scania G 450 B AT 6x4 Off-Road 12.7 2P', 'PASTRE', 'IMP SC FLORESTAL 4 FUEIROS PASTRE', 80647.76, null, 'Venda SN', 'Loja Seminovos', 'Loja SN Campinas Dom Pedro', 'Campinas', '2026-06-30'),
    (v_company, 'SP7FN10880P00133', 'SHH9D94', 'VW 17.190 Constellation MT 4x2 4.6 2P', 'FACCHINI', 'IMP SC FURGÃO REFRIGERADO LISO ALUM/FIBRA DE VIDRO FACCHINI + IMP REFRIGERADOR CARRIER CITIMAX', 144743.71, 'https://pdf-vist.vexsoft.com.br/pdf-2026-06/LOC786/LOC786_P00133_unknown1922-7306_A.pdf', 'Venda SN', 'Pátio Terceiro - Apoio', 'GVEL SJRP', 'São José do Rio Preto', '2026-05-25'),
    (v_company, 'P9911', 'RUV8E15', 'VW 24.280 Constellation MT 6x2 6.9 2P', 'RODA DE OURO', 'IMP SC FURGAO CARGA SECA LISO AÇO RODA DE OURO + BLINDAGEM T 4S', 122500, null, 'Venda SN', 'Loja Seminovos', 'Loja SN Campinas Dom Pedro', 'Campinas', '2026-05-25'),
    (v_company, 'SP7AN10830K00499', 'QXS9E91', 'VW Express Delivery 2.8 2p', 'FACCHINI', 'IMP SC FURGÃO SIDER BEBIDEIRO FACCHINI 3,0 x 2,2 x 2,2 m', 17172, 'https://pdf-vist.vexsoft.com.br/pdf-2026-05/LOC786/LOC786_K00499_unknown1144-9978_A.pdf', 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'Cordeirópolis', '2026-05-25'),
    (v_company, 'SP7AN10830K00813', 'QXU3D20', 'VW Express Delivery 2.8 2p', 'FACCHINI', 'IMP SC FURGÃO SIDER BEBIDEIRO FACCHINI 3,0 x 2,2 x 2,2 m', 17172, 'https://pdf-vist.vexsoft.com.br/pdf-2026-05/LOC786/LOC786_K00813_unknown0715-8110_A.pdf', 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'Cordeirópolis', '2026-05-25'),
    (v_company, 'SP7AN10830K00814', 'QXU3D18', 'VW Express Delivery 2.8 2p', 'FACCHINI', 'IMP SC FURGÃO SIDER BEBIDEIRO FACCHINI 3,0 x 2,2 x 2,2 m', 17172, 'https://pdf-vist.vexsoft.com.br/pdf-2026-05/LOC786/LOC786_K00814_unknown2354-2407_A.pdf', 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'Cordeirópolis', '2026-05-25'),
    (v_company, 'Sem Plaqueta', 'RMO5F25', 'VW 14.190 Constellation 4.6 2P', 'Sem Plaqueta', 'IMP SC BAÚ CARGA SECA ALUMÌNIO', 24000, 'https://pdf-vist.vexsoft.com.br/pdf-2026-06/LOC786/LOC786_L00001_unknown4055-3354_A.pdf', 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'Cordeirópolis', '2026-07-29'),
    (v_company, '8A0907143NE198581', 'RNQ6I00', 'Sprinter Chassi 314 CDI Street Extra Longo 2.2', '4TRUCK', 'IMP SC BAÚ CARGA SECA ALUMÍNIO 3,3 x 1,9 x 1,8 m', 28250, 'https://pdf-vist.vexsoft.com.br/pdf-2026-06/LOC786/LOC786_E198581_unknown4550-9311_A.pdf', 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'São José do Rio Preto', '2026-07-24'),
    (v_company, 'SP32J1D7044M00011', 'RMP4C93', 'VW Express Delivery 2.8 2p', 'ENVESP', 'IMP SC CARGA SECA + HIDROJATO ENVESP', 29925, 'https://pdf-vist.vexsoft.com.br/pdf-2026-05/LOC786/LOC786_M00011_unknown2932-5047_A.pdf', 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'Cordeirópolis', '2026-05-04'),
    (v_company, 'SP32J1D7044M00010', 'RMP4C92', 'VW Express Delivery 2.8 2p', 'ENVESP', 'IMP SC CARGA SECA + HIDROJATO ENVESP', 29925, 'https://pdf-vist.vexsoft.com.br/pdf-2026-05/LOC786/LOC786_M00010_unknown3224-6293_A.pdf', 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'Cordeirópolis', '2026-05-04'),
    (v_company, 'SP7FN10880P00146', 'SHH9D96', 'VW 17.190 Constellation MT 4x2 4.6 2P', 'FACCHINI', 'IMP SC FURGÃO REFRIGERADO LISO ALUM/FIBRA DE VIDRO FACCHINI + IMP REFRIGERADOR CARRIER CITIMAX', 144743.71, null, 'Venda SN', 'Loja Seminovos', 'Loja SN Campinas Dom Pedro', 'Campinas', '2026-05-04'),
    (v_company, 'RS3N11612L08797', 'RFR3F81', 'VW 9.170 Delivery MT 4x2 3.8 2P', 'TKA', 'IMP SC CESTO AÉREO 13,5 SIMPLES TKA', 93400, 'https://pdf-vist.vexsoft.com.br/pdf-2026-05/LOC786/LOC786_L08797_unknown2602-9999_A.pdf', 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'Cordeirópolis', '2026-05-04'),
    (v_company, 'SP7FN10840M01957', 'RNZ3H88', 'VW Express Delivery 2.8 2p', 'FACCHINI', 'IMP SC FURGAO CARGA SECA CORRUGADO AÇO FACCHINI', 25000, null, 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'Cordeirópolis', '2026-08-14'),
    (v_company, 'Sem Plaqueta', 'RUH6H88', 'VW Express Delivery 2.8 2p', 'TECMARQUES', 'IMP SC CESTO AÉREO DUPLO 69KV 13,5M TECMARQUES', 35000, null, 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'Cordeirópolis', '2026-07-14'),
    (v_company, 'EN001081', 'QQP3574', 'MB Accelo 1316 MT 6x2 4.8 2p', 'NEXT', 'IMP SC FURGÃO BEBIDEIRO SIDER NEXT 6,2 X 2,2 X 2,2 M', 26500, null, 'Venda SN', 'Loja Seminovos', 'Loja SN Campinas Dom Pedro', 'Campinas', '2026-07-22'),
    (v_company, 'P9912', 'RUT7J78', 'VW 24.280 Constellation MT 6x2 6.9 2P', 'RODA DE OURO', 'IMP SC FURGAO CARGA SECA LISO AÇO RODA DE OURO + BLINDAGEM T 4S', 122500, null, 'Venda SN', 'Loja Seminovos', 'Loja SN Campinas Dom Pedro', 'Campinas', '2026-07-22'),
    (v_company, 'RS3N11612L08193', 'RGC7A44', 'VW 9.170 Delivery MT 4x2 3.8 2P', 'TKA', 'IMP SC CESTO AÉREO 13,5 SIMPLES TKA', 78500, null, 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'Cordeirópolis', '2026-07-28'),
    (v_company, 'SP7FN10840M01938', 'RNZ3H93', 'VW Express Delivery 2.8 2p', 'FACCHINI', 'IMP SC FURGAO CARGA SECA CORRUGADO AÇO FACCHINI', 25000, null, 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'Cordeirópolis', '2026-08-05'),
    (v_company, 'SP7FN10840M01940', 'RNZ3H78', 'VW Express Delivery 2.8 2p', 'FACCHINI', 'IMP SC FURGAO CARGA SECA CORRUGADO AÇO FACCHINI', 25000, null, 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'Cordeirópolis', '2026-08-02'),
    (v_company, 'SP7FN10840M01935', 'RNZ3H90', 'VW Express Delivery 2.8 2p', 'FACCHINI', 'IMP SC FURGAO CARGA SECA CORRUGADO AÇO FACCHINI', 25000, null, 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'Cordeirópolis', '2026-09-30'),
    (v_company, '3C7WFVAK5ME574292', 'RTO9B86', 'Ducato Chassi 2.3 2P', '4TRUCK', 'IMP SC FURGAO CARGA SECA CORRUGADO AÇO 4TRUCK', 21200, null, 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'Cordeirópolis', '2026-11-04'),
    (v_company, '0N012006', null, null, 'MULTIFORÇA', 'IMP CONTAINER CARGA ROLL ON/OFF', 70000, null, 'Venda SN', 'Pátio Próprio', 'Pátio Operação Cordeirópolis', 'Cordeirópolis', '2026-11-10'),
    (v_company, 'RS3N11612L08195', 'RGC7A49', 'VW 9.170 Delivery MT 4x2 3.8 2P', 'TKA', 'IMP SC CESTO AÉREO 13,5 SIMPLES TKA', 93400, null, 'Venda SN', 'Pátio Terceiro - Apoio', 'Oficina Truck Center', 'São Bernardo do Campo', '2026-12-04');

  raise notice 'Inventário de implementos lançado: 43 implementos.';
end $$;
