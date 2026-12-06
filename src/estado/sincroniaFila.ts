// Aviso de mudança local para a sincronia com a conta (estado/sincronia.ts). Fica num arquivo à parte para os
// guardados (favoritos, jornadas, avisos arquivados, ajustes) avisarem sem importar a sincronia (sem ciclo).

export type ChaveConta = 'favoritos' | 'jornadas' | 'arquivados' | 'ajustes';

let aviso: ((k: ChaveConta) => void) | null = null;

/** A sincronia diz quem ouve as mudanças */
export function aoMudarLocal(f: (k: ChaveConta) => void) {
  aviso = f;
}

/** O guardado mudou por ação da pessoa neste aparelho (não quando veio da conta) */
export function mudouLocal(k: ChaveConta) {
  aviso?.(k);
}
