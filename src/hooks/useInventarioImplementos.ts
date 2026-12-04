import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useEmpresa } from '@/contexts/EmpresaContext'

// Inventário de Implementos (só Localiza): um registro por implemento, com
// entrada/saída do pátio guardadas em inventario_implementos_movimentos.

export interface Implemento {
  id: string
  plaqueta: string | null
  placa_origem: string | null
  modelo_veiculo: string | null
  marca: string | null
  implemento: string
  valor: number | null
  fotos_url: string | null
  canal_venda: string | null
  tipo_patio: string | null
  local_atual: string | null
  cidade: string | null
  data_movimentacao: string | null
  status: 'no_patio' | 'saiu'
}

export type DadosImplemento = Omit<Implemento, 'id' | 'status'>

export function useInventarioImplementos() {
  const { empresaAtiva } = useEmpresa()
  const [itens, setItens] = useState<Implemento[]>([])
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState<string | null>(null)

  const refetch = useCallback(async () => {
    const { data, error } = await supabase
      .from('inventario_implementos')
      .select('*')
      .order('data_movimentacao', { ascending: false })
    if (error) setErro(error.message)
    else {
      setErro(null)
      setItens((data ?? []).map((d) => ({ ...d, valor: d.valor == null ? null : Number(d.valor) })) as Implemento[])
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    setLoading(true)
    refetch()
    const canal = supabase
      .channel('inventario_implementos')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'inventario_implementos' }, () => refetch())
      .subscribe()
    return () => {
      supabase.removeChannel(canal)
    }
  }, [refetch, empresaAtiva?.id])

  return { itens, loading, erro, refetch }
}

async function registrarMovimento(implementoId: string, tipo: 'entrada' | 'saida', data: string, local: string, observacao: string) {
  const { data: u } = await supabase.auth.getUser()
  const { error } = await supabase.from('inventario_implementos_movimentos').insert({
    implemento_id: implementoId,
    tipo,
    data,
    local: local || null,
    observacao: observacao || null,
    usuario_email: u.user?.email ?? null,
  })
  if (error) throw new Error(error.message)
}

/** Implemento novo chegando no pátio. */
export async function registrarEntradaNovo(dados: DadosImplemento, observacao: string) {
  const { data, error } = await supabase
    .from('inventario_implementos')
    .insert({ ...dados, status: 'no_patio' })
    .select('id')
    .single()
  if (error) throw new Error(error.message)
  await registrarMovimento(data.id, 'entrada', dados.data_movimentacao ?? new Date().toISOString().slice(0, 10), dados.local_atual ?? '', observacao)
}

/** Saída do pátio, ou volta de um implemento que já tinha saído. */
export async function registrarMovimentoImplemento(
  item: Implemento,
  tipo: 'entrada' | 'saida',
  data: string,
  local: string,
  observacao: string,
) {
  const { error } = await supabase
    .from('inventario_implementos')
    .update({
      status: tipo === 'saida' ? 'saiu' : 'no_patio',
      data_movimentacao: data,
      local_atual: local || item.local_atual,
      updated_at: new Date().toISOString(),
    })
    .eq('id', item.id)
  if (error) throw new Error(error.message)
  await registrarMovimento(item.id, tipo, data, local, observacao)
}

export async function excluirImplemento(id: string) {
  const { error } = await supabase.from('inventario_implementos').delete().eq('id', id)
  if (error) throw new Error(error.message)
}
