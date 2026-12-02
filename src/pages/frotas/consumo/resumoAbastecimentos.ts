// Resumo por placa do fechamento de abastecimentos (usado no PDF da lista).
// Sem dependências de tela/lib para dar pra testar com node --test.

export interface AbastecimentoResumo {
  placa: string
  dataHora: string
  odometro?: number | null
  litros: number
  valorTotal: number
  tanqueCheio: boolean
  motoristaNome?: string | null
}

export interface LinhaResumo {
  placa: string
  motoristas: string
  abastecimentos: number
  litros: number
  valor: number
  kmMes: number
  /** Média tanque cheio → tanque cheio dentro do período (null se não houver 2 tanques cheios). */
  kmPorLitro: number | null
}

export function resumirPorPlaca(lista: AbastecimentoResumo[]): { linhas: LinhaResumo[]; kmPorLitroFrota: number | null } {
  const porPlaca = new Map<string, AbastecimentoResumo[]>()
  for (const a of lista) porPlaca.set(a.placa, [...(porPlaca.get(a.placa) ?? []), a])

  let kmCiclos = 0
  let litrosCiclos = 0
  const linhas = [...porPlaca.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([placa, itens]) => {
      const ord = [...itens].sort((a, b) => a.dataHora.localeCompare(b.dataHora) || (a.odometro ?? 0) - (b.odometro ?? 0))
      const comOdo = ord.filter((a) => a.odometro != null)
      const kmMes = comOdo.length >= 2 ? comOdo[comOdo.length - 1].odometro! - comOdo[0].odometro! : 0

      const cheios = ord.map((a, i) => (a.tanqueCheio && a.odometro != null ? i : -1)).filter((i) => i >= 0)
      let kmPorLitro: number | null = null
      if (cheios.length >= 2) {
        const i0 = cheios[0]
        const i1 = cheios[cheios.length - 1]
        const km = ord[i1].odometro! - ord[i0].odometro!
        const litros = ord.slice(i0 + 1, i1 + 1).reduce((s, a) => s + a.litros, 0)
        if (litros > 0 && km > 0) {
          kmPorLitro = km / litros
          kmCiclos += km
          litrosCiclos += litros
        }
      }

      return {
        placa,
        motoristas: [...new Set(ord.map((a) => (a.motoristaNome ?? '').trim()).filter(Boolean))].sort().join(', '),
        abastecimentos: ord.length,
        litros: ord.reduce((s, a) => s + a.litros, 0),
        valor: ord.reduce((s, a) => s + a.valorTotal, 0),
        kmMes,
        kmPorLitro,
      }
    })

  return { linhas, kmPorLitroFrota: litrosCiclos > 0 ? kmCiclos / litrosCiclos : null }
}
