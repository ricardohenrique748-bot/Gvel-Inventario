import { useMemo, useState, type FormEvent } from 'react'
import { Container, LogIn, LogOut, Plus, X, FileSpreadsheet, Trash2, ExternalLink, DollarSign } from 'lucide-react'
import { PageHeader } from '@/components/layout/Header'
import { StatCard } from '@/components/ui/StatCard'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input, Label, Select } from '@/components/ui/Input'
import { useAuth } from '@/contexts/AuthContext'
import { isAdminUsuario } from '@/lib/permissoes'
import {
  useInventarioImplementos,
  registrarEntradaNovo,
  registrarMovimentoImplemento,
  excluirImplemento,
  type Implemento,
  type DadosImplemento,
} from '@/hooks/useInventarioImplementos'

const moeda = (n: number | null) => (n == null ? '—' : n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))
const dataBr = (d: string | null) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '—')
const hoje = () => new Date().toISOString().slice(0, 10)

const VAZIO: DadosImplemento = {
  plaqueta: '',
  placa_origem: '',
  modelo_veiculo: '',
  marca: '',
  implemento: '',
  valor: null,
  fotos_url: '',
  canal_venda: 'Venda SN',
  tipo_patio: 'Pátio Próprio',
  local_atual: 'Pátio Operação Cordeirópolis',
  cidade: 'Cordeirópolis',
  data_movimentacao: hoje(),
}

const CAMPOS: { campo: keyof DadosImplemento; rotulo: string; tipo?: string }[] = [
  { campo: 'plaqueta', rotulo: 'Plaqueta / identificação' },
  { campo: 'placa_origem', rotulo: 'Placa de origem' },
  { campo: 'modelo_veiculo', rotulo: 'Modelo do veículo' },
  { campo: 'marca', rotulo: 'Marca' },
  { campo: 'implemento', rotulo: 'Implemento - modelo *' },
  { campo: 'valor', rotulo: 'Valor (R$)', tipo: 'number' },
  { campo: 'canal_venda', rotulo: 'Canal de venda' },
  { campo: 'tipo_patio', rotulo: 'Tipo de pátio' },
  { campo: 'local_atual', rotulo: 'Local atual' },
  { campo: 'cidade', rotulo: 'Cidade' },
  { campo: 'data_movimentacao', rotulo: 'Data de entrada', tipo: 'date' },
  { campo: 'fotos_url', rotulo: 'Link das fotos (vistoria)' },
]

