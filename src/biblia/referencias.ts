// Referências bíblicas viram toque nos textos do leitor: o toque abre o card da passagem (app/passagem.tsx).
// Formatos (0.7.8 e 0.7.9):
//  - abreviado: "Lc 24,13-35", "Is 26,1-4.7-9.12", "cf. 2Rs 6,17", "Sl 84(85)", "Mt 8.5-11", "1 Jo 4,7-16";
//  - nome por extenso: "Isaías (40, 3)", "segundo Marcos 1,1-8" e os títulos da Liturgia Diária, em que o nome e os
//    números estão em pedaços diferentes do HTML ("Leitura da Segunda Carta de São Pedro" + <span>3,8-14</span>).
// Por enquanto o card mostra a Bíblia Ave-Maria pelo Bible.com (versão 4542); quando a Editora autorizar, o mesmo
// card passa a mostrar o texto do app. Os Salmos da Ave-Maria seguem a numeração grega (a da liturgia, o primeiro
// número: "Sl 22(23)" é o 22 dela, "O Senhor é meu pastor").
// Sem lookbehind nem \p{..} nos regex: o Hermes do app roda isto (conferido com o hermesc).

// abreviações católicas (e as variações mais comuns) → código USFM do livro; a primeira é a que vai no título do card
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
const SIGLA = new Map<string, string>();
for (const [abrevs, cod] of LIVROS) {
  SIGLA.set(cod, abrevs[0]);
  for (const a of abrevs) USFM.set(a.normalize('NFC'), cod);
}

// nomes por extenso. "#XX": livro numerado (1 se o texto não disser "Primeira/Segunda/Terceira Carta" ou "Livro");
// "@JN": João (o Evangelho, ou uma das cartas quando vem depois de "Carta"). Jó fica com a abreviação (é a mesma).
const NOMES: [string, string][] = [
  ['Atos dos Ap[óo]stolos', 'ACT'], ['C[âa]ntico dos C[âa]nticos', 'SNG'], ['Lamenta[çc][õo]es', 'LAM'],
  ['Deuteron[ôo]mio', 'DEU'], ['Tessalonicenses', '#TH'], ['Eclesi[áa]stico', 'SIR'], ['Eclesiastes', 'ECC'],
  ['G[êe]nesis', 'GEN'], ['[ÊE]xodo', 'EXO'], ['Lev[íi]tico', 'LEV'], ['N[úu]meros', 'NUM'], ['Josu[ée]', 'JOS'],
  ['Ju[íi]zes', 'JDG'], ['Rute', 'RUT'], ['Samuel', '#SA'], ['Reis', '#KI'], ['Cr[ôo]nicas', '#CH'], ['Esdras', 'EZR'],
  ['Neemias', 'NEH'], ['Tobias', 'TOB'], ['Judite', 'JDT'], ['Ester', 'EST'], ['Macabeus', '#MA'], ['Salmos?', 'PSA'],
  ['Prov[ée]rbios', 'PRO'], ['Sabedoria', 'WIS'], ['Sir[áa]cida', 'SIR'], ['Isa[íi]as', 'ISA'], ['Jeremias', 'JER'],
  ['Baruc', 'BAR'], ['Ezequiel', 'EZK'], ['Daniel', 'DAN'], ['Os[ée]ias', 'HOS'], ['Joel', 'JOL'], ['Am[óo]s', 'AMO'],
  ['Abdias', 'OBA'], ['Jonas', 'JON'], ['Miqu[ée]ias', 'MIC'], ['Naum', 'NAM'], ['Habacuc', 'HAB'], ['Sofonias', 'ZEP'],
  ['Ageu', 'HAG'], ['Zacarias', 'ZEC'], ['Malaquias', 'MAL'], ['Mateus', 'MAT'], ['Marcos', 'MRK'], ['Lucas', 'LUK'],
  ['Jo[ãa]o', '@JN'], ['Atos', 'ACT'], ['Romanos', 'ROM'], ['Cor[íi]ntios', '#CO'], ['G[áa]latas', 'GAL'],
  ['Ef[ée]sios', 'EPH'], ['Filipenses', 'PHP'], ['Colossenses', 'COL'], ['Tim[óo]teo', '#TI'], ['Tito', 'TIT'],
  ['Fil[êe]mon', 'PHM'], ['Hebreus', 'HEB'], ['Tiago', 'JAS'], ['Pedro', '#PE'], ['Judas', 'JUD'], ['Apocalipse', 'REV'],
];
const NOMES_RE = NOMES.map(([n, c]) => [new RegExp(`^(?:${n})$`), c] as const);

