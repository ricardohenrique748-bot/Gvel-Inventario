import { BarraPilula } from '@/components/charts/BarraPilula'
import { RoscaPilula } from '@/components/charts/RoscaPilula'
import { empresaUsaClientes, isLocaliza } from '@/lib/empresasEspeciais'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Truck, LogIn, LogOut, Clock, FileSpreadsheet } from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LabelList,
} from 'recharts'
import { format, isSameDay, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { PageHeader } from '@/components/layout/Header'
import { ChartTooltip } from '@/components/charts/ChartTooltip'
import { cn } from '@/lib/cn'
import { FiltersBar, type FiltersValue } from '@/components/FiltersBar'
import { StatCard } from '@/components/ui/StatCard'
import { Select } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { StatusManutencaoBadge } from '@/components/StatusManutencaoBadge'
import { useTheme } from '@/contexts/ThemeContext'
import { useAuth } from '@/contexts/AuthContext'
import { useMovimentacoes } from '@/hooks/useMovimentacoes'
import { useStatusManutencao } from '@/hooks/useStatusManutencao'
import { useOSStatusBatch } from '@/hooks/useOSStatusBatch'
import { useEtapasNoPeriodo } from '@/hooks/useHistoricoMovimentacao'
import { permanenciaEmMinutos, formatMinutosParaTexto, formatDate } from '@/lib/format'
import { CHART_ENTRADA, CHART_SAIDA, CHART_CATEGORICAL, CHART_OTHER } from '@/lib/chartColors'
import { urlMiniatura, aoFalharMiniatura, primeiraFotoMovimentacao } from '@/lib/thumb'
import { ROTULO_SITUACAO, situacaoDoVeiculo } from '@/lib/situacaoVeiculo'

export function Dashboard() {
  const { theme } = useTheme()
  const { empresa } = useAuth()
  // Empresa sem clientes (Localiza): os grupos do dia são por pátio.
  const usaClientes = empresaUsaClientes(empresa)
  const isDark = theme === 'dark'
  const textColor = isDark ? '#ffffff' : '#18181b'
  const gridColor = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'
  const axisLineColor = isDark ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.15)'

  const filtroInicial = useMemo(() => ({
    dataInicio: format(new Date(), 'yyyy-MM-dd'),
    dataFim: format(new Date(), 'yyyy-MM-dd'),
  }), [])

  // Filtros ficam sincronizados com a URL (?search=...&patioId=...) para que o botão
  // "voltar" do navegador restaure o dashboard como estava, em vez de resetar tudo —
  // sem isso, sair para outra página e voltar remonta o componente com os filtros padrão.
  const [searchParams, setSearchParams] = useSearchParams()

  const [filters, setFilters] = useState<FiltersValue>(() => ({
    search: searchParams.get('search') || undefined,
    dataInicio: searchParams.get('dataInicio') || filtroInicial.dataInicio,
    dataFim: searchParams.get('dataFim') || filtroInicial.dataFim,
    clienteId: searchParams.get('clienteId') || undefined,
    marcaId: searchParams.get('marcaId') || undefined,
    modeloId: searchParams.get('modeloId') || undefined,
    patioId: searchParams.get('patioId') || undefined,
  }))
  const [statusFiltro, setStatusFiltro] = useState(() => searchParams.get('statusFiltro') || '')
  // '' = todos | 'operante' | 'inoperante' | 'sinistro' (ver lib/situacaoVeiculo)
  const [situacaoFiltro, setSituacaoFiltro] = useState(() => searchParams.get('situacao') || '')
  // Cada opção do filtro é exclusiva: "inoperante" não traz os sinistrados.
  const passaSituacao = useCallback(
    (veiculo: { operante?: boolean | null; sinistro?: boolean | null } | null | undefined) =>
      !situacaoFiltro || situacaoDoVeiculo(veiculo) === situacaoFiltro,
    [situacaoFiltro],
  )
  const { statusManutencao } = useStatusManutencao()
  // Lista aberta embaixo dos cards — também é o filtro "Movimento" (fica na URL).
  const [painelAberto, setPainelAberto] = useState<'no_patio' | 'entradas_hoje' | 'saidas_hoje' | null>(() => {
    const m = searchParams.get('movimento')
    return m === 'no_patio' || m === 'entradas_hoje' || m === 'saidas_hoje' ? m : null
  })

  useEffect(() => {
    const params = new URLSearchParams()
    if (filters.search) params.set('search', filters.search)
    if (filters.dataInicio) params.set('dataInicio', filters.dataInicio)
    if (filters.dataFim) params.set('dataFim', filters.dataFim)
    if (filters.clienteId) params.set('clienteId', filters.clienteId)
    if (filters.marcaId) params.set('marcaId', filters.marcaId)
    if (filters.modeloId) params.set('modeloId', filters.modeloId)
    if (filters.patioId) params.set('patioId', filters.patioId)
    if (statusFiltro) params.set('statusFiltro', statusFiltro)
    if (situacaoFiltro) params.set('situacao', situacaoFiltro)
    if (painelAberto) params.set('movimento', painelAberto)
    setSearchParams(params, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, statusFiltro, situacaoFiltro, painelAberto])

  const { movimentacoes: noPatioBruto, loading: loadingNoPatio } = useMovimentacoes({
    status: 'no_patio',
    search: filters.search,
    clienteId: filters.clienteId,
    marcaId: filters.marcaId,
    modeloId: filters.modeloId,
    patioId: filters.patioId,
  })

  // Já vem filtrado por "no_patio" (nunca inclui veículos com status SAIU) —
  // aqui só restringe ao setor/oficina escolhido (pesada, leve, funilaria, estética...).
  const noPatio = useMemo(
    () =>
      noPatioBruto.filter(
        (m) => (!statusFiltro || m.status_id === statusFiltro) && passaSituacao(m.veiculo),
      ),
    [noPatioBruto, statusFiltro, passaSituacao],
  )

  const { movimentacoes: periodoBruto, loading: loadingPeriodo } = useMovimentacoes({
    dataInicio: filters.dataInicio ? `${filters.dataInicio}T00:00:00` : undefined,
    dataFim: filters.dataFim ? `${filters.dataFim}T23:59:59` : undefined,
    search: filters.search,
    clienteId: filters.clienteId,
    marcaId: filters.marcaId,
    modeloId: filters.modeloId,
    patioId: filters.patioId,
  })

  // Busca por placa: mostra TODO o histórico da placa (entradas e saídas),
  // sem depender do período — senão um veículo que já saiu em outro dia some
  // do inventário (não está no pátio nem nas saídas do período selecionado).
  const buscaPlaca = filters.search?.trim() ?? ''
  const { movimentacoes: historicoBusca, loading: loadingHistoricoBusca } = useMovimentacoes({
    search: buscaPlaca,
    patioId: filters.patioId,
    desativado: buscaPlaca.length < 3,
  })

  // Mudanças de etapa (setor/trajeto) registradas dentro do mesmo período —
  // mostradas separadamente das entradas novas no pátio.
  const periodo = useMemo(
    () => periodoBruto.filter((m) => passaSituacao(m.veiculo)),
    [periodoBruto, passaSituacao],
  )

  const { etapas: etapasPeriodoBruto, loading: loadingEtapas } = useEtapasNoPeriodo(
    filters.dataInicio ? `${filters.dataInicio}T00:00:00` : undefined,
    filters.dataFim ? `${filters.dataFim}T23:59:59` : undefined,
  )
  const etapasPeriodo = useMemo(
    () => etapasPeriodoBruto.filter((e) => passaSituacao(e.movimentacao?.veiculo)),
    [etapasPeriodoBruto, passaSituacao],
  )

  // Determina se o filtro representa um único dia ou um intervalo
  const umDiaSelecionado =
    filters.dataInicio && filters.dataFim && filters.dataInicio === filters.dataFim
      ? parseISO(filters.dataInicio)
      : null

  // Label dinâmico dos cards de entrada/saída
  const labelEntradas = umDiaSelecionado
    ? `Entradas em ${format(umDiaSelecionado, "dd/MM", { locale: ptBR })}`
    : 'Entradas no período'
  const labelSaidas = umDiaSelecionado
    ? `Saídas em ${format(umDiaSelecionado, "dd/MM", { locale: ptBR })}`
    : 'Saídas no período'

  const stats = useMemo(() => {
    const entradasFiltradas = umDiaSelecionado
      ? periodo.filter((m) => isSameDay(new Date(m.data_hora_entrada), umDiaSelecionado))
      : periodo
    const saidasFiltradas = umDiaSelecionado
      ? periodo.filter((m) => m.data_hora_saida && isSameDay(new Date(m.data_hora_saida), umDiaSelecionado))
      : periodo.filter((m) => m.data_hora_saida)

    const entradasHoje = entradasFiltradas.length
    const saidasHoje = saidasFiltradas.length
    const finalizadas = periodo.filter((m) => m.data_hora_saida)
    const tempoMedio =
      finalizadas.length > 0
        ? Math.round(
            finalizadas.reduce((acc, m) => acc + permanenciaEmMinutos(m.data_hora_entrada, m.data_hora_saida), 0) /
              finalizadas.length,
          )
        : 0

    return { entradasHoje, saidasHoje, tempoMedio, entradasFiltradas, saidasFiltradas }
  }, [periodo, umDiaSelecionado])

  const porDia = useMemo(() => {
    if (!filters.dataInicio || !filters.dataFim) return []
    const inicio = new Date(`${filters.dataInicio}T00:00:00`)
    const fim = new Date(`${filters.dataFim}T00:00:00`)
    const dias: { key: string; dia: string; Entradas: number; Saídas: number }[] = []
    for (let d = new Date(inicio); d <= fim; d.setDate(d.getDate() + 1)) {
      dias.push({ key: format(d, 'yyyy-MM-dd'), dia: format(d, 'dd/MM'), Entradas: 0, Saídas: 0 })
    }
    const byKey = new Map(dias.map((d) => [d.key, d]))
    for (const m of periodo) {
      const entradaKey = format(new Date(m.data_hora_entrada), 'yyyy-MM-dd')
      const bucket = byKey.get(entradaKey)
      if (bucket) bucket.Entradas += 1
      if (m.data_hora_saida) {
        const saidaKey = format(new Date(m.data_hora_saida), 'yyyy-MM-dd')
        const bucketSaida = byKey.get(saidaKey)
        if (bucketSaida) bucketSaida.Saídas += 1
      }
    }
    return dias
  }, [periodo, filters.dataInicio, filters.dataFim])

  const porMarca = useMemo(() => {
    const counts = new Map<string, number>()
    for (const m of noPatio) {
      const nome = m.veiculo?.marca?.nome ?? 'Sem marca'
      counts.set(nome, (counts.get(nome) ?? 0) + 1)
    }
    const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1])
    const top = sorted.slice(0, 5).map(([name, value]) => ({ name, value }))
    const outras = sorted.slice(5).reduce((acc, [, v]) => acc + v, 0)
    if (outras > 0) top.push({ name: 'Outras', value: outras })
    return top
  }, [noPatio])

  const totaisPorDia = useMemo(
    () => porDia.reduce((acc, d) => ({ entradas: acc.entradas + d.Entradas, saidas: acc.saidas + d['Saídas'] }), { entradas: 0, saidas: 0 }),
    [porDia],
  )

  const rankingPatios = useMemo(() => {
    const counts = new Map<string, number>()
    for (const m of periodo) {
      const nome = m.patio?.nome ?? 'Sem pátio'
      counts.set(nome, (counts.get(nome) ?? 0) + 1)
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, value]) => ({ name, value }))
  }, [periodo])

  const entradasHojeAgrupadas = useMemo(() => {
    const lista = stats.entradasFiltradas
    const porCliente = new Map<string, typeof lista>()
    for (const m of lista) {
      const nome = usaClientes ? (m.veiculo?.cliente?.nome ?? 'Sem cliente') : (m.patio?.nome ?? 'Sem pátio')
      if (!porCliente.has(nome)) porCliente.set(nome, [])
      porCliente.get(nome)!.push(m)
    }
    return [...porCliente.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }, [stats.entradasFiltradas, usaClientes])

  const saidasHojeAgrupadas = useMemo(() => {
    const lista = stats.saidasFiltradas
    const porCliente = new Map<string, typeof lista>()
    for (const m of lista) {
      const nome = usaClientes ? (m.veiculo?.cliente?.nome ?? 'Sem cliente') : (m.patio?.nome ?? 'Sem pátio')
      if (!porCliente.has(nome)) porCliente.set(nome, [])
      porCliente.get(nome)!.push(m)
    }
    return [...porCliente.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }, [stats.saidasFiltradas, usaClientes])

  // Uma linha por veículo (mantém só a etapa mais recente do dia, caso tenha
  // mudado de setor mais de uma vez), agrupado por cliente igual às entradas.
  const etapasHojeAgrupadas = useMemo(() => {
    const porVeiculo = new Map<string, (typeof etapasPeriodo)[number]>()
    for (const e of etapasPeriodo) {
      const atual = porVeiculo.get(e.movimentacao_id)
      if (!atual || new Date(e.data_hora).getTime() > new Date(atual.data_hora).getTime()) {
        porVeiculo.set(e.movimentacao_id, e)
      }
    }
    const lista = [...porVeiculo.values()]
    const porCliente = new Map<string, typeof lista>()
    for (const e of lista) {
      const nome = usaClientes
        ? (e.movimentacao.veiculo?.cliente?.nome ?? 'Sem cliente')
        : (e.movimentacao.patio?.nome ?? 'Sem pátio')
      if (!porCliente.has(nome)) porCliente.set(nome, [])
      porCliente.get(nome)!.push(e)
    }
    return [...porCliente.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }, [etapasPeriodo, usaClientes])

  const totalEtapasHoje = etapasHojeAgrupadas.reduce((acc, [, l]) => acc + l.length, 0)
  // O card de Entradas soma as novas entradas no pátio + as mudanças de etapa do período
  // (as duas listas que aparecem no painel ao clicar nele).
  const totalCardEntradas = stats.entradasHoje + totalEtapasHoje

  const [marcaAtiva, setMarcaAtiva] = useState<number | null>(null)


  const loading = loadingNoPatio || loadingPeriodo

  // Mecânico(s) apontados no checklist de manutenção de cada veículo no pátio —
  // usado só na exportação em Excel (mesma fonte do card "Mecânico(s) e atividades").
  const movimentacaoIdsNoPatio = useMemo(() => noPatio.map((m) => m.id), [noPatio])
  const { getStatus: getStatusOS } = useOSStatusBatch(movimentacaoIdsNoPatio)

  // Exporta a lista de veículos no pátio (respeitando os filtros ativos, incluindo
  // setor/oficina) com quantos dias cada um já está parado — só admin vê o botão.
  // Gera CSV (abre direto no Excel) em vez de puxar uma lib de .xlsx: evita
  // dependência com CVE conhecida no pacote npm e não precisamos de formatação.
  // Com o filtro "Movimento" em Entradas/Saídas, exporta essa lista; senão, o pátio.
  const listaExportacao =
    painelAberto === 'entradas_hoje' ? stats.entradasFiltradas : painelAberto === 'saidas_hoje' ? stats.saidasFiltradas : noPatio
  function handleExportarExcel() {
    const comSaida = painelAberto === 'entradas_hoje' || painelAberto === 'saidas_hoje'
    const cabecalho = [
      'Placa', 'Marca/Modelo', 'Situação', 'Cliente', 'Pátio', 'Setor/Oficina', 'Data de entrada',
      ...(comSaida ? ['Data de saída'] : []), 'Dias na oficina', 'Mecânico(s)',
    ]
    const linhas = listaExportacao.map((m) => [
      m.veiculo?.placa ?? '',
      `${m.veiculo?.marca?.nome ?? ''} ${m.veiculo?.modelo?.nome ?? ''}`.trim(),
      ROTULO_SITUACAO[situacaoDoVeiculo(m.veiculo)].toUpperCase(),
      m.veiculo?.cliente?.nome ?? '',
      m.patio?.nome ?? '',
      m.status_manutencao?.nome ?? '',
      formatDate(m.data_hora_entrada),
      ...(comSaida ? [m.data_hora_saida ? formatDate(m.data_hora_saida) : ''] : []),
      String(Math.floor(permanenciaEmMinutos(m.data_hora_entrada, m.data_hora_saida) / 1440)),
      getStatusOS(m.id).mecanico ?? '',
    ])

    const escapar = (valor: string) => `"${valor.replace(/"/g, '""')}"`
    const csv = [cabecalho, ...linhas].map((linha) => linha.map((v) => escapar(v)).join(';')).join('\r\n')

    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    const prefixo = painelAberto === 'entradas_hoje' ? 'entradas' : painelAberto === 'saidas_hoje' ? 'saidas' : 'patio'
    a.download = `${prefixo}_${format(new Date(), 'yyyy-MM-dd')}.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  return (
    <div>
      <PageHeader
        title="Dashboard"
        subtitle="Visão geral do pátio"
        actions={
          // Liberado para todos que veem o Dashboard (permissão caminhoes_dashboard).
          <Button variant="secondary" onClick={handleExportarExcel} disabled={loading || listaExportacao.length === 0}>
            <FileSpreadsheet className="h-4 w-4" />
            Exportar Excel
          </Button>
        }
      />

      <div className="mb-6 space-y-3">
        <FiltersBar
          value={filters}
          onChange={setFilters}
          showSearch
          onClear={() => {
            setFilters(filtroInicial)
            setStatusFiltro('')
            setSituacaoFiltro('')
            setPainelAberto(null)
          }}
        />

        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-secondary">
            Setor / oficina:
          </span>
          <div className="w-full sm:w-64">
            <Select value={statusFiltro} onChange={(e) => setStatusFiltro(e.target.value)}>
              <option value="">Todos os setores</option>
              {statusManutencao.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nome}
                </option>
              ))}
            </Select>
          </div>
          <span className="text-xs font-semibold uppercase tracking-wider text-secondary sm:ml-2">
            Situação:
          </span>
          <div className="w-full sm:w-48">
            <Select value={situacaoFiltro} onChange={(e) => setSituacaoFiltro(e.target.value)}>
              <option value="">Todos</option>
              <option value="operante">Operante</option>
              <option value="inoperante">Inoperante</option>
              {isLocaliza(empresa) && <option value="sinistro">Sinistro</option>}
            </Select>
          </div>
          <span className="text-xs font-semibold uppercase tracking-wider text-secondary sm:ml-2">
            Movimento:
          </span>
          <div className="w-full sm:w-52">
            <Select
              value={painelAberto ?? ''}
              onChange={(e) => setPainelAberto((e.target.value || null) as typeof painelAberto)}
              aria-label="Filtrar por entradas ou saídas"
            >
              <option value="">Nenhum</option>
              <option value="no_patio">No pátio agora</option>
              <option value="entradas_hoje">Entradas</option>
              <option value="saidas_hoje">Saídas</option>
            </Select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4 mb-6">
        <StatCard
          icon={Truck}
          label="No pátio agora"
          value={String(noPatio.length)}
          active={painelAberto === 'no_patio'}
          onClick={() => setPainelAberto((p) => (p === 'no_patio' ? null : 'no_patio'))}
        />
        <StatCard
          icon={LogIn}
          label={labelEntradas}
          value={String(totalCardEntradas)}
          active={painelAberto === 'entradas_hoje'}
          onClick={() => setPainelAberto((p) => (p === 'entradas_hoje' ? null : 'entradas_hoje'))}
        />
        <StatCard
          icon={LogOut}
          label={labelSaidas}
          value={String(stats.saidasHoje)}
          active={painelAberto === 'saidas_hoje'}
          onClick={() => setPainelAberto((p) => (p === 'saidas_hoje' ? null : 'saidas_hoje'))}
        />
        <StatCard
          icon={Clock}
          label="Tempo médio de permanência"
          value={stats.tempoMedio > 0 ? formatMinutosParaTexto(stats.tempoMedio) : '—'}
        />
      </div>

      {buscaPlaca.length >= 3 && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>
              {loadingHistoricoBusca
                ? 'Carregando histórico…'
                : `Histórico da placa — ${historicoBusca.length} movimentação(ões)`}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!loadingHistoricoBusca && historicoBusca.length === 0 ? (
              <p className="text-sm text-secondary">Nenhuma movimentação encontrada para “{buscaPlaca.toUpperCase()}”.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {historicoBusca.map((m) => (
                  <Link
                    key={m.id}
                    to={`/veiculos/${m.veiculo_id}`}
                    className="flex items-center gap-3 rounded-xl bg-background px-4 py-3 transition-colors hover:bg-background/70"
                  >
                    {primeiraFotoMovimentacao(m) ? (
                      <img
                        src={urlMiniatura(primeiraFotoMovimentacao(m)!, 112)}
                        onError={aoFalharMiniatura(primeiraFotoMovimentacao(m)!)}
                        alt={`Foto — ${m.veiculo?.placa}`}
                        loading="lazy"
                        decoding="async"
                        width={56}
                        height={56}
                        className="h-14 w-14 shrink-0 rounded-lg object-cover"
                      />
                    ) : (
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-surface text-secondary">
                        <Truck className="h-6 w-6" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-foreground font-medium">{m.veiculo?.placa}</p>
                        {m.status === 'saiu' ? (
                          <Badge tone="neutral">Saiu</Badge>
                        ) : (
                          <Badge tone="success">No pátio</Badge>
                        )}
                      </div>
                      <p className="text-sm text-secondary">
                        Entrada: {formatDate(m.data_hora_entrada)}
                        {m.data_hora_saida ? ` · Saída: ${formatDate(m.data_hora_saida)}` : ''}
                      </p>
                      <p className="text-sm text-secondary">Pátio: {m.patio?.nome || '—'}</p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {painelAberto === 'no_patio' && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>{loadingNoPatio ? 'Carregando…' : `${noPatio.length} veículo(s) no pátio agora`}</CardTitle>
          </CardHeader>
          <CardContent>
            {!loadingNoPatio && noPatio.length === 0 ? (
              <p className="text-sm text-secondary">Nenhum veículo no pátio no momento.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {noPatio.map((m) => (
                  <Link
                    key={m.id}
                    to={`/veiculos/${m.veiculo_id}`}
                    className="flex items-center gap-3 rounded-xl bg-background px-4 py-3 transition-colors hover:bg-background/70"
                  >
                    {primeiraFotoMovimentacao(m) ? (
                      <img
                        src={urlMiniatura(primeiraFotoMovimentacao(m)!, 112)}
                        onError={aoFalharMiniatura(primeiraFotoMovimentacao(m)!)}
                        alt={`Foto — ${m.veiculo?.placa}`}
                        loading="lazy"
                        decoding="async"
                        width={56}
                        height={56}
                        className="h-14 w-14 shrink-0 rounded-lg object-cover"
                      />
                    ) : (
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-surface text-secondary">
                        <Truck className="h-6 w-6" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-foreground font-medium">{m.veiculo?.placa}</p>
                      <p className="text-sm text-secondary">
                        {m.veiculo?.marca?.nome} {m.veiculo?.modelo?.nome}
                      </p>
                      <p className="text-sm text-secondary">{m.veiculo?.cliente?.nome}</p>
                      <p className="text-sm text-secondary">Pátio: {m.patio?.nome || '—'}</p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {painelAberto === 'entradas_hoje' && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>{loadingPeriodo ? 'Carregando…' : `${totalCardEntradas} entrada(s) — ${labelEntradas.toLowerCase()}`}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div>
              <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-secondary">
                Novas entradas no pátio ({stats.entradasHoje})
              </p>
              {!loadingPeriodo && entradasHojeAgrupadas.length === 0 ? (
                <p className="text-sm text-secondary">Nenhuma entrada nova registrada no período selecionado.</p>
              ) : (
                <div className="space-y-4">
                  {entradasHojeAgrupadas.map(([cliente, movs]) => (
                    <div key={cliente}>
                      <p className="mb-2 text-sm font-medium text-secondary">{cliente}</p>
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {movs.map((m) => (
                          <Link
                            key={m.id}
                            to={`/veiculos/${m.veiculo_id}`}
                            className="flex items-center gap-3 rounded-xl bg-background px-4 py-3 transition-colors hover:bg-background/70"
                          >
                            {primeiraFotoMovimentacao(m) ? (
                              <img
                                src={urlMiniatura(primeiraFotoMovimentacao(m)!, 112)}
                                onError={aoFalharMiniatura(primeiraFotoMovimentacao(m)!)}
                                alt={`Foto — ${m.veiculo?.placa}`}
                                loading="lazy"
                                decoding="async"
                                width={56}
                                height={56}
                                className="h-14 w-14 shrink-0 rounded-lg object-cover"
                              />
                            ) : (
                              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-surface text-secondary">
                                <Truck className="h-6 w-6" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-foreground font-medium">{m.veiculo?.placa}</p>
                              <p className="text-sm text-secondary">
                                {m.veiculo?.marca?.nome} {m.veiculo?.modelo?.nome}
                              </p>
                              <p className="text-sm text-secondary">Pátio: {m.patio?.nome || '—'}</p>
                            </div>
                          </Link>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="border-t border-border/10 pt-5">
              <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-secondary">
                Mudança de etapa ({totalEtapasHoje})
              </p>
              {!loadingEtapas && etapasHojeAgrupadas.length === 0 ? (
                <p className="text-sm text-secondary">Nenhuma mudança de etapa registrada no período selecionado.</p>
              ) : (
                <div className="space-y-4">
                  {etapasHojeAgrupadas.map(([cliente, etapas]) => (
                    <div key={cliente}>
                      <p className="mb-2 text-sm font-medium text-secondary">{cliente}</p>
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {etapas.map((e) => (
                          <Link
                            key={e.id}
                            to={`/veiculos/${e.movimentacao.veiculo_id}`}
                            className="flex items-center gap-3 rounded-xl bg-background px-4 py-3 transition-colors hover:bg-background/70"
                          >
                            {primeiraFotoMovimentacao(e.movimentacao) ? (
                              <img
                                src={urlMiniatura(primeiraFotoMovimentacao(e.movimentacao)!, 112)}
                                onError={aoFalharMiniatura(primeiraFotoMovimentacao(e.movimentacao)!)}
                                alt={`Foto — ${e.movimentacao.veiculo?.placa}`}
                                loading="lazy"
                                decoding="async"
                                width={56}
                                height={56}
                                className="h-14 w-14 shrink-0 rounded-lg object-cover"
                              />
                            ) : (
                              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-surface text-secondary">
                                <Truck className="h-6 w-6" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-foreground font-medium">{e.movimentacao.veiculo?.placa}</p>
                              <p className="text-sm text-secondary">
                                {e.movimentacao.veiculo?.marca?.nome} {e.movimentacao.veiculo?.modelo?.nome}
                              </p>
                              <p className="text-sm text-secondary truncate">Etapa: {e.descricao}</p>
                            </div>
                          </Link>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {painelAberto === 'saidas_hoje' && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>{loadingPeriodo ? 'Carregando…' : `${stats.saidasHoje} saída(s) — ${labelSaidas.toLowerCase()}`}</CardTitle>
          </CardHeader>
          <CardContent>
            {!loadingPeriodo && saidasHojeAgrupadas.length === 0 ? (
              <p className="text-sm text-secondary">Nenhuma saída registrada no período selecionado.</p>
            ) : (
              <div className="space-y-4">
                {saidasHojeAgrupadas.map(([cliente, movs]) => (
                  <div key={cliente}>
                    <p className="mb-2 text-sm font-medium text-secondary">{cliente}</p>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {movs.map((m) => (
                        <Link
                          key={m.id}
                          to={`/veiculos/${m.veiculo_id}`}
                          className="flex items-center gap-3 rounded-xl bg-background px-4 py-3 transition-colors hover:bg-background/70"
                        >
                          {primeiraFotoMovimentacao(m) ? (
                            <img
                              src={urlMiniatura(primeiraFotoMovimentacao(m)!, 112)}
                              onError={aoFalharMiniatura(primeiraFotoMovimentacao(m)!)}
                              alt={`Foto — ${m.veiculo?.placa}`}
                              loading="lazy"
                              decoding="async"
                              width={56}
                              height={56}
                              className="h-14 w-14 shrink-0 rounded-lg object-cover"
                            />
                          ) : (
                            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-surface text-secondary">
                              <Truck className="h-6 w-6" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-foreground font-medium">{m.veiculo?.placa}</p>
                            <p className="text-sm text-secondary">
                              {m.veiculo?.marca?.nome} {m.veiculo?.modelo?.nome}
                            </p>
                            <p className="text-sm text-secondary">Pátio: {m.patio?.nome || '—'}</p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {filters.clienteId && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>
              {loadingNoPatio ? 'Carregando…' : `${noPatio.length} caminhão(ões) no pátio deste cliente`}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!loadingNoPatio && noPatio.length === 0 ? (
              <p className="text-sm text-secondary">Nenhum caminhão deste cliente está no pátio no momento.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {noPatio.map((m) => (
                  <Link
                    key={m.id}
                    to={`/veiculos/${m.veiculo_id}`}
                    className="flex items-center gap-3 rounded-xl bg-background px-4 py-3 transition-colors hover:bg-background/70"
                  >
                    {primeiraFotoMovimentacao(m) ? (
                      <img
                        src={urlMiniatura(primeiraFotoMovimentacao(m)!, 112)}
                        onError={aoFalharMiniatura(primeiraFotoMovimentacao(m)!)}
                        alt={`Foto — ${m.veiculo?.placa}`}
                        loading="lazy"
                        decoding="async"
                        width={56}
                        height={56}
                        className="h-14 w-14 shrink-0 rounded-lg object-cover"
                      />
                    ) : (
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-surface text-secondary">
                        <Truck className="h-6 w-6" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-foreground font-medium">{m.veiculo?.placa}</p>
                      <p className="text-sm text-secondary">
                        {m.veiculo?.marca?.nome} {m.veiculo?.modelo?.nome}
                      </p>
                      <p className="text-sm text-secondary">Pátio: {m.patio?.nome || '—'}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Badge tone="success">No pátio</Badge>
                        <StatusManutencaoBadge status={m.status_manutencao} />
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {!loading && periodo.length === 0 && noPatio.length === 0 && (
        <Card className="p-6 mb-6 text-center text-secondary text-sm">
          Nenhuma movimentação encontrada. Assim que houver entradas/saídas registradas, os gráficos aparecem aqui.
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-wrap items-start justify-between gap-3">
            <CardTitle>Entradas x Saídas por dia</CardTitle>
            {/* Totais do período — servem também de legenda (bolinha = cor da série) */}
            <div className="flex items-center gap-4">
              {[
                { nome: 'Entradas', valor: totaisPorDia.entradas, cor: CHART_ENTRADA },
                { nome: 'Saídas', valor: totaisPorDia.saidas, cor: CHART_SAIDA },
              ].map((s) => (
                <div key={s.nome} className="text-right">
                  <p className="flex items-center justify-end gap-1.5 text-[10px] font-bold uppercase tracking-wider text-secondary">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.cor }} />
                    {s.nome}
                  </p>
                  <p className="text-lg font-black tabular-nums text-foreground leading-tight">{s.valor}</p>
                </div>
              ))}
              <div className="text-right">
                <p className="text-[10px] font-bold uppercase tracking-wider text-secondary">Saldo</p>
                <p className="text-lg font-black tabular-nums text-foreground leading-tight">
                  {totaisPorDia.entradas - totaisPorDia.saidas > 0 ? '+' : ''}
                  {totaisPorDia.entradas - totaisPorDia.saidas}
                </p>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  key={theme}
                  data={porDia}
                  barGap={6}
                  barCategoryGap={porDia.length <= 3 ? '35%' : '22%'}
                  margin={{ top: 22, right: 4, left: 0, bottom: 0 }}
                >
                  <CartesianGrid vertical={false} stroke={gridColor} />
                  <XAxis
                    dataKey="dia"
                    tick={{ fill: textColor, fontSize: 11, fontWeight: 600 }}
                    tickLine={false}
                    axisLine={{ stroke: axisLineColor }}
                    interval="preserveStartEnd"
                    minTickGap={12}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: isDark ? '#9a9a9a' : '#6b7280', fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    width={28}
                  />
                  <Tooltip
                    content={<ChartTooltip />}
                    cursor={{ fill: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)', radius: 8 }}
                  />
                  <Bar isAnimationActive={false} dataKey="Entradas" fill={CHART_ENTRADA} shape={<BarraPilula />} maxBarSize={44}>
                    {porDia.length <= 10 && (
                      <LabelList dataKey="Entradas" position="top" fill={textColor} fontSize={11} fontWeight={700} offset={6} formatter={(v: unknown) => (Number(v) > 0 ? String(v) : '')} />
                    )}
                  </Bar>
                  <Bar isAnimationActive={false} dataKey="Saídas" fill={CHART_SAIDA} shape={<BarraPilula />} maxBarSize={44}>
                    {porDia.length <= 10 && (
                      <LabelList dataKey="Saídas" position="top" fill={textColor} fontSize={11} fontWeight={700} offset={6} formatter={(v: unknown) => (Number(v) > 0 ? String(v) : '')} />
                    )}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Distribuição por marca (no pátio)</CardTitle>
          </CardHeader>
          <CardContent>
            {porMarca.length === 0 ? (
              <div className="flex h-72 items-center justify-center text-sm text-secondary">Sem dados</div>
            ) : (
              (() => {
                const total = porMarca.reduce((acc, m) => acc + m.value, 0)
                const corDe = (entry: (typeof porMarca)[number], i: number) =>
                  entry.name === 'Outras' ? CHART_OTHER : CHART_CATEGORICAL[i % CHART_CATEGORICAL.length]
                return (
                  <div className="flex flex-col items-center gap-5 sm:flex-row sm:gap-6">
                    <RoscaPilula
                      dados={porMarca.map((entry, i) => ({ name: entry.name, value: entry.value, cor: corDe(entry, i) }))}
                      centroValor={total}
                      centroLegenda="veículos"
                      ativo={marcaAtiva}
                      onAtivo={setMarcaAtiva}
                    />
                    <ul className="w-full min-w-0 flex-1 space-y-1" onMouseLeave={() => setMarcaAtiva(null)}>
                      {porMarca.map((entry, i) => {
                        const percent = Math.round((entry.value / total) * 100)
                        return (
                          <li
                            key={entry.name}
                            onMouseEnter={() => setMarcaAtiva(i)}
                            className={`flex cursor-default items-center gap-2.5 rounded-lg px-2 py-1 text-xs transition-all duration-200 ${
                              marcaAtiva === i ? 'bg-foreground/5' : marcaAtiva != null ? 'opacity-40' : ''
                            }`}
                          >
                            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: corDe(entry, i) }} />
                            <span className="min-w-0 flex-1 truncate font-bold uppercase text-foreground">{entry.name}</span>
                            <span className="tabular-nums font-bold text-foreground">{entry.value}</span>
                            <span className="w-9 text-right tabular-nums text-secondary">{percent}%</span>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                )
              })()
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Ranking de pátios com mais veículos no período</CardTitle>
          </CardHeader>
          <CardContent>
            {rankingPatios.length === 0 ? (
              <div className="flex h-40 items-center justify-center text-sm text-secondary">Sem dados</div>
            ) : (
              (() => {
                const maior = rankingPatios[0].value || 1
                const totalPatios = rankingPatios.reduce((acc, p) => acc + p.value, 0)
                return (
                  <ol className="space-y-1">
                    {rankingPatios.map((p, i) => {
                      const percent = Math.round((p.value / totalPatios) * 100)
                      return (
                        <li
                          key={p.name}
                          className="ranking-linha grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 rounded-xl px-2 py-2 transition-colors hover:bg-overlay/[0.05] sm:grid-cols-[12rem_minmax(0,1fr)_3rem]"
                          style={{ animationDelay: `${i * 70}ms` }}
                        >
                          <span className="truncate text-xs font-bold uppercase text-foreground" title={p.name}>
                            {p.name}
                          </span>
                          <span className="text-right text-xs font-bold tabular-nums text-secondary sm:order-last">{percent}%</span>
                          <div className="col-span-2 col-start-1 h-7 rounded-full bg-overlay/[0.06] sm:col-span-1 sm:col-start-auto">
                            <div
                              className={cn('ranking-barra relative flex h-full min-w-[2.5rem] items-center justify-end rounded-full pr-3', i === 0 && 'ranking-barra-lider')}
                              style={{ width: `${(p.value / maior) * 100}%`, backgroundColor: CHART_ENTRADA, animationDelay: `${i * 90}ms` }}
                            >
                              <span className="ranking-valor relative text-xs font-black tabular-nums text-white" style={{ animationDelay: `${i * 90 + 500}ms` }}>
                                {p.value}
                              </span>
                            </div>
                          </div>
                        </li>
                      )
                    })}
                  </ol>
                )
              })()
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
