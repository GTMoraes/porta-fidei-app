// Dados pessoais que acompanham a conta (0.7.11). Sem conta, tudo fica só no aparelho, como antes. Com conta, os
// favoritos e os vistos recentemente, os dias rezados das jornadas, os avisos arquivados e os ajustes (com os
// lembretes) também ficam na conta: voltam ao entrar em outro aparelho ou depois de reinstalar o app.
// Servidor: tabela pf_app.conta_dados (contas.js), GET /api/conta/dados e PUT /api/conta/dados/:chave com a versão
// que este aparelho conhecia; se outro aparelho gravou antes, vem 409 com o que está na conta e o app junta.
//  - Ao entrar numa conta neste aparelho (ou na primeira abertura desta versão já com conta): junta aparelho e
//    conta sem apagar nada; nos ajustes valem os da conta, se ela já tiver.
//  - Mudança feita no aparelho: vai para a conta 2,5 s depois.
//  - Ao abrir o app e ao voltar para ele: traz o que mudou em outro aparelho.
//  - Ao sair da conta: o aparelho fica com o que tem; na próxima entrada, junta de novo.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';

import { carregarFeitos, juntarFeitos, lerFeitos, substituirFeitos } from '@/comunidade/jornadas';
import { assinarServidor, gravarDadoConta, lerDadosConta, lerServidor } from '@/servidor/api';

import { ajustesCarregados, carregarAjustes, lerAjustes, substituirAjustes } from './ajustes';
import { carregarArquivados, juntarArquivados, lerArquivados, substituirArquivados } from './arquivados';
import { carregarFavoritos, juntarFavoritos, lerFavoritos, substituirFavoritos } from './favoritos';
import { reagendarLembretes } from './lembretes';
import { aoMudarLocal, type ChaveConta } from './sincroniaFila';

type Motivo = 'entrada' | 'conflito';
interface Fonte {
  carregar: () => Promise<void>;
  ler: () => unknown;
  /** troca o que está no aparelho pelo valor dado (sem avisar a sincronia) */
  aplicar: (v: unknown) => void;
  /** junta o que está no aparelho com o que está na conta */
  juntar: (local: unknown, conta: unknown, motivo: Motivo) => unknown;
  vazio: (v: unknown) => boolean;
}

const FONTES: Record<ChaveConta, Fonte> = {
  favoritos: {
    carregar: carregarFavoritos,
    ler: lerFavoritos,
    aplicar: substituirFavoritos,
    juntar: juntarFavoritos,
    vazio: (v) => {
      const e = v as ReturnType<typeof lerFavoritos>;
      return !e.favoritos.length && !e.recentes.length;
    },
  },
  jornadas: { carregar: carregarFeitos, ler: lerFeitos, aplicar: substituirFeitos, juntar: juntarFeitos, vazio: (v) => !Object.keys(v as object).length },
  arquivados: { carregar: carregarArquivados, ler: lerArquivados, aplicar: substituirArquivados, juntar: juntarArquivados, vazio: (v) => !(v as string[]).length },
  ajustes: {
    carregar: async () => {
      if (!ajustesCarregados()) await carregarAjustes();
    },
    ler: lerAjustes,
    aplicar: (v) => {
      substituirAjustes(v);
      reagendarLembretes().catch(() => {});
    },
    // ao entrar, valem os ajustes que já estão na conta; num conflito, os deste aparelho (a mudança que a pessoa
    // acabou de fazer)
    juntar: (local, conta, motivo) => (motivo === 'entrada' ? conta : local),
    vazio: () => false,
  },
};
const CHAVES = Object.keys(FONTES) as ChaveConta[];

// ---------------------------------------------------------------- o que este aparelho sabe da conta
const META = 'pf.sincronia.v1';
interface Meta {
  usuario: string; // conta com que este aparelho já juntou os dados ('' = nenhuma)
  versoes: Partial<Record<ChaveConta, number>>; // versão de cada dado na conta, a última que este aparelho viu
  pendentes: ChaveConta[]; // mudou aqui e ainda não foi para a conta
}
const metaVazia = (): Meta => ({ usuario: '', versoes: {}, pendentes: [] });
let meta: Meta = metaVazia();
let metaPronta: Promise<void> | null = null;
function carregarMeta() {
  if (!metaPronta)
    metaPronta = AsyncStorage.getItem(META)
      .then((b) => {
        if (!b) return;
        const m = JSON.parse(b) as Partial<Meta>;
        meta = {
          usuario: typeof m.usuario === 'string' ? m.usuario : '',
          versoes: m.versoes && typeof m.versoes === 'object' ? m.versoes : {},
          pendentes: Array.isArray(m.pendentes) ? m.pendentes.filter((k) => CHAVES.includes(k)) : [],
        };
      })
      .catch(() => {});
  return metaPronta;
}
const salvarMeta = () => AsyncStorage.setItem(META, JSON.stringify(meta)).catch(() => {});
const tirarPendente = (k: ChaveConta) => (meta.pendentes = meta.pendentes.filter((x) => x !== k));
const porPendente = (k: ChaveConta) => {
  if (!meta.pendentes.includes(k)) meta.pendentes = [...meta.pendentes, k];
};