export interface Referencia {
  texto: string; // como vai no título do card ("Lc 24,13-35"; por extenso vira "Is 40,3")
  livro: string; // USFM ("LUK")
  capitulo: number;
  inicio?: number; // primeiro versículo
  fim?: number; // último versículo do mesmo capítulo
}

// Capítulo (+ numeração hebraica entre parênteses) + versículos. Os versículos começam com "," (ou ":"; no abreviado
// também ".", ex.: "Mt 8.5-11") e seguem com "." entre os trechos ("1-4.7-9.12"); letras de meio versículo ("6-10a",
// "9ab") e "s"/"ss" são aceitas e ignoradas. Um trecho pode passar para o capítulo seguinte ("Mt 1,18-2,12").
// Entre parênteses também: "Isaías (40, 3)". Os espaços nunca atravessam linha (o \n marca fim de bloco no texto).
const LETRA = 'A-Za-zÀ-ÖØ-öø-ÿ';
const E1 = '(?:[ \\t\\u00a0]|&nbsp;|&#160;)?';
const EV = '(?:[ \\t\\u00a0]|&nbsp;|&#160;){0,3}';
const VERS = `\\d{1,3}(?:[a-d]{1,2}|ss?)?(?:${E1}[-–]${E1}\\d{1,3}(?:[a-d]{1,2}|ss?)?(?:,\\d{1,3}[a-d]?)?)?`;
const LISTA = `${VERS}(?:\\.${E1}${VERS})*`;
const numeros = (sep: string) =>
  `(?:\\(${E1}(\\d{1,3})${E1}[,:]${E1}(${LISTA})${E1}\\)|(\\d{1,3})(?:${E1}\\((\\d{1,3})\\))?(?:${E1}${sep}${E1}(${LISTA}))?)`;
// grupos: 1 antes, 2 livro, 3-4 (capítulo, versículos) entre parênteses, 5 capítulo, 6 capítulo hebraico, 7 versículos
const RE_ABREV = new RegExp(
  `(^|[^${LETRA}0-9])((?:[123]${E1})?[A-ZÁÉÍÓÚ][a-záéíóúçâêô]{0,3})${E1}${numeros('[,.:]')}(?![${LETRA}0-9])`,
  'g',
);
const RE_NOME = new RegExp(
  `(^|[^${LETRA}0-9])((?:[123][ªº°]?${E1})?(?:${NOMES.map(([n]) => n).join('|')}))${EV}${numeros('[,:]')}(?![${LETRA}0-9])`,
  'g',
);

const limpar = (s: string) => s.replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ').trim();

/** Livro numerado por extenso: o número vem de "Primeira Carta", "Segundo Livro", "2ª Carta"... logo antes do nome */
function ordinal(antes: string): string {
  const linha = antes.slice(antes.lastIndexOf('\n') + 1).slice(-80);
  const m = linha.match(/(?:^|[^A-Za-zÀ-ÿ0-9])(Primeir[oa]|Segund[oa]|Terceir[oa]|[123][ªº°]?|III|II|I)\s+(?:Livro|Carta|Ep[íi]stola)\b(?:(?!Livro|Carta|Ep[íi]stola).)*$/i);
  if (!m) return '1';
  const o = m[1].toLowerCase();
  return o.startsWith('segund') || o.startsWith('2') || o === 'ii' ? '2' : o.startsWith('terceir') || o.startsWith('3') || o === 'iii' ? '3' : '1';
}

