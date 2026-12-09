// Comunicação com o servidor da Comunidade (agenda, avisos, imagens, conta).
// Tudo que vem daqui fica guardado no aparelho para funcionar sem internet.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { File, Paths, UploadType } from 'expo-file-system';
import * as Notifications from 'expo-notifications';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { cabecalhoApp } from '@/conteudo/remoto';

export const SERVIDOR = 'https://portafidei.com.br/app';

export type TipoEvento = 'missa' | 'evento' | 'formacao' | 'retiro' | 'reuniao';

export interface Evento {
  id: string;
  tipo: TipoEvento;
  titulo: string;
  inicio: string; // ISO com fuso
  fim?: string | null;
  local?: string | null;
  descricao?: string | null;
  imagem?: string | null; // URL absoluta
  lat?: number | null; // ponto marcado no mapa (opcional; sem ele, o mapa busca pelo texto do local)
  lng?: number | null;
  criado?: string | null; // servidor 0.4.16 em diante
  atualizado?: string | null;
  video?: VideoMidia | null;
  botoes?: BotaoLink[];
  /** cancelado: fica na agenda marcado; reagendado: o original, na data antiga, apontando para o novo */
  situacao?: 'cancelado' | 'reagendado' | null;
  reagendadoPara?: string | null;
  /** 0.7.1: comissão responsável (id, opcional) e quantos marcaram "Tenho interesse" */
  comissao?: string | null;
  interessados?: number;
}

/** Vídeo já comprimido pelo servidor; "capa" é a escolhida pela pessoa, "capaAuto" a gerada */
export interface VideoMidia {
  url: string;
  capa?: string | null;
  capaAuto?: string | null;
  largura?: number | null;
  altura?: number | null;
  duracao?: number | null;
}
/** Botão de link (inscrição, formulário...) abaixo da descrição */
export interface BotaoLink {
  texto: string;
  url: string;
}

/** Notificação escrita no cadastro do evento (sai para todos ao salvar) */
export interface NotificacaoEvento {
  titulo: string;
  texto: string;
  urgente?: boolean;
}
export interface LocalSalvo {
  local: string;
  lat: number | null;
  lng: number | null;
}

export interface Aviso {
  id: string;
  titulo: string;
  texto: string;
  imagem?: string | null;
  fixado?: boolean;
  criado: string;
  atualizado?: string; // última edição (para mostrar "corrigido")
  video?: VideoMidia | null;
  botoes?: BotaoLink[];
  venceEm?: string | null; // validade: depois dela o aviso sai do topo e da lista e fica como "Encerrado"
}

/** Aviso que já passou da validade (pelo relógio do aparelho: vale até sem internet) */
export const encerrado = (a: Aviso, agora = Date.now()) => !!a.venceEm && Date.parse(a.venceEm) <= agora;

export interface SecaoProposta {
  titulo: string;
  subtitulo?: string;
  texto: string;
}
export interface Proposta {
  id: string;
  titulo: string;
  inicio: string | null; // AAAA-MM-DD
  fim: string | null;
  secoes: SecaoProposta[];
  publicada: boolean;
  criado: string;
  temPdf?: boolean; // o PDF original (com a arte da Comissão) está no servidor
}
export interface Jornada {
  id: string;
  slug?: string | null;
  titulo: string;
  tipo: 'novena' | 'quaresma' | 'cerco' | 'outra';
  descricao?: string | null;
  dias: number;
  anual: boolean;
  ativa: boolean;
  hora: string; // HH:MM do aviso diário
  inicioBase: string | null; // data cadastrada (para as anuais, o ano é ignorado)
  arquivo?: string | null; // texto do pacote de conteúdo (igual todos os dias)
  oracao?: string | null; // slug de uma oração da Comunidade (igual todos os dias)
  comum?: string | null; // texto de todos os dias (antes do texto do dia)
  textos: string[]; // texto de cada dia
  pronta?: boolean;
  ordem?: number;
}
export interface Oracao {
  id: string;
  slug?: string | null;
  titulo: string;
  subtitulo?: string | null;
  texto: string;
  ordem?: number;
  ativa?: boolean;
  lembrete?: RegraRepeticao | null; // lembrete sugerido (ex.: toda 1ª sexta-feira), servidor 0.6.10 em diante
}

