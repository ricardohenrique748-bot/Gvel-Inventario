import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseCsv } from './useRhSheet.ts'

test('blocos com título viram empresas separadas; bloco sem título continua na empresa', () => {
  const csv = [
    ',,,',
    'GV TRANSPORTES,,,',
    'NOME,MES,FUNÇÃO,GANHOS TOTAIS',
    'ANDERSON,OUTUBRO,MOTORISTA,"R$ 3.132,00"',
    'VALOR TOTAL:,,,"R$ 3.132,00"',
    'GVEL TRANSPORTES EMBARCADOS\\RODANDO,,,',
    'NOME,MES,FUNÇÃO,GANHOS TOTAIS',
    'ELITON,NOVEMBRO,MOTORISTA E,"R$ 8.000,00"',
    'GVEL TRANSPORTES RODOCAÇAMBAS,,,',
    'NOME,MES,FUNÇÃO,GANHOS TOTAIS',
    'BRUNO,NOVEMBRO,MOTORISTA E,"R$ 5.000,00"',
  ].join('\n')
  const linhas = parseCsv(csv, 'GV TRANSPORTES', 'padrao')
  assert.deepEqual(
    linhas.map((l) => [l.item.nome, l.item.empresa, l.mes]),
    [
      ['ANDERSON', 'GV TRANSPORTES', 'OUTUBRO'],
      ['ELITON', 'GV TRANSPORTES - EMBARCADOS/RODANDO', 'NOVEMBRO'],
      ['BRUNO', 'GV TRANSPORTES - RODOCAÇAMBAS', 'NOVEMBRO'],
    ],
  )
})
