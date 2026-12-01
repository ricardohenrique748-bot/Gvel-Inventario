import { useMemo, useState, type FormEvent } from 'react'
import { CircleDot, Recycle, Trash2, CheckCircle2, Plus, Minus, X, Disc, FileSpreadsheet } from 'lucide-react'
import { PageHeader } from '@/components/layout/Header'
import { StatCard } from '@/components/ui/StatCard'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input, Label, Select } from '@/components/ui/Input'
import { cn } from '@/lib/cn'
import { useAuth } from '@/contexts/AuthContext'
import { isAdminUsuario } from '@/lib/permissoes'
import {
  useInventarioPneus,
  SITUACOES_PNEU,
  salvarQuantidadePneu,
  adicionarPneus,
  darSaidaPneus,
  excluirLinhaPneu,
  type ItemPneu,
  type SituacaoPneu,
} from '@/hooks/useInventarioPneus'

const fmt = (n: number) => n.toLocaleString('pt-BR')

/** Medidas mais usadas primeiro (mais pneus), depois em ordem alfabética. */
function ordenarMedidas(itens: ItemPneu[]): string[] {
  const totais = new Map<string, number>()
  for (const i of itens) totais.set(i.medida, (totais.get(i.medida) ?? 0) + i.quantidade)
  return [...totais.keys()].sort((a, b) => (totais.get(b)! - totais.get(a)!) || a.localeCompare(b))
}

function CelulaQuantidade({
  item,
  onSalvar,
  onCriar,
}: {
  item?: ItemPneu
  onSalvar: (id: string, qtd: number) => Promise<void>
  onCriar: (qtd: number) => Promise<void>
}) {
  const [editando, setEditando] = useState(false)
  const [valor, setValor] = useState('')
  const [salvando, setSalvando] = useState(false)

  const abrir = () => {
    setValor(String(item?.quantidade ?? ''))
    setEditando(true)
  }

  const confirmar = async () => {
    const qtd = Math.max(0, Math.floor(Number(valor)))
    if (valor.trim() === '' || Number.isNaN(qtd) || qtd === (item?.quantidade ?? 0)) {
      setEditando(false)
      return
    }
    setSalvando(true)
    try {
      if (item) await onSalvar(item.id, qtd)
      else await onCriar(qtd)
      setEditando(false)
    } catch (e) {
      alert(`Não foi possível salvar: ${(e as Error).message}`)
    } finally {
      setSalvando(false)
    }
  }

  if (editando) {
    return (
      <input
        autoFocus
        type="number"
        inputMode="numeric"
        min={0}
        value={valor}
        disabled={salvando}
        onChange={(e) => setValor(e.target.value)}
        onBlur={confirmar}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
          if (e.key === 'Escape') setEditando(false)
        }}
        className="w-20 h-9 rounded-lg bg-background border border-primary px-2 text-center text-sm font-bold text-foreground tabular-nums focus:outline-none focus:ring-1 focus:ring-primary"
      />
    )
  }

  return (
    <button
      type="button"
      onClick={abrir}
      title="Clique para alterar a quantidade"
      className={cn(
        'min-w-[3.5rem] h-9 rounded-lg px-2 text-sm font-bold tabular-nums transition-colors hover:bg-surface-hover',
        item && item.quantidade > 0 ? 'text-foreground' : 'text-secondary/50',
      )}
    >
      {item ? fmt(item.quantidade) : '—'}
    </button>
  )
}