/** Repetição de uma rotina ou lembrete. semanal: em cada dia de `dias` (0 = domingo ... 6 = sábado);
 *  mensal: no dia `dias[0]` da `semana`-ésima semana do mês (1 a 4; -1 = a última). */
export interface RegraRepeticao {
  repete: 'semanal' | 'mensal';
  dias: number[];
  semana?: number | null;
}
export type TipoRotina = 'missa' | 'adoracao' | 'grupo' | 'comissao' | 'outra';
/** Horário fixo que se repete (missa da semana, adoração, grupo de oração, reunião de comissão) */
export interface Rotina extends RegraRepeticao {
  id: string;
  titulo: string;
  tipo: TipoRotina;
  comissao?: string | null; // nome da comissão (tipo = comissao)
  hora: string; // HH:MM
  fim?: string | null; // HH:MM (aproximado; aparece como "19h às 19h30" e serve para o "agora")
  local?: string | null;
  endereco?: string | null; // texto do ponto do mapa (sem ponto nem endereço, o mapa não aparece)
  lat?: number | null; // ponto no mapa (servidor da 0.6.15 em diante)
  lng?: number | null;
  obs?: string | null;
  ativa?: boolean;
  ordem?: number;
}
export interface Comunidade {
  atual: string | null;
  propostas: Proposta[];
  jornadas: Jornada[];
  oracoes: Oracao[];
  rotinas?: Rotina[]; // servidor 0.6.10 em diante
  excecoes?: ExcecaoRotina[]; // servidor 0.6.11 em diante
  comissoes?: ComissaoPublica[]; // servidor 0.7.0 em diante (só o nome; quem está em cada uma não é público)
  /** recorte e imagem trocada das pinturas do dia e da vida do santo (servidor de 08/12/2026; estado/ajusteImagens.ts).
   *  Chave "dia:<slug>" ou "santo:<slug>"; `arquivo` é relativo a /imagens/ */
  imagens?: Record<string, { foco: number | null; arquivo: string | null }>;
}
export interface ComissaoPublica {
  id: string;
  nome: string;
}

// ---------------- contas (0.7.0)
/** O que um administrador dá a uma pessoa (o administrador pode tudo). Ver `estado/conta.ts`. */
export type Capacidade = 'agenda' | 'avisos' | 'oracao' | 'biblioteca' | 'testador';
export interface ComissaoDaConta {
  id: string;
  nome: string;
  coordenador: boolean;
}
/** A conta de quem entrou no app */
export interface Conta {
  id: string;
  usuario: string;
  nome: string;
  email?: string | null;
  foto?: string | null;
  admin: boolean;
  capacidades: Capacidade[];
  comissoes: ComissaoDaConta[];
  senhaProvisoria?: boolean;
  criado?: string;
  /** eventos em que a pessoa marcou interesse (0.7.1) */
  interesses?: string[];
}
/** Quem marcou interesse num evento (visto pela coordenação e pela comissão responsável) */
export interface Interessado {
  id: string;
  usuario: string;
  nome: string;
  foto?: string | null;
  criado: string;
}
/** Uma pessoa em Administração › Pessoas (o coordenador só recebe id, usuário, nome e foto) */
export interface Pessoa {
  id: string;
  usuario: string;
  nome: string;
  foto?: string | null;
  email?: string | null;
  admin?: boolean;
  capacidades?: Capacidade[];
  ativo?: boolean;
  senhaProvisoria?: boolean;
  criado?: string;
  visto?: string | null;
  comissoes?: ComissaoDaConta[];
}
export interface ComissaoResumo {
  id: string;
  nome: string;
  membros: number;
  coordenadores: string[];
}
export interface MembroComissao {
  id: string;
  usuario: string;
  nome: string;
  foto?: string | null;
  coordenador: boolean;
}
/** Rotina cancelada ou remarcada só num dia (`data`); as outras semanas seguem a regra */
export interface ExcecaoRotina {
  rotina: string;
  data: string; // AAAA-MM-DD do dia original
  situacao: 'cancelado' | 'remarcado';
  novaData?: string | null;
  novaHora?: string | null;
  // servidor da 0.6.15 em diante: o texto do aviso (o motivo), o aviso publicado e o evento que ocupou o horário
  motivo?: string | null;
  aviso?: string | null;
  evento?: string | null;
}