function livroPorNome(nomeTxt: string, antes: string): string | null {
  // "2 Coríntios", "1ª João": o número vem colado no nome
  const num = limpar(nomeTxt).match(/^([123])[ªº°]?\s*/);
  const nome = num ? limpar(nomeTxt).slice(num[0].length) : limpar(nomeTxt);
  const achado = NOMES_RE.find(([re]) => re.test(nome));
  if (!achado) return null;
  const c = achado[1];
  if (num) return c.startsWith('#') || c === '@JN' ? num[1] + c.slice(1) : null;
  if (c.startsWith('#')) return ordinal(antes) + c.slice(1);
  if (c === '@JN') {
    const linha = antes.slice(antes.lastIndexOf('\n') + 1).slice(-80);
    return /(?:Carta|Ep[íi]stola)\b/i.test(linha) ? ordinal(antes) + 'JN' : 'JHN';
  }
  return c;
}

// livros de um capítulo só: "Jd 3-4", "3Jo 5-8", "Fm 7-20" (os números já são os versículos do capítulo 1)
const UM_CAPITULO = new Set(['OBA', 'PHM', '2JN', '3JN', 'JUD']);
const RE_RESTO_UM = new RegExp(`^(?:${E1}[-–]${E1}\\d{1,3}[a-d]{0,2})?(?:\\.${E1}${VERS})*`);

interface Achado extends Referencia {
  ini: number; // posição no texto (do livro em diante)
  fim2: number;
}

// m: [tudo, antes, livro, capítulo(), versículos(), capítulo, capítulo hebraico, versículos]
function montar(m: string[], pos: number, texto: string, porNome: boolean): Achado | null {
  const [tudo, antes, livroTxt, capP, versP, capN, hebr, versN] = m;
  const livro = porNome ? livroPorNome(livroTxt, texto.slice(0, pos + antes.length)) : USFM.get(limpar(livroTxt).replace(/ /g, '').normalize('NFC'));
  if (!livro) return null;
  const cap = capP || capN;
  const versos = capP ? versP : versN;
  if (!versos && !hebr && !capP && UM_CAPITULO.has(livro)) {
    const resto = texto.slice(pos + tudo.length).match(RE_RESTO_UM)?.[0] ?? '';
    if (!resto) return null;
    const nums = [Number(cap), ...(resto.match(/\d{1,3}/g) ?? []).map(Number)];
    const corpo = tudo.slice(antes.length) + resto;
    const titulo = porNome ? `${SIGLA.get(livro)} ${limpar(tudo.slice(antes.length + livroTxt.length) + resto)}` : limpar(corpo);
    return { texto: titulo, livro, capitulo: 1, inicio: nums[0], fim: Math.max(...nums) > nums[0] ? Math.max(...nums) : undefined, ini: pos + antes.length, fim2: pos + tudo.length + resto.length };
  }
  // sem versículos, só os Salmos com a numeração dupla ("Sl 84(85)"): evita "Os 3 reis", "Na 1 vez"...
  if (!versos && !(livro === 'PSA' && hebr)) return null;
  const capitulo = Number(cap);
  if (!capitulo || capitulo > 150) return null;
  let numerosTxt = limpar(tudo.slice(antes.length + livroTxt.length));
  if (capP) numerosTxt = numerosTxt.replace(/^\(\s*|\s*\)$/g, '');
  numerosTxt = numerosTxt.replace(/\s*([,.:])\s*/g, '$1');
  const titulo = porNome ? `${SIGLA.get(livro) ?? livroTxt} ${numerosTxt}` : limpar(tudo.slice(antes.length));
  const ini = pos + antes.length;
  const fim2 = pos + tudo.length;
  // passa para outro capítulo ("1,18-2,12"): abre o capítulo do começo inteiro
  if (versos && /[-–]\D*\d{1,3}[a-ds]*,\d/.test(versos)) return { texto: titulo, livro, capitulo, ini, fim2 };
  const nums = (versos ?? '').match(/\d{1,3}/g)?.map(Number) ?? [];
  const inicio = nums[0];
  const fim = nums.length ? Math.max(...nums) : undefined;
  return { texto: titulo, livro, capitulo, inicio, fim: fim && inicio && fim > inicio ? fim : undefined, ini, fim2 };
}

