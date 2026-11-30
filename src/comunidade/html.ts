// Textos da Comunidade (Proposta, orações, novenas) em HTML para o Leitor.

import type { Proposta, SecaoProposta } from '@/servidor/api';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Parágrafos separados por linha em branco; linha simples vira quebra. V./R. ganham a cor das rubricas.
 *  Linha começando com "# " é o título de uma parte (vermelho, como as seções da Proposta, e entra no índice do
 *  leitor): serve para juntar várias orações num texto só.
 *  Linha curta terminada em ":" vira título em negrito, mas só no começo do parágrafo ou depois de uma frase
 *  terminada: no meio de uma invocação ("Coração, vítima de todas as iniquidades:", depois de linhas com ";"),
 *  continua texto. */
export function textoParaHtml(texto: string): string {
  return texto
    .trim()
    .split(/\n{2,}/)
    .map((p) => {
      const m = p.trim().match(/^#\s+(.+?)\s*(?:\n([\s\S]*))?$/);
      if (m) return `<h2 class="sc">${esc(m[1])}</h2>` + (m[2]?.trim() ? textoParaHtml(m[2]) : '');
      const linhas = esc(p.trim())
        .split('\n')
        .map((l) => l.replace(/^(V\.|R\.|℣\.?|℟\.?)\s*/, '<span class="r">$1</span> '))
        .map((l, i, todas) => {
          const titulo = l.length < 45 && /:$/.test(l) && !l.includes('<');
          const depoisDeFrase = i === 0 || /[.!?…:)»”"]\s*$/.test(todas[i - 1]);
          return titulo && depoisDeFrase ? `<b>${l}</b>` : l;
        });
      return `<p>${linhas.join('<br/>')}</p>`;
    })
    .join('');
}

/** `dia`: a seção é de um dia (Proposta por dia, desde o Advento 2026): âncora `pf-dia-AAAA-MM-DD` no título e,
 *  se for hoje, "· hoje" junto (aparece também no índice do leitor) */
export function secaoHtml(s: SecaoProposta, dia?: { iso: string; hoje: boolean }): string {
  const h2 = dia ? `<h2 class="sc" id="pf-dia-${dia.iso}">${esc(s.titulo)}${dia.hoje ? ' · hoje' : ''}</h2>` : `<h2 class="sc">${esc(s.titulo)}</h2>`;
  return `${h2}${s.subtitulo ? `<p class="scsub">${esc(s.subtitulo)}</p>` : ''}${textoParaHtml(s.texto)}`;
}

const MESES_EXT = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
/** Dia de uma seção da Proposta por dia (subtítulo "quinta-feira, 3 de dezembro", posto pelo importador), em
 *  AAAA-MM-DD; o ano vem da semana da proposta (dezembro → janeiro passa para o ano seguinte). Sem dia: null. */
export function diaDaSecao(s: SecaoProposta, p: Pick<Proposta, 'inicio'>): string | null {
  const m = s.subtitulo?.match(/(\d{1,2}) de ([a-zç]+)/i);
  if (!m || !p.inicio) return null;
  const mes = MESES_EXT.indexOf(m[2].toLocaleLowerCase('pt-BR')) + 1;
  if (!mes) return null;
  const [ai, mi] = p.inicio.split('-').map(Number);
  const ano = mes < mi ? ai + 1 : ai;
  return `${ano}-${String(mes).padStart(2, '0')}-${String(Number(m[1])).padStart(2, '0')}`;
}

const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export function semana(p: Pick<Proposta, 'inicio' | 'fim'>): string {
  if (!p.inicio || !p.fim) return '';
  const [, mi, di] = p.inicio.split('-').map(Number);
  const [, mf, df] = p.fim.split('-').map(Number);
  return mi === mf ? `${di} a ${df} de ${MES[mf - 1]}` : `${di} de ${MES[mi - 1]} a ${df} de ${MES[mf - 1]}`;
}

/** Instruções no começo (como no PDF, bom para quem está começando) ou no fim ("Pular instruções" nos Ajustes).
 *  No começo, vêm com um convite discreto para quem já está habituado. */
export function propostaHtml(p: Proposta, pularInstrucoes = false, hoje?: string): string {
  const ehInstr = (s: SecaoProposta) => /^Instru/i.test(s.titulo);
  const secao = (s: SecaoProposta) => {
    const iso = diaDaSecao(s, p);
    return secaoHtml(s, iso ? { iso, hoje: iso === hoje } : undefined);
  };
  const instr = p.secoes.filter(ehInstr);
  const resto = p.secoes.filter((s) => !ehInstr(s));
  const dica = instr.length
    ? '<p class="dica"><a href="pf://ajuste/instrucoes">Se você já está habituado e deseja pular as instruções, toque aqui.</a></p>'
    : '';
  const ordem = pularInstrucoes ? resto.map(secao).join('') + instr.map(secao).join('') : dica + instr.map(secao).join('') + resto.map(secao).join('');
  return `<section class="parte com">${ordem}<p class="fonte">Material de Oração Pessoal · Comunidade Católica Porta Fidei</p></section>`;
}

export function oracaoHtml(texto: string): string {
  return `<section class="parte com">${textoParaHtml(texto)}</section>`;
}