interface Dados {
  eventos: Evento[];
  avisos: Aviso[];
  comunidade?: Comunidade;
  atualizado?: string;
  erro?: string;
  carregando: boolean;
  /** quem entrou na conta neste aparelho (null: ninguém) */
  conta?: Conta | null;
}

const CHAVE = 'pf.servidor.cache.v1';
// o token da conta fica na mesma chave do token da Administração de antes da 0.7.0: quem era administrador continua
// dentro (o servidor aceita o token antigo de administrador e devolve um novo na primeira busca da conta)
const CHAVE_TOKEN = 'pf.admin.token';
const CHAVE_CONTA = 'pf.conta.v1';
let dados: Dados = { eventos: [], avisos: [], carregando: false };
const ouvintes = new Set<() => void>();
const emitir = () => ouvintes.forEach((f) => f());

/** Fora do React (lembretes): os dados atuais e o aviso de que mudaram */
export const lerServidor = () => dados;
export function assinarServidor(f: () => void) {
  ouvintes.add(f);
  return () => void ouvintes.delete(f);
}

export function useServidor(): Dados {
  return useSyncExternalStore(
    (f) => {
      ouvintes.add(f);
      return () => ouvintes.delete(f);
    },
    () => dados,
  );
}

export async function carregarCache() {
  try {
    const b = await AsyncStorage.getItem(CHAVE);
    if (b) dados = { ...JSON.parse(b), carregando: false, conta: dados.conta };
  } catch {}
  emitir();
}

async function comTempo(url: string, init: RequestInit = {}, ms = 12000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctl.signal });
  } finally {
    clearTimeout(t);
  }
}

export async function atualizar() {
  dados = { ...dados, carregando: true, erro: undefined };
  emitir();
  try {
    const [re, ra, rc] = await Promise.all([
      comTempo(`${SERVIDOR}/api/agenda`, { headers: cabecalhoApp() }),
      comTempo(`${SERVIDOR}/api/avisos`, { headers: cabecalhoApp() }),
      comTempo(`${SERVIDOR}/api/comunidade`, { headers: cabecalhoApp() }).catch(() => null),
    ]);
    if (!re.ok || !ra.ok) throw new Error(`O servidor respondeu ${re.status}/${ra.status}`);
    const eventos = (await re.json()) as Evento[];
    const avisos = (await ra.json()) as Aviso[];
    const comunidade = rc?.ok ? ((await rc.json()) as Comunidade) : dados.comunidade;
    dados = { eventos, avisos, comunidade, atualizado: new Date().toISOString(), carregando: false, conta: dados.conta };
    const { conta: _conta, ...guardar } = dados;
    AsyncStorage.setItem(CHAVE, JSON.stringify(guardar)).catch(() => {});
    limparNotificacoesEncerradas(avisos);
    if (token) buscarConta().catch(() => {});
  } catch (e: any) {
    dados = { ...dados, carregando: false, erro: e?.name === 'AbortError' ? 'Sem resposta do servidor' : String(e?.message ?? e) };
  }
  emitir();
}

/**
 * Tira da central de notificações do aparelho as notificações de avisos que já encerraram ou foram
 * apagados (roda a cada atualização, inclusive pelo push silencioso). É um extra: se o aparelho não
 * acordar o app, a notificação fica, e ao tocar nela o aviso abre com a faixa "encerrado".
 */
function limparNotificacoesEncerradas(avisos: Aviso[]) {
  const agora = Date.now();
  const porId = new Map(avisos.map((a) => [a.id, a]));
  Notifications.getPresentedNotificationsAsync()
    .then((lista) =>
      Promise.all(
        lista.map((n) => {
          const d = (n.request.content.data ?? {}) as Record<string, unknown>;
          if (d.tipo !== 'aviso' || typeof d.id !== 'string') return null;
          const a = porId.get(d.id);
          // só some se o aviso encerrou (ou não existe mais e a notificação tem mais de 1 dia)
          const sai = a ? encerrado(a, agora) : agora - n.date > 86400_000;
          return sai ? Notifications.dismissNotificationAsync(n.request.identifier).catch(() => {}) : null;
        }),
      ),
    )
    .catch(() => {});
}

// ---------------- conta e administração
let token: string | null = null;