// o servidor (jsonb) devolve as chaves dos objetos em outra ordem: compara com as chaves ordenadas
function estavel(v: unknown): string {
  return JSON.stringify(v, (_k, x: unknown) =>
    x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : x,
  );
}
const igual = (a: unknown, b: unknown) => estavel(a) === estavel(b);

const contaId = () => {
  const c = lerServidor().conta;
  return c?.id ? c.id : null; // token antigo da Administração (sem id) espera a conta ser relida
};

// ---------------------------------------------------------------- gravar e trazer
async function enviar(k: ChaveConta) {
  const f = FONTES[k];
  let valor = f.ler();
  let base = meta.versoes[k] ?? null;
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const r = await gravarDadoConta(k, valor, base);
    if ('versao' in r) {
      meta.versoes[k] = r.versao;
      // se mudou de novo enquanto gravava, continua pendente (o temporizador já foi armado outra vez)
      if (igual(f.ler(), valor)) tirarPendente(k);
      await salvarMeta();
      return;
    }
    // outro aparelho gravou antes: junta com o que está na conta e grava de novo
    valor = f.juntar(f.ler(), r.conflito.valor, 'conflito');
    if (!igual(valor, f.ler())) f.aplicar(valor);
    base = r.conflito.versao;
  }
}

async function passo() {
  const id = contaId();
  if (!id) return;
  await carregarMeta();
  await Promise.all(CHAVES.map((k) => FONTES[k].carregar()));
  if (meta.usuario !== id) {
    meta = { ...metaVazia(), usuario: id };
    await salvarMeta();
  }
  const { dados } = await lerDadosConta();
  if (contaId() !== id) return; // saiu da conta enquanto buscava
  for (const k of CHAVES) {
    const f = FONTES[k];
    const srv = dados[k];
    const conhecida = meta.versoes[k];
    const pendente = meta.pendentes.includes(k);
    try {
      if (!srv) {
        // a conta ainda não tem: leva o que está aqui
        delete meta.versoes[k];
        if (pendente || !f.vazio(f.ler())) {
          porPendente(k);
          await enviar(k);
        }
      } else if (conhecida == null) {
        // primeira vez desta conta neste aparelho: junta os dois
        const junto = f.juntar(f.ler(), srv.valor, 'entrada');
        if (!igual(junto, f.ler())) f.aplicar(junto);
        meta.versoes[k] = srv.versao;
        if (!igual(junto, srv.valor)) {
          porPendente(k);
          await enviar(k);
        } else tirarPendente(k);
      } else if (srv.versao !== conhecida) {
        // mudou em outro aparelho
        if (pendente) {
          const junto = f.juntar(f.ler(), srv.valor, 'conflito');
          if (!igual(junto, f.ler())) f.aplicar(junto);
          meta.versoes[k] = srv.versao;
          await enviar(k);
        } else {
          if (!igual(srv.valor, f.ler())) f.aplicar(srv.valor);
          meta.versoes[k] = srv.versao;
        }
      } else if (pendente) await enviar(k);
    } catch {}
  }
  await salvarMeta();
}

let rodando: Promise<void> | null = null;
/** Junta, traz e leva o que mudou (uma de cada vez) */
export function sincronizar(): Promise<void> {
  if (!rodando)
    rodando = passo()
      .catch(() => {})
      .finally(() => {
        rodando = null;
      });
  return rodando;
}

// ---------------------------------------------------------------- mudanças feitas aqui
const temporizadores: Partial<Record<ChaveConta, ReturnType<typeof setTimeout>>> = {};
async function enviarDepois(k: ChaveConta) {
  const id = contaId();
  if (!id) return;
  if (rodando) await rodando;
  await carregarMeta();
  if (!meta.pendentes.includes(k)) return; // a sincronia que acabou de rodar já levou
  // ainda não juntou com esta conta: a sincronia completa faz a junção
  if (meta.usuario !== id || meta.versoes[k] == null) {
    await sincronizar();
    return;
  }
  try {
    await enviar(k);
  } catch {}
}
aoMudarLocal((k) => {
  if (!contaId()) return;
  void carregarMeta().then(() => {
    porPendente(k);
    return salvarMeta();
  });
  clearTimeout(temporizadores[k]);
  temporizadores[k] = setTimeout(() => void enviarDepois(k), 2500);
});

// ---------------------------------------------------------------- quando sincronizar
let iniciada = false;
/** Chamada uma vez, na abertura do app (app/_layout.tsx) */
export function iniciarSincronia() {
  if (iniciada) return;
  iniciada = true;
  let ultimaConta = contaId();
  // entrou numa conta (ou a conta antiga ganhou id): junta; saiu: na próxima entrada junta de novo
  assinarServidor(() => {
    const id = contaId();
    if (id === ultimaConta) return;
    ultimaConta = id;
    if (id) void sincronizar();
    else
      void carregarMeta().then(() => {
        meta = metaVazia();
        return salvarMeta();
      });
  });
  // de volta ao app: traz o que mudou em outro aparelho (no máximo a cada 30 s)
  let ultimaVez = Date.now();
  AppState.addEventListener('change', (st) => {
    if (st === 'active' && Date.now() - ultimaVez > 30_000) {
      ultimaVez = Date.now();
      void sincronizar();
    }
  });
  void sincronizar();
}
