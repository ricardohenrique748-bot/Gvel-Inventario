import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resumirPorPlaca } from './resumoAbastecimentos.ts'

test('média tanque cheio → tanque cheio ignora o 1º enchimento e conta parciais no meio', () => {
  const { linhas, kmPorLitroFrota } = resumirPorPlaca([
    { placa: 'AAA1A11', dataHora: '2026-11-01T12:00', odometro: 1000, litros: 500, valorTotal: 3000, tanqueCheio: true, motoristaNome: 'JOAO' },
    { placa: 'AAA1A11', dataHora: '2026-11-03T12:00', odometro: 1300, litros: 100, valorTotal: 600, tanqueCheio: false, motoristaNome: 'JOAO' },
    { placa: 'AAA1A11', dataHora: '2026-11-05T12:00', odometro: 2000, litros: 400, valorTotal: 2400, tanqueCheio: true, motoristaNome: 'ZE' },
    { placa: 'BBB2B22', dataHora: '2026-11-02T12:00', odometro: 50, litros: 300, valorTotal: 1800, tanqueCheio: true },
  ])
  const a = linhas[0]
  assert.equal(a.placa, 'AAA1A11')
  assert.equal(a.abastecimentos, 3)
  assert.equal(a.litros, 1000)
  assert.equal(a.valor, 6000)
  assert.equal(a.kmMes, 1000)
  assert.equal(a.kmPorLitro, 1000 / 500)
  assert.equal(a.motoristas, 'JOAO, ZE')
  assert.equal(linhas[1].kmPorLitro, null) // só 1 tanque cheio
  assert.equal(kmPorLitroFrota, 2)
})