/** Guarda a conta (e o token, se veio um novo) e avisa as telas */
async function guardarConta(conta: Conta | null, novoToken?: string | null) {
  if (novoToken !== undefined) {
    token = novoToken;
    if (novoToken) await AsyncStorage.setItem(CHAVE_TOKEN, novoToken);
    else await AsyncStorage.removeItem(CHAVE_TOKEN);
  }
  dados = { ...dados, conta };
  if (conta) AsyncStorage.setItem(CHAVE_CONTA, JSON.stringify(conta)).catch(() => {});
  else AsyncStorage.removeItem(CHAVE_CONTA).catch(() => {});
  emitir();
}

/** Ao abrir o app: o token e a última conta conhecida (para funcionar sem internet) */
export async function carregarToken() {
  token = await AsyncStorage.getItem(CHAVE_TOKEN);
  let conta: Conta | null = null;
  if (token) {
    try {
      conta = JSON.parse((await AsyncStorage.getItem(CHAVE_CONTA)) ?? 'null');
    } catch {}
    // token da Administração de antes da 0.7.0 (sem conta guardada): até a primeira busca, é um administrador
    if (!conta) conta = { id: '', usuario: '', nome: 'Administrador', admin: true, capacidades: [], comissoes: [] };
  }
  dados = { ...dados, conta };
  emitir();
  return token;
}
export const temConta = () => !!token;

const msgErro = async (r: Response) => {
  const t = await r.text();
  try {
    return (JSON.parse(t).erro as string) ?? t;
  } catch {
    return t || `Erro ${r.status}`;
  }
};
const SESSAO_TERMINOU = 'Sua sessão terminou. Entre de novo na sua conta (Ajustes).';

