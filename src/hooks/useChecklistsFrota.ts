import { useCallback, useEffect, useState } from 'react'
import { supabase, FOTOS_BUCKET } from '@/lib/supabase'
import { dataUrlParaBlob } from '@/lib/imagem'
import { comPrefixoEmpresa } from '@/lib/tenant'
import type {
  RegistroChecklist,
  ItemChecagem,
  FotosVistoria,
  FotoExtraChecklist,
  StatusPreventivaChecklist,
} from '@/lib/types'
import { gerarUuid } from '@/lib/uuid'

// Checklist da Frota Leve (vistoria de veículo). Antes ficava só no
// localStorage do navegador, incluindo as fotos em base64 — sem backup e
// sem aparecer em outro aparelho. Agora vai para o Supabase, no mesmo
// padrão usado pelas Inspeções (useInspecao.ts).

const CAMPOS_FOTO: (keyof FotosVistoria)[] = ['painel', 'frente', 'ladoEsquerdo', 'traseira', 'ladoDireito', 'capo']

const COLUNA_FOTO: Record<keyof FotosVistoria, string> = {
  painel: 'foto_painel_url',
  frente: 'foto_frente_url',
  ladoEsquerdo: 'foto_lado_esquerdo_url',
  traseira: 'foto_traseira_url',
  ladoDireito: 'foto_lado_direito_url',
  capo: 'foto_capo_url',
}

function mapRowParaRegistro(row: any): RegistroChecklist {
  const fotos: FotosVistoria = {}
  for (const campo of CAMPOS_FOTO) {
    const url = row[COLUNA_FOTO[campo]]
    if (url) fotos[campo] = url
  }

  let statusPreventiva: StatusPreventivaChecklist | undefined
  if (row.status_preventiva) {
    statusPreventiva = {
      status: row.status_preventiva,
      kmUltima: row.km_ultima_preventiva ?? undefined,
      kmLimite: row.km_limite_preventiva ?? undefined,
      kmRestante: row.km_restante_preventiva ?? undefined,
      kmRodados: row.km_rodados_preventiva ?? undefined,
      mensagem: row.mensagem_preventiva || '',
    }
  }

  return {
    id: row.id,
    veiculoId: row.veiculo_id || '',
    placa: row.placa,
    modeloNome: row.modelo_nome || undefined,
    clienteNome: row.cliente_nome || undefined,
    motoristaNome: row.motorista_nome,
    inspetorNome: row.inspetor_nome,
    kmAtual: row.km_atual || 0,
    resultado: row.resultado,
    statusPreventiva,
    itens: (row.checklist_frota_itens || []).map((it: any) => ({
      id: it.item_id || it.id,
      categoria: it.categoria,
      nome: it.nome,
      status: it.status,
      observacao: it.observacao || undefined,
    })) as ItemChecagem[],
    fotos,
    fotosExtras: Array.isArray(row.fotos_extras) && row.fotos_extras.length > 0 ? row.fotos_extras : undefined,
    observacoesGerais: row.observacoes_gerais || undefined,
    dataHora: row.data_hora,
    tipoChecklist: row.tipo_checklist || undefined,
  }
}

export async function fetchChecklistsFrotaSupabase(limit = 500): Promise<RegistroChecklist[]> {
  const { data, error } = await supabase
    .from('checklists_frota')
    .select('*, checklist_frota_itens(*)')
    .order('data_hora', { ascending: false })
    .limit(limit)

  if (error) {
    console.warn('Erro ao buscar checklists da frota no Supabase:', error)
    return []
  }
  return (data || []).map(mapRowParaRegistro)
}

export interface CriarChecklistFrotaInput {
  veiculoId: string
  placa: string
  modeloNome?: string
  clienteNome?: string
  motoristaNome: string
  inspetorNome: string
  kmAtual: number
  resultado: 'aprovado' | 'aprovado_com_ressalvas' | 'reprovado'
  statusPreventiva?: StatusPreventivaChecklist
  itens: ItemChecagem[]
  /** Fotos como dataURL base64 (é o que o formulário de checklist já produz). */
  fotos?: FotosVistoria
  /** Fotos adicionais livres (frota pesada), também em dataURL base64. */
  fotosExtras?: FotoExtraChecklist[]
  observacoesGerais?: string
  /** Só usado por placas que exigem checklist de ida E de volta. */
  tipoChecklist?: 'ida' | 'volta'
}