function achar(texto: string): Achado[] {
  const todos: Achado[] = [];
  for (const [re, porNome] of [[RE_ABREV, false], [RE_NOME, true]] as const) {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(texto))) {
      const x = montar([...m].map((g) => g ?? ''), m.index, texto, porNome);
      if (x) todos.push(x);
    }
  }
  // sem sobreposição: vale a que começa antes (e, empatando, a mais longa)
  todos.sort((a, b) => a.ini - b.ini || b.fim2 - a.fim2);
  const r: Achado[] = [];
  for (const x of todos) if (!r.length || x.ini >= r[r.length - 1].fim2) r.push(x);
  return r;
}

/** Todas as referências de um texto simples */
export function acharReferencias(texto: string): Referencia[] {
  return achar(texto).map(({ ini: _i, fim2: _f, ...r }) => r);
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

// tags que separam blocos (o texto de um lado não continua do outro) e as que não se mexe por dentro
const BLOCO = /^<\/?(?:p|div|br|li|ul|ol|h[1-6]|tr|td|th|table|thead|tbody|header|footer|section|article|blockquote|center|hr|dd|dt|dl)\b/i;
const FORA_ABRE = /^<(a|script|style|sup)\b/i;
const FORA_FECHA = /^<\/(a|script|style|sup)\s*>/i;

/**
 * Transforma as referências do HTML do leitor em links (pf://biblia/...). Procura no texto corrido da página (tags
 * de bloco viram quebra de linha; as de dentro da linha, como <b> e <span>, não separam nada), para achar também
 * "Isaías" + <span>40,1-5.9-11</span>. Nunca mexe dentro de tags, de links que já existem, de scripts, de estilos e
 * de <sup> (números de versículo). Quando a referência atravessa tags, cada pedaço vira um link para a mesma passagem.
 */
export function ligarReferencias(html: string): string {
  const partes = html.split(/(<[^>]+>)/); // pares: texto; ímpares: tags
  const inicio: number[] = [];
  let plano = '';
  let dentro = 0;
  for (let i = 0; i < partes.length; i++) {
    const p = partes[i];
    if (i % 2 === 1) {
      if (FORA_ABRE.test(p) && !/\/>$/.test(p)) dentro++;
      else if (FORA_FECHA.test(p)) dentro = Math.max(0, dentro - 1);
      if (BLOCO.test(p)) plano += '\n';
      inicio[i] = -1;
      continue;
    }
    inicio[i] = plano.length;
    plano += dentro ? '\u0001'.repeat(p.length) : p;
  }
  if (!/\d/.test(plano)) return html;
  const refs = achar(plano);
  if (!refs.length) return html;

  let k = 0;
  for (let i = 0; i < partes.length; i += 2) {
    const p = partes[i];
    const a = inicio[i];
    const b = a + p.length;
    while (k < refs.length && refs[k].fim2 <= a) k++;
    let saida = '';
    let cursor = 0;
    for (let j = k; j < refs.length && refs[j].ini < b; j++) {
      const r = refs[j];
      let de = Math.max(r.ini, a) - a;
      let ate = Math.min(r.fim2, b) - a;
      // espaços das pontas ficam fora do link
      while (de < ate && /[\s ]/.test(p[de])) de++;
      while (ate > de && /[\s ]/.test(p[ate - 1])) ate--;
      if (ate <= de) continue;
      saida += p.slice(cursor, de);
      saida += `<a class="pf-ref" href="pf://biblia/${codigoPassagem(r)}" data-titulo="${esc(r.texto)}">${p.slice(de, ate)}</a>`;
      cursor = ate;
    }
    if (cursor) partes[i] = saida + p.slice(cursor);
  }
  return partes.join('');
}