/** Rotas da própria conta (/api/conta): com a chave do app e, quando há, o token */
async function contaReq(caminho: string, metodo: string, corpo?: unknown, ms = 15000) {
  const r = await comTempo(
    `${SERVIDOR}/api/conta${caminho}`,
    {
      method: metodo,
      headers: { 'Content-Type': 'application/json', ...cabecalhoApp(), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined,
    },
    ms,
  );
  if (r.status === 401 && token) {
    await guardarConta(null, null);
    throw new Error(SESSAO_TERMINOU);
  }
  if (!r.ok) throw new Error(await msgErro(r));
  return r.status === 204 ? null : r.json();
}

/** Relê a conta no servidor (capacidades e comissões mudam pela Administração). Sem internet, fica a guardada. */
export async function buscarConta() {
  if (!token) return null;
  const j = (await contaReq('', 'GET')) as { conta: Conta; token?: string };
  await guardarConta(j.conta, j.token);
  return j.conta;
}

/** Entrar com o usuário (ou o e-mail) e a senha; `aparelho`: o token de notificação deste aparelho */
export async function entrarConta(login: string, senha: string, aparelho?: string | null) {
  const j = (await contaReq('/entrar', 'POST', { login, senha, aparelho: aparelho ?? undefined })) as { conta: Conta; token: string };
  await guardarConta(j.conta, j.token);
  atualizar();
  return j.conta;
}
export async function cadastrarConta(c: { nome: string; usuario: string; email: string; senha: string; aceite: boolean; aparelho?: string | null }) {
  const j = (await contaReq('/cadastrar', 'POST', { ...c, aparelho: c.aparelho ?? undefined })) as { conta: Conta; token: string };
  await guardarConta(j.conta, j.token);
  return j.conta;
}
export async function salvarPerfil(p: { nome?: string; email?: string }) {
  const j = (await contaReq('', 'PUT', p)) as { conta: Conta };
  await guardarConta(j.conta);
  return j.conta;
}
/** Foto do perfil (base64, já recortada quadrada); o servidor reduz */
export async function enviarFotoPerfil(base64: string, tipo: string) {
  const j = (await contaReq('/foto', 'PUT', { base64, tipo }, 60000)) as { conta: Conta };
  await guardarConta(j.conta);
  return j.conta;
}
export async function tirarFotoPerfil() {
  const j = (await contaReq('/foto', 'DELETE')) as { conta: Conta };
  await guardarConta(j.conta);
}
/** Troca a senha (também a provisória); os outros aparelhos saem da conta */
export async function trocarSenha(atual: string, nova: string) {
  const j = (await contaReq('/senha', 'PUT', { atual, nova })) as { conta: Conta; token?: string };
  await guardarConta(j.conta, j.token);
}
/** Liga o aparelho (token de notificação) à conta */
export const vincularAparelho = (aparelho: string) => contaReq('/aparelho', 'PUT', { token: aparelho });
/** Sai da conta neste aparelho (mesmo sem internet, sai daqui) */
export async function sairDaConta() {
  try {
    if (token) await contaReq('/sair', 'POST', undefined, 6000);
  } catch {}
  await guardarConta(null, null);
}
/** "Tenho interesse" num evento: marca ou desmarca e já atualiza a contagem na tela */
export async function marcarInteresse(evento: string, sim: boolean) {
  const j = (await contaReq(`/interesses/${evento}`, 'PUT', { sim })) as { interessados: number; interesses: string[] };
  dados = { ...dados, eventos: dados.eventos.map((e) => (e.id === evento ? { ...e, interessados: j.interessados } : e)) };
  if (dados.conta) await guardarConta({ ...dados.conta, interesses: j.interesses });
  else emitir();
  return j;
}
export const listarInteressados = (evento: string) => contaReq(`/eventos/${evento}/interessados`, 'GET') as Promise<Interessado[]>;

// ---------------- dados pessoais guardados na conta (0.7.11; estado/sincronia.ts)
export interface DadoConta {
  valor: unknown;
  versao: number;
}
export const lerDadosConta = () => contaReq('/dados', 'GET') as Promise<{ dados: Record<string, DadoConta> }>;
/** Grava um dado na conta. `base`: a versão que este aparelho conhecia (null: nunca gravou). Se outro aparelho
 *  gravou antes, volta o que está na conta (`conflito`) para juntar e gravar de novo. */
export async function gravarDadoConta(chave: string, valor: unknown, base: number | null): Promise<{ versao: number } | { conflito: DadoConta }> {
  if (!token) throw new Error('sem conta');
  const r = await comTempo(
    `${SERVIDOR}/api/conta/dados/${chave}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...cabecalhoApp(), Authorization: `Bearer ${token}` },
      body: JSON.stringify({ valor, base }),
    },
    15000,
  );
  if (r.status === 409) {
    const j = (await r.json()) as DadoConta;
    return { conflito: { valor: j.valor, versao: j.versao } };
  }
  if (r.status === 401) {
    await guardarConta(null, null);
    throw new Error(SESSAO_TERMINOU);
  }
  if (!r.ok) throw new Error(await msgErro(r));
  return (await r.json()) as { versao: number };
}

export async function apagarMinhaConta() {
  await contaReq('', 'DELETE');
  await guardarConta(null, null);
}

async function admin(caminho: string, metodo: string, corpo?: unknown, ms = 12000) {
  if (!token) throw new Error('Entre na sua conta primeiro (Ajustes)');
  const r = await comTempo(`${SERVIDOR}/api/admin${caminho}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: corpo ? JSON.stringify(corpo) : undefined,
  }, ms);
  if (r.status === 401) {
    await guardarConta(null, null);
    throw new Error(SESSAO_TERMINOU);
  }
  if (!r.ok) {
    // sem permissão: a conta pode ter mudado (alguém tirou uma capacidade); relê para as telas acompanharem
    if (r.status === 403) buscarConta().catch(() => {});
    throw new Error(await msgErro(r));
  }
  return r.status === 204 ? null : r.json();
}

// ---------------- ajuste das imagens do dia e da vida do santo (0.7.13, só administrador)
export type TipoImagem = 'dia' | 'santo';
export const salvarFocoImagem = (tipo: TipoImagem, slug: string, foco: number) => admin(`/imagens-ajuste/${tipo}/${slug}`, 'PUT', { foco });
export const trocarImagem = (tipo: TipoImagem, slug: string, base64: string, mime: string) =>
  admin(`/imagens-ajuste/${tipo}/${slug}/imagem`, 'POST', { base64, tipo: mime }, 90000);
export const voltarImagemOriginal = (tipo: TipoImagem, slug: string) => admin(`/imagens-ajuste/${tipo}/${slug}`, 'DELETE');

// ---------------- registro de ações (0.7.13, só administrador; servidor registro.js)
export interface Registro {
  id: number;
  quando: string;
  usuario: string | null;
  login: string | null;
  nome: string | null;
  metodo: string;
  rota: string;
  status: number | null;
  alvo: string | null;
  resumo: string | null;
  ip: string | null;
  aparelho: string | null;
}
export const listarRegistro = (p: { usuario?: string; antes?: number } = {}) =>
  admin(`/registro?limite=100${p.usuario ? `&usuario=${p.usuario}` : ''}${p.antes ? `&antes=${p.antes}` : ''}`, 'GET') as Promise<Registro[]>;

