import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useEmpresa } from '@/contexts/EmpresaContext'

export type SituacaoPneu = 'bom_liso' | 'bom_borrachudo' | 'ressolar' | 'descarte'

/** Situações na ordem da planilha "INVENTÁRIO DE PNEUS". */
export const SITUACOES_PNEU: { id: SituacaoPneu; label: string; curto: string }[] = [
  { id: 'bom_liso', label: 'Pneus bons / ressolados lisos', curto: 'Bons lisos' },
  { id: 'bom_borrachudo', label: 'Pneus bons / ressolados borrachudo', curto: 'Bons borrachudos' },
  { id: 'ressolar', label: 'Carcaças boas para ressolar', curto: 'Para ressolar' },
  { id: 'descarte', label: 'Carcaças ruins para descarte', curto: 'Para descarte' },
]

export interface ItemPneu {
  id: string
  situacao: SituacaoPneu
  medida: string
  quantidade: number
  updated_at: string
}

/** Padroniza a medida digitada ("295/80r22.5" → "295/80 R 22.5"). */
export function normalizarMedida(medida: string): string {
  return medida
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .replace(/\s*R\s*/g, ' R ')
    .trim()
}

export function useInventarioPneus() {
  const { empresaAtiva } = useEmpresa()
  const [itens, setItens] = useState<ItemPneu[]>([])
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState<string | null>(null)

  const refetch = useCallback(async () => {
    const { data, error } = await supabase
      .from('inventario_pneus')
      .select('id, situacao, medida, quantidade, updated_at')
      .order('medida')
    if (error) setErro(error.message)
    else {
      setErro(null)
      setItens((data ?? []).map((d) => ({ ...d, quantidade: Number(d.quantidade) || 0 })) as ItemPneu[])
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    setLoading(true)
    refetch()
    const canal = supabase
      .channel('inventario_pneus')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'inventario_pneus' }, () => refetch())
      .subscribe()
    return () => {
      supabase.removeChannel(canal)
    }
  }, [refetch, empresaAtiva?.id])

  return { itens, loading, erro, refetch }
}

export async function salvarQuantidadePneu(id: string, quantidade: number) {
  const { error } = await supabase
    .from('inventario_pneus')
    .update({ quantidade, updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw new Error(error.message)
}

/** Cria a linha (situação + medida) ou soma na que já existe. */
export async function adicionarPneus(situacao: SituacaoPneu, medida: string, quantidade: number, itensAtuais: ItemPneu[]) {
  const medidaNorm = normalizarMedida(medida)
  const existente = itensAtuais.find((i) => i.situacao === situacao && normalizarMedida(i.medida) === medidaNorm)
  if (existente) return salvarQuantidadePneu(existente.id, existente.quantidade + quantidade)
  const { error } = await supabase.from('inventario_pneus').insert({ situacao, medida: medidaNorm, quantidade })
  if (error) throw new Error(error.message)
}

/** Dá saída (baixa) de pneus de uma situação + medida. Não deixa ficar negativo. */
export async function darSaidaPneus(situacao: SituacaoPneu, medida: string, quantidade: number, itensAtuais: ItemPneu[]) {
  const medidaNorm = normalizarMedida(medida)
  const existente = itensAtuais.find((i) => i.situacao === situacao && normalizarMedida(i.medida) === medidaNorm)
  if (!existente || existente.quantidade <= 0) throw new Error('Não há pneus dessa medida nessa situação.')
  if (quantidade > existente.quantidade)
    throw new Error(`Só há ${existente.quantidade} pneu(s) dessa medida nessa situação.`)
  return salvarQuantidadePneu(existente.id, existente.quantidade - quantidade)
}

export async function excluirLinhaPneu(id: string) {
  const { error } = await supabase.from('inventario_pneus').delete().eq('id', id)
  if (error) throw new Error(error.message)
}