export async function criarChecklistFrota(
  input: CriarChecklistFrotaInput,
  dataHora: string = new Date().toISOString(),
): Promise<RegistroChecklist> {
  const checklistId = gerarUuid()

  // Sobe todas as fotos em paralelo, com uma nova tentativa por foto. Se
  // alguma não subir, o checklist NÃO é gravado (antes ficava "sem fotos").
  async function enviarFoto(nome: string, base64: string): Promise<string | null> {
    for (let tentativa = 1; tentativa <= 2; tentativa++) {
      try {
        const blob = dataUrlParaBlob(base64)
        const path = comPrefixoEmpresa(`checklist-frota/${checklistId}/${nome}.jpg`)
        const { error } = await supabase.storage.from(FOTOS_BUCKET).upload(path, blob, {
          contentType: blob.type || 'image/jpeg',
          upsert: true,
        })
        if (!error) return supabase.storage.from(FOTOS_BUCKET).getPublicUrl(path).data.publicUrl
        console.warn(`Falha ao enviar foto "${nome}" do checklist (tentativa ${tentativa}):`, error)
      } catch (err) {
        console.warn(`Falha ao enviar foto "${nome}" do checklist (tentativa ${tentativa}):`, err)
      }
    }
    return null
  }

  const fotoUrls: Partial<Record<keyof FotosVistoria, string>> = {}
  const [, extrasEnviadas] = await Promise.all([
    Promise.all(
      CAMPOS_FOTO.map(async (campo) => {
        const base64 = input.fotos?.[campo]
        if (!base64) return
        const url = await enviarFoto(campo, base64)
        if (url) fotoUrls[campo] = url
      }),
    ),
    Promise.all(
      (input.fotosExtras ?? []).map(async (extra, i) => {
        const url = await enviarFoto(`extra-${i + 1}`, extra.url)
        return url ? { url, ...(extra.label ? { label: extra.label } : {}) } : null
      }),
    ),
  ])
  const fotosExtras = extrasEnviadas.filter((f): f is FotoExtraChecklist => f !== null)

  const fotosEsperadas =
    CAMPOS_FOTO.filter((campo) => input.fotos?.[campo]).length + (input.fotosExtras?.length ?? 0)
  const fotosEnviadas = Object.keys(fotoUrls).length + fotosExtras.length
  if (fotosEnviadas < fotosEsperadas) {
    throw new Error(
      `${fotosEsperadas - fotosEnviadas} foto(s) não foram enviadas. Verifique a conexão e tente salvar de novo — as fotos continuam no formulário.`,
    )
  }

  // Colunas de KM são integer no banco — o motorista pode digitar casa decimal
  // (ex.: "354504.8"), e os campos da preventiva derivam desse valor.
  const kmInteiro = (v: number | null | undefined) => (v == null ? null : Math.round(v))

  const payload = {
    id: checklistId,
    veiculo_id: input.veiculoId || null,
    placa: input.placa,
    modelo_nome: input.modeloNome || null,
    cliente_nome: input.clienteNome || null,
    motorista_nome: input.motoristaNome,
    inspetor_nome: input.inspetorNome,
    km_atual: kmInteiro(input.kmAtual) ?? 0,
    resultado: input.resultado,
    status_preventiva: input.statusPreventiva?.status || null,
    km_ultima_preventiva: kmInteiro(input.statusPreventiva?.kmUltima),
    km_limite_preventiva: kmInteiro(input.statusPreventiva?.kmLimite),
    km_restante_preventiva: kmInteiro(input.statusPreventiva?.kmRestante),
    km_rodados_preventiva: kmInteiro(input.statusPreventiva?.kmRodados),
    mensagem_preventiva: input.statusPreventiva?.mensagem || null,
    observacoes_gerais: input.observacoesGerais || null,
    tipo_checklist: input.tipoChecklist || null,
    foto_painel_url: fotoUrls.painel || null,
    foto_frente_url: fotoUrls.frente || null,
    foto_lado_esquerdo_url: fotoUrls.ladoEsquerdo || null,
    foto_traseira_url: fotoUrls.traseira || null,
    foto_lado_direito_url: fotoUrls.ladoDireito || null,
    // Só manda a coluna nova quando tem foto: checklist sem capô continua salvando mesmo antes da migration 0117.
    ...(fotoUrls.capo ? { foto_capo_url: fotoUrls.capo } : {}),
    // Coluna da migration 0089 — só enviada quando há extras, pra frota leve
    // seguir funcionando mesmo antes da migration rodar.
    ...(fotosExtras.length > 0 ? { fotos_extras: fotosExtras } : {}),
    data_hora: dataHora,
  }

  const { error: insertError } = await supabase.from('checklists_frota').insert(payload)
  if (insertError) throw insertError

  if (input.itens.length > 0) {
    const { error: itensError } = await supabase.from('checklist_frota_itens').insert(
      input.itens.map((it) => ({
        checklist_id: checklistId,
        item_id: it.id,
        categoria: it.categoria,
        nome: it.nome,
        status: it.status,
        observacao: it.observacao || null,
      })),
    )
    if (itensError) throw itensError
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('checklist_frota_updated'))
  }

  return {
    id: checklistId,
    veiculoId: input.veiculoId,
    placa: input.placa,
    modeloNome: input.modeloNome,
    clienteNome: input.clienteNome,
    motoristaNome: input.motoristaNome,
    inspetorNome: input.inspetorNome,
    kmAtual: input.kmAtual,
    resultado: input.resultado,
    statusPreventiva: input.statusPreventiva,
    itens: input.itens,
    fotos: { ...input.fotos, ...fotoUrls },
    fotosExtras: fotosExtras.length > 0 ? fotosExtras : undefined,
    observacoesGerais: input.observacoesGerais,
    dataHora,
    tipoChecklist: input.tipoChecklist,
  }
}