// ---------------- Pessoas e comissões (Administração)
export const listarPessoas = (q = '') => admin(`/pessoas${q ? `?q=${encodeURIComponent(q)}` : ''}`, 'GET') as Promise<Pessoa[]>;
export const abrirPessoa = (id: string) => admin(`/pessoas/${id}`, 'GET') as Promise<Pessoa>;
export const salvarPessoa = (id: string, p: { admin?: boolean; capacidades?: Capacidade[]; ativo?: boolean }) => admin(`/pessoas/${id}`, 'PUT', p) as Promise<Pessoa>;
export const gerarSenhaProvisoria = (id: string) => admin(`/pessoas/${id}/senha`, 'POST') as Promise<{ senha: string }>;
export const apagarPessoa = (id: string) => admin(`/pessoas/${id}`, 'DELETE');
export const listarComissoes = () => admin('/comissoes', 'GET') as Promise<ComissaoResumo[]>;
export const criarComissao = (nome: string) => admin('/comissoes', 'POST', { nome }) as Promise<ComissaoResumo>;
export const renomearComissao = (id: string, nome: string) => admin(`/comissoes/${id}`, 'PUT', { nome });
export const apagarComissao = (id: string) => admin(`/comissoes/${id}`, 'DELETE');
export const abrirComissao = (id: string) => admin(`/comissoes/${id}`, 'GET') as Promise<{ id: string; nome: string; membros: MembroComissao[] }>;
export const porNaComissao = (id: string, pessoa: string, coordenador = false) => admin(`/comissoes/${id}/membros/${pessoa}`, 'PUT', { coordenador });
export const tirarDaComissao = (id: string, pessoa: string) => admin(`/comissoes/${id}/membros/${pessoa}`, 'DELETE');

/** "Também publicar em Avisos": a notificação do evento vira um aviso (com o botão "Ver evento") */
export interface AvisoDoEvento {
  publicarAviso?: boolean;
  fixarAviso?: boolean;
  avisoVenceEm?: string | null;
  /** notificação só para quem marcou interesse (quando não sai a notificação para todos), 0.7.1 */
  avisarInteressados?: { titulo: string; texto: string };
}
export const salvarEvento = (e: Partial<Evento> & { notificacao?: NotificacaoEvento } & AvisoDoEvento) => (e.id ? admin(`/eventos/${e.id}`, 'PUT', e) : admin('/eventos', 'POST', e));
export const apagarEvento = (id: string) => admin(`/eventos/${id}`, 'DELETE');
/** sinalizar: fica na agenda como CANCELADO; senão é apagado */
export const cancelarEvento = (id: string, sinalizar: boolean, notificacao?: NotificacaoEvento, av?: AvisoDoEvento) =>
  admin(`/eventos/${id}/cancelar`, 'POST', { sinalizar, notificacao, ...av });
export const descancelarEvento = (id: string, notificacao?: NotificacaoEvento, av?: AvisoDoEvento) => admin(`/eventos/${id}/descancelar`, 'POST', { notificacao, ...av });
/** Cria o evento na nova data e deixa o original como REAGENDADO */
export const reagendarEvento = (id: string, e: Partial<Evento> & { notificacao?: NotificacaoEvento } & AvisoDoEvento) => admin(`/eventos/${id}/reagendar`, 'POST', e) as Promise<Evento>;
/** Locais já usados nos eventos (com o ponto no mapa, quando houver) */
export const locaisSalvos = () => admin('/locais', 'GET') as Promise<LocalSalvo[]>;
/** Lugar achado pela busca do mapa (pontos de referência, pelo Google, via servidor da 0.6.15) */
export interface LugarAchado {
  nome: string;
  endereco: string;
  lat: number;
  lng: number;
}
export const buscarLugares = (q: string, perto?: { lat: number; lng: number }) =>
  admin(`/lugares?q=${encodeURIComponent(q)}${perto ? `&lat=${perto.lat}&lng=${perto.lng}` : ''}`, 'GET', undefined, 10000) as Promise<LugarAchado[]>;
