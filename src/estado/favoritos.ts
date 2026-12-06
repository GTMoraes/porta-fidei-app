// Favoritos (estrela no texto) e abertos recentemente: no aparelho e, com conta, também na conta (estado/sincronia.ts,
// desde a 0.7.11). Os favoritos ficam no Rezar e na tela Você; os recentes, na tela de busca (os 8 primeiros) e na
// Você (todos). Além dos textos do pacote, guardam as orações, propostas e jornadas da
// Comunidade (arquivo "@oracao:<id>", "@proposta:<id>", "@jornada:<id>"), que abrem pelas telas delas.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useSyncExternalStore } from 'react';

import { mudouLocal } from './sincroniaFila';

export interface ItemSalvo {
  arquivo: string;
  titulo: string;
  desde?: string;
  ate?: string;
}
type Estado = { favoritos: ItemSalvo[]; recentes: ItemSalvo[] };

const CHAVE = 'pf.favoritos.v1';
const MAX_RECENTES = 15;
let estado: Estado = { favoritos: [], recentes: [] };
let iniciado = false;
const ouvintes = new Set<() => void>();
const emitir = () => ouvintes.forEach((f) => f());
const salvar = () => AsyncStorage.setItem(CHAVE, JSON.stringify(estado)).catch(() => {});
const mesmo = (a: ItemSalvo, b: ItemSalvo) => a.arquivo === b.arquivo && (a.desde ?? '') === (b.desde ?? '');

let carregando: Promise<void> = Promise.resolve();
function carregar() {
  if (iniciado) return carregando;
  iniciado = true;
  carregando = AsyncStorage.getItem(CHAVE)
    .then((b) => {
      if (b) estado = normalizar(JSON.parse(b));
    })
    .catch(() => {})
    .finally(emitir);
  return carregando;
}

const itens = (l: unknown): ItemSalvo[] =>
  (Array.isArray(l) ? l : [])
    .filter((i): i is ItemSalvo => !!i && typeof i.arquivo === 'string' && typeof i.titulo === 'string' && !!i.arquivo)
    .map((i) => ({ arquivo: i.arquivo, titulo: i.titulo, ...(i.desde ? { desde: String(i.desde) } : {}), ...(i.ate ? { ate: String(i.ate) } : {}) }));
const unicos = (l: ItemSalvo[]) => l.filter((x, i) => l.findIndex((y) => mesmo(x, y)) === i);
function normalizar(v: unknown): Estado {
  const o = (v ?? {}) as Partial<Estado>;
  return { favoritos: unicos(itens(o.favoritos)), recentes: unicos(itens(o.recentes)).slice(0, MAX_RECENTES) };
}

// ---------------- sincronia com a conta (estado/sincronia.ts)
export const carregarFavoritos = () => carregar();
export const lerFavoritos = (): Estado => estado;
/** Troca pelo que veio da conta (não avisa a sincronia) */
export function substituirFavoritos(v: unknown) {
  estado = normalizar(v);
  salvar();
  emitir();
}
/** Junta aparelho e conta: favoritos dos dois (os da conta primeiro); recentes deste aparelho primeiro */
export function juntarFavoritos(local: unknown, conta: unknown): Estado {
  const l = normalizar(local);
  const c = normalizar(conta);
  return normalizar({ favoritos: [...c.favoritos, ...l.favoritos], recentes: [...l.recentes, ...c.recentes] });
}

export function useSalvos(): Estado {
  carregar();
  return useSyncExternalStore(
    (f) => {
      ouvintes.add(f);
      return () => ouvintes.delete(f);
    },
    () => estado,
  );
}

export const ehFavorito = (e: Estado, i: ItemSalvo) => e.favoritos.some((x) => mesmo(x, i));

export function alternarFavorito(i: ItemSalvo) {
  const ja = ehFavorito(estado, i);
  estado = { ...estado, favoritos: ja ? estado.favoritos.filter((x) => !mesmo(x, i)) : [...estado.favoritos, i] };
  salvar();
  emitir();
  mudouLocal('favoritos');
  return !ja;
}

export function registrarRecente(i: ItemSalvo) {
  if (!i.arquivo || !i.titulo) return;
  carregar();
  carregando.then(() => {
    // o primeiro da lista já é este: nada muda (não grava nem manda para a conta de novo)
    if (estado.recentes[0] && mesmo(estado.recentes[0], i) && estado.recentes[0].titulo === i.titulo) return;
    estado = { ...estado, recentes: [i, ...estado.recentes.filter((x) => !mesmo(x, i))].slice(0, MAX_RECENTES) };
    salvar();
    emitir();
    mudouLocal('favoritos');
  });
}

export function limparRecentes() {
  estado = { ...estado, recentes: [] };
  salvar();
  emitir();
  mudouLocal('favoritos');
}

/** Item de favorito/recente para uma oração, proposta ou jornada da Comunidade */
export const itemComunidade = (tipo: 'oracao' | 'proposta' | 'jornada', id: string, titulo: string): ItemSalvo => ({ arquivo: `@${tipo}:${id}`, titulo });

/** Abre um favorito ou recente: textos do pacote no leitor; o que é da Comunidade, na tela dela */
export function abrirSalvo(i: ItemSalvo) {
  const m = /^@(oracao|proposta|jornada):(.+)$/.exec(i.arquivo);
  if (m) {
    router.push({ pathname: `/${m[1]}` as '/oracao', params: { id: m[2] } });
    return;
  }
  router.push({ pathname: '/texto', params: { arquivo: i.arquivo, titulo: i.titulo, desde: i.desde ?? '', ate: i.ate ?? '' } });
}
