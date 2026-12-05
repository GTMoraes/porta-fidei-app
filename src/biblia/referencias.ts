// Referências bíblicas no formato brasileiro ("Lc 24,13-35", "Is 26,1-4.7-9.12", "cf. 2Rs 6,17", "Sl 84(85)",
// "Mt 8.5-11") viram toque nos textos do leitor: o toque abre o card da passagem (app/passagem.tsx).
// Por enquanto o card mostra a Bíblia Ave-Maria pelo Bible.com (versão 4542); quando a Editora autorizar, o mesmo
// card passa a mostrar o texto do app. Os Salmos da Ave-Maria seguem a numeração grega (a da liturgia, o primeiro
// número: "Sl 22(23)" é o 22 dela, "O Senhor é meu pastor").

// abreviações católicas (e as variações mais comuns) → código USFM do livro
const LIVROS: [string[], string][] = [
  [['Gn'], 'GEN'], [['Ex'], 'EXO'], [['Lv'], 'LEV'], [['Nm'], 'NUM'], [['Dt'], 'DEU'], [['Js'], 'JOS'], [['Jz'], 'JDG'],
  [['Rt'], 'RUT'], [['1Sm'], '1SA'], [['2Sm'], '2SA'], [['1Rs'], '1KI'], [['2Rs'], '2KI'], [['1Cr'], '1CH'], [['2Cr'], '2CH'],
  [['Esd'], 'EZR'], [['Ne'], 'NEH'], [['Tb'], 'TOB'], [['Jt'], 'JDT'], [['Est'], 'EST'], [['1Mc'], '1MA'], [['2Mc'], '2MA'],
  [['Jó'], 'JOB'], [['Sl'], 'PSA'], [['Pr', 'Prv'], 'PRO'], [['Ecl', 'Ecle'], 'ECC'], [['Ct'], 'SNG'], [['Sb', 'Sab'], 'WIS'],
  [['Eclo'], 'SIR'], [['Is'], 'ISA'], [['Jr'], 'JER'], [['Lm'], 'LAM'], [['Br'], 'BAR'], [['Ez'], 'EZK'], [['Dn'], 'DAN'],
  [['Os'], 'HOS'], [['Jl'], 'JOL'], [['Am'], 'AMO'], [['Ab'], 'OBA'], [['Jn'], 'JON'], [['Mq'], 'MIC'], [['Na'], 'NAM'],
  [['Hab', 'Hc'], 'HAB'], [['Sf'], 'ZEP'], [['Ag'], 'HAG'], [['Zc'], 'ZEC'], [['Ml'], 'MAL'], [['Mt'], 'MAT'], [['Mc'], 'MRK'],
  [['Lc'], 'LUK'], [['Jo'], 'JHN'], [['At'], 'ACT'], [['Rm'], 'ROM'], [['1Cor', '1Co'], '1CO'], [['2Cor', '2Co'], '2CO'],
  [['Gl'], 'GAL'], [['Ef'], 'EPH'], [['Fl', 'Fp'], 'PHP'], [['Cl'], 'COL'], [['1Ts'], '1TH'], [['2Ts'], '2TH'], [['1Tm'], '1TI'],
  [['2Tm'], '2TI'], [['Tt'], 'TIT'], [['Fm'], 'PHM'], [['Hb'], 'HEB'], [['Tg'], 'JAS'], [['1Pd'], '1PE'], [['2Pd'], '2PE'],
  [['1Jo'], '1JN'], [['2Jo'], '2JN'], [['3Jo'], '3JN'], [['Jd'], 'JUD'], [['Ap'], 'REV'],
];
const USFM = new Map<string, string>();
for (const [abrevs, cod] of LIVROS) for (const a of abrevs) USFM.set(a.normalize('NFC'), cod);

export interface Referencia {
  texto: string; // como apareceu ("Lc 24,13-35")
  livro: string; // USFM ("LUK")
  capitulo: number;
  inicio?: number; // primeiro versículo
  fim?: number; // último versículo do mesmo capítulo
}