export const salvarAviso = (a: Partial<Aviso> & { notificar?: boolean; urgente?: boolean }) =>
  a.id ? admin(`/avisos/${a.id}`, 'PUT', a) : admin('/avisos', 'POST', a);
export const apagarAviso = (id: string) => admin(`/avisos/${id}`, 'DELETE');
/** Encerrar para todos (vence agora) ou reativar (sem vencimento), um ou vários avisos */
export const encerrarAvisos = (ids: string[], reativar = false) =>
  admin('/avisos/encerrar', 'POST', { ids, reativar }) as Promise<{ alterados: number }>;
/** Só a notificação, para todos os aparelhos, sem criar aviso */
export const notificarTodos = (titulo: string, texto: string, urgente = false) =>
  admin('/notificar-teste', 'POST', { titulo, texto, urgente }) as Promise<{ resultado: string }>;
export const testarNotificacao = (titulo: string, texto: string, token?: string | null) =>
  admin('/notificar-teste', 'POST', { titulo, texto, token: token ?? undefined }) as Promise<{ resultado: string }>;

// ---------------- oração da Comunidade (administração)
/** Tudo, inclusive rascunhos e jornadas/orações desativadas */
export const comunidadeAdmin = () => admin('/comunidade', 'GET') as Promise<Comunidade>;
/** Envia o PDF da Proposta: o servidor separa as seções e devolve um rascunho */
export const enviarPropostaPdf = (base64: string) => admin('/propostas/pdf', 'POST', { base64 }, 90000) as Promise<Proposta>;
export const salvarProposta = (p: Partial<Proposta> & { id: string; notificar?: boolean }) => admin(`/propostas/${p.id}`, 'PUT', p) as Promise<Proposta>;
export const anexarPdfProposta = (id: string, base64: string) => admin(`/propostas/${id}/pdf`, 'PUT', { base64 }, 90000) as Promise<Proposta>;
export const urlPdfProposta = (id: string) => `${SERVIDOR}/api/propostas/${id}/pdf`;
export const apagarProposta = (id: string) => admin(`/propostas/${id}`, 'DELETE');
export const salvarJornada = (j: Partial<Jornada>) => (j.id ? admin(`/jornadas/${j.id}`, 'PUT', j) : admin('/jornadas', 'POST', j)) as Promise<Jornada>;
export const apagarJornada = (id: string) => admin(`/jornadas/${id}`, 'DELETE');
/** Textos de uma novena tirados de um PDF ("1º dia", "Primeiro dia"...) */
export const jornadaDoPdf = (base64: string) => admin('/jornadas/pdf', 'POST', { base64 }, 90000) as Promise<{ comum: string; textos: string[] }>;
export const salvarOracao = (o: Partial<Oracao>) => (o.id ? admin(`/oracoes/${o.id}`, 'PUT', o) : admin('/oracoes', 'POST', o)) as Promise<Oracao>;
export const apagarOracao = (id: string) => admin(`/oracoes/${id}`, 'DELETE');
export const salvarRotina = (r: Partial<Rotina>) => (r.id ? admin(`/rotinas/${r.id}`, 'PUT', r) : admin('/rotinas', 'POST', r)) as Promise<Rotina>;
export const apagarRotina = (id: string) => admin(`/rotinas/${id}`, 'DELETE');
export const salvarExcecao = (e: ExcecaoRotina) => admin(`/rotinas/${e.rotina}/excecoes`, 'POST', e) as Promise<ExcecaoRotina>;
export const desfazerExcecao = (rotina: string, data: string) => admin(`/rotinas/${rotina}/excecoes/${data}`, 'DELETE');
export const textoDoPdf = (base64: string) => admin('/pdf-texto', 'POST', { base64 }, 90000) as Promise<{ texto: string }>;

