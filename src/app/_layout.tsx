import * as Notifications from 'expo-notifications';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, router } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Appearance, AppState, Platform } from 'react-native';

import { ligarConteudoAutomatico } from '@/conteudo/automatico';
import { carregarPacote } from '@/conteudo/pacote';
import { carregarChaveConteudo } from '@/conteudo/remoto';
import { carregarAjustes, useAjustes } from '@/estado/ajustes';
import { aplicarNaPrimeiraAbertura, buscarNova } from '@/estado/atualizacaoApp';
import { canalRodando, trocarCanal } from '@/estado/canal';
import { pode, useConta } from '@/estado/conta';
import { carregarDistribuicao } from '@/estado/distribuicao';
import { registrarTarefaPush } from '@/estado/segundoPlano';
import { BalaoTestes } from '@/ui/BalaoTestes';
import { FolhaOpcoes } from '@/ui/Opcoes';
import { PilulaAtualizado } from '@/ui/PilulaAtualizado';
import { reagendarLembretes } from '@/estado/lembretes';
import { iniciarSincronia } from '@/estado/sincronia';
import { registrarPush } from '@/estado/push';
import { atualizar, carregarCache, carregarToken } from '@/servidor/api';
import { fonteTitulo, usePaleta } from '@/tema';

SplashScreen.preventAutoHideAsync().catch(() => {});

const ANDROID = Platform.OS === 'android';