export function InventarioImplementos() {
  const { user, perfil } = useAuth()
  const isAdmin = isAdminUsuario(perfil, user?.email)
  const { itens, loading, erro, refetch } = useInventarioImplementos()

  const [filtro, setFiltro] = useState<'no_patio' | 'saiu' | 'todos'>('no_patio')
  const [busca, setBusca] = useState('')
  const [novo, setNovo] = useState<DadosImplemento | null>(null)
  const [obsNovo, setObsNovo] = useState('')
  const [mov, setMov] = useState<{ item: Implemento; tipo: 'entrada' | 'saida'; data: string; local: string; obs: string } | null>(null)
  const [salvando, setSalvando] = useState(false)

  const noPatio = itens.filter((i) => i.status === 'no_patio')
  const valorPatio = noPatio.reduce((s, i) => s + (i.valor ?? 0), 0)

  const lista = useMemo(() => {
    const t = busca.trim().toUpperCase()
    return itens.filter(
      (i) =>
        (filtro === 'todos' || i.status === filtro) &&
        (!t ||
          [i.plaqueta, i.placa_origem, i.modelo_veiculo, i.marca, i.implemento, i.local_atual, i.cidade].some((v) =>
            (v ?? '').toUpperCase().includes(t),
          )),
    )
  }, [itens, filtro, busca])

  const salvarNovo = async (e: FormEvent) => {
    e.preventDefault()
    if (!novo?.implemento?.trim()) return
    setSalvando(true)
    try {
      const limpo = Object.fromEntries(
        Object.entries(novo).map(([k, v]) => [k, typeof v === 'string' ? (k === 'placa_origem' ? v.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') : v.trim()) || null : v]),
      ) as DadosImplemento
      await registrarEntradaNovo(limpo, obsNovo.trim())
      await refetch()
      setNovo(null)
      setObsNovo('')
    } catch (err) {
      alert(`Não foi possível registrar a entrada: ${(err as Error).message}`)
    } finally {
      setSalvando(false)
    }
  }

  const salvarMov = async (e: FormEvent) => {
    e.preventDefault()
    if (!mov) return
    setSalvando(true)
    try {
      await registrarMovimentoImplemento(mov.item, mov.tipo, mov.data, mov.local.trim(), mov.obs.trim())
      await refetch()
      setMov(null)
    } catch (err) {
      alert(`Não foi possível registrar: ${(err as Error).message}`)
    } finally {
      setSalvando(false)
    }
  }

  const excluir = async (i: Implemento) => {
    if (!confirm(`Excluir o implemento ${i.plaqueta ?? ''} (${i.implemento}) do inventário?`)) return
    try {
      await excluirImplemento(i.id)
      await refetch()
    } catch (err) {
      alert(`Não foi possível excluir: ${(err as Error).message}`)
    }
  }

  const [exportando, setExportando] = useState(false)
  const exportarExcel = async () => {
    setExportando(true)
    try {
      const XLSX = await import('xlsx')
      const aoa = [
        ['Plaqueta/identificação', 'Placa de origem', 'Modelo - Veículo', 'Marca', 'Implemento - Modelo', 'Valor', 'Fotos', 'Canal de venda', 'Tipo de pátio', 'Local atual', 'Data movimentação', 'Cidade', 'Situação'],
        ...lista.map((i) => [
          i.plaqueta ?? '', i.placa_origem ?? '', i.modelo_veiculo ?? '', i.marca ?? '', i.implemento, i.valor ?? '',
          i.fotos_url ?? '', i.canal_venda ?? '', i.tipo_patio ?? '', i.local_atual ?? '', dataBr(i.data_movimentacao),
          i.cidade ?? '', i.status === 'no_patio' ? 'NO PÁTIO' : 'SAIU',
        ]),
      ]
      const ws = XLSX.utils.aoa_to_sheet(aoa)
      ws['!cols'] = aoa[0].map((_, c) => ({ wch: c === 4 || c === 6 ? 40 : 18 }))
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'Implementos')
      XLSX.writeFile(wb, `inventario-implementos-${hoje()}.xlsx`)
    } catch (err) {
      alert(`Não foi possível exportar: ${(err as Error).message}`)
    } finally {
      setExportando(false)
    }
  }

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Inventário de Implementos"
        subtitle="Implementos no pátio, com entrada e saída"
        actions={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <Button size="md" variant="secondary" onClick={exportarExcel} disabled={loading || exportando || lista.length === 0} className="w-full sm:w-auto">
              <FileSpreadsheet className="h-4 w-4" />
              {exportando ? 'EXPORTANDO...' : 'EXPORTAR EXCEL'}
            </Button>
            <Button size="md" onClick={() => setNovo((n) => (n ? null : { ...VAZIO, data_movimentacao: hoje() }))} className="w-full sm:w-auto">
              {novo ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {novo ? 'FECHAR' : 'REGISTRAR ENTRADA'}
            </Button>
          </div>
        }
      />

      {erro && (
        <Card className="mb-4 border-status-danger/40 p-4 text-sm text-status-danger">Erro ao carregar o inventário: {erro}</Card>
      )}

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3">
        <StatCard icon={Container} label="No pátio" value={String(noPatio.length)} />
        <StatCard icon={DollarSign} tone="success" label="Valor no pátio" value={moeda(valorPatio)} />
        <StatCard icon={LogOut} tone="warning" label="Já saíram" value={String(itens.length - noPatio.length)} />
      </div>

      {novo && (
        <Card className="mb-5 p-4 sm:p-5">
          <p className="mb-3 text-xs font-black uppercase text-foreground">Entrada de implemento novo no pátio</p>
          <form onSubmit={salvarNovo} className="grid gap-3 sm:grid-cols-3">
            {CAMPOS.map(({ campo, rotulo, tipo }) => (
              <div key={campo}>
                <Label htmlFor={`imp-${campo}`}>{rotulo}</Label>
                <Input
                  id={`imp-${campo}`}
                  type={tipo ?? 'text'}
                  step={tipo === 'number' ? '0.01' : undefined}
                  value={novo[campo] ?? ''}
                  onChange={(e) =>
                    setNovo({ ...novo, [campo]: tipo === 'number' ? (e.target.value === '' ? null : Number(e.target.value)) : e.target.value })
                  }
                />
              </div>
            ))}
            <div className="sm:col-span-2">
              <Label htmlFor="imp-obs">Observação</Label>
              <Input id="imp-obs" value={obsNovo} onChange={(e) => setObsNovo(e.target.value)} />
            </div>
            <Button type="submit" size="lg" disabled={salvando || !novo.implemento?.trim()} className="self-end">
              <LogIn className="h-4 w-4" />
              {salvando ? 'SALVANDO...' : 'REGISTRAR ENTRADA'}
            </Button>
          </form>
        </Card>
      )}

      {mov && (
        <Card className="mb-5 p-4 sm:p-5">
          <p className="mb-3 text-xs font-black uppercase text-foreground">
            {mov.tipo === 'saida' ? 'Saída' : 'Entrada'} — {mov.item.plaqueta ?? 'sem plaqueta'} · {mov.item.placa_origem ?? ''} · {mov.item.implemento}
          </p>
          <form onSubmit={salvarMov} className="grid gap-3 sm:grid-cols-[0.8fr_1.4fr_1.4fr_auto_auto] sm:items-end">
            <div>
              <Label htmlFor="mov-data">Data</Label>
              <Input id="mov-data" type="date" value={mov.data} onChange={(e) => setMov({ ...mov, data: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="mov-local">{mov.tipo === 'saida' ? 'Destino' : 'Local de entrada'}</Label>
              <Input id="mov-local" value={mov.local} onChange={(e) => setMov({ ...mov, local: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="mov-obs">Observação</Label>
              <Input id="mov-obs" value={mov.obs} onChange={(e) => setMov({ ...mov, obs: e.target.value })} />
            </div>
            <Button type="submit" size="lg" variant={mov.tipo === 'saida' ? 'danger' : 'primary'} disabled={salvando || !mov.data}>
              {salvando ? 'SALVANDO...' : mov.tipo === 'saida' ? 'DAR SAÍDA' : 'DAR ENTRADA'}
            </Button>
            <Button type="button" size="lg" variant="secondary" onClick={() => setMov(null)}>
              CANCELAR
            </Button>
          </form>
        </Card>
      )}

      <div className="mb-3 flex flex-col gap-2 sm:flex-row">
        <Input placeholder="BUSCAR PLAQUETA, PLACA, MODELO, IMPLEMENTO, LOCAL..." value={busca} onChange={(e) => setBusca(e.target.value)} className="sm:max-w-md" />
        <Select value={filtro} onChange={(e) => setFiltro(e.target.value as typeof filtro)} className="sm:w-48">
          <option value="no_patio">NO PÁTIO</option>
          <option value="saiu">JÁ SAÍRAM</option>
          <option value="todos">TODOS</option>
        </Select>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-xs">
            <thead>
              <tr className="border-b border-border/10 text-[10px] uppercase tracking-wider text-secondary">
                {['Plaqueta / placa', 'Veículo', 'Implemento', 'Valor', 'Local', 'Data mov.', ''].map((h) => (
                  <th key={h} className="px-3 py-3 text-left font-bold whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={7} className="px-4 py-10 text-center uppercase text-secondary">Carregando...</td></tr>
              )}
              {!loading && lista.length === 0 && (
                <tr><td colSpan={7} className="px-4 py-10 text-center uppercase text-secondary">Nenhum implemento encontrado.</td></tr>
              )}
              {lista.map((i) => (
                <tr key={i.id} className="border-b border-border/5 last:border-0 hover:bg-surface-hover/40">
                  <td className="px-3 py-2">
                    <div className="font-mono font-bold text-foreground">{i.plaqueta ?? '—'}</div>
                    <div className="font-bold text-primary">{i.placa_origem ?? '—'}</div>
                  </td>
                  <td className="px-3 py-2">
                    <div>{i.modelo_veiculo ?? '—'}</div>
                    <div className="text-secondary">{i.marca ?? ''}</div>
                  </td>
                  <td className="px-3 py-2 font-semibold text-foreground">{i.implemento}</td>
                  <td className="px-3 py-2 tabular-nums whitespace-nowrap">{moeda(i.valor)}</td>
                  <td className="px-3 py-2">
                    <div>{i.local_atual ?? '—'}</div>
                    <div className="text-secondary">{[i.tipo_patio, i.cidade].filter(Boolean).join(' · ')}</div>
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">{dataBr(i.data_movimentacao)}</td>
                  <td className="px-3 py-2">
                    <div className="flex items-center justify-end gap-1">
                      {i.fotos_url && (
                        <a href={i.fotos_url} target="_blank" rel="noreferrer" title="Fotos (vistoria)" className="flex h-8 items-center gap-1 rounded-lg px-2 text-primary hover:bg-primary/10">
                          <ExternalLink className="h-3.5 w-3.5" /> FOTOS
                        </a>
                      )}
                      {i.status === 'no_patio' ? (
                        <Button size="md" className="h-8 px-3 text-[11px]" variant="danger" onClick={() => setMov({ item: i, tipo: 'saida', data: hoje(), local: '', obs: '' })}>
                          <LogOut className="h-3.5 w-3.5" /> SAÍDA
                        </Button>
                      ) : (
                        <Button size="md" className="h-8 px-3 text-[11px]" onClick={() => setMov({ item: i, tipo: 'entrada', data: hoje(), local: i.local_atual ?? '', obs: '' })}>
                          <LogIn className="h-3.5 w-3.5" /> ENTRADA
                        </Button>
                      )}
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => excluir(i)}
                          title="Excluir implemento"
                          aria-label="Excluir implemento"
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-secondary hover:bg-status-danger/10 hover:text-status-danger"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
