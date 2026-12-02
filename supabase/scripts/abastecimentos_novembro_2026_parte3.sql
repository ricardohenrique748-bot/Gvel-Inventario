-- Lançamento dos abastecimentos de NOVEMBRO/2026 — PARTE 3 (planilha, 26 a 30/nov), empresa GVEL.
-- Continuação de abastecimentos_novembro_2026_parte2.sql (16 a 25/nov). Pode rodar mais de uma vez: não duplica.
--
-- - Não duplica: pula se já existir abastecimento da mesma placa, no mesmo dia,
--   com odômetro até 5 km de diferença (mesma regra das partes 1 e 2).
-- - Diesel S10, posto NÃO INFORMADO, horário 12:00. Valor = só o diesel.
-- - Todos tanque cheio (nenhum até 300 L).
-- - 8 abastecimentos. Com as partes 1 e 2, novembro fecha com 71.

begin;

with planilha (placa, data_hora, odometro, litros, valor_total, tanque_cheio, motorista) as (
  values
  ('ERA9G01', '2026-11-26 12:00:00-03', 1005928, 628.6, 4004.18, true, 'MAURECY'),
  ('EDJ8C00', '2026-11-26 12:00:00-03', 564042, 560, 3567.20, true, 'BRUNO'),
  ('CUL2E24', '2026-11-26 12:00:00-03', 254421, 528.01, 3363.42, true, 'TIAGO'),
  ('FXM9D74', '2026-11-27 12:00:00-03', 367801, 532.03, 3389.03, true, 'RODRIGO'),
  ('ERA9G01', '2026-11-29 12:00:00-03', 1006737, 444, 2828.28, true, 'MAURECY'),
  ('GDT0I03', '2026-11-30 12:00:00-03', 82395, 443, 2821.92, true, 'ANDRE'),
  ('FXM9D74', '2026-11-30 12:00:00-03', 368952, 542.11, 3453.27, true, 'RODRIGO'),
  ('CUL2E24', '2026-11-30 12:00:00-03', 255380, 458.52, 2920.82, true, 'TIAGO')
),
novos as (
  insert into abastecimentos (
    company_id, veiculo_id, placa, combustivel, data_hora, odometro,
    posto_fornecedor, volume, valor_unitario, valor_total, tanque_cheio,
    motorista_nome, status, aprovado, origem, created_by_nome
  )
  select
    '0923c894-85ca-45c1-ba1b-3124d19b4d65', 'pesado_' || p.placa, p.placa, 'DIESEL S10',
    p.data_hora::timestamptz, p.odometro, 'NÃO INFORMADO', p.litros,
    round(p.valor_total / p.litros, 3), p.valor_total, p.tanque_cheio,
    p.motorista, 'valido', true, 'importacao', 'IMPORTAÇÃO PLANILHA NOV/2026'
  from planilha p
  where not exists (
    select 1 from abastecimentos a
     where a.company_id = '0923c894-85ca-45c1-ba1b-3124d19b4d65'
       and a.placa = p.placa
       and (a.data_hora at time zone 'America/Sao_Paulo')::date
         = (p.data_hora::timestamptz at time zone 'America/Sao_Paulo')::date
       and abs(a.odometro - p.odometro) <= 5
  )
  order by p.placa, p.data_hora, p.odometro
  returning veiculo_id, placa, data_hora, odometro
)
insert into leituras_odometro (company_id, veiculo_id, placa, data_leitura, quilometragem, origem)
select '0923c894-85ca-45c1-ba1b-3124d19b4d65', veiculo_id, placa, data_hora, odometro, 'abastecimento'
from novos;

-- Conferência: novembro inteiro por placa. Deve somar 71 registros.
select placa, count(*) as registros, sum(volume) as litros, sum(valor_total) as valor
  from abastecimentos
 where company_id = '0923c894-85ca-45c1-ba1b-3124d19b4d65'
   and data_hora >= '2026-11-01 00:00:00-03' and data_hora < '2026-12-01 00:00:00-03'
   and status <> 'invalidado'
   and combustivel not ilike '%arla%'
 group by placa
 order by placa;

commit;
