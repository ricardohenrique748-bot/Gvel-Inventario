-- ============================================================
-- 0117: Checklist da Frota Leve — foto do capô levantado
--
-- Nova foto obrigatória no checklist da Frota Leve ("CAPÔ LEVANTADO").
-- Fica numa coluna própria, igual às outras fotos da vistoria.
-- ============================================================

alter table checklists_frota add column if not exists foto_capo_url text;

-- Faz a API do Supabase enxergar a coluna nova na hora.
notify pgrst, 'reload schema';