// livro (com número na frente, se tiver) + capítulo (+ numeração hebraica entre parênteses) + versículos.
// Os versículos começam com "," (ou "." / ":" em textos fora do padrão, ex.: "Mt 8.5-11") e seguem com "." entre os
// trechos ("1-4.7-9.12"); letras de meio versículo ("6-10a", "2b") e "s"/"ss" são aceitos e ignorados. Um trecho
// pode passar para o capítulo seguinte ("Mt 1,18-2,12"). Sem lookbehind nem \p{..} (o Hermes do app roda isto).
const LETRA = 'A-Za-zÀ-ÖØ-öø-ÿ';
const ESP = '(?:\\s|&nbsp;|&#160;)?';
const VERS = `\\d{1,3}(?:[a-d]|ss?)?(?:${ESP}[-–]${ESP}\\d{1,3}(?:[a-d]|ss?)?(?:,\\d{1,3}[a-d]?)?)?`;
const RE = new RegExp(
  `(^|[^${LETRA}0-9])((?:[123]${ESP})?[A-ZÁÉÍÓÚ][a-záéíóúçâêô]{0,3})${ESP}(\\d{1,3})(?:${ESP}\\((\\d{1,3})\\))?((?:${ESP}[,.:]${ESP}${VERS})(?:\\.${ESP}${VERS})*)?(?![${LETRA}0-9])`,
  'g',
);

const limpar = (s: string) => s.replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ').trim();

// m: [tudo, antes, livro, capítulo, capítulo hebraico, versículos]
function montar(m: string[]): Referencia | null {
  const [, antes, livroTxt, cap, hebr, versos] = m;
  const livro = USFM.get(limpar(livroTxt).replace(/ /g, '').normalize('NFC'));
  if (!livro) return null;
  // sem versículos, só os Salmos com a numeração dupla ("Sl 84(85)"): evita "Os 3 reis", "Na 1 vez"...
  if (!versos && !(livro === 'PSA' && hebr)) return null;
  const capitulo = Number(cap);
  if (!capitulo) return null;
  const texto = limpar(m[0].slice(antes.length));
  // passa para outro capítulo ("1,18-2,12"): abre o capítulo do começo inteiro
  if (versos && /[-–]\D*\d{1,3}[a-ds]*,\d/.test(versos)) return { texto, livro, capitulo };
  const nums = (versos ?? '').match(/\d{1,3}/g)?.map(Number) ?? [];
  const inicio = nums[0];
  const fim = nums.length ? Math.max(...nums) : undefined;
  return { texto, livro, capitulo, inicio, fim: fim && inicio && fim > inicio ? fim : undefined };
}

/** Todas as referências de um texto simples */
export function acharReferencias(texto: string): Referencia[] {
  const r: Referencia[] = [];
  for (const m of texto.matchAll(RE)) {
    const x = montar([...m].map((g) => g ?? ''));
    if (x) r.push(x);
  }
  return r;
}

/** Código curto da passagem para o link (pf://biblia/LUK.24.13-35) */
export function codigoPassagem(r: Referencia): string {
  return `${r.livro}.${r.capitulo}${r.inicio ? `.${r.inicio}${r.fim ? `-${r.fim}` : ''}` : ''}`;
}

export const VERSAO_BIBLE_COM = 4542; // Bíblia Sagrada Ave-Maria (AVM) no Bible.com

/** Endereço no Bible.com: a passagem (com o botão do próprio site para o capítulo inteiro) ou o capítulo */
export function enderecoBibleCom(codigo: string, capituloInteiro = false): string {
  const [livro, cap] = codigo.split('.');
  return capituloInteiro
    ? `https://www.bible.com/bible/${VERSAO_BIBLE_COM}/${livro}.${cap}.AVM`
    : `https://www.bible.com/bible/${VERSAO_BIBLE_COM}/${codigo}.AVM`;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/**
 * Transforma as referências do HTML do leitor em links (pf://biblia/...), só no texto: nada dentro de tags, de
 * links que já existem, de scripts e estilos.
 */
export function ligarReferencias(html: string): string {
  let dentro = 0; // profundidade de <a>, <script>, <style>
  return html
    .split(/(<[^>]+>)/)
    .map((parte) => {
      if (parte.startsWith('<')) {
        if (/^<(a|script|style)[\s>]/i.test(parte)) dentro++;
        else if (/^<\/(a|script|style)>/i.test(parte)) dentro = Math.max(0, dentro - 1);
        return parte;
      }
      if (dentro || !/\d/.test(parte)) return parte;
      return parte.replace(RE, (...args: unknown[]) => {
        const m = (args.slice(0, 6) as (string | undefined)[]).map((g) => g ?? '');
        const r = montar(m);
        if (!r) return m[0];
        // o caractere de antes (o RE pega para saber onde a palavra começa) fica fora do link
        return `${m[1]}<a class="pf-ref" href="pf://biblia/${codigoPassagem(r)}" data-titulo="${esc(r.texto)}">${m[0].slice(m[1].length)}</a>`;
      });
    })
    .join('');
}
