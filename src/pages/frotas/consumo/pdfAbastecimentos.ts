import { format } from 'date-fns'
import { generatePdfFromHtml, reportFooterHtml, reportHeaderHtml, REPORT_STYLES } from '@/lib/pdf'
import type { AbastecimentoConsumo } from '@/hooks/useConsumoCombustivel'
import { resumirPorPlaca } from './resumoAbastecimentos'
import { fmtDataHora, fmtMoeda, fmtNum, type Periodo } from './ui'

function esc(v: string | number | null | undefined): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

const dataBr = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')

/** Fechamento de abastecimentos em PDF: resumo por placa + lista, com os filtros da tela. */
export async function baixarPdfAbastecimentos(lista: AbastecimentoConsumo[], periodo: Periodo): Promise<void> {
  const { linhas, kmPorLitroFrota } = resumirPorPlaca(lista)
  const litros = lista.reduce((s, a) => s + a.litros, 0)
  const valor = lista.reduce((s, a) => s + a.valorTotal, 0)
  const th = 'background:#E23B2E;color:#fff;padding:4px;font-size:9px;text-align:left;'
  const td = 'padding:3px 4px;border-bottom:1px solid #eee;font-size:9.5px;'
  const n = `${td}text-align:right;white-space:nowrap;`
  const kpi = (rotulo: string, v: string) =>
    `<div style="flex:1;border:1px solid #ddd;border-radius:6px;padding:8px;font-size:10px;">${rotulo}<div style="font-size:15px;font-weight:bold;color:#E23B2E;">${v}</div></div>`

  const html = `<div style="${REPORT_STYLES}padding:24px;">
    ${reportHeaderHtml('FECHAMENTO DE ABASTECIMENTOS')}
    <div style="font-size:11px;color:#555;margin-bottom:10px;">Período: ${dataBr(periodo.inicio)} a ${dataBr(periodo.fim)}</div>
    <div style="display:flex;gap:8px;margin-bottom:14px;">
      ${kpi('Abastecimentos', String(lista.length))}
      ${kpi('Litros', `${fmtNum(litros, 1)} L`)}
      ${kpi('Valor total', fmtMoeda(valor))}
      ${kpi('Preço médio', litros ? `${fmtMoeda(valor / litros)}/L` : '—')}
      ${kpi('Média da frota', kmPorLitroFrota ? `${fmtNum(kmPorLitroFrota, 2)} km/L` : '—')}
    </div>
    <div style="font-weight:bold;font-size:12px;margin-bottom:6px;">RESUMO POR VEÍCULO</div>
    <table style="width:100%;border-collapse:collapse;margin-bottom:6px;">
      <tr><th style="${th}">Placa</th><th style="${th}">Motorista(s)</th><th style="${th}text-align:right;">Abast.</th><th style="${th}text-align:right;">Litros</th><th style="${th}text-align:right;">Valor</th><th style="${th}text-align:right;">KM no período</th><th style="${th}text-align:right;">Média km/L</th><th style="${th}text-align:right;">Custo/km</th></tr>
      ${linhas
        .map(
          (l) => `<tr><td style="${td}font-weight:bold;">${esc(l.placa)}</td><td style="${td}">${esc(l.motoristas)}</td><td style="${n}">${l.abastecimentos}</td><td style="${n}">${fmtNum(l.litros, 1)}</td><td style="${n}">${fmtMoeda(l.valor)}</td><td style="${n}">${l.kmMes ? fmtNum(l.kmMes, 0) : '—'}</td><td style="${n}">${l.kmPorLitro ? fmtNum(l.kmPorLitro, 2) : '—'}</td><td style="${n}">${l.kmMes ? fmtMoeda(l.valor / l.kmMes) : '—'}</td></tr>`,
        )
        .join('')}
      <tr><td style="${td}font-weight:bold;border-top:2px solid #111;">TOTAL</td><td style="${td}border-top:2px solid #111;"></td><td style="${n}font-weight:bold;border-top:2px solid #111;">${lista.length}</td><td style="${n}font-weight:bold;border-top:2px solid #111;">${fmtNum(litros, 1)}</td><td style="${n}font-weight:bold;border-top:2px solid #111;">${fmtMoeda(valor)}</td><td style="${td}border-top:2px solid #111;"></td><td style="${n}font-weight:bold;border-top:2px solid #111;">${kmPorLitroFrota ? fmtNum(kmPorLitroFrota, 2) : '—'}</td><td style="${td}border-top:2px solid #111;"></td></tr>
    </table>
    <div style="font-size:9px;color:#666;margin-bottom:14px;">Média km/L: tanque cheio → tanque cheio dentro do período. KM no período: odômetro do último menos o do primeiro abastecimento.</div>
    <div style="font-weight:bold;font-size:12px;margin-bottom:6px;">ABASTECIMENTOS</div>
    <table style="width:100%;border-collapse:collapse;">
      <tr><th style="${th}">Data</th><th style="${th}">Placa</th><th style="${th}">Motorista</th><th style="${th}">Combustível</th><th style="${th}text-align:right;">Odômetro</th><th style="${th}text-align:right;">Litros</th><th style="${th}text-align:right;">Valor</th><th style="${th}">Tanque</th></tr>
      ${[...lista]
        .sort((a, b) => a.dataHora.localeCompare(b.dataHora) || a.placa.localeCompare(b.placa))
        .map(
          (a) => `<tr><td style="${td}">${esc(fmtDataHora(a.dataHora))}</td><td style="${td}">${esc(a.placa)}</td><td style="${td}">${esc(a.motoristaNome)}</td><td style="${td}">${esc(a.combustivel)}</td><td style="${n}">${a.odometro != null ? fmtNum(a.odometro, 0) : '—'}</td><td style="${n}">${fmtNum(a.litros, 1)}</td><td style="${n}">${fmtMoeda(a.valorTotal)}</td><td style="${td}">${a.tanqueCheio ? 'CHEIO' : 'PARCIAL'}</td></tr>`,
        )
        .join('')}
    </table>
    ${reportFooterHtml(format(new Date(), 'dd/MM/yyyy HH:mm'))}
  </div>`

  const doc = await generatePdfFromHtml(html)
  doc.save(`abastecimentos-${periodo.inicio.slice(0, 10)}-a-${periodo.fim.slice(0, 10)}.pdf`)
}