/** Registra este aparelho para receber push (rota pública) */
export async function registrarDispositivo(token: string, versao: string) {
  const r = await comTempo(`${SERVIDOR}/api/dispositivos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...cabecalhoApp() },
    body: JSON.stringify({ token, plataforma: Platform.OS === 'android' ? 'android' : 'ios', versao }),
  });
  if (!r.ok) throw new Error(`Erro ${r.status}`);
}

/** APK mais novo publicado (Android fora da Play Store); null se ainda não há nenhum */
export type InfoApk = { versao: string; versionCode: number; runtime: string; bytes: number; pagina: string; arquivo: string };
export async function infoApk(): Promise<InfoApk | null> {
  const r = await comTempo(`${SERVIDOR}/api/android/atual`, { headers: cabecalhoApp() });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`Erro ${r.status}`);
  return (await r.json()) as InfoApk;
}

/** Envia uma imagem (base64 JPEG/PNG) e devolve a URL pública */
export async function enviarImagem(base64: string, tipo: string): Promise<string> {
  const j = await admin('/imagens', 'POST', { base64, tipo });
  return j.url as string;
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Envia um vídeo em partes (cada uma abaixo do limite do Cloudflare) e espera o servidor comprimir.
 *  `progresso` recebe a fase e, no envio, a fração já enviada (0 a 1). */
export async function enviarVideo(uri: string, progresso: (fase: 'enviando' | 'preparando', fracao: number) => void): Promise<VideoMidia> {
  if (!token) throw new Error('Entre na sua conta primeiro (Ajustes)');
  const ini = (await admin('/videos', 'POST')) as { id: string; parteMax: number };
  const arq = new File(uri);
  const total = arq.size;
  if (!total) throw new Error('Não foi possível ler o vídeo');
  const PARTE = Math.min(ini.parteMax || 8 * 1024 * 1024, 8 * 1024 * 1024); // o nginx na frente aceita até 12 MB
  const h = arq.open();
  const tmp = new File(Paths.cache, `pf-parte-${ini.id}.bin`);
  try {
    let enviado = 0;
    for (let n = 0; enviado < total; n++) {
      h.offset = enviado;
      const bytes = h.readBytes(Math.min(PARTE, total - enviado));
      tmp.create({ overwrite: true });
      tmp.write(bytes);
      for (let tentativa = 1; ; tentativa++) {
        try {
          const r = await tmp.upload(`${SERVIDOR}/api/admin/videos/${ini.id}/parte/${n}`, {
            httpMethod: 'PUT',
            uploadType: UploadType.BINARY_CONTENT,
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/octet-stream' },
            onProgress: (p) => progresso('enviando', Math.min(1, (enviado + p.bytesSent) / total)),
          });
          if (r.status >= 300) {
            let msg = r.body;
            try {
              msg = JSON.parse(r.body).erro ?? r.body;
            } catch {}
            throw new Error(msg || `Erro ${r.status}`);
          }
          break;
        } catch (e) {
          if (tentativa >= 3) throw e;
          await esperar(1500 * tentativa);
        }
      }
      enviado += bytes.length;
      progresso('enviando', enviado / total);
    }
  } finally {
    try {
      h.close();
    } catch {}
    try {
      if (tmp.exists) tmp.delete();
    } catch {}
  }
  await admin(`/videos/${ini.id}/fim`, 'POST');
  progresso('preparando', 0);
  // vídeo de 5 min leva poucos minutos; se passar de 30, algo travou no servidor (não fica esperando para sempre)
  const limite = Date.now() + 30 * 60_000;
  for (;;) {
    if (Date.now() > limite) throw new Error('O servidor está demorando demais para preparar o vídeo. Tente de novo mais tarde.');
    await esperar(2500);
    const e = (await admin(`/videos/${ini.id}`, 'GET')) as { estado: string; erro?: string; video?: VideoMidia };
    if (e.estado === 'pronto' && e.video) return e.video;
    if (e.estado === 'erro') throw new Error(e.erro || 'O servidor não conseguiu preparar o vídeo');
  }
}

// ---------------- sugestões (Ajustes > Enviar sugestão; "Não encontrou?" na busca)
export interface Sugestao {
  id: string;
  texto: string;
  origem?: string | null;
  versao?: string | null;
  criado: string;
}
/** Manda uma sugestão para a coordenação do app (rota pública, com a chave do app) */
export async function enviarSugestao(texto: string, origem: 'ajustes' | 'busca', versao?: string) {
  const r = await comTempo(`${SERVIDOR}/api/sugestoes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...cabecalhoApp() },
    body: JSON.stringify({ texto, origem, versao }),
  });
  if (!r.ok) {
    let msg = `Erro ${r.status}`;
    try {
      msg = (await r.json()).erro ?? msg;
    } catch {}
    throw new Error(msg);
  }
}
export const listarSugestoes = () => admin('/sugestoes', 'GET') as Promise<Sugestao[]>;
export const apagarSugestao = (id: string) => admin(`/sugestoes/${id}`, 'DELETE');