export function InventarioPneus() {
  const { user, perfil } = useAuth()
  const isAdmin = isAdminUsuario(perfil, user?.email)
  const { itens, loading, erro, refetch } = useInventarioPneus()

  const [modo, setModo] = useState<'entrada' | 'saida' | null>(null)
  const formAberto = modo !== null
  const saida = modo === 'saida'
  const [situacao, setSituacao] = useState<SituacaoPneu>('bom_liso')
  const [medida, setMedida] = useState('')
  const [quantidade, setQuantidade] = useState('')
  const [salvandoForm, setSalvandoForm] = useState(false)

  const medidas = useMemo(() => ordenarMedidas(itens), [itens])

  const totalPorSituacao = useMemo(() => {
    const t: Record<SituacaoPneu, number> = { bom_liso: 0, bom_borrachudo: 0, ressolar: 0, descarte: 0 }
    for (const i of itens) t[i.situacao] += i.quantidade
    return t
  }, [itens])
  const totalGeral = Object.values(totalPorSituacao).reduce((a, b) => a + b, 0)

  const disponiveisSaida = useMemo(
    () => itens.filter((i) => i.situacao === situacao && i.quantidade > 0).sort((a, b) => a.medida.localeCompare(b.medida)),
    [itens, situacao],
  )
  const maxSaida = disponiveisSaida.find((i) => i.medida === medida)?.quantidade ?? 0

  const celula = (m: string, s: SituacaoPneu) => itens.find((i) => i.medida === m && i.situacao === s)
  const totalMedida = (m: string) => itens.filter((i) => i.medida === m).reduce((a, i) => a + i.quantidade, 0)

  const salvar = async (id: string, qtd: number) => {
    await salvarQuantidadePneu(id, qtd)
    await refetch()
  }
  const criar = async (s: SituacaoPneu, m: string, qtd: number) => {
    await adicionarPneus(s, m, qtd, itens)
    await refetch()
  }

  const enviarForm = async (e: FormEvent) => {
    e.preventDefault()
    const qtd = Math.floor(Number(quantidade))
    if (!medida.trim() || !qtd || qtd < 1) return
    setSalvandoForm(true)
    try {
      if (saida) {
        await darSaidaPneus(situacao, medida, qtd, itens)
        await refetch()
      } else {
        await criar(situacao, medida, qtd)
      }
      setMedida('')
      setQuantidade('')
      setModo(null)
    } catch (err) {
      alert(`Não foi possível ${saida ? 'dar saída' : 'lançar'}: ${(err as Error).message}`)
    } finally {
      setSalvandoForm(false)
    }
  }

  const [exportando, setExportando] = useState(false)
  const exportarExcel = async () => {
    setExportando(true)
    try {
      const XLSX = await import('xlsx')
      const agora = new Date()
      const cabecalho = ['Medida', ...SITUACOES_PNEU.map((s) => s.label), 'Total']
      const linhas = medidas.map((m) => [
        m,
        ...SITUACOES_PNEU.map((s) => celula(m, s.id)?.quantidade ?? 0),
        totalMedida(m),
      ])
      const rodape = ['TOTAL', ...SITUACOES_PNEU.map((s) => totalPorSituacao[s.id]), totalGeral]
      const aoa = [
        ['INVENTÁRIO DE PNEUS — LOCALIZA'],
        [`Gerado em ${agora.toLocaleString('pt-BR')}`],
        [],
        cabecalho,
        ...linhas,
        rodape,
      ]
      const ws = XLSX.utils.aoa_to_sheet(aoa)
      ws['!cols'] = [{ wch: 18 }, ...SITUACOES_PNEU.map(() => ({ wch: 34 })), { wch: 10 }]
      ws['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: cabecalho.length - 1 } },
        { s: { r: 1, c: 0 }, e: { r: 1, c: cabecalho.length - 1 } },
      ]
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'Inventário de Pneus')
      const data = agora.toISOString().slice(0, 10)
      XLSX.writeFile(wb, `inventario-pneus-${data}.xlsx`)
    } catch (err) {
      alert(`Não foi possível exportar: ${(err as Error).message}`)
    } finally {
      setExportando(false)
    }
  }

  const excluirMedida = async (m: string) => {
    if (!confirm(`Excluir a medida ${m} do inventário (${fmt(totalMedida(m))} pneus)?`)) return
    try {
      for (const i of itens.filter((x) => x.medida === m)) await excluirLinhaPneu(i.id)
      await refetch()
    } catch (err) {
      alert(`Não foi possível excluir: ${(err as Error).message}`)
    }
  }

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Inventário de Pneus"
        subtitle="Pneus e carcaças no pátio por situação e medida"
        actions={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <Button
              size="md"
              variant="secondary"
              onClick={exportarExcel}
              disabled={loading || exportando || medidas.length === 0}
              className="w-full sm:w-auto"
            >
              <FileSpreadsheet className="h-4 w-4" />
              {exportando ? 'EXPORTANDO...' : 'EXPORTAR EXCEL'}
            </Button>
            <Button
              size="md"
              variant="danger"
              onClick={() => { setMedida(''); setModo((m) => (m === 'saida' ? null : 'saida')) }}
              className="w-full sm:w-auto"
            >
              {saida ? <X className="h-4 w-4" /> : <Minus className="h-4 w-4" />}
              {saida ? 'FECHAR' : 'DAR SAÍDA'}
            </Button>
            <Button
              size="md"
              onClick={() => { setMedida(''); setModo((m) => (m === 'entrada' ? null : 'entrada')) }}
              className="w-full sm:w-auto"
            >
              {modo === 'entrada' ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {modo === 'entrada' ? 'FECHAR' : 'LANÇAR PNEUS'}
            </Button>
          </div>
        }
      />

      {erro && (
        <Card className="mb-4 border-status-danger/40 p-4 text-sm text-status-danger">
          Erro ao carregar o inventário: {erro}
        </Card>
      )}

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <StatCard icon={Disc} label="Total no pátio" value={fmt(totalGeral)} className="col-span-2 md:col-span-1" />
        <StatCard icon={CheckCircle2} tone="success" label="Bons / ressolados lisos" value={fmt(totalPorSituacao.bom_liso)} />
        <StatCard icon={CircleDot} tone="info" label="Bons / ressolados borrachudos" value={fmt(totalPorSituacao.bom_borrachudo)} />
        <StatCard icon={Recycle} tone="warning" label="Carcaças para ressolar" value={fmt(totalPorSituacao.ressolar)} />
        <StatCard icon={Trash2} tone="danger" label="Carcaças para descarte" value={fmt(totalPorSituacao.descarte)} />
      </div>

      {formAberto && (
        <Card className="mb-5 p-4 sm:p-5">
          <form onSubmit={enviarForm} className="grid gap-3 sm:grid-cols-[1.4fr_1fr_0.6fr_auto] sm:items-end">
            <div>
              <Label htmlFor="pneu-situacao">Situação</Label>
              <Select id="pneu-situacao" value={situacao} onChange={(e) => {
                  setSituacao(e.target.value as SituacaoPneu)
                  if (saida) setMedida('')
                }}>
                {SITUACOES_PNEU.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label.toUpperCase()}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="pneu-medida">Medida</Label>
              {saida ? (
                <Select id="pneu-medida" value={medida} onChange={(e) => setMedida(e.target.value)}>
                  <option value="">SELECIONE...</option>
                  {disponiveisSaida.map((i) => (
                    <option key={i.id} value={i.medida}>
                      {i.medida} ({fmt(i.quantidade)} disp.)
                    </option>
                  ))}
                </Select>
              ) : (
                <>
                  <Input
                    id="pneu-medida"
                    list="pneu-medidas"
                    placeholder="295/80 R 22.5"
                    value={medida}
                    onChange={(e) => setMedida(e.target.value)}
                  />
                  <datalist id="pneu-medidas">
                    {medidas.map((m) => (
                      <option key={m} value={m} />
                    ))}
                  </datalist>
                </>
              )}
            </div>
            <div>
              <Label htmlFor="pneu-qtd">Quantidade</Label>
              <Input
                id="pneu-qtd"
                type="number"
                inputMode="numeric"
                min={1}
                max={saida ? maxSaida : undefined}
                value={quantidade}
                onChange={(e) => setQuantidade(e.target.value)}
              />
            </div>
            <Button
              type="submit"
              size="lg"
              variant={saida ? 'danger' : 'primary'}
              disabled={
                salvandoForm ||
                !medida.trim() ||
                !(Number(quantidade) >= 1) ||
                (saida && Number(quantidade) > maxSaida)
              }
            >
              {salvandoForm ? 'SALVANDO...' : saida ? 'DAR SAÍDA' : 'ADICIONAR'}
            </Button>
          </form>
          <p className="mt-2 text-[11px] text-secondary uppercase">
            {saida
              ? 'A quantidade informada é descontada do que está lançado nessa medida e situação.'
              : 'Se a medida já existir nessa situação, a quantidade é somada ao que já está lançado.'}
          </p>
        </Card>
      )}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-border/10 text-[11px] uppercase tracking-wider text-secondary">
                <th className="px-4 py-3 text-left font-bold">Medida</th>
                {SITUACOES_PNEU.map((s) => (
                  <th key={s.id} className="px-2 py-3 text-center font-bold">
                    {s.label}
                  </th>
                ))}
                <th className="px-4 py-3 text-center font-bold">Total</th>
                {isAdmin && <th className="w-10" />}
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-secondary uppercase text-xs">
                    Carregando...
                  </td>
                </tr>
              )}
              {!loading && medidas.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-secondary uppercase text-xs">
                    Nenhum pneu lançado ainda. Use “Lançar pneus”.
                  </td>
                </tr>
              )}
              {medidas.map((m) => (
                <tr key={m} className="border-b border-border/5 last:border-0 hover:bg-surface-hover/40">
                  <td className="px-4 py-2 font-bold text-foreground whitespace-nowrap">{m}</td>
                  {SITUACOES_PNEU.map((s) => (
                    <td key={s.id} className="px-2 py-2 text-center">
                      <CelulaQuantidade
                        item={celula(m, s.id)}
                        onSalvar={salvar}
                        onCriar={(qtd) => criar(s.id, m, qtd)}
                      />
                    </td>
                  ))}
                  <td className="px-4 py-2 text-center font-black text-foreground tabular-nums">{fmt(totalMedida(m))}</td>
                  {isAdmin && (
                    <td className="pr-3 text-right">
                      <button
                        type="button"
                        onClick={() => excluirMedida(m)}
                        title="Excluir medida"
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-secondary hover:bg-status-danger/10 hover:text-status-danger"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
            {medidas.length > 0 && (
              <tfoot>
                <tr className="border-t border-border/10 bg-background/40 text-foreground">
                  <td className="px-4 py-3 text-xs font-black uppercase tracking-wider">Total</td>
                  {SITUACOES_PNEU.map((s) => (
                    <td key={s.id} className="px-2 py-3 text-center font-black tabular-nums">
                      {fmt(totalPorSituacao[s.id])}
                    </td>
                  ))}
                  <td className="px-4 py-3 text-center font-black text-primary tabular-nums">{fmt(totalGeral)}</td>
                  {isAdmin && <td />}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </Card>
      <p className="mt-2 text-[11px] text-secondary uppercase">Clique numa quantidade da tabela para corrigir a contagem.</p>
    </div>
  )
}