export async function excluirChecklistFrota(id: string): Promise<void> {
  const { error } = await supabase.from('checklists_frota').delete().eq('id', id)
  if (error) throw error
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('checklist_frota_updated'))
  }
}

// ----------------------------------------------------
// Migração automática dos checklists antigos (só localStorage, versão anterior)
// ----------------------------------------------------
const STORAGE_CHECKLISTS_ANTIGOS_KEY = 'gvel_frotas_checklists_v1'

async function migrarChecklistsLocaisAntigos(): Promise<void> {
  let antigos: RegistroChecklist[] = []
  try {
    const raw = localStorage.getItem(STORAGE_CHECKLISTS_ANTIGOS_KEY)
    if (raw) antigos = JSON.parse(raw)
  } catch {
    return
  }
  if (!Array.isArray(antigos) || antigos.length === 0) return

  const restantes: RegistroChecklist[] = []
  for (const registro of antigos) {
    try {
      await criarChecklistFrota(
        {
          veiculoId: registro.veiculoId,
          placa: registro.placa,
          modeloNome: registro.modeloNome,
          clienteNome: registro.clienteNome,
          motoristaNome: registro.motoristaNome,
          inspetorNome: registro.inspetorNome,
          kmAtual: registro.kmAtual,
          resultado: registro.resultado,
          statusPreventiva: registro.statusPreventiva,
          itens: registro.itens,
          fotos: registro.fotos,
          observacoesGerais: registro.observacoesGerais,
          tipoChecklist: registro.tipoChecklist,
        },
        registro.dataHora,
      )
    } catch (err) {
      console.warn('Falha ao migrar checklist antigo para o Supabase (tenta de novo depois):', err)
      restantes.push(registro)
    }
  }

  try {
    if (restantes.length > 0) {
      localStorage.setItem(STORAGE_CHECKLISTS_ANTIGOS_KEY, JSON.stringify(restantes))
    } else {
      localStorage.removeItem(STORAGE_CHECKLISTS_ANTIGOS_KEY)
    }
  } catch {}
}

export function useChecklistsFrota() {
  const [checklists, setChecklists] = useState<RegistroChecklist[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refetch = useCallback(async () => {
    setLoading(true)
    try {
      const dados = await fetchChecklistsFrotaSupabase()
      setChecklists(dados)
      setError(null)
    } catch (err) {
      console.warn('Falha ao buscar checklists da frota:', err)
      setError(err instanceof Error ? err.message : 'Erro ao carregar checklists.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    ;(async () => {
      await migrarChecklistsLocaisAntigos()
      await refetch()
    })()

    const handleUpdate = () => refetch()
    window.addEventListener('checklist_frota_updated', handleUpdate)
    return () => window.removeEventListener('checklist_frota_updated', handleUpdate)
  }, [refetch])

  return { checklists, loading, error, refetch }
}