export default function Raiz() {
  const [pronto, setPronto] = useState(false);
  const c = usePaleta();
  const temaApp = useAjustes().tema;
  // testador de versões (e o administrador): o balão da versão extra (ui/BalaoTestes.tsx)
  const testador = pode(useConta(), 'testador');
  useEffect(() => {
    // quem deixou de ser testador (ou saiu da conta) e ficou na versão extra volta sozinho para a geral
    if (pronto && !testador && canalRodando() === 'extra') trocarCanal('geral');
  }, [pronto, testador]);

  // iPhone: o tema escolhido no app vale também para o sistema (barra de status, alertas, teclado). Antes do iOS 26,
  // sem isso, no tema Escuro com o iPhone no modo claro, a hora e a bateria ficavam pretas (o iOS 26 ajusta sozinho).
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    Appearance.setColorScheme(temaApp === 'sistema' ? 'unspecified' : temaApp === 'escuro' ? 'dark' : 'light');
  }, [temaApp]);

  useEffect(() => {
    const comecar = () => {
      setPronto(true);
      SplashScreen.hideAsync().catch(() => {});
      atualizar();
      reagendarLembretes().catch(() => {});
      iniciarSincronia(); // com conta: favoritos, jornadas, avisos arquivados e ajustes também na conta
      registrarPush(true);
      registrarTarefaPush();
      ligarConteudoAutomatico(); // textos litúrgicos: baixa sozinho se faltar e atualiza sozinho
    };
    Promise.allSettled([carregarAjustes(), carregarPacote(), carregarCache(), carregarToken(), carregarChaveConteudo(), carregarDistribuicao()])
      // app recém-instalado com o código da build: se houver versão nova pelo ar, reinicia nela ainda na abertura
      .then(() => aplicarNaPrimeiraAbertura().catch(() => false))
      .then((reiniciando) => {
        // reiniciando: o app recomeça na versão nova; se por algum motivo não recomeçar, segue em 4 s
        if (reiniciando) setTimeout(comecar, 4000);
        else comecar();
      });
    // push recebido com o app aberto: atualiza avisos e agenda
    const sub = Notifications.addNotificationReceivedListener((n) => {
      if (n.request.trigger && (n.request.trigger as any).type === 'push') {
        atualizar();
        buscarNova();
      }
    });
    // ao voltar do segundo plano: busca proposta, avisos, agenda e jornadas novas (no máximo a cada 15 s).
    // Fora isso, quem avisa que tem novidade é o push silencioso do servidor (estado/segundoPlano.ts).
    let ultima = Date.now();
    const subApp = AppState.addEventListener('change', (st) => {
      if (st === 'active' && Date.now() - ultima > 15_000) {
        ultima = Date.now();
        atualizar();
      }
    });
    return () => {
      sub.remove();
      subApp.remove();
    };
  }, []);

  // toque numa notificação: abre o aviso, a proposta ou a jornada (push) ou a hora (lembrete local)
  const resposta = Notifications.useLastNotificationResponse();
  const tratada = useRef<string | null>(null);
  useEffect(() => {
    if (!pronto || !resposta) return;
    const id = resposta.notification.request.identifier;
    if (tratada.current === id || resposta.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    tratada.current = id;
    const d = (resposta.notification.request.content.data ?? {}) as Record<string, unknown>;
    if (d.tipo === 'aviso' && typeof d.id === 'string') {
      const idAviso = d.id;
      atualizar().finally(() => setTimeout(() => router.push({ pathname: '/aviso', params: { id: idAviso } }), 300));
    } else if (d.tipo === 'rotina' && typeof d.id === 'string') {
      // lembrete de uma rotina (missa da semana, comissão...)
      const params = { id: d.id, data: typeof d.data === 'string' ? d.data : '' };
      setTimeout(() => router.push({ pathname: '/rotina-dia', params }), 300);
    } else if ((d.tipo === 'proposta' || d.tipo === 'jornada' || d.tipo === 'evento' || d.tipo === 'oracao') && typeof d.id === 'string') {
      const rota = d.tipo === 'proposta' ? '/proposta' : d.tipo === 'jornada' ? '/jornada' : d.tipo === 'oracao' ? '/oracao' : '/evento';
      const idItem = d.id;
      atualizar().finally(() => setTimeout(() => router.push({ pathname: rota, params: { id: idItem } }), 300));
    } else if (typeof d.hora === 'string') {
      const h = d.hora;
      setTimeout(() => router.push({ pathname: '/hora', params: { h } }), 300);
    }
  }, [pronto, resposta]);

  if (!pronto) return null;

  const base = c.escuro ? DarkTheme : DefaultTheme;
  const tema = { ...base, colors: { ...base.colors, background: 'transparent', primary: c.destaque, text: c.texto } };

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
    <ThemeProvider value={tema}>
      <StatusBar style={c.escuro ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          // iOS: cabeçalho transparente (o conteúdo rola por baixo e o iOS recua sozinho). Android: não existe
          // esse recuo automático, então o cabeçalho é sólido na cor do fundo e o conteúdo começa abaixo dele.
          headerTransparent: !ANDROID,
          headerStyle: ANDROID ? { backgroundColor: c.fundo[0] } : undefined,
          headerTintColor: c.destaque,
          headerTitleStyle: { ...fonteTitulo(19), color: c.texto },
          headerBackButtonDisplayMode: 'minimal',
          headerShadowVisible: false,
          contentStyle: { backgroundColor: c.fundo[0] },
        }}>
        <Stack.Screen name="(abas)" options={{ headerShown: false }} />
        <Stack.Screen name="hora" options={{ title: '' }} />
        <Stack.Screen name="texto" options={{ title: '' }} />
        <Stack.Screen name="lista" options={{ title: '' }} />
        <Stack.Screen name="calendario" options={{ title: 'Calendário litúrgico' }} />
        <Stack.Screen name="dia" options={{ title: '' }} />
        <Stack.Screen name="liturgia" options={{ title: 'Liturgia Diária' }} />
        <Stack.Screen name="conteudo" options={{ title: 'Conteúdo litúrgico' }} />
        <Stack.Screen name="notificacoes" options={{ title: 'Notificações' }} />
        <Stack.Screen name="admin" options={{ title: 'Administração' }} />
        <Stack.Screen name="editar-evento" options={{ title: 'Missa ou evento', presentation: 'modal' }} />
        <Stack.Screen name="editar-aviso" options={{ title: 'Aviso', presentation: 'modal' }} />
        <Stack.Screen name="mapa-local" options={{ title: 'Marcar no mapa', presentation: 'modal', gestureEnabled: false }} />
        <Stack.Screen name="evento" options={{ title: '' }} />
        <Stack.Screen name="agenda-dia" options={{ title: '' }} />
        <Stack.Screen name="exame" options={{ title: '' }} />
        <Stack.Screen name="pagina" options={{ title: '' }} />
        <Stack.Screen name="secao" options={{ title: '' }} />
        <Stack.Screen name="indice" options={{ title: 'Índice de A a Z' }} />
        <Stack.Screen name="sugestao" options={{ title: 'Enviar sugestão', presentation: 'modal' }} />
        <Stack.Screen name="sugestoes" options={{ title: 'Sugestões recebidas' }} />
        <Stack.Screen name="ir" options={{ headerShown: false, animation: 'none' }} />
        <Stack.Screen
          name="ajuste-instrucoes"
          options={{ headerShown: false, presentation: 'formSheet', sheetAllowedDetents: [0.42], sheetGrabberVisible: true, sheetCornerRadius: 30, contentStyle: { backgroundColor: 'transparent' } }}
        />
        <Stack.Screen name="ajustar-imagem" options={{ title: 'Ajustar imagem' }} />
        <Stack.Screen name="registro" options={{ title: 'Registro de ações' }} />
        <Stack.Screen
          name="passagem"
          options={{ headerShown: false, presentation: 'formSheet', sheetAllowedDetents: [0.6, 1.0], sheetGrabberVisible: true, sheetCornerRadius: 30, contentStyle: { backgroundColor: 'transparent' } }}
        />
        <Stack.Screen name="aviso" options={{ title: '' }} />
        <Stack.Screen name="sobre" options={{ title: 'Sobre o app' }} />
        <Stack.Screen name="buscar" options={{ title: 'Buscar' }} />
        <Stack.Screen name="martirologio" options={{ title: '' }} />
        <Stack.Screen name="pdf" options={{ title: '' }} />
        <Stack.Screen name="proposta" options={{ title: '' }} />
        <Stack.Screen name="propostas" options={{ title: 'Propostas de oração' }} />
        <Stack.Screen name="jornada" options={{ title: '' }} />
        <Stack.Screen name="jornadas" options={{ title: 'Jornadas de oração' }} />
        <Stack.Screen name="oracao" options={{ title: '' }} />
        <Stack.Screen name="admin-oracao" options={{ title: 'Oração da Comunidade' }} />
        <Stack.Screen name="editar-proposta" options={{ title: 'Proposta da semana', presentation: 'modal' }} />
        <Stack.Screen name="editar-jornada" options={{ title: 'Jornada', presentation: 'modal' }} />
        <Stack.Screen name="editar-oracao" options={{ title: 'Oração', presentation: 'modal' }} />
        <Stack.Screen name="admin-rotinas" options={{ title: 'Rotinas' }} />
        <Stack.Screen name="editar-rotina" options={{ title: 'Rotina', presentation: 'modal' }} />
        <Stack.Screen name="sua-comissao" options={{ title: 'Suas comissões' }} />
        <Stack.Screen name="entrar" options={{ title: 'Entrar', presentation: 'modal' }} />
        <Stack.Screen name="criar-conta" options={{ title: 'Criar conta', presentation: 'modal' }} />
        <Stack.Screen name="nova-senha" options={{ title: '', presentation: 'modal' }} />
        <Stack.Screen name="conta" options={{ title: 'Sua conta' }} />
        <Stack.Screen name="voce" options={{ title: 'Você' }} />
        <Stack.Screen name="pessoas" options={{ title: 'Pessoas' }} />
        <Stack.Screen name="pessoa" options={{ title: '' }} />
        <Stack.Screen name="comissoes" options={{ title: 'Comissões' }} />
        <Stack.Screen name="comissao" options={{ title: '' }} />
        <Stack.Screen name="editar-comissao" options={{ title: '', presentation: 'modal' }} />
        <Stack.Screen name="interessados" options={{ title: 'Quem tem interesse' }} />
        <Stack.Screen name="rotina-dia" options={{ title: '' }} />
        <Stack.Screen name="editar-excecao" options={{ title: '', presentation: 'modal' }} />
      </Stack>
      <PilulaAtualizado />
      {testador ? <BalaoTestes /> : null}
      <FolhaOpcoes />
    </ThemeProvider>
    </GestureHandlerRootView>
  );
}
