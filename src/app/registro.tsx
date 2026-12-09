// Registro de ações (0.7.13, só administrador): quem mudou o quê pela Administração e pela própria conta, do mais novo
// para o mais antigo. Abre em Administração › Registro de ações (todas as contas) ou em Pessoas › uma pessoa › "O que
// esta pessoa fez" (`usuario`). O servidor guarda desde 08/12/2026 (registro.js); antes disso não havia registro.
// Tocar no nome de quem fez mostra só as ações dessa pessoa.

import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';

import { listarRegistro, type Registro } from '@/servidor/api';
import { Espaco, usePaleta } from '@/tema';
import { Aviso, Botao, Fundo } from '@/ui/base';

// o que cada rota faz, em português (a rota vem com os ids trocados por ":id")
const ACOES: [RegExp, string][] = [
  [/^POST \/api\/conta\/entrar$/, 'Entrou no app'],
  [/^POST \/api\/admin\/entrar$/, 'Entrou na Administração (app antigo)'],
  [/^POST \/api\/conta\/sair$/, 'Saiu da conta'],
  [/^POST \/api\/conta\/cadastrar$/, 'Criou a conta'],
  [/^PUT \/api\/conta$/, 'Mudou o próprio perfil'],
  [/^PUT \/api\/conta\/foto$/, 'Trocou a própria foto'],
  [/^DELETE \/api\/conta\/foto$/, 'Tirou a própria foto'],
  [/^PUT \/api\/conta\/senha$/, 'Trocou a própria senha'],
  [/^DELETE \/api\/conta$/, 'Apagou a própria conta'],
  [/^POST \/api\/apagar-conta$/, 'Apagou a conta pela página da web'],
  [/^PUT \/api\/conta\/interesses\/:id$/, 'Marcou ou desmarcou interesse no evento'],
  [/^POST \/api\/admin\/eventos$/, 'Criou o evento'],
  [/^PUT \/api\/admin\/eventos\/:id$/, 'Editou o evento'],
  [/^POST \/api\/admin\/eventos\/:id\/cancelar$/, 'Cancelou o evento'],
  [/^POST \/api\/admin\/eventos\/:id\/descancelar$/, 'Desfez o cancelamento do evento'],
  [/^POST \/api\/admin\/eventos\/:id\/reagendar$/, 'Reagendou o evento'],
  [/^DELETE \/api\/admin\/eventos\/:id$/, 'Apagou o evento'],
  [/^POST \/api\/admin\/avisos$/, 'Criou o aviso'],
  [/^PUT \/api\/admin\/avisos\/:id$/, 'Editou o aviso'],
  [/^POST \/api\/admin\/avisos\/encerrar$/, 'Encerrou avisos'],
  [/^DELETE \/api\/admin\/avisos\/:id$/, 'Apagou o aviso'],
  [/^POST \/api\/admin\/imagens$/, 'Enviou uma imagem'],
  [/^POST \/api\/admin\/videos/, 'Enviou um vídeo'],
  [/^POST \/api\/admin\/notificar-teste$/, 'Mandou uma notificação de teste'],
  [/^DELETE \/api\/admin\/sugestoes\/:id$/, 'Apagou uma sugestão'],
  [/^PUT \/api\/admin\/pessoas\/:id$/, 'Mudou as tarefas ou o acesso de'],
  [/^POST \/api\/admin\/pessoas\/:id\/senha$/, 'Gerou senha provisória para'],
  [/^DELETE \/api\/admin\/pessoas\/:id$/, 'Apagou a conta de'],
  [/^POST \/api\/admin\/comissoes$/, 'Criou a comissão'],
  [/^PUT \/api\/admin\/comissoes\/:id$/, 'Editou a comissão'],
  [/^DELETE \/api\/admin\/comissoes\/:id$/, 'Apagou a comissão'],
  [/^PUT \/api\/admin\/comissoes\/:id\/membros\/:id$/, 'Pôs ou mudou um membro na comissão'],
  [/^DELETE \/api\/admin\/comissoes\/:id\/membros\/:id$/, 'Tirou um membro da comissão'],
  [/^POST \/api\/admin\/propostas\/pdf$/, 'Importou o PDF da Proposta'],
  [/^PUT \/api\/admin\/propostas\/:id$/, 'Editou ou publicou a Proposta'],
  [/^PUT \/api\/admin\/propostas\/:id\/pdf$/, 'Trocou o PDF da Proposta'],
  [/^DELETE \/api\/admin\/propostas\/:id$/, 'Apagou a Proposta'],
  [/^POST \/api\/admin\/jornadas(\/pdf)?$/, 'Criou a jornada'],
  [/^PUT \/api\/admin\/jornadas\/:id$/, 'Editou a jornada'],
  [/^DELETE \/api\/admin\/jornadas\/:id$/, 'Apagou a jornada'],
  [/^POST \/api\/admin\/oracoes$/, 'Criou a oração'],
  [/^PUT \/api\/admin\/oracoes\/:id$/, 'Editou a oração'],
  [/^DELETE \/api\/admin\/oracoes\/:id$/, 'Apagou a oração'],
  [/^POST \/api\/admin\/rotinas$/, 'Criou a rotina'],
  [/^PUT \/api\/admin\/rotinas\/:id$/, 'Editou a rotina'],
  [/^DELETE \/api\/admin\/rotinas\/:id$/, 'Apagou a rotina'],
  [/^POST \/api\/admin\/rotinas\/:id\/excecoes$/, 'Cancelou ou mudou um dia da rotina'],
  [/^DELETE \/api\/admin\/rotinas\/:id\/excecoes\/[^/]+$/, 'Desfez a mudança de um dia da rotina'],
  [/^POST \/api\/admin\/pdf-texto$/, 'Leu o texto de um PDF'],
  [/^PUT \/api\/admin\/imagens-ajuste\//, 'Ajustou o recorte de uma imagem'],
  [/^POST \/api\/admin\/imagens-ajuste\//, 'Trocou uma imagem'],
  [/^DELETE \/api\/admin\/imagens-ajuste\//, 'Voltou uma imagem à original'],
];
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;

function descrever(r: Registro) {
  const chave = `${r.metodo} ${r.rota.replace(UUID, ':id')}`;
  const acao = ACOES.find(([re]) => re.test(chave))?.[1] ?? chave;
  // imagem: "dia" ou "santo" e a celebração vêm na própria rota
  const img = r.rota.match(/imagens-ajuste\/(dia|santo)\/([^/]+)/);
  const alvo = r.alvo ? ` "${r.alvo}"` : img ? ` (${img[1] === 'dia' ? 'do dia' : 'da vida do santo'}: ${img[2]})` : '';
  return acao + alvo;
}

function detalhes(r: Registro) {
  if (!r.resumo) return '';
  try {
    const o = JSON.parse(r.resumo) as Record<string, unknown>;
    return Object.entries(o)
      .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') || '(nenhuma)' : typeof v === 'boolean' ? (v ? 'sim' : 'não') : String(v)}`)
      .join(' · ');
  } catch {
    return r.resumo;
  }
}

const quando = (d: string) =>
  new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'America/Recife' });

export default function TelaRegistro() {
  const p = useLocalSearchParams<{ usuario?: string; nome?: string }>();
  const usuario = typeof p.usuario === 'string' && p.usuario ? p.usuario : undefined;
  const router = useRouter();
  const nav = useNavigation();
  const c = usePaleta();
  const [lista, setLista] = useState<Registro[] | null>(null);
  const [erro, setErro] = useState('');
  const [mais, setMais] = useState(true);
  const [carregando, setCarregando] = useState(false);

  useEffect(() => {
    nav.setOptions({ title: usuario ? `Ações de ${p.nome || 'uma pessoa'}` : 'Registro de ações' });
  }, [nav, usuario, p.nome]);

  const carregar = useCallback(
    async (antes?: number) => {
      setCarregando(true);
      setErro('');
      try {
        const r = await listarRegistro({ usuario, antes });
        setLista((l) => (antes && l ? [...l, ...r] : r));
        setMais(r.length === 100);
      } catch (e: any) {
        setErro(String(e?.message ?? e));
      } finally {
        setCarregando(false);
      }
    },
    [usuario],
  );
  useEffect(() => {
    carregar();
  }, [carregar]);

  return (
    <Fundo>
      <FlatList
        data={lista ?? []}
        keyExtractor={(r) => String(r.id)}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingVertical: Espaco.m, paddingHorizontal: Espaco.l }}
        refreshControl={<RefreshControl refreshing={carregando && !!lista} onRefresh={() => carregar()} />}
        ListHeaderComponent={
          <Text style={{ color: c.textoFraco, fontSize: 13, marginBottom: Espaco.m, marginHorizontal: 4 }}>
            Mudanças feitas pela Administração e pelas contas, desde 08/12/2026 (antes não havia registro). Mais novas primeiro.
          </Text>
        }
        ListEmptyComponent={
          lista === null ? (
            erro ? <Aviso icone="exclamationmark.triangle" texto={erro} /> : <ActivityIndicator color={c.destaque} style={{ marginTop: 40 }} />
          ) : (
            <Aviso icone="clock.arrow.circlepath" texto={usuario ? 'Nenhuma ação desta pessoa desde 08/12/2026.' : 'Nada registrado ainda.'} />
          )
        }
        renderItem={({ item: r }) => {
          const falhou = r.status != null && r.status >= 400;
          const quem = r.nome || (r.login ? `@${r.login}` : 'sem conta');
          const det = detalhes(r);
          return (
            <View style={{ backgroundColor: c.cartao, borderRadius: 14, padding: Espaco.m, marginBottom: 8, gap: 3 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <Pressable
                  disabled={!r.usuario || !!usuario}
                  onPress={() => router.push({ pathname: '/registro', params: { usuario: r.usuario!, nome: r.nome ?? r.login ?? '' } })}
                  hitSlop={6}
                  style={{ flexShrink: 1 }}>
                  <Text style={{ color: r.usuario && !usuario ? c.destaque : c.texto, fontWeight: '700', fontSize: 14.5 }} numberOfLines={1}>
                    {quem}
                  </Text>
                </Pressable>
                <Text style={{ color: c.textoFraco, fontSize: 13 }}>{quando(r.quando)}</Text>
              </View>
              <Text style={{ color: c.texto, fontSize: 15 }}>
                {descrever(r)}
                {falhou ? <Text style={{ color: '#C0392B', fontWeight: '600' }}>{`  (não deu certo: ${r.status})`}</Text> : null}
              </Text>
              {det ? (
                <Text style={{ color: c.textoFraco, fontSize: 13 }} numberOfLines={3}>
                  {det}
                </Text>
              ) : null}
            </View>
          );
        }}
        ListFooterComponent={
          lista && lista.length && mais ? (
            <View style={{ marginTop: Espaco.m }}>
              <Botao titulo={carregando ? 'Carregando…' : 'Carregar mais'} tipo="secundario" desativado={carregando} onPress={() => carregar(lista[lista.length - 1].id)} />
            </View>
          ) : null
        }
      />
    </Fundo>
  );
}
